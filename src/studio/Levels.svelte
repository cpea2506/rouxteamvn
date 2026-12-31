<script lang="ts" generics="Level extends string">
    import Icon from "../lib/Icon.svelte";
    import Help from "./Help.svelte";
    import type { Topic } from "./topics.ts";
    import { say } from "./messages.ts";

    interface Props {
        /** What is selected with all it stands in, from the page down. */
        levels: readonly { id: Level; name: string; topic?: Topic }[];
        /** The one whose settings are shown. */
        level: Level;
        onpick: (level: Level) => void;
    }

    let { levels, level, onpick }: Props = $props();

    const current = $derived(levels.find(({ id }) => id === level));
</script>

<nav aria-label={say("levels")}>
    {#each levels as { id, name }, i (id)}
        {#if i}<Icon name="chevron" size={14} />{/if}
        {#if id === level}
            <h2>{name}</h2>
        {:else}
            <button type="button" onclick={() => onpick(id)}>{name}</button>
        {/if}
    {/each}
    {#if current?.topic}<span class="help"><Help topic={current.topic} /></span>{/if}
</nav>

<style lang="scss">
    @use "mixins" as *;

    nav {
        display: flex;
        flex-wrap: wrap;
        gap: 0 2px;
        align-items: center;
        min-height: 36px;
        margin: -8px 0 12px;
        padding-right: var(--corner, 0);

        > :global(svg) {
            color: var(--muted);
            transform: rotate(-90deg);
        }
    }

    h2,
    button {
        margin: 0;
        padding: 6px 4px;
        font-size: var(--size-control);
        line-height: var(--leading-control);
    }

    // Lines up with the settings below it.
    h2:first-child,
    button:first-child {
        margin-left: -4px;
    }

    h2 {
        font-size: var(--size-lead);
        font-weight: 600;
    }

    button {
        border: 0;
        border-radius: var(--radius-small);
        background: none;
        color: var(--muted);
        cursor: pointer;

        @include pressable;

        @include finger-square;

        @include hover-capable {
            &:hover {
                background: var(--wash);
                color: var(--ink);
            }
        }
    }

    .help {
        margin-left: auto;
    }
</style>
