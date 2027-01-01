<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import { MAX_SPOT } from "../lib/content/arrows.ts";
    import type { Arrow, ArrowEnd } from "../lib/content/types.ts";
    import { MASKED_COLOR, stickerColor } from "../lib/cube/renderer.ts";
    import { CHECKS } from "../lib/cube/right.ts";
    import { STICKER_NAMES } from "../lib/cube/stickers.ts";
    import AmountField from "../lib/AmountField.svelte";
    import EntryList from "./EntryList.svelte";
    import SettingFields from "./SettingFields.svelte";
    import {
        SCOPES,
        anyArrow,
        inverted,
        markedBy,
        marking,
        problemOf,
        type CubeDraft,
        type Mark,
        type Problem,
        type Scope,
        type Tool,
        toggled,
    } from "./draft.ts";
    import { say } from "./messages.ts";
    import { ARROW } from "./shared/forms.ts";
    import Segments from "../lib/Segments.svelte";

    interface Props {
        draft: CubeDraft;
        tool: Tool;
        scope: Scope;
        /** The arrow whose settings are open. */
        openedArrow: number | undefined;
        /** Whether an arrow has its start and waits for its end. */
        isPointing: boolean;
        /** Why the last change was not kept, which shows beside the setting it is about. */
        problem: Problem | undefined;
        onchange: (changes: Partial<CubeDraft>) => void;
    }

    let {
        draft,
        tool = $bindable(),
        scope = $bindable(),
        openedArrow = $bindable(),
        isPointing,
        problem,
        onchange,
    }: Props = $props();

    const FADE = `linear-gradient(135deg, ${stickerColor("F")} 50%, ${stickerColor("F", true)} 50%)`;

    const TOOLS = ["grey", "fade", "arrow"] as const satisfies Tool[];
    /** What a sticker turns into, so each tool shows what a press does. */
    const EFFECTS: Record<Mark, string> = { grey: MASKED_COLOR, fade: FADE };

    const mark = $derived(tool === "arrow" ? undefined : tool);

    /** Tells whether marking the rest instead would leave the cube without colours. */
    const isInvertible = (each: Mark): boolean =>
        markedBy(draft, each).length > 0 && problemOf({ ...draft, ...inverted(draft, each) }) !== "grey";

    const stickers = $derived(STICKER_NAMES[draft.size]);

    /** Names an end of an arrow, where one beside the cube has no name of its own. */
    const endName = (end: ArrowEnd): string => (typeof end === "number" ? (stickers[end] ?? "") : say("besideCube"));

    const marked = $derived(mark ? markedBy(draft, mark) : []);

    const changeArrow = (at: number, changes: Partial<Arrow>): void =>
        onchange({ arrows: draft.arrows.map((arrow, i) => (i === at ? { ...arrow, ...changes } : arrow)) });
</script>

<!-- An end can be chosen by name as well, since not everybody can point at a sticker. -->
{#snippet end(at: number, side: "from" | "to", value: ArrowEnd)}
    <label class="end">
        <span>{say(side === "from" ? "startsAt" : "endsAt")}</span>
        <select
            value={typeof value === "number" ? value : ""}
            onchange={({ currentTarget }) =>
                changeArrow(at, {
                    [side]: currentTarget.value
                        ? Number(currentTarget.value)
                        : { x: -80, y: side === "from" ? -80 : 80 },
                })}
        >
            <option value="">{say("besideCube")}</option>
            {#each stickers as name, slot}<option value={slot}>{name}</option>{/each}
        </select>
    </label>
    {#if typeof value !== "number"}
        {#each ["x", "y"] as const as axis}
            <AmountField
                field={{ type: "number", min: -MAX_SPOT, max: MAX_SPOT, step: 1, start: 0 }}
                value={value[axis]}
                label={say(`spot-${axis}`)}
                onchange={(next) => changeArrow(at, { [side]: { ...value, [axis]: next } })}
            />
        {/each}
    {/if}
{/snippet}

{#snippet effect(each: Tool)}
    {#if each === "arrow"}
        <span class="icon"><Icon name="arrow-right" /></span>
    {:else}
        <span class="swatch" style:--color={EFFECTS[each]}></span>
    {/if}
{/snippet}

<section>
    <h2>{say("stickers")}</h2>
    <Segments
        options={TOOLS.map((value) => ({ value, label: say(value) }))}
        value={tool}
        label={say("stickers")}
        onpick={(next) => (tool = next)}
        picture={effect}
    />
    {#if mark}
        <div class="row">
            <span class="note" id="scopes">{say("scope")}</span>
            <Segments
                options={SCOPES.map((value) => ({ value, label: say(`scope-${value}`) }))}
                value={scope}
                labelledby="scopes"
                onpick={(next) => (scope = next)}
            />
        </div>
        <!-- Seen only with the focus, for those who cannot point at a sticker. -->
        <select
            class="by-name"
            aria-label={say("stickerByName")}
            value=""
            onchange={({ currentTarget }) => {
                onchange(toggled(draft, mark, scope, Number(currentTarget.value), 0));
                currentTarget.value = "";
            }}
        >
            <option value="" disabled>{say("stickerByName")}</option>
            {#each stickers as name, slot}
                <option value={slot}>{marked.includes(slot) ? `✓ ${name}` : name}</option>
            {/each}
        </select>
        <div class="pair">
            <button
                type="button"
                class="chip"
                disabled={!isInvertible(mark)}
                onclick={() => onchange(inverted(draft, mark))}
            >
                {say("invert")}
            </button>
            <button
                type="button"
                class="chip"
                disabled={!marked.length}
                onclick={() => onchange(marking(draft, mark, []))}
            >
                {say("unmark")}
            </button>
        </div>
    {:else}
        <p class="note" role="status">{say(isPointing ? "arrowTo" : "arrowFrom")}</p>
        <EntryList
            bind:opened={openedArrow}
            names={draft.arrows.map(({ from, to }) => `${endName(from)} → ${endName(to)}`)}
            addLabel="addArrow"
            onadd={() => onchange(anyArrow(draft))}
            onremove={(at) => onchange({ arrows: draft.arrows.filter((_, i) => i !== at) })}
        >
            {#snippet children(i)}
                {const arrow = $derived(draft.arrows[i])}
                {#if arrow}
                    <SettingFields
                        fields={ARROW}
                        content={{ ...arrow }}
                        place={`arrow.${i}.`}
                        onchange={(next) => changeArrow(i, next)}
                    />
                    {@render end(i, "from", arrow.from)}
                    {@render end(i, "to", arrow.to)}
                {/if}
            {/snippet}
        </EntryList>
    {/if}
    {#if problem === "grey"}
        <p class="note bad" role="status">{say("problemGrey")}</p>
    {/if}
</section>
{#if draft.size === 3}
    <section>
        <h2>{say("dims")}</h2>
        {#each CHECKS as check}
            <label class="check">
                <input
                    type="checkbox"
                    bind:checked={
                        () => draft.dims.includes(check),
                        (isOn) =>
                            onchange({
                                dims: CHECKS.filter((each) => (each === check ? isOn : draft.dims.includes(each))),
                            })
                    }
                />
                {say(`dims-${check}`)}
            </label>
        {/each}
        <p class="note">{say("dimsHelp")}</p>
    </section>
{/if}

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    @include section;

    .swatch {
        width: 15px;
        height: 15px;
        margin: 3px;
        border: 1px solid var(--line-strong);
        border-radius: 4px;
        background: var(--color);
    }

    .icon :global(svg) {
        display: block;
        width: 21px;
        height: 21px;
    }

    // Columns of one width keep both choices on one row.
    .pair {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 4px;

        .chip {
            padding: 0;
        }
    }

    .row {
        @include named-switch;
    }

    .check {
        @include check;
    }

    .end {
        @include labelled;
    }

    select {
        @include dropdown;
    }

    .by-name:not(:focus-visible) {
        @include unseen;
    }
</style>
