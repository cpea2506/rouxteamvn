<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import { say, type StudioKey } from "./messages.ts";

    interface Props {
        /** Where a lesson is on its way to the site. */
        status: StudioKey;
    }

    let { status }: Props = $props();
</script>

<span class="state" data-tip={say(status)}>
    <span class={["sign", status]}>
        {#if status === "online"}<Icon name="check" size={18} />{/if}
    </span>
    <span class="word">{say(status)}</span>
</span>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .state {
        display: flex;
        gap: 6px;
        align-items: center;
        color: var(--muted);
        font-size: var(--size-small);
        white-space: nowrap;

        // The word is there to read already, so its tip is only for a phone.
        pointer-events: none;
    }

    // Told apart by shape, since colours already stand for the sections.
    .sign {
        display: grid;
        flex: none;
        place-items: center;
        width: 9px;
        height: 9px;
        border: 2px solid var(--muted);
        border-radius: 50%;
    }

    .unsaved {
        border-color: var(--ink);
        background: var(--ink);
    }

    .online {
        width: 18px;
        height: 18px;
        border: 0;
    }

    .saving,
    .goingOnline {
        @include waiting;
    }

    // Only the sign fits here, and a tap on it brings up the word.
    @include below($bar) {
        .state {
            position: relative;
            justify-content: center;
            width: 18px;
            min-height: $finger;
            pointer-events: auto;
        }

        // Kept for screen readers.
        .word {
            @include unseen;
        }
    }
</style>
