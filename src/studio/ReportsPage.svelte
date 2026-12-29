<script lang="ts">
    import type { ComponentProps } from "svelte";
    import WaitingPage from "./WaitingPage.svelte";
    import type { Report } from "./lessons.ts";
    import { say } from "./messages.ts";

    interface Props extends Pick<
        ComponentProps<typeof WaitingPage<Report>>,
        "isOpen" | "lessons" | "waiting" | "onload" | "onsettle" | "onremove"
    > {
        /** What readers wrote, or nothing while it is on its way. */
        reports: Report[] | undefined;
        /** Tells where readers find a page, and one cube on it. */
        onSite: (path: string, anchor: string) => string;
        /** Whether this person may delete a report for good. */
        canRemove: boolean;
    }

    let { reports, onSite, canRemove, ...rest }: Props = $props();
</script>

<WaitingPage
    {...rest}
    items={reports}
    name={say("reports")}
    note={say("reportsHelp")}
    words={{ none: say("reportsNone"), noneDone: say("reportsNoneDone") }}
    canRemove={() => canRemove}
>
    {#snippet about(report, hasLesson)}
        {#if hasLesson}
            {" "}·
            <a href={onSite(report.path, report.anchor)} target="_blank">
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
