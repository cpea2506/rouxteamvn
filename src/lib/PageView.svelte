<script lang="ts">
    import { MEDIA } from "../content/media.ts";
    import Icon from "./Icon.svelte";
    import LessonText from "./LessonText.svelte";
    import PartsMenu from "./PartsMenu.svelte";
    import { t } from "./i18n.svelte.ts";
    import { REPORT_LINK } from "./report.ts";
    import { href, linkTo } from "./router.svelte.ts";
    import { accentOf, ancestors, lessonsUnder, neighbours, shownAt } from "./site.ts";
    import type { OutlineItem } from "./content/parts.ts";
    import type { Page, PagePart } from "./content/types.ts";

    interface Props {
        page: Page;
        /** Headings to jump to, of which there are none or several. */
        headings: OutlineItem[];
        /** Id of the part being read. */
        part: string;
        /** Whether all of the page is there, which a long one takes a moment for. */
        isWhole?: boolean;
    }

    let { page, headings, part, isWhole = $bindable(false) }: Props = $props();

    const crumbs = $derived(ancestors(page.path));
    const shows = (part: PagePart): boolean => !page.layout?.hides?.includes(part);
    const around = $derived(neighbours(page.path));
    const inside = $derived(lessonsUnder(page.path));
</script>

<LessonText
    {page}
    accent={accentOf(page.path)}
    pictureOf={(file) => MEDIA[file]}
    hasMore={inside.length > 0}
    bind:isWhole
>
    {#snippet top()}
        <!-- A page at the top would only say its own name twice. -->
        {#if crumbs.length && shows("crumbs")}
            <nav class="crumbs" aria-label={t("breadcrumb")}>
                {#each crumbs as crumb}
                    {const to = $derived(shownAt(crumb.path))}
                    {#if to === page.path}
                        <span>{crumb.title}</span>
                    {:else}
                        <a href={href(to)}>{crumb.title}</a>
                    {/if}
                    <span aria-hidden="true">/</span>
                {/each}
                <span aria-current="page">{page.title}</span>
            </nav>
        {/if}
    {/snippet}

    {#snippet intro()}
        {#if headings.length}<PartsMenu items={headings} active={part} />{/if}
    {/snippet}

    {#snippet bottom()}
        {#if inside.length && shows("pager")}
            <nav class="inside" aria-label={t("lessonsIn", { name: page.title })}>
                {#each inside as { path, title } (path)}
                    <a href={href(shownAt(path))} style:--accent={accentOf(path)}>
                        {title}
                        <Icon name="arrow-right" size={18} />
                    </a>
                {/each}
            </nav>
        {/if}
        {#if shows("report")}
            <p class="report">
                <a {...linkTo(REPORT_LINK)} data-about="page">{t("reportMistake")}</a>
            </p>
        {/if}
        {#if shows("pager")}
            <nav class="pager" aria-label={t("pager")}>
                {#if around.previous}
                    <a
                        class="previous"
                        href={href(around.previous.path)}
                        style:--accent={accentOf(around.previous.path)}
                    >
                        <span class="hint"><Icon name="arrow-left" size={16} /> {t("previousPage")}</span>
                        <strong>{around.previous.title}</strong>
                    </a>
                {:else}<span></span>{/if}
                {#if around.next}
                    <a class="next" href={href(around.next.path)} style:--accent={accentOf(around.next.path)}>
                        <span class="hint">{t("nextPage")} <Icon name="arrow-right" size={16} /></span>
                        <strong>{around.next.title}</strong>
                    </a>
                {/if}
            </nav>
        {/if}
    {/snippet}
</LessonText>

<style lang="scss">
    @use "mixins" as *;

    // The colour of the lesson runs to every edge of the page, which cuts it off.
    :global(article > header) {
        --muted: var(--muted-on-glass);

        position: relative;
        padding-bottom: 32px;
        isolation: isolate;

        // Leaves a phone the room for all answers of a practice page.
        @include narrow {
            padding-bottom: 20px;
        }

        &::before {
            content: "";
            position: absolute;
            z-index: -1;
            inset: -100vmax -100vmax 0;
            background: tint(var(--accent), var(--accent-share));
        }
    }

    .crumbs {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 20px;
        color: var(--muted);
        font-size: var(--size-small);
        letter-spacing: 0.01em;

        a {
            display: inline-flex;
            align-items: center;
            min-width: 24px;
            min-height: 24px;
            text-decoration: none;

            // Taller for a finger, while the line keeps its height.
            @include touch {
                min-width: 32px;
                min-height: $finger;
                margin-block: -10px;
            }
        }

        [aria-current] {
            color: var(--ink);
            font-weight: 600;
        }
    }

    .inside {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
        gap: 12px;
        max-width: var(--measure);
        margin-top: 56px;

        a {
            @include lesson-card;
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-weight: 600;

            :global(svg) {
                color: var(--accent);
            }
        }
    }

    .report {
        margin: 56px 0 0;
        color: var(--muted);
        font-size: var(--size-small);

        a {
            @include text-link;
        }
    }

    .pager {
        max-width: var(--measure);
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
        margin-top: 16px;
        padding-top: 32px;
        border-top: 1px solid var(--line);

        a {
            @include lesson-card;
            display: grid;
            gap: 4px;
        }

        .next {
            grid-column: 2;
            text-align: right;
        }
    }

    .hint {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: var(--muted);
        font-size: var(--size-small);
        letter-spacing: 0.01em;

        .next & {
            justify-content: flex-end;
        }
    }

    @include narrow {
        .pager {
            grid-template-columns: 1fr;
        }

        .pager .next {
            grid-column: 1;
        }
    }
</style>
