<script lang="ts">
    import { onDestroy, untrack } from "svelte";
    import Blocks from "../Blocks.svelte";
    import Icon from "../Icon.svelte";
    import LoadFailed from "../LoadFailed.svelte";
    import Skeleton from "../Skeleton.svelte";
    import { inGrids } from "../content/present.ts";
    import type { Shown } from "../content/present.ts";
    import { t } from "../i18n.svelte.ts";
    import { anchorOf, marksIn } from "../reader-marks.ts";
    import { favourites, learned } from "../reader-marks.svelte.ts";
    import { forgetAnchor, href, route } from "../router.svelte.ts";
    import { widgetSite, type SavedCubes } from "./site.ts";

    const { cubesOf, hasMarkLinks } = widgetSite();

    // A card stays until the page is left, so a star taken off by mistake can be put back.
    let ids = $state.raw(untrack(favourites.all));
    const pages = $derived(cubesOf(ids));

    const hasMarks = $derived(favourites.all().size + learned.all().size > 0);
    let added = $state.raw<{ favourites: number; learned: number }>();
    let isCopied = $state(false);
    let timer: ReturnType<typeof setTimeout> | undefined;

    // A link from another device brings marks along, which join those that are here already.
    $effect.pre(() => {
        const marks = hasMarkLinks ? marksIn(route.anchor) : undefined;

        if (marks) {
            untrack(() => {
                added = { favourites: favourites.add(marks.favourites), learned: learned.add(marks.learned) };
                ids = new Set([...ids, ...marks.favourites]);
                forgetAnchor();
            });
        }
    });

    async function copy(): Promise<void> {
        const anchor = anchorOf({ favourites: [...favourites.all()], learned: [...learned.all()] });

        try {
            await navigator.clipboard.writeText(new URL(href(route.path, anchor), document.baseURI).href);
        } catch {
            // The browser refused, and a button that stays the same says so.
            return;
        }

        isCopied = true;
        clearTimeout(timer);
        timer = setTimeout(() => (isCopied = false), 2000);
    }

    onDestroy(() => clearTimeout(timer));

    const blocksOf = ({ path, title, figures }: SavedCubes): Shown[] =>
        inGrids([
            { type: "heading", level: 2, id: path, runs: [{ text: title, href: `/${path}` }] },
            ...figures.map((figure) => ({
                ...figure,
                type: "figure" as const,
                newGrid: undefined,
                mark: undefined,
            })),
        ]);
</script>

{#if added}<p role="status">{t("marksAdded", added)}</p>{/if}

{#await pages}
    <Skeleton kind="cubes" label={t("openingCubes")} />
{:then saved}
    {#each saved as page (page.path)}
        <Blocks blocks={blocksOf(page)} title={page.title} addressOf={(id) => href(page.path, id)} />
    {:else}
        <p class="empty">{t("favouritesEmpty")}</p>
    {/each}
{:catch}
    <LoadFailed />
{/await}

{#if hasMarkLinks && hasMarks}
    <div class="take">
        <button type="button" class="button" onclick={copy}>
            <Icon name={isCopied ? "check" : "link"} size={18} />
            <span aria-live="polite">{t(isCopied ? "copied" : "copyMarks")}</span>
        </button>
        <p>{t("copyMarksNote")}</p>
    </div>
{/if}

<style lang="scss">
    .take {
        margin-top: 40px;

        p {
            margin: 12px 0 0;
            color: var(--muted);
            font-size: var(--size-small);
        }
    }
</style>
