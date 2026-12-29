<script lang="ts">
    import type { ComponentProps } from "svelte";
    import WaitingPage from "./WaitingPage.svelte";
    import { addressOf, type Report } from "./lessons.ts";
    import { say } from "./messages.ts";

    interface Props extends Pick<
        ComponentProps<typeof WaitingPage<Report>>,
        "isOpen" | "lessons" | "waiting" | "onload" | "onsettle" | "onremove"
    > {
        /** What readers wrote, or nothing while it is on its way. */
        reports: Report[] | undefined;
        /** Address of the public site, where a report can lead to one cube. */
        site: string;
        /** Whether this person may delete a report for good. */
        canRemove: boolean;
    }

    let { reports, site, canRemove, ...rest }: Props = $props();

    const addressOnSite = ({ path, anchor }: Report): string =>
        site.replace(/\/$/, "") + addressOf(path) + (anchor && `#${encodeURIComponent(anchor)}`);
</script>

<WaitingPage
    {...rest}
    items={reports}
    name={say("reports")}
    note={say("reportsHelp")}
    words={{
        open: say("reportsOpen"),
        done: say("reportsDone"),
        none: say("reportsNone"),
        noneDone: say("reportsNoneDone"),
        settle: say("reportSettle"),
    }}
    canRemove={() => canRemove}
>
    {#snippet about(report, hasLesson)}
        {#if hasLesson}
            {" "}· <a href={addressOnSite(report)} target="_blank">{say(report.anchor ? "reportPlace" : "openPage")}</a>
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
