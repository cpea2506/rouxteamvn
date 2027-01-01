<script lang="ts">
    import { untrack } from "svelte";
    import Icon from "../lib/Icon.svelte";
    import LessonText from "../lib/LessonText.svelte";
    import { PAGE_PARTS } from "../lib/content/types.ts";
    import { pageIn } from "../lib/content/translations.ts";
    import { withValues, type Totals } from "../lib/content/values.ts";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { lessonColor } from "../lib/accent.ts";
    import ChangeList from "./ChangeList.svelte";
    import PreviewDialog from "./PreviewDialog.svelte";
    import { changesBetween, outdatedBetween } from "./changes.ts";
    import { copiesOf } from "./copies.ts";
    import { store } from "./client.ts";
    import { type Lesson, type LessonLink } from "./shared/lessons.ts";
    import { markedBlocks } from "./marks.ts";
    import { say } from "./messages.ts";
    import { showSiteColors } from "./preferences.svelte.ts";
    import { stable } from "./shared/merge.ts";
    import { bundleOf } from "./shared/pages.ts";
    import { siteTotals, today } from "./widgets.ts";

    interface Props {
        canPublish: boolean;
        /** Colour of the section the lesson belongs to. */
        accent: string;
        /** Opens a saved copy of the lesson, or nothing after telling what went wrong. */
        onopen: (path: string, version: string) => Promise<Lesson | undefined>;
        onpublish: (path: string, version: string) => void;
    }

    let { canPublish, accent, onopen, onpublish }: Props = $props();

    /** What was changed, where a word that took the place of another counts with it. */
    const MARKED = ":is(del, ins:not(del + ins), .added, .removed)";

    let dialog = $state<PreviewDialog>();
    let link = $state.raw<LessonLink>();
    let lesson = $state.raw<Lesson>();
    /** The copy on the site, if there is one. */
    let live = $state.raw<Lesson>();
    let totals = $state.raw<Totals>();
    let isMarking = $state(false);
    let body = $state<HTMLElement>();
    let isWhole = $state(false);
    /** Brings back the colours that this person sees cubes in. */
    let restoreColors: (() => void) | undefined;
    /** Which change was brought into view last. */
    let at = $state(-1);
    let count = $state(0);
    /** Where the reader was in the page before its marks came or went. */
    let place: number | undefined;

    const marked = $derived(
        lesson && live && isMarking ? markedBlocks(i18n.locale, live.blocks, lesson.blocks) : undefined,
    );

    /** Names what stands around the text, which the preview shows without it. */
    const layoutIn = ({ layout }: Lesson): string =>
        `${say("layout")}: ${[
            ...PAGE_PARTS.filter((part) => !layout?.hides?.includes(part)).map((part) => say(`part-${part}`)),
            ...(layout?.width ? [say(`width-${layout.width}`)] : []),
        ].join(" · ")}`;

    const layoutChange = $derived(
        lesson && live && stable(live.layout) !== stable(lesson.layout)
            ? [{ before: layoutIn(live), after: layoutIn(lesson) }]
            : [],
    );

    const sharedIn = ({ description }: Lesson): string => `${say("shareText")}: ${description ?? "–"}`;

    const sharedChange = $derived(
        lesson && live && live.description !== lesson.description
            ? [{ before: sharedIn(live), after: sharedIn(lesson) }]
            : [],
    );

    const changes = $derived(
        lesson && live ? [...sharedChange, ...layoutChange, ...changesBetween(i18n.locale, live, lesson)] : [],
    );

    const outdated = $derived(lesson && live ? outdatedBetween(live, lesson) : []);
    const isRecoloured = $derived(Boolean(live) && live?.color !== lesson?.color);
    const hasSummary = $derived(changes.length > 0 || outdated.length > 0 || isRecoloured);
    const isSame = $derived(!changes.length && !isRecoloured && stable(live?.blocks) === stable(lesson?.blocks));

    /** The page as the site builds it from the same copy. */
    const page = $derived.by(() => {
        if (!lesson) {
            return undefined;
        }

        const bundle = bundleOf(lesson.path, marked ? { ...lesson, blocks: marked } : lesson);

        return pageIn(i18n.locale, totals ? withValues(bundle, totals, today()) : bundle);
    });

    const found = (): Element[] => [...(body?.querySelectorAll(`article ${MARKED}`) ?? [])];

    function toNext(): void {
        const all = found();

        at = (at + 1) % (all.length || 1);
        all[at]?.scrollIntoView({ block: "center" });
    }

    const articleTop = () => body?.querySelector("article")?.offsetTop ?? 0;

    function toggleMarks(): void {
        place = (body?.scrollTop ?? 0) - articleTop();
        isMarking = !isMarking;
    }

    $effect(() => {
        if (!page || !isWhole) {
            return;
        }

        count = marked ? found().length : 0;
        at = -1;

        // The first change may be far down, while a summary above the page is read before it.
        if (place !== undefined) {
            body?.scrollTo(0, articleTop() + place);
            place = undefined;
        } else if (marked && !hasSummary) {
            untrack(toNext);
        }
    });

    export async function show(next: LessonLink, from: Element | null): Promise<void> {
        const copies = await copiesOf(next, onopen);

        if (!copies) {
            return;
        }

        totals = await siteTotals().catch(() => undefined);
        link = next;
        lesson = copies.draft;
        live = copies.live;
        at = -1;
        isMarking = Boolean(live) && !isSame;
        restoreColors = showSiteColors();
        dialog?.show(from);
    }
</script>

{#snippet tools()}
    {#if marked && count}
        <button
            type="button"
            class="icon-button next"
            aria-label={say("nextChange")}
            data-tip={say("nextChange")}
            onclick={toNext}
        >
            <Icon name="down" /><span aria-hidden="true">{at + 1}/{count}</span>
        </button>
    {/if}
{/snippet}

<PreviewDialog
    bind:this={dialog}
    bind:body
    author={link?.author}
    {canPublish}
    onpublish={() => link && onpublish(link.path, link.draft)}
    onclosed={() => {
        lesson = undefined;
        restoreColors?.();
    }}
    {isMarking}
    onmark={live && !isSame ? toggleMarks : undefined}
    {tools}
>
    {#if page}
        {#if marked && hasSummary}
            <div class="summary">
                {#if isRecoloured}
                    <p class="colors" data-tip={say("lessonColor")}>
                        <span style:background={lessonColor(live?.color)}></span>
                        <Icon name="arrow-right" size={16} />
                        <span style:background={lessonColor(lesson?.color)}></span>
                    </p>
                {/if}
                <ChangeList {changes} />
                {#if outdated.length}
                    <p class="outdated"><Icon name="info" size={16} />{say("outdated")}</p>
                    <ChangeList changes={outdated} />
                {/if}
            </div>
        {/if}
        {#key isMarking}
            <LessonText {accent} {page} pictureOf={(file) => ({ src: store.pictureUrl(file) })} bind:isWhole />
        {/key}
    {/if}
</PreviewDialog>

<style lang="scss">
    .next {
        display: inline-flex;
        gap: 4px;
        width: auto;
        padding-inline: 8px;
        font-size: var(--size-small);
        font-variant-numeric: tabular-nums;

        span {
            min-width: 5ch;
        }
    }

    .summary {
        display: grid;
        gap: 12px;
        max-width: 48rem;
        margin-bottom: 32px;
        padding-bottom: 20px;
        border-bottom: 1px solid var(--line);
    }

    .outdated {
        display: flex;
        gap: 8px;
        align-items: center;
        margin: 0;
        font-weight: 600;
    }

    .colors {
        display: flex;
        gap: 8px;
        align-items: center;
        margin: 0;
        color: var(--muted);

        span {
            width: 16px;
            height: 16px;
            border-radius: 50%;
        }
    }
</style>
