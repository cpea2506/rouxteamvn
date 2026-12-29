<script lang="ts">
    import Skeleton from "../lib/Skeleton.svelte";
    import { i18n } from "../lib/i18n.svelte.ts";
    import StatsLessons from "./StatsLessons.svelte";
    import StatsReaders from "./StatsReaders.svelte";
    import StudioPage from "./StudioPage.svelte";
    import Tabs from "./Tabs.svelte";
    import type { LessonLink, LessonStats, Readers, Span } from "./lessons.ts";
    import { say } from "./messages.ts";

    interface Props {
        isOpen: boolean;
        lessons: LessonLink[];
        /** What is in each lesson, or nothing while it is on its way. */
        stats: LessonStats[] | undefined;
        /** Who read the site, nothing while it is on its way, or null where nobody is counted. */
        readers: Readers | null | undefined;
        onlessons: () => Promise<void>;
        onreaders: (span: Span) => Promise<void>;
    }

    let { isOpen, lessons, stats, readers, onlessons, onreaders }: Props = $props();

    let tab = $state<"readers" | "lessons">("readers");
    let span = $state<Span>(30);
    /** Set once the server has answered, so that what is still missing can be asked for again. */
    let isAnswered = $state(false);

    async function load(): Promise<void> {
        isAnswered = false;
        await Promise.all([onreaders(span), onlessons()]);
        isAnswered = true;
    }

    function pick(next: Span): void {
        span = next;
        void onreaders(next);
    }

    function nameOf(path: string): string {
        const title = lessons.find((lesson) => lesson.path === path)?.title;

        return (title && (title[i18n.locale] || title.vi)) || path;
    }
</script>

<StudioPage title={say("stats")} {isOpen} onopen={load}>
    <Tabs
        options={[
            { value: "readers", label: say("statsReaders") },
            { value: "lessons", label: say("statsLessons") },
        ]}
        value={tab}
        label={say("stats")}
        onpick={(value) => (tab = value)}
    />
    <div class="view">
        {#if tab === "readers" && readers}
            <StatsReaders {readers} {span} {nameOf} onspan={pick} />
        {:else if tab === "readers" && readers === null}
            <p class="note">{say("statsNone")}</p>
        {:else if tab === "lessons" && stats}
            <StatsLessons {stats} {lessons} {nameOf} />
        {:else if isAnswered}
            <button type="button" class="button ghost" onclick={load}>{say("tryAgain")}</button>
        {:else}
            <Skeleton kind="form" label={say("stats")} />
        {/if}
    </div>
</StudioPage>

<style lang="scss">
    .view {
        margin-top: 24px;
    }
</style>
