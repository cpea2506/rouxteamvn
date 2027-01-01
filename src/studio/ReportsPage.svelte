<script lang="ts">
    import WaitingPage from "./WaitingPage.svelte";
    import type { Report } from "./shared/lessons.ts";
    import { say } from "./messages.ts";
    import { shell } from "./shell.ts";

    const { session, ask } = shell();

    async function remove(report: Report): Promise<void> {
        const isSure = await ask({
            title: say("deleteReportTitle"),
            text: say("deleteReportText"),
            yes: say("deleteReport"),
            no: say("cancel"),
        });

        if (isSure) {
            await session.removeReport(report);
        }
    }
</script>

<WaitingPage
    items={session.reports}
    waiting={session.presence.reports}
    lessons={session.menu}
    onload={() => session.loadReports()}
    onsettle={session.settleReport}
    onremove={remove}
    name={say("reports")}
    note={say("reportsHelp")}
    words={{ none: say("reportsNone"), noneDone: say("reportsNoneDone") }}
    canRemove={() => session.isPublisher}
>
    {#snippet about(report, hasLesson)}
        {#if hasLesson}
            {" "}·
            <a href={session.onSite(report.path, report.anchor)} target="_blank">
                {say(report.anchor ? "reportPlace" : "openPage")}
            </a>
        {/if}
    {/snippet}
</WaitingPage>

<style lang="scss">
    @use "mixins" as *;

    a {
        @include text-link;

        @include touch {
            padding-block: 12px;
        }
    }
</style>
