<script lang="ts">
    import { onDestroy } from "svelte";
    import CubeView from "../lib/CubeView.svelte";
    import type { ArrowEnd, ViewMode } from "../lib/content/types.ts";
    import { isSameEnd } from "../lib/content/arrows.ts";
    import type { View } from "../lib/cube/view.ts";
    import { stickers } from "../lib/cube/colors.svelte.ts";
    import { CUBE_SIZES } from "../lib/cube/model.ts";
    import { fadesOf } from "../lib/cube/snapshot.ts";
    import Algorithm from "./Algorithm.svelte";
    import Angle from "./Angle.svelte";
    import CubeTitle from "./CubeTitle.svelte";
    import Marks from "./Marks.svelte";
    import Playback from "./Playback.svelte";
    import Scramble from "./Scramble.svelte";
    import Segments from "../lib/Segments.svelte";
    import Tabs from "./Tabs.svelte";
    import {
        arrowBetween,
        cornerNear,
        fieldsOf,
        draftOf,
        figureOf,
        mainAlg,
        nextStyle,
        placeAtStart,
        pointed,
        problemOf,
        reachOf,
        resized,
        startOf,
        toggled,
        type CubeDraft,
        type Problem,
        type Scope,
        type Tool,
    } from "./draft.ts";
    import type { CubeBlock } from "./shared/lessons.ts";
    import { say } from "./messages.ts";
    import { CUBE_TABS, panel } from "./panel.svelte.ts";
    import { own } from "./preferences.svelte.ts";

    interface Props {
        cube: CubeBlock;
        /** Another cube of the page that starts the same way under another name. */
        twin?: string;
        onchange: (changes: Partial<Pick<CubeBlock, "fields" | "titles">>) => void;
    }

    let { cube, twin, onchange }: Props = $props();

    /** How long a cube lies still before it counts as turned. */
    const SETTLE_MS = 200;

    let problem = $state<Problem>();
    let tool = $state<Tool>("grey");
    let scope = $state<Scope>("sticker");
    let openedArrow = $state<number>();
    /** Where the arrow being drawn starts, until its other end is pressed. */
    let from = $state<ArrowEnd>();
    let view = $state<CubeView>();
    let mode = $state<ViewMode>();
    let isHeld = false;
    let settling: ReturnType<typeof setTimeout> | undefined;

    const draft = $derived(draftOf(cube.fields));
    const initial = $derived(startOf(draft));
    const figure = $derived(figureOf(cube));
    const faded = $derived(figure.cube.faded ?? []);
    const label = $derived(draft.title || say("cube"));

    /** Keeps a change only when the cube can still be saved, so the lesson always can. */
    function change(changes: Partial<CubeDraft>): void {
        const next = { ...draft, ...changes };

        problem = problemOf(next);

        if (problem) {
            return;
        }

        const fields = fieldsOf(next);

        // Drawing the cube reports its angle once, which must not turn an old card into a new one.
        if (JSON.stringify(fields) === JSON.stringify(fieldsOf(draft))) {
            return;
        }

        onchange({ fields });
    }

    /** Marks what a click is about, and shows the tool that did it. */
    function pick(slot: number, movesDone: number): void {
        panel.cube = "marks";

        if (tool === "arrow") {
            point(placeAtStart(draft, slot, movesDone));
        } else {
            change(toggled(draft, tool, scope, slot, movesDone));
        }
    }

    /** Takes one end of an arrow, or lets go of the first where it is pressed again. */
    function point(place: ArrowEnd): void {
        const start = from;

        view?.seek(0);
        from = start === undefined ? place : undefined;

        if (start !== undefined && !isSameEnd(start, place)) {
            change(pointed(draft, start, place));
            // The new arrow opens, and one that was there already is found again.
            openedArrow = arrowBetween(draft, start, place);
        }
    }

    function choose(next: Tool): void {
        tool = next;
        from = undefined;

        if (next === "arrow") {
            view?.seek(0);
        }
    }

    function turn(angle: View | undefined): void {
        if (!angle) {
            return;
        }

        change({ camera: { yaw: angle.yaw, pitch: angle.pitch } });
        clearTimeout(settling);

        if (own.all.snaps) {
            settling = setTimeout(settle, SETTLE_MS);
        }
    }

    /** Stops the cube right at a corner that it almost shows, once the hand lets go and it lies still. */
    function settle(): void {
        if (isHeld) {
            settling = setTimeout(settle, SETTLE_MS);

            return;
        }

        const camera = cornerNear(draft.camera);

        if (camera) {
            change({ camera });
        }
    }

    onDestroy(() => clearTimeout(settling));

    /** Changes how the cube is drawn here, which is also how readers get a still picture. */
    function chooseMode(next: ViewMode): void {
        mode = next;

        if (draft.still) {
            change({ still: next });
        }
    }
</script>

<div
    class="cube"
    role="none"
    onpointerdowncapture={() => (isHeld = true)}
    onpointerupcapture={() => (isHeld = false)}
    onpointercancelcapture={() => (isHeld = false)}
>
    <CubeView
        bind:this={view}
        alg={mainAlg(draft)}
        {initial}
        {faded}
        fades={fadesOf(figure)}
        arrows={draft.arrows}
        {label}
        showMoves={false}
        bind:camera={() => draft.camera, turn}
        bind:mode={() => draft.still ?? mode ?? stickers.view, chooseMode}
        editor={{
            onpick: pick,
            reach: (slot, movesDone) => (tool === "arrow" ? [slot] : reachOf(draft, scope, slot, movesDone)),
            held: from,
            onspot: tool === "arrow" ? point : undefined,
            pointing: tool === "arrow" ? nextStyle(draft) : undefined,
        }}
    />
    <Tabs
        {label}
        options={CUBE_TABS.map((value) => ({ value, label: say(value) }))}
        value={panel.cube}
        onpick={(tab) => (panel.cube = tab)}
    />
</div>

<!-- All stay on the page, so a line that is still wrong is kept while another tab is open. -->
<div class="tab" hidden={panel.cube !== "setup"}>
    <div class="words">
        <CubeTitle
            title={draft.title}
            titles={cube.titles}
            onchange={(title) => change({ title })}
            ontranslate={(titles) => onchange({ titles })}
        />
        {#if twin}<p class="note" role="status">{say("sameCase", { name: twin })}</p>{/if}
        <Scramble id={cube.id} {draft} onchange={change} />
    </div>
    <Algorithm id={cube.id} {draft} onchange={change} />
    <section class="row">
        <span id="cube-size">{say("cubeSize")}</span>
        <Segments
            labelledby="cube-size"
            options={CUBE_SIZES.map((value) => ({ value, label: `${value}x${value}` }))}
            value={draft.size}
            onpick={(size) => change(resized(draft, size))}
        />
    </section>
</div>
<div class="tab" hidden={panel.cube !== "marks"}>
    <Marks
        {draft}
        bind:tool={() => tool, choose}
        bind:scope
        bind:openedArrow
        isPointing={from !== undefined}
        {problem}
        onchange={change}
    />
</div>
<div class="tab" hidden={panel.cube !== "display"}>
    {#if panel.cube === "display"}<Angle {draft} {initial} {faded} onchange={change} />{/if}
    <Playback {draft} mode={mode ?? stickers.view} onchange={change} />
</div>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    @include section;

    .tab:not([hidden]) {
        display: grid;
        gap: 20px;
    }

    .words {
        display: grid;
        gap: 8px;
    }

    .row {
        @include named-switch;
    }

    // Stays in sight above its settings, as large as the panel, and on a low window leaves them about half of it.
    .cube {
        position: sticky;
        top: -16px;
        z-index: 2;

        // Partly margin below, or the background would cover the frame of a focused field.
        margin: -12px 0 8px;
        padding: 12px 0 8px;
        background: var(--bg);

        // The panel is a low sheet at this width, with the lesson and its cube above it.
        @include below($panel) {
            position: static;
            background: none;
        }

        // The panel is wider than its cube, so the buttons stay on the one row kept for them.
        :global(.controls) {
            flex-wrap: nowrap;
        }

        // The row for the buttons keeps its height before the first move is typed.
        :global(.cube-view) {
            grid-template-rows: auto 52px;
            max-width: clamp(190px, 36dvh, 320px);
            margin: 0 auto 14px;

            @include touch {
                // Smaller stickers are hard to press with a finger.
                min-width: 300px;
                grid-template-rows: auto 56px;
            }
        }
    }
</style>
