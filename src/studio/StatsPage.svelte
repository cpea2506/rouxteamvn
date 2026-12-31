<script lang="ts">
    import { onMount } from "svelte";
    import Skeleton from "../lib/Skeleton.svelte";
    import { i18n } from "../lib/i18n.svelte.ts";
    import StatsLessons from "./StatsLessons.svelte";
    import StatsReaders from "./StatsReaders.svelte";
    import StudioPage from "./StudioPage.svelte";
    import Tabs from "./Tabs.svelte";
    import type { Span } from "./lessons.ts";
    import { say } from "./messages.ts";
    import { shell } from "./shell.ts";

    const { session } = shell();
    const { shown } = session;

    /** Set once the server has answered, so that what is still missing can be asked for again. */
    let isAnswered = $state(false);

    async function load(): Promise<void> {
        isAnswered = false;
        await Promise.all([session.loadReaders(shown.span), session.loadStats()]);
        isAnswered = true;
    }

    onMount(load);

    function pick(next: Span): void {
        shown.span = next;
        void session.loadReaders(next);
    }

    function nameOf(path: string): string {
        const title = session.menu.find((lesson) => lesson.path === path)?.title;

        return (title && (title[i18n.locale] || title.vi)) || path;
    }
</script>

<StudioPage title={say("stats")}>
    <Tabs
        options={[
            { value: "readers", label: say("statsReaders") },
            { value: "lessons", label: say("statsLessons") },
        ]}
        value={shown.tab}
        label={say("stats")}
        onpick={(value) => (shown.tab = value)}
    />
    <div class="view">
        {#if shown.tab === "readers" && session.readers}
            <StatsReaders readers={session.readers} span={shown.span} {nameOf} onspan={pick} />
        {:else if shown.tab === "readers" && session.readers === null}
            <p class="note">{say("statsNone")}</p>
        {:else if shown.tab === "lessons" && session.stats}
            <StatsLessons stats={session.stats} lessons={session.menu} {nameOf} />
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
