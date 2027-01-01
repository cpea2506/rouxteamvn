<script lang="ts">
    import { untrack, type Snippet } from "svelte";
    import { browser } from "$app/env";
    import { navigating } from "$app/state";
    import Blocks from "./Blocks.svelte";
    import Credits from "./Credits.svelte";
    import { t } from "./i18n.svelte.ts";
    import { href, route } from "./router.svelte.ts";
    import { nextEnd } from "./content/parts.ts";
    import { figuresIn, flat } from "./content/figures.ts";
    import { inGrids, present } from "./content/present.ts";
    import type { Page } from "./content/types.ts";
    import { sizeOf } from "./cube/model.ts";

    interface Props {
        page: Page;
        /** Colour of the lesson. */
        accent: string;
        /** Where a picture is, with its size when that is known before it loads. */
        pictureOf: (file: string) => { src: string; width?: number; height?: number } | undefined;
        /** Whether all of the page is there, which a long one takes a moment for. */
        isWhole?: boolean;
        top?: Snippet;
        /** What stands between the title and the text. */
        intro?: Snippet;
        bottom?: Snippet;
        /** Whether the page leads somewhere even without a text of its own. */
        hasMore?: boolean;
    }

    let { page, accent, pictureOf, isWhole = $bindable(false), top, intro, bottom, hasMore = false }: Props = $props();

    const isEmpty = $derived(page.blocks.length === 0);

    const blocks = $derived(inGrids(present(page)));
    const showsTitle = $derived(!page.layout?.hides?.includes("title"));
    const isTitled = $derived(flat(blocks).some((block) => block.type === "heading" && block.level === 1));

    /** Whether `r` in the text is the inner layer alone, as it is on a 4x4. */
    const isBig = $derived.by(() => {
        const figures = figuresIn(page.blocks);

        return figures.length > 0 && figures.every(({ cube }) => sizeOf(cube.facelets) === 4);
    });

    // The page a reader lands on was drawn whole, and going back leads to a place that has to exist.
    const isDirect =
        !browser ||
        document.documentElement.dataset.first !== undefined ||
        untrack(() => navigating.type) === "popstate";

    let end = $state(untrack(() => nextEnd(blocks)));
    const shown = $derived(isDirect || route.anchor ? blocks : blocks.slice(0, end));
    /** How many blocks still wait, which changes with every step and so asks for the next one. */
    const left = $derived(blocks.length - shown.length);

    $effect(() => {
        isWhole = !left;

        if (!left) {
            return;
        }

        // A timer lets the browser answer a tap or a scroll between two steps.
        const timer = setTimeout(() => (end = nextEnd(blocks, end)));

        return () => clearTimeout(timer);
    });
</script>

<article
    class={{ growing: left, unruled: page.layout?.hides?.includes("rules") }}
    data-big-cubes={isBig || undefined}
    style:--accent={accent}
>
    {#if showsTitle}
        <header>
            {@render top?.()}
            <h1 id="page-title" tabindex="-1">{page.banner}</h1>
            {#if page.credits}<Credits {...page.credits} />{/if}
        </header>
    {:else}
        {@render top?.()}
        {#if !isTitled}<h1 id="page-title" class="unseen" tabindex="-1">{page.title}</h1>{/if}
    {/if}

    {@render intro?.()}

    {#if isEmpty && !hasMore}
        <p class="empty">{t("emptyPage")}</p>
    {/if}

    <Blocks blocks={shown} title={page.title} addressOf={(id) => href(page.path, id)} {pictureOf} />

    {#if !left}
        <!-- A page without a title begins with a cover of its own, which nothing should come before. -->
        {#if page.credits && !showsTitle}<Credits {...page.credits} isLast />{/if}
        {@render bottom?.()}
    {/if}
</article>

<style lang="scss">
    @use "mixins" as *;

    // Fast and small, since readers change pages many times a day.
    article {
        animation: enter var(--slow) var(--ease);

        @include calm {
            animation-name: fade;
        }

        // The page a reader lands on is already there when the site starts.
        :global(:root[data-first]) & {
            animation: none;
        }
    }

    // Keeps the end of the site out of sight, which would otherwise be pushed down.
    .growing {
        min-height: 200vh;
    }

    @keyframes enter {
        from {
            opacity: 0;
            transform: translateY(4px);
        }
    }

    article {
        --measure: 48rem;
        min-width: 0;
        font-size: var(--size-lead);
        line-height: var(--leading-lesson);

        // The page leaves the space at its top itself.
        > :global(:first-child) {
            margin-top: 0;
        }

        // Reading text keeps a comfortable line, while cubes and the line over a heading use the whole column.
        :is(h1, .empty),
        > :global(:is(h1, h3, h4, p, ul, ol, .moves, .note, .embed, .frame)) {
            max-width: var(--measure);
        }
    }

    header {
        margin-bottom: 40px;

        // The title above it parts it already, or the menu of the page below that.
        + :global(h2),
        + :global(.parts + h2) {
            margin-top: 0;
            padding-top: 0;
            border-top: 0;
        }

        // The words that say what the page is for stand close to its title.
        + :global(.lead) {
            margin-top: -16px;
        }

        // The names stand close to the title.
        > :global(dl) {
            margin: 16px 0 0;
        }
    }

    .unseen {
        @include unseen;
    }

    .empty {
        @include empty;
    }

    @include narrow {
        article {
            font-size: 1rem;
        }
    }
</style>
