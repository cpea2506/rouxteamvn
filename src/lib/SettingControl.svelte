<script lang="ts" generics="Key extends string">
    import AmountField from "./AmountField.svelte";
    import ColorPick from "./ColorPick.svelte";
    import Segments from "./Segments.svelte";
    import { exact, hueDrawnAs, type Hue } from "./content/palette.ts";
    import { looksMasked } from "./cube/renderer.ts";
    import type { Setting } from "./fields.ts";
    import { t } from "./i18n.svelte.ts";

    interface Props {
        setting: Setting<Key>;
        value: unknown;
        /** The one choice there is for now, which leaves the chosen one as it was. */
        only?: string;
        /** Set while the setting changes nothing. */
        isIdle?: boolean;
        /** Returns the text of a name, which the site and Studio keep in lists of their own. */
        say: (key: Key) => string;
        onchange: (value: unknown) => void;
    }

    let { setting, value, only, isIdle = false, say, onchange }: Props = $props();

    /** Most choices that stand side by side, where more of them open as a list. */
    const MAX_SEGMENTS = 4;

    const id = $props.id();
    const label = $derived(say(setting.label));
</script>

{#if setting.type === "toggle"}
    <div class="setting">
        <label class="check">
            <input
                type="checkbox"
                checked={value as boolean}
                onchange={({ currentTarget }) => onchange(currentTarget.checked)}
            />
            {label}
        </label>
        {@render help()}
    </div>
{:else if setting.type === "hue" || setting.type === "color"}
    <div class="setting inline">
        <span>
            {label}
            {#if setting.type === "color" && looksMasked(value as string)}
                <small>{t("looksHidden")}</small>
            {/if}
        </span>
        {#if setting.type === "hue"}
            <ColorPick {label} value={value as Hue} none={undefined} hasOwn={false} isExact onpick={onchange} />
        {:else}
            <ColorPick
                {label}
                value={value === setting.start ? undefined : (hueDrawnAs(value as string) ?? (value as string))}
                usual={setting.start}
                none="usualColor"
                isExact
                onpick={(next) => onchange(exact(next) ?? setting.start)}
            />
        {/if}
    </div>
{:else}
    <div class="setting">
        <span {id}>{label}</span>
        {#if setting.type === "number"}
            <AmountField field={setting} value={value as number} {label} {isIdle} {onchange} />
        {:else if setting.options.length > MAX_SEGMENTS}
            <select aria-labelledby={id} {value} onchange={({ currentTarget }) => onchange(currentTarget.value)}>
                {#each setting.options as option}
                    <option value={option.value}>{say(option.label)}</option>
                {/each}
            </select>
        {:else}
            <Segments
                options={setting.options.map((option) => ({ value: option.value, label: say(option.label) }))}
                value={only ?? (value as string)}
                isFixed={only !== undefined}
                labelledby={id}
                onpick={onchange}
            />
        {/if}
        {@render help()}
    </div>
{/if}

{#snippet help()}
    {#if setting.help}<p class="help">{say(setting.help)}</p>{/if}
{/snippet}

<style lang="scss">
    @use "mixins" as *;

    .setting {
        grid-column: 1 / -1;

        @include labelled;
    }

    .check {
        @include check;
    }

    select {
        @include dropdown;
    }

    // A colour is as short as its name, which leaves room for what it is the colour of.
    .inline {
        display: flex;
        gap: 12px;
        align-items: center;
        justify-content: space-between;

        // Two lines are no taller than the button beside them, so the rows below stay where they are.
        > span {
            margin: 0;
            line-height: var(--leading-heading);
        }
    }

    small {
        display: block;
        font-size: inherit;
    }

    .help {
        @include note;
        margin-top: 4px;
    }
</style>
