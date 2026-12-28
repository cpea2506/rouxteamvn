<script lang="ts">
    import type { Snippet } from "svelte";
    import { isCalm } from "./calm.ts";
    import { i18n } from "./i18n.svelte.ts";

    interface Props {
        href: string;
        label?: string;
        children: Snippet;
    }

    let { href, label, children }: Props = $props();

    let turns = $state(0);

    /** Turns the logo a quarter each time, like a cube move, and stays still for reduced motion. */
    function turnLogo(event: PointerEvent | FocusEvent): void {
        const isMouse = event instanceof PointerEvent && event.pointerType === "mouse";
        const isKeyboard = event instanceof FocusEvent && (event.currentTarget as Element).matches(":focus-visible");

        if ((isMouse || isKeyboard) && !isCalm()) {
            turns += 1;
        }
    }
</script>

<a class="brand" {href} aria-label={label} onpointerenter={turnLogo} onfocus={turnLogo}>
    <span class="mark" style:transform={`rotate(${turns * 90}deg)`} aria-hidden="true">
        <i></i><i></i><i></i><i></i>
    </span>
    <span class="words">{@render children()}<sup aria-hidden="true">{i18n.locale.toUpperCase()}</sup></span>
</a>

<style lang="scss">
    @use "mixins" as *;

    .brand {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        font-weight: 600;
        font-size: var(--size-lead);
        text-decoration: none;
        white-space: nowrap;

        :global(.muted) {
            color: var(--muted);
            font-weight: 400;
        }

        @include below(430px) {
            gap: 6px;
        }

        @include finger-square;
    }

    // Hangs at the end of the name and takes no height, so the name stays in line with the logo.
    sup {
        display: inline-block;
        width: 2em;
        margin-left: 4px;
        color: var(--muted);
        font-size: 0.625rem;
        font-weight: 600;
        line-height: 0;
        vertical-align: 0.9em;
    }

    // A 2x2 of the Roux scheme, the four sides that matter, as a quiet logo.
    .mark {
        display: grid;
        flex: none;
        grid-template: 1fr 1fr / 1fr 1fr;
        gap: 2px;
        width: 20px;
        height: 20px;
        transition:
            transform var(--slow) var(--ease),
            scale var(--tint) ease-out;
    }

    .brand:active .mark {
        scale: 0.92;
    }

    .mark i {
        border-radius: 3px;

        &:nth-child(1) {
            background: #ffd500;
        }

        &:nth-child(2) {
            background: #2f6fdc;
        }

        &:nth-child(3) {
            background: #e23b2b;
        }

        &:nth-child(4) {
            background: #4cc13b;
        }
    }
</style>
