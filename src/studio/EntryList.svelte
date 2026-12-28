<script lang="ts">
    import type { Snippet } from "svelte";
    import Icon from "../lib/Icon.svelte";
    import { glide, moved, sortable } from "./drag.ts";
    import { say, type StudioKey } from "./messages.ts";

    interface Props {
        /** What each entry is called while it is closed, or nothing for its number. */
        names: string[];
        /** The open entry. One at a time keeps a long list short. */
        opened?: number;
        /** The settings of an entry. */
        children: Snippet<[at: number]>;
        addLabel?: StudioKey;
        /** Fewest and most entries, where the buttons that would go past them are off. */
        min?: number;
        max?: number;
        onopen?: (at: number) => void;
        /** Left out where the entries come from somewhere else. */
        onadd?: () => void;
        onmove?: (from: number, to: number) => void;
        oncopy?: (at: number) => void;
        onremove?: (at: number) => void;
    }

    let {
        names,
        opened = $bindable(),
        children,
        addLabel = "add",
        min = 0,
        max = Infinity,
        onopen,
        onadd,
        onmove,
        oncopy,
        onremove,
    }: Props = $props();

    let list = $state<HTMLOListElement>();
    /** Numbers of the entries in their order, since only a number can follow an entry that moves. */
    let order = $state.raw<number[]>([]);

    const keys = $derived.by(() => {
        const known = order.slice(0, names.length);
        const next = Math.max(-1, ...order) + 1;

        return [...known, ...names.slice(known.length).map((_, i) => next + i)];
    });

    function toggle(at: number): void {
        const isOpening = opened !== at;

        opened = isOpening ? at : undefined;

        if (isOpening) {
            onopen?.(at);
        }
    }

    /** Moves an entry, which stays open where it goes. */
    function moveTo(from: number, to: number): void {
        const open = opened === undefined ? undefined : keys[opened];

        order = moved(keys, from, to);
        onmove?.(from, to);
        opened = open === undefined ? undefined : order.indexOf(open);
    }

    function shift(from: number, to: number): void {
        if (list) {
            glide(list, () => moveTo(from, to));
        }
    }

    const sorting = sortable({ grip: ".head", isOn: () => Boolean(onmove), onmove: moveTo });

    /** Puts a copy below an entry, which stays the one that is open. */
    function copy(at: number): void {
        order = keys.toSpliced(at + 1, 0, Math.max(...keys) + 1);
        oncopy?.(at);

        if (opened !== undefined && opened > at) {
            opened += 1;
        }
    }

    /** Takes an entry away. The focus goes to a neighbour, since the pressed button is gone. */
    function drop(at: number): void {
        opened = undefined;
        order = keys.filter((_, i) => i !== at);
        onremove?.(at);

        requestAnimationFrame(() => {
            const left = list?.querySelectorAll<HTMLElement>(":scope > li > .head > .name");
            const near = left?.[Math.min(at, left.length - 1)] ?? list?.nextElementSibling;

            if (near instanceof HTMLElement) {
                near.focus();
            }
        });
    }
</script>

{#snippet action(icon: "up" | "down" | "copy" | "trash", label: StudioKey, disabled: boolean, onclick: () => void)}
    <button type="button" class="icon-button" aria-label={say(label)} data-tip={say(label)} {disabled} {onclick}>
        <Icon name={icon} size={18} />
    </button>
{/snippet}

<ol bind:this={list} class={{ movable: onmove }} {@attach sorting}>
    {#each names as name, i (keys[i])}
        <li class={{ open: opened === i }}>
            <div class="head">
                <button type="button" class="name" aria-expanded={opened === i} onclick={() => toggle(i)}>
                    <Icon name="chevron" size={16} />
                    <span>{name || i + 1}</span>
                </button>
                {#if onmove}
                    {@render action("up", "moveUp", !i, () => shift(i, i - 1))}
                    {@render action("down", "moveDown", i === names.length - 1, () => shift(i, i + 1))}
                {/if}
                {#if oncopy}
                    {@render action("copy", "duplicate", names.length >= max, () => copy(i))}
                {/if}
                {#if onremove}
                    {@render action("trash", "remove", names.length <= min, () => drop(i))}
                {/if}
            </div>
            {#if opened === i}<div class="body">{@render children(i)}</div>{/if}
        </li>
    {/each}
</ol>
{#if onadd}
    <button
        type="button"
        class="add"
        disabled={names.length >= max}
        onclick={() => {
            opened = names.length;
            onadd();
        }}
    >
        <Icon name="plus" size={16} />{say(addLabel)}
    </button>
{/if}

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    ol {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 8px;
        width: 100%;
        margin: 0;
        padding: 0;
        list-style: none;

        @include sortable(".head");

        &:empty {
            display: none;
        }
    }

    li {
        padding: 4px 14px;
        border: 1px solid var(--line);
        border-radius: var(--radius);

        // Told apart by its border as well, because the page marks the same part.
        &.open {
            border-color: var(--line-strong);
        }
    }

    .head {
        --button: 36px;

        display: flex;
        align-items: center;
        margin-right: -10px;
    }

    .body {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 14px;
        padding: 8px 0 12px;
    }

    // Opens the entry it names.
    .name {
        display: flex;
        flex: 1;
        gap: 8px;
        align-items: center;
        min-width: 0;
        min-height: 40px;
        padding: 0;
        border: 0;
        background: none;
        color: var(--ink);
        font: inherit;
        font-size: var(--size-control);
        text-align: left;
        cursor: pointer;

        @include finger;

        span {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        :global(svg) {
            flex: none;
            color: var(--muted);
            transform: rotate(-90deg);
            transition: transform var(--quick) var(--ease);
        }

        &[aria-expanded="true"] :global(svg) {
            transform: none;
        }
    }

    .add {
        @include chip;
        justify-self: start;
    }
</style>
