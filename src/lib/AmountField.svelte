<script lang="ts">
    import { glideFrom } from "./slide.ts";
    import { t } from "./i18n.svelte.ts";
    import type { Amount } from "./fields.ts";

    interface Props {
        field: Amount;
        value: number;
        /** What the value is of, for a screen reader. */
        label: string;
        /** Set while the value changes nothing. */
        isIdle?: boolean;
        onchange: (value: number) => void;
    }

    let { field, value, label, isIdle = false, onchange }: Props = $props();

    let slider = $state<HTMLElement>();
    /** Whether the pointer that is down has the handle already, which then stays under it. */
    let isHeld = false;

    /** Time is kept in milliseconds, while people think in seconds. */
    const scale = $derived(field.unit === "seconds" ? 1000 : 1);
    const range = $derived({ min: field.min / scale, max: field.max / scale, step: field.step / scale });

    const shareOf = (at: number): number => (at - field.min) / (field.max - field.min);

    /** Follows a drag at once, and glides to where somebody pressed or went by key. */
    function slide(typed: number): void {
        const by = shareOf(value) - shareOf(typed * scale);

        set(typed);

        if (slider && !isHeld) {
            glideFrom(slider, by);
        }

        isHeld = slider?.matches(":active") ?? false;
    }

    /** Keeps what was typed within the bounds, and leaves the value alone while the field is empty. */
    function set(typed: number): void {
        if (Number.isFinite(typed)) {
            onchange(Math.round(Math.min(field.max, Math.max(field.min, typed * scale))));
        }
    }
</script>

<div class={["amount", { idle: isIdle }]}>
    <span class="slider" style:--share={shareOf(value)} bind:this={slider}>
        <input
            type="range"
            {...range}
            value={value / scale}
            aria-label={label}
            disabled={isIdle}
            onpointerdown={() => (isHeld = false)}
            onpointerup={() => (isHeld = false)}
            oninput={({ currentTarget }) => slide(currentTarget.valueAsNumber)}
        />
    </span>
    <span class="exact">
        <input
            type="number"
            {...range}
            step="any"
            value={value / scale}
            aria-label={label}
            disabled={isIdle}
            onchange={({ currentTarget }) => {
                set(currentTarget.valueAsNumber);
                currentTarget.value = String(value / scale);
            }}
        />
        {#if field.unit}<span>{t(field.unit)}</span>{/if}
    </span>
</div>

<style lang="scss">
    @use "mixins" as *;

    .amount {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 12px;
        align-items: center;
        transition: opacity var(--quick) var(--ease);

        &.idle {
            opacity: 0.45;
        }
    }

    .slider {
        @include slider;
    }

    .exact {
        display: flex;
        gap: 6px;
        align-items: center;
        color: var(--muted);
        font-size: var(--size-small);
    }

    [type="number"] {
        @include field;

        width: 4rem;
        min-height: 36px;
        padding: 0 8px;
        font-family: var(--font-mono);
        text-align: right;
        appearance: textfield;

        &::-webkit-inner-spin-button {
            display: none;
        }

        @include finger;
    }
</style>
