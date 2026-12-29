<script lang="ts">
    import { initialsOf } from "../lib/text.ts";

    interface Props {
        name: string;
        /** Colour of a colleague, or none for the person who is signed in. */
        tone?: string;
        isIdle?: boolean;
    }

    let { name, tone, isIdle = false }: Props = $props();
</script>

<span class={{ idle: isIdle }} style:--tone={tone} aria-hidden="true">{initialsOf(name) || "?"}</span>

<style lang="scss">
    span {
        display: grid;
        flex: none;
        place-items: center;
        width: 1.75rem;
        height: 1.75rem;
        border-radius: 50%;
        background: var(--tone, var(--ink));
        color: #fff;
        font-size: var(--size-tiny);
        font-weight: 600;
        letter-spacing: 0;
        box-shadow: 0 0 0 2px var(--bg);
    }

    span:not([style*="--tone"], .idle) {
        color: var(--bg);
    }

    // Only a ring is left of somebody who is away, so it does not take colour alone to see.
    .idle {
        background: var(--bg);
        color: var(--ink);
        box-shadow:
            inset 0 0 0 2px var(--tone, var(--ink)),
            0 0 0 2px var(--bg);
    }
</style>
