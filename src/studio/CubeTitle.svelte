<script lang="ts">
    import { untrack } from "svelte";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { hasVietnamese } from "../lib/text.ts";
    import { SOURCE } from "../lib/types.ts";
    import GrowingField from "./GrowingField.svelte";
    import { MAX_TITLE } from "./draft.ts";
    import type { CubeBlock } from "./shared/lessons.ts";
    import { say } from "./messages.ts";

    interface Props {
        title: string;
        titles: CubeBlock["titles"];
        onchange: (title: string) => void;
        ontranslate: (titles: CubeBlock["titles"]) => void;
    }

    let { title, titles, onchange, ontranslate }: Props = $props();

    /** The words as typed, since the cube keeps them without the space a next word needs. */
    let written = $state.raw(untrack(() => ({ text: title, title })));
    // Undo changes the cube from outside, whose words then count again.
    const typed = $derived(written.title === title ? written.text : title);

    const translated = $derived(titles[i18n.locale] ?? "");
    const isMissing = $derived(i18n.locale !== SOURCE && !translated && hasVietnamese(title));

    function type(text: string): void {
        onchange(text);
        written = { text, title };
    }

    function translate(text: string): void {
        const { [i18n.locale]: _, ...others } = titles;

        ontranslate(text ? { ...others, [i18n.locale]: text } : others);
    }
</script>

<label>
    <span class={{ bad: isMissing }}>{say("cubeTitle")}</span>
    {#if i18n.locale === SOURCE}
        <GrowingField maxlength={MAX_TITLE} bind:value={() => typed, type} />
    {:else}
        <GrowingField maxlength={MAX_TITLE} placeholder={title} bind:value={() => translated, translate} />
    {/if}
</label>

<style lang="scss">
    @use "studio" as *;

    label {
        @include beside;
    }
</style>
