<script lang="ts">
    import type { Command } from "prosemirror-state";
    import { onDestroy, untrack } from "svelte";
    import Icon, { type IconName } from "../lib/Icon.svelte";
    import { STILL, type Motion } from "../lib/content/motion.ts";
    import {
        COLUMN_LOOKS,
        COLUMN_ORDERS,
        COLUMN_WIDTHS,
        MAX_BESIDE,
        MAX_COLUMNS,
        PLACES,
        type ColumnLook,
        type ColumnOrder,
        type Place,
    } from "../lib/content/types.ts";
    import { playArrival } from "../lib/motion.ts";
    import EntryList from "./EntryList.svelte";
    import Segments from "../lib/Segments.svelte";
    import Tabs from "./Tabs.svelte";
    import SettingFields from "./SettingFields.svelte";
    import { duplicate, move, remove, setAttrs } from "./blocks.ts";
    import {
        addColumn,
        columnsOf,
        dissolveColumns,
        duplicateColumn,
        markColumn,
        moveColumn,
        placeOf,
        removeColumn,
    } from "./columns.ts";
    import { children as inside } from "./document.ts";
    import type { LessonEditor } from "./editor.svelte.ts";
    import { say, type StudioKey } from "./messages.ts";
    import { nameOf } from "./naming.ts";
    import { COLUMN_TABS, panel } from "./panel.svelte.ts";
    import { MOTION } from "./shared/forms.ts";

    interface Props {
        editor: LessonEditor;
        columns: NonNullable<ReturnType<typeof columnsOf>>;
    }

    let { editor, columns }: Props = $props();

    const ORDER_ICONS = {
        beside: "columns",
        rows: "rows",
        steps: "steps",
    } as const satisfies Record<ColumnOrder | "beside", IconName>;

    const node = $derived(columns.node);
    const order = $derived(node.attrs.order as ColumnOrder | null);
    const look = $derived(node.attrs.look as ColumnLook | null);
    const widths = $derived(node.attrs.widths as number[]);
    const places = $derived(widths.map((_, i): Place => node.attrs.places?.[i] ?? "start"));
    const motion = $derived((node.attrs.motion as Motion | null) ?? STILL);

    const isWrapped = $derived(!order && widths.length > MAX_BESIDE);
    const total = $derived(widths.every(Boolean) ? widths.reduce((sum, width) => sum + width, 0) : 0);

    /** Counting up is only offered where there is a large number to count. */
    const fields = $derived.by(() => {
        const { counts, ...rest } = MOTION;
        let hasNumber = false;

        node.descendants((each) => {
            hasNumber ||= each.attrs.look === "big" && /\d/.test(each.textContent + (each.childCount ? "0" : ""));
        });

        return hasNumber ? { ...rest, counts } : rest;
    });

    const set = (attrs: Record<string, unknown>) => editor.run(setAttrs(columns.pos, attrs), false);
    const replaced = <T,>(all: T[], at: number, next: T): T[] => all.map((each, i) => (i === at ? next : each));

    let opened = $state<number>();

    const at = $derived(columns.at);

    // The open entry goes where the cursor goes, so the panel is always about what is being written.
    $effect(() => {
        void at;

        untrack(() => {
            if (at !== undefined && opened !== undefined) {
                opened = at;
            }
        });
    });

    $effect(() => {
        const pos = opened === undefined || opened >= node.childCount ? undefined : placeOf(columns, opened);

        untrack(() => editor.run(markColumn(pos), false));
    });

    let stop: (() => void) | undefined;

    /** Shows how the blocks arrive, with the same player as on the site. */
    function play(): void {
        stop?.();
        stop = undefined;

        const row = editor.view?.nodeDOM(columns.pos);

        if (row instanceof HTMLElement && row.firstElementChild) {
            stop = playArrival(row.firstElementChild, { ...motion, repeats: false });
        }
    }

    function changeMotion(next: Motion): void {
        set({ motion: next });
        play();
    }

    onDestroy(() => {
        stop?.();
        editor.run(markColumn(), false);
    });
</script>

{#snippet action(icon: IconName, key: StudioKey, command: Command)}
    <button
        type="button"
        class="icon-button"
        aria-label={say(key)}
        data-tip={say(key)}
        disabled={!editor.can(command)}
        onclick={() => editor.run(command)}
    >
        <Icon name={icon} size={18} />
    </button>
{/snippet}

<Tabs
    label={say(order === "steps" ? "stepList" : "columns")}
    options={COLUMN_TABS.map((value) => ({ value, label: say(value) }))}
    value={panel.columns}
    onpick={(tab) => (panel.columns = tab)}
/>

<!-- Both stay on the page, so an open column is still open after a look at the other. -->
<section hidden={panel.columns !== "arrangement"}>
    <Segments
        label={say("arrangement")}
        options={[null, ...COLUMN_ORDERS].map((value) => ({
            value,
            label: say(`arranged-${value ?? "beside"}`),
            icon: ORDER_ICONS[value ?? "beside"],
        }))}
        value={order}
        onpick={(next) => set({ order: next })}
    />
    <p class="note">{say(isWrapped ? "help-wrapped" : `help-${order ?? "beside"}`)}</p>

    <EntryList
        bind:opened
        names={inside(node).map(
            (column, i) => nameOf(column) || say(order === "steps" ? "step" : "column", { n: i + 1 }),
        )}
        min={1}
        max={MAX_COLUMNS}
        addLabel={order === "steps" ? "addStep" : order ? "addRow" : "addColumn"}
        onadd={() => editor.run(addColumn)}
        onmove={(from, to) => editor.run(moveColumn(from, to), false)}
        oncopy={(at) => editor.run(duplicateColumn(at), false)}
        onremove={(at) => editor.run(removeColumn(at), false)}
    >
        {#snippet children(i)}
            {#if !order && !isWrapped && widths.length > 1}
                <div class="field">
                    <span id="column-width">
                        {say("columnWidth")}
                        {#if total}({Math.round(((widths[i] ?? 1) / total) * 100)}%){/if}
                    </span>
                    <Segments
                        labelledby="column-width"
                        options={COLUMN_WIDTHS.map((value) => ({ value, label: value || say("fitted") }))}
                        value={(widths[i] ?? 1) as (typeof COLUMN_WIDTHS)[number]}
                        onpick={(width) => set({ widths: replaced(widths, i, width) })}
                    />
                    <p class="note">{say("columnWidthHelp")}</p>
                </div>
            {/if}
            {#if !order && widths.length > 1}
                <div class="field">
                    <span id="column-place">{say("columnPlace")}</span>
                    <Segments
                        labelledby="column-place"
                        options={PLACES.map((value) => ({ value, label: say(`place-${value}`) }))}
                        value={places[i] ?? "start"}
                        onpick={(place) => set({ places: replaced(places, i, place) })}
                    />
                </div>
            {/if}
        {/snippet}
    </EntryList>

    {#if !order}
        <div class="field">
            <span id="column-look">{say("ground")}</span>
            <Segments
                labelledby="column-look"
                options={[null, ...COLUMN_LOOKS].map((value) => ({ value, label: say(`ground-${value ?? "none"}`) }))}
                value={look}
                onpick={(next) => set({ look: next })}
            />
        </div>
    {/if}
    <!-- A finger has no handle for the whole group, so what is done to all of it stands here as well. -->
    <div class="field">
        <span id="all-columns">{say("allColumns")}</span>
        <div class="actions" role="group" aria-labelledby="all-columns">
            <button type="button" class="chip" onclick={() => editor.run(dissolveColumns)}>{say("dissolve")}</button>
            <div>
                {@render action("up", "moveUp", move(-1, columns.pos))}
                {@render action("down", "moveDown", move(1, columns.pos))}
                {@render action("copy", "duplicate", duplicate(columns.pos))}
                {@render action("trash", "remove", remove(columns.pos))}
            </div>
        </div>
    </div>
</section>

<section hidden={panel.columns !== "motion"}>
    <SettingFields
        {fields}
        content={{ ...motion }}
        place="motion."
        onchange={(next) => changeMotion({ ...motion, ...next })}
    />
    {#if motion.kind !== "none"}
        <button type="button" class="chip play" onclick={play}>
            <Icon name="play" size={14} />{say("playMotion")}
        </button>
        <p class="note">{say("motionHelp")}</p>
    {/if}
</section>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    @include section;

    section {
        margin-top: 20px;

        &[hidden] {
            display: none;
        }
    }

    .actions {
        --button: 36px;

        display: flex;
        flex-wrap: wrap;
        align-items: center;
        margin-right: -8px;

        .chip {
            margin-right: auto;
        }

        // Wraps as one, so no button ever stands alone.
        div {
            display: flex;
            flex: none;
        }
    }

    .field {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 6px;

        > span {
            color: var(--muted);
            font-size: var(--size-small);
        }
    }

    .chip {
        justify-self: start;
    }
</style>
