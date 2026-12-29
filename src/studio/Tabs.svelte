<script lang="ts" generics="Value extends string | number">
    import { slidable } from "../lib/slide.ts";

    interface Props {
        options: readonly { value: Value; label: string }[];
        value: Value;
        label: string;
        onpick: (value: Value) => void;
    }

    let { options, value, label, onpick }: Props = $props();
</script>

<div class="tabs" role="group" aria-label={label} {@attach slidable()}>
    {#each options as option (option.value)}
        <button
            type="button"
            class={{ active: option.value === value }}
            aria-pressed={option.value === value}
            onclick={() => option.value !== value && onpick(option.value)}
        >
            {option.label}
        </button>
    {/each}
</div>

<style lang="scss">
    @use "mixins" as *;

    // Words with a line under the open one, since a joined switch stands for a value that is set.
    .tabs {
        position: relative;
        display: flex;
        flex-wrap: wrap;
        gap: 0 20px;
        border-bottom: 1px solid var(--line);
        anchor-scope: --chosen;

        @supports (anchor-scope: --chosen) {
            &:has(> .active)::after {
                content: "";
                position: absolute;
                bottom: calc(anchor(--chosen bottom) - 1px);

                // What is still to go is counted down in `slide.ts`.
                left: calc(anchor(--chosen left) + var(--off-left));
                right: calc(anchor(--chosen right) + var(--off-right));
                height: 2px;
                border-radius: 1px;
                background: var(--ink);
                pointer-events: none;
            }

            &:global([data-sliding])::after {
                left: var(--left);
                right: var(--right);
            }
        }
    }

    button {
        min-height: 36px;
        padding: 6px 0;
        border: 0;
        background: none;
        color: var(--muted);
        font-size: var(--size-control);
        font-weight: 600;
        line-height: var(--leading-control);
        cursor: pointer;
        user-select: none;

        &.active {
            color: var(--ink);
            anchor-name: --chosen;

            @include forced-choice;

            @supports not (anchor-scope: --chosen) {
                box-shadow: inset 0 -2px var(--ink);
            }
        }

        @include hover-capable {
            &:hover {
                color: var(--ink);
            }
        }

        @include finger-square;
    }
</style>
