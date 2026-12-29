<script lang="ts">
    import CloseButton from "../lib/CloseButton.svelte";
    import Skeleton from "../lib/Skeleton.svelte";
    import { dismissible } from "../lib/dismiss.ts";
    import { i18n } from "../lib/i18n.svelte.ts";
    import StatsLessons from "./StatsLessons.svelte";
    import StatsReaders from "./StatsReaders.svelte";
    import Tabs from "./Tabs.svelte";
    import type { LessonLink, LessonStats, Readers, Span } from "./lessons.ts";
    import { say } from "./messages.ts";

    interface Props {
        lessons: LessonLink[];
        /** What is in each lesson, or nothing while it is on its way. */
        stats: LessonStats[] | undefined;
        /** Who read the site, nothing while it is on its way, or null where nobody is counted. */
        readers: Readers | null | undefined;
        /** What went wrong, shown in the dialog because it covers the page. */
        problem: string;
        onlessons: () => void;
        onreaders: (span: Span) => void;
        /** Runs as a lesson opens, which on a phone is behind the list. */
        onopen: () => void;
    }

    let { lessons, stats, readers, problem, onlessons, onreaders, onopen }: Props = $props();

    const id = $props.id();

    let dialog = $state<HTMLDialogElement>();
    let tab = $state<"readers" | "lessons">("readers");
    let span = $state<Span>(30);

    export function show(): void {
        dialog?.showModal();
        load();
    }

    function load(): void {
        onreaders(span);
        onlessons();
    }

    function pick(next: Span): void {
        span = next;
        onreaders(next);
    }

    function nameOf(path: string): string {
        const title = lessons.find((lesson) => lesson.path === path)?.title;

        return (title && (title[i18n.locale] || title.vi)) || path;
    }

    function leave(): void {
        dialog?.close();
        onopen();
    }
</script>

<dialog bind:this={dialog} closedby="any" aria-labelledby={id} {@attach dismissible}>
    <h2 {id}>{say("stats")}</h2>
    <CloseButton onclick={() => dialog?.close()} />
    <div class="which">
        <Tabs
            options={[
                { value: "readers", label: say("statsReaders") },
                { value: "lessons", label: say("statsLessons") },
            ]}
            value={tab}
            label={say("stats")}
            onpick={(value) => (tab = value)}
        />
    </div>
    <!-- Made anew for each tab, or one would open as far down as the other was read. -->
    {#key tab}
        <div class="view">
            {#if tab === "readers" && readers}
                <StatsReaders {readers} {span} {nameOf} onspan={pick} onopen={leave} />
            {:else if tab === "readers" && readers === null}
                <p class="note">{say("statsNone")}</p>
            {:else if tab === "lessons" && stats}
                <StatsLessons {stats} {lessons} {nameOf} onopen={leave} />
            {:else if problem}
                <button type="button" class="button ghost" onclick={load}>{say("tryAgain")}</button>
            {:else}
                <Skeleton kind="form" label={say("stats")} />
            {/if}
        </div>
    {/key}
    {#if problem}<p class="note bad" role="alert">{problem}</p>{/if}
</dialog>

<style lang="scss">
    @use "mixins" as *;

    dialog {
        @include dialog(880px);
    }

    // The numbers scroll and not the dialog, so the tabs above them stay in reach.
    dialog[open] {
        display: grid;
        grid-template-rows: auto auto minmax(0, 1fr) auto;
        height: min(860px, #{"calc(100dvh - 32px)"});
    }

    .which {
        margin-top: 16px;
    }

    .view {
        margin: 0 -24px;
        padding: 16px 24px 0;
        overflow-y: auto;
        overscroll-behavior: contain;
    }
</style>
