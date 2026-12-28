<script lang="ts" generics="Value extends string | number | null">
    import type { Snippet } from "svelte";
    import Icon, { type IconName } from "./Icon.svelte";
    import { slidable } from "./slide.ts";

    interface Props {
        options: readonly { value: Value; label: string | number; icon?: IconName; tip?: string }[];
        value: Value;
        /** Id of the text that names the choice, or the name itself. */
        labelledby?: string;
        label?: string;
        onpick: (value: Value) => void;
        /** Draws what a choice looks like, above its word. */
        picture?: Snippet<[Value]>;
        /** Set while no other choice can be made. */
        isFixed?: boolean;
    }

    let { options, value, labelledby, label, onpick, picture, isFixed = false }: Props = $props();
</script>

<div class="segments" role="group" aria-labelledby={labelledby} aria-label={label} {@attach slidable()}>
    {#each options as option (option.value)}
        <button
            type="button"
            class={{ active: option.value === value, pictured: option.icon || picture }}
            aria-pressed={option.value === value}
            aria-label={option.tip && `${option.label}, ${option.tip}`}
            data-tip={option.tip}
            disabled={isFixed && option.value !== value}
            onclick={() => option.value !== value && onpick(option.value)}
        >
            {@render picture?.(option.value)}
            {#if option.icon}<Icon name={option.icon} size={22} />{/if}
            {option.label}
        </button>
    {/each}
</div>

<style lang="scss">
    @use "mixins" as *;

    .segments {
        @include segments;
    }

    // The picture stands above its word, so three of them fit in one row.
    .pictured {
        display: grid;
        justify-items: center;
        gap: 2px;
        padding-block: 8px;
    }
</style>
