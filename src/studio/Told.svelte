<script lang="ts">
    import { said } from "../lib/i18n.svelte.ts";
    import type { Localized } from "../lib/types.ts";
    import { named } from "./messages.ts";

    interface Props {
        text: Localized<string>;
    }

    let { text }: Props = $props();

    /** Every second part is the name of a control. */
    const parts = $derived(said(text).split(/(\{@[\w-]+\})/));
</script>

<!-- What controls are called stands out, since that is what people look for on the screen. -->
{#each parts as part, i}{#if i % 2}<strong>{named(part)}</strong>{:else}{part}{/if}{/each}

<style lang="scss">
    strong {
        font-weight: 600;
    }
</style>
