<script lang="ts">
    import { said } from "../lib/i18n.svelte.ts";
    import { targetOf } from "../lib/links.ts";
    import { REPORT_LINK } from "../lib/report.ts";
    import { linkOf, type LessonLink } from "./shared/lessons.ts";
    import { say } from "./messages.ts";

    interface Props {
        value: string;
        lessons: LessonLink[];
        isWrong: boolean;
        onchange: (value: string) => void;
    }

    let { value, lessons, isWrong, onchange }: Props = $props();

    const WEB = "web";

    const pages = $derived([
        ...lessons.map(({ path, title }) => ({ href: linkOf(path), name: said(title) })),
        { href: REPORT_LINK, name: say("reportForm") },
    ]);

    const target = $derived(targetOf(value));
    const isWeb = $derived(Boolean(value) && !target);

    /** Names the place inside a lesson, which only a link made before this list can lead to. */
    const place = $derived.by(() => {
        if (!target || pages.some(({ href }) => href === value)) {
            return undefined;
        }

        const page = pages.find(({ href }) => href === `/${target.path}`)?.name ?? `/${target.path}`;

        return target.anchor ? `${page} › …` : page;
    });
</script>

<select
    aria-invalid={isWrong && !isWeb}
    value={isWeb ? WEB : value}
    onchange={({ currentTarget }) => onchange(currentTarget.value === WEB ? "https://" : currentTarget.value)}
>
    {#if !value}<option value="" disabled>{say("choose")}</option>{/if}
    {#if place}<option {value}>{place}</option>{/if}
    {#each pages as { href, name } (href)}<option value={href}>{name}</option>{/each}
    <option value={WEB}>{say("website")}</option>
</select>
{#if isWeb}
    <input
        type="url"
        aria-label={say("linkAddress")}
        aria-invalid={isWrong}
        {value}
        oninput={({ currentTarget }) => onchange(currentTarget.value || "https://")}
    />
{/if}

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    input {
        @include field;
    }

    select {
        @include dropdown;
    }

    input {
        margin-top: 8px;
    }
</style>
