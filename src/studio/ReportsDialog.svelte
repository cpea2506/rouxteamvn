<script lang="ts">
    import { tick } from "svelte";
    import Icon from "../lib/Icon.svelte";
    import Tabs from "./Tabs.svelte";
    import Skeleton from "../lib/Skeleton.svelte";
    import { dayIn } from "../lib/content/values.ts";
    import { dismissible } from "../lib/dismiss.ts";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { href } from "../lib/router.svelte.ts";
    import CloseButton from "../lib/CloseButton.svelte";
    import { addressOf, type LessonLink, type Report } from "./lessons.ts";
    import { say } from "./messages.ts";

    interface Props {
        /** What readers wrote, or nothing while it is on its way. */
        reports: Report[] | undefined;
        lessons: LessonLink[];
        /** Address of the public site, where a report can lead to one cube. */
        site: string;
        /** Whether this person may delete a report for good. */
        canRemove: boolean;
        /** What went wrong, shown in the dialog because it covers the page. */
        problem: string;
        onretry: () => void;
        /** Runs as a lesson opens, which on a phone is behind the list. */
        onopen: () => void;
        onsettle: (report: Report, isDone: boolean) => Promise<unknown>;
        /** Asks first, since it cannot be undone. */
        onremove: (report: Report) => Promise<unknown>;
    }

    let { reports, lessons, site, canRemove, problem, onretry, onopen, onsettle, onremove }: Props = $props();

    const id = $props.id();

    let dialog = $state<HTMLDialogElement>();
    let heading = $state<HTMLElement>();
    let isDone = $state(false);
    /** The report whose change is on its way. */
    let busy = $state<number>();

    const listed = $derived(reports?.filter((report) => report.isDone === isDone));
    const open = $derived(reports?.filter((report) => !report.isDone).length ?? 0);

    export function show(): void {
        isDone = false;
        dialog?.showModal();
    }

    function nameOf(path: string): string | undefined {
        const title = lessons.find((lesson) => lesson.path === path)?.title;

        return title && (title[i18n.locale] || title.vi);
    }

    const addressOnSite = ({ path, anchor }: Report): string =>
        site.replace(/\/$/, "") + addressOf(path) + (anchor && `#${encodeURIComponent(anchor)}`);

    const dayOf = (time: number): string => dayIn(i18n.locale, new Date(time).toLocaleDateString("sv"));

    async function change(report: Report, work: () => Promise<unknown>): Promise<void> {
        if (busy !== undefined) {
            return;
        }

        busy = report.id;
        await work();
        busy = undefined;
        await tick();

        // The button goes away with its report, and would take the keyboard out of the dialog.
        if (dialog?.open && !dialog.contains(document.activeElement)) {
            heading?.focus();
        }
    }
</script>

<dialog bind:this={dialog} closedby="any" aria-labelledby={id} {@attach dismissible}>
    <h2 {id} bind:this={heading} tabindex="-1">{say("reports")}</h2>
    <CloseButton onclick={() => dialog?.close()} />
    <p class="note">{say("reportsHelp")}</p>
    <div class="which">
        <Tabs
            options={[
                { value: 0, label: open ? `${say("reportsOpen")} (${open})` : say("reportsOpen") },
                { value: 1, label: say("reportsDone") },
            ]}
            value={Number(isDone)}
            label={say("reports")}
            onpick={(value) => (isDone = Boolean(value))}
        />
    </div>
    <div class="view">
        {#if listed?.length}
            <ul>
                {#each listed as report (report.id)}
                    {const name = $derived(nameOf(report.path))}
                    <li>
                        {#if name}
                            <a class="page" href={href(report.path)} onclick={() => (dialog?.close(), onopen())}>
                                {name}
                            </a>
                        {:else}
                            <span class="page">{say("reportGone", { path: report.path })}</span>
                        {/if}
                        <p class="text" lang={report.locale}>{report.text}</p>
                        <p class="about">
                            {dayOf(report.created)}
                            {#if name}
                                ·
                                <a href={addressOnSite(report)} target="_blank">
                                    {say(report.anchor ? "reportPlace" : "openPage")}
                                </a>
                            {/if}
                        </p>
                        <div class="acts">
                            <button
                                type="button"
                                class="chip"
                                disabled={busy === report.id}
                                onclick={() => change(report, () => onsettle(report, !isDone))}
                            >
                                <Icon name={isDone ? "undo" : "check"} size={18} />
                                {say(isDone ? "reportReopen" : "reportSettle")}
                            </button>
                            {#if canRemove}
                                <button
                                    type="button"
                                    class="chip risky"
                                    disabled={busy === report.id}
                                    onclick={() => change(report, () => onremove(report))}
                                >
                                    <Icon name="trash" size={18} />{say("deleteReport")}
                                </button>
                            {/if}
                        </div>
                    </li>
                {/each}
            </ul>
        {:else if listed}
            <p class="note empty">{say(isDone ? "reportsNoneDone" : "reportsNone")}</p>
        {:else if problem}
            <button type="button" class="button ghost" onclick={onretry}>{say("tryAgain")}</button>
        {:else}
            <Skeleton kind="form" label={say("reports")} />
        {/if}
    </div>
    {#if problem}<p class="note bad" role="alert">{problem}</p>{/if}
</dialog>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    dialog {
        @include dialog(620px);
    }

    // The list scrolls and not the dialog, so the choice above it stays in reach.
    dialog[open] {
        display: grid;
        grid-template-rows: auto auto auto minmax(0, 1fr) auto;
        max-height: min(760px, #{"calc(100dvh - 32px)"});
    }

    h2:focus {
        outline: none;
    }

    .which {
        margin-top: 16px;
    }

    .view {
        min-height: min(320px, 40dvh);
        margin: 12px -24px 0;
        padding: 0 24px;
        overflow-y: auto;
        overscroll-behavior: contain;
    }

    ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: grid;
        gap: 6px;
        padding: 16px 0;

        &:not(:last-child) {
            border-bottom: 1px solid var(--line);
        }

        p {
            margin: 0;
        }
    }

    .page {
        justify-self: start;
        font-weight: 600;
        overflow-wrap: anywhere;

        @include touch {
            min-width: $finger;

            // Grows the target and not the gaps around the name.
            margin: -9px 0;
            padding: 9px 0;
        }
    }

    a {
        @include text-link;
    }

    .text {
        line-height: var(--leading-note);
        overflow-wrap: anywhere;
        white-space: pre-line;
    }

    .about {
        color: var(--muted);
        font-size: var(--size-small);
    }

    .acts {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 4px;
    }

    .chip {
        @include chip;
    }

    .risky {
        color: var(--bad);
    }

    .empty {
        margin: 24px 0 0;
    }
</style>
