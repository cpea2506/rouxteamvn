<script lang="ts">
    import { untrack } from "svelte";
    import { said } from "../lib/i18n.svelte.ts";
    import { REPORT_LINK } from "../lib/report.ts";
    import { linkOf, type LessonLink } from "./shared/lessons.ts";
    import { say } from "./messages.ts";

    interface Props {
        /** Address of the link that is changed, or none for a new one. */
        href?: string;
        lessons: LessonLink[];
        onapply: (href: string) => void;
    }

    let { href, lessons, onapply }: Props = $props();

    let link = $state(untrack(() => href ?? ""));

    const address = $derived(link.trim());
    const isLink = $derived(/^(https?:\/\/\S+\.\S+|\/([^\s/\\]\S*)?)$/.test(address));

    function submit(event: SubmitEvent): void {
        event.preventDefault();

        if (isLink) {
            onapply(address);
        }
    }
</script>

<form class="form" onsubmit={submit}>
    <label>
        <span>{say("linkAddress")}</span>
        <!-- A popup beside the text gets no focus from the attribute for it. -->
        <input {@attach (input) => input.focus()} placeholder={href ?? "https://"} bind:value={link} />
    </label>
    <label>
        <span>{say("linkLesson")}</span>
        <select value="" onchange={({ currentTarget }) => onapply(currentTarget.value)}>
            <option value="" disabled>{say("choose")}</option>
            {#each lessons as { path, title } (path)}
                <option value={linkOf(path)}>{said(title)}</option>
            {/each}
            <option value={REPORT_LINK}>{say("reportForm")}</option>
        </select>
    </label>
    <button class="chip" disabled={!isLink}>{say("apply")}</button>
</form>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    label {
        @include labelled;
    }

    input {
        @include field;
    }

    select {
        @include dropdown;
    }

    .chip {
        @include chip;
        justify-self: start;
    }
</style>
