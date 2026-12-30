<!-- A page of Studio beside the lessons. It is only hidden while another one is open, so nothing half written is lost. -->
<script lang="ts">
    import { untrack, type Snippet } from "svelte";

    interface Props {
        title: string;
        note?: string;
        isOpen: boolean;
        /** Fetches what the page shows, each time it opens. */
        onopen?: () => void;
        children: Snippet;
    }

    let { title, note, isOpen, onopen, children }: Props = $props();

    let heading = $state<HTMLElement>();

    $effect(() => {
        if (isOpen) {
            untrack(() => onopen?.());
        }
    });

    /** Takes the keyboard after the button that had it is gone. */
    export const focus = (): void => heading?.focus();
</script>

<div class="own" hidden={!isOpen}>
    <h1 tabindex="-1" bind:this={heading}>{title}</h1>
    {#if note}<p class="note purpose">{note}</p>{/if}
    {@render children()}
</div>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .own {
        @include lesson-place;

        // Nothing here has a handle that would need the room.
        @include below($panel) {
            padding-left: 16px;
        }

        @include notes;
    }

    h1 {
        margin: 0 0 28px;
        font-size: 2rem;
        outline: none;

        &:has(+ .purpose) {
            margin-bottom: 8px;
        }
    }

    .purpose {
        margin-bottom: 24px;
    }
</style>
