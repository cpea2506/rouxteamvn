<script module lang="ts">
    import type { Arrow, ArrowEnd, ArrowStyle, Spot, ViewMode } from "./content/types.ts";
    import { DEFAULT_VIEW, MAX_PITCH, type View } from "./cube/view.ts";
    import { CubePlayer, type Fade } from "./cube/player.ts";
    import CubeControls, { blankControls } from "./CubeControls.svelte";

    export { blankCube };

    const KEY_ROTATE_STEP = 10;
    /** Share of the canvas a cube with several views keeps, which leaves the corner to the back view. */
    const FRONT_SHARE = 0.86;
    /** As long as the back view takes to fade. */
    const GLIDE_MS = 180;

    const VIEW_OPTIONS = [
        { mode: "back", icon: "back-view", label: "viewBack", hint: "viewBackHint" },
        {
            mode: "see-through",
            icon: "see-through",
            label: "viewSeeThrough",
            hint: "viewSeeThroughHint",
        },
    ] as const;

    const ROTATE_KEYS: Record<string, [yaw: number, pitch: number]> = {
        ArrowLeft: [-KEY_ROTATE_STEP, 0],
        ArrowRight: [KEY_ROTATE_STEP, 0],
        ArrowUp: [0, -KEY_ROTATE_STEP],
        ArrowDown: [0, KEY_ROTATE_STEP],
    };
</script>

<script lang="ts">
    import { onMount, untrack } from "svelte";
    import { cubicOut } from "svelte/easing";
    import { Tween } from "svelte/motion";
    import Icon from "./Icon.svelte";
    import { isCalm } from "./calm.ts";
    import { t } from "./i18n.svelte.ts";
    import type { Facelets } from "./cube/model.ts";
    import { Grab } from "./cube/grab.ts";
    import { drawBack, drawFront, release, type Scene } from "./cube/canvas.ts";
    import { stickerAt } from "./cube/hit.ts";
    import { Playback } from "./cube/playback.ts";
    import { Spin } from "./cube/spin.ts";
    import { sizeOf } from "./cube/model.ts";
    import { spotAt } from "./cube/arrows.ts";
    import { stickers } from "./cube/colors.svelte.ts";
    import { pace } from "./pace.svelte.ts";
    import { playTurn, wakeSound } from "./sound.svelte.ts";

    interface Props {
        alg?: string;
        /** Where the cube starts, otherwise the position that `alg` solves. */
        initial?: Facelets;
        /** Sticker positions at the start to fade, so the others stand out. */
        faded?: readonly number[];
        /** What fades instead once some moves are done. */
        fades?: readonly Fade[];
        /** Arrows between stickers, which show until the first move is made. */
        arrows?: readonly Arrow[];
        view?: View;
        label: string;
        autoplay?: boolean;
        /** Starts over at the end, until the reader takes over. */
        loops?: boolean;
        size?: "card" | "hero";
        /** Show the sequence of moves under the cube. */
        showMoves?: boolean;
        /** Named runs of moves, shown as a progress strip that also seeks. */
        stages?: readonly { label: string; moves: number }[];
        /** Lets the reader pick stickers. The moves and the angle then survive a change of colours. */
        editor?: {
            onpick: (slot: number, movesDone: number) => void;
            /** Returns every sticker that a click on this one is about. */
            reach: (slot: number, movesDone: number) => number[];
            /** Takes a click beside the cube, where that means something. */
            onspot?: (spot: Spot) => void;
            /** Marked until the next click, such as the sticker an arrow starts from. */
            held?: ArrowEnd;
            /** Draws an arrow of this kind from the held place to the pointer. */
            pointing?: ArrowStyle;
        };
        /** The angle being edited, which dragging changes too. */
        camera?: View;
        /** The view chosen on this cube, otherwise the one that the person starts with. */
        mode?: ViewMode;
        /** Shows a picture of the start, with nothing to press or to turn. */
        still?: boolean;
        /** Always names the sides, which other cubes do only while somebody uses them. */
        isLettered?: boolean;
    }

    let {
        alg = "",
        initial,
        faded,
        fades,
        arrows = [],
        view = DEFAULT_VIEW,
        label,
        autoplay = false,
        loops = false,
        size = "card",
        showMoves = true,
        stages = [],
        editor,
        camera = $bindable(),
        mode = $bindable(),
        still = false,
        isLettered = false,
    }: Props = $props();

    let canvas = $state<HTMLCanvasElement>();
    let backCanvas = $state<HTMLCanvasElement>();
    let root = $state<HTMLDivElement>();
    let player = $state.raw(untrack(createPlayer));
    let current = $state<View>({ ...DEFAULT_VIEW });
    // Bumped each frame so the token list and play button follow the player.
    let revision = $state(0);
    let isVisible = false;
    let hovered: { isBack: boolean; slots: number[] } | null = null;
    /** Where the pointer is while an arrow is being drawn. */
    let aim: ArrowEnd | undefined;
    let playedAlg = "";
    /** The last step, for those who hear the page. */
    let told = $state("");

    const hasViews = $derived(size === "card");
    const activeMode = $derived<ViewMode>(hasViews ? (mode ?? stickers.view) : "cube");
    /** The same in every view, so the cube never changes its size. */
    const share = $derived(hasViews ? FRONT_SHARE : 1);
    const hasMoves = $derived(player.length > 0);
    const cubeSize = $derived(sizeOf(player.states[0] ?? []));

    const progress = $derived.by(() => {
        void revision;

        return player.progress;
    });

    const isPlaying = $derived.by(() => {
        void revision;

        return player.isPlaying;
    });

    const movesDone = $derived(Math.round(progress));
    /** The move in progress or the last one applied, and nothing before the first move. */
    const activeMove = $derived(progress < 1e-6 ? -1 : Math.ceil(progress - 1e-6) - 1);

    /** Returns the index of the move being played, or -1, so text outside the cube can follow along. */
    export const moveAt = (): number => activeMove;

    const middle = () => (activeMode === "back" ? 0 : 1);

    /** From 0 in the corner opposite the back view to 1 in the middle, where the cube glides without it. */
    const centring = new Tween(untrack(middle), { easing: cubicOut });

    let isPointed = $state(false);
    let isFocused = $state(false);
    let isTouched = false;

    /** How clearly the letters of the sides show, since a page full of them is hard to read. */
    const lettering = new Tween(
        untrack(() => Number(isLettered)),
        { easing: cubicOut },
    );

    const spin = new Spin(rotateBy);
    const grab = new Grab(spin, rotateBy);

    const playback = new Playback({
        player: () => player,
        pace: () => pace.value,
        draw: redraw,
        sound: playTurn,
    });

    export function seek(movesDone: number): void {
        playback.stopLooping();
        player.seek(movesDone);
        redraw();
    }

    function createPlayer(): CubePlayer {
        try {
            return new CubePlayer({ alg, initial, faded, fades });
        } catch {
            return new CubePlayer({ alg: "", initial, faded });
        }
    }

    const homeView = (): View => ({ ...DEFAULT_VIEW, ...view });

    function goHome(): void {
        spin.stop();
        current = homeView();
        draw();
    }

    /** An angle in whole degrees, because it is saved and no hand aims at a fraction. */
    const rounded = (from: View): View => ({
        ...from,
        yaw: ((Math.round(from.yaw) % 360) + 360) % 360,
        pitch: Math.round(from.pitch),
    });

    const isSameView = (a: View, b: View) => a.yaw === b.yaw && a.pitch === b.pitch;

    function draw(): void {
        if (!canvas || !isVisible) {
            return;
        }

        const scene: Scene = {
            frame: player.frame(stickers.style.isWorn),
            view: current,
            size: cubeSize,
            colors: stickers.colors,
            style: stickers.style,
            arrows,
            // Arrows tell about the start, so they leave with the first move.
            arrowAlpha: Math.max(0, 1 - player.progress),
            outlined: outlinedOn(false),
        };

        const { held, pointing } = editor ?? {};
        const isAiming = pointing && held !== undefined && aim !== undefined && aim !== held;

        drawFront(canvas, scene, {
            width: frontSize(),
            inset: inset(),
            isSeeThrough: activeMode === "see-through",
            held,
            next: isAiming ? [{ ...pointing, from: held, to: aim! }] : [],
            lettered: lettering.current,
        });

        if (backCanvas && activeMode === "back") {
            drawBack(backCanvas, { ...scene, view: oppositeView(), outlined: outlinedOn(true) });
        }
    }

    const outlinedOn = (isBack: boolean): number[] => [
        ...(hovered?.isBack === isBack ? hovered.slots : []),
        ...(typeof editor?.held === "number" ? [editor.held] : []),
    ];

    const frontSize = () => (canvas?.clientWidth ?? 0) * share;
    /** Space above and to the left of the cube. */
    const inset = () => (((canvas?.clientWidth ?? 0) - frontSize()) / 2) * centring.current;

    const oppositeView = (): View => ({
        ...current,
        yaw: current.yaw + 180,
        pitch: -current.pitch,
    });

    function redraw(): void {
        revision += 1;
        draw();
    }

    // Unlike `reset`, this must not trigger autoplay again. An edited angle is itself the one a
    // reader starts from, so there is no older one to go back to.
    function restart(): void {
        if (editor) {
            spin.stop();

            return seek(0);
        }

        player = createPlayer();
        spin.stop();
        current = homeView();
        redraw();
    }

    function reset(): void {
        restart();
        playback.renew();
        maybeAutoplay();
    }

    /** Shows edited colours without rewinding, unless the moves themselves changed. */
    function recolour(): void {
        const { progress } = player;

        player = createPlayer();

        if (alg === playedAlg) {
            player.seek(progress);
        }

        playedAlg = alg;
        redraw();
    }

    function maybeAutoplay(): void {
        if (autoplay && isVisible && !isCalm()) {
            playback.start(loops);
        }
    }

    /** Draws the cube out of sight as well, since a printed page holds every one. */
    export function print(): void {
        isVisible = true;
        draw();
    }

    onMount(() => {
        const observer = new IntersectionObserver(
            ([entry]) => {
                isVisible = Boolean(entry?.isIntersecting);

                if (isVisible) {
                    draw();
                    maybeAutoplay();
                    playback.replay();
                } else {
                    const wasPlaying = player.isPlaying;

                    playback.rest();

                    if (wasPlaying) {
                        redraw();
                    }

                    release(canvas, backCanvas);
                }
            },
            { rootMargin: "120px" },
        );

        // Drawing resizes the canvas, so it waits a frame to avoid the observer loop warning.
        let resizeFrame = 0;

        const resizer = new ResizeObserver(() => {
            cancelAnimationFrame(resizeFrame);
            resizeFrame = requestAnimationFrame(draw);
        });

        addEventListener("beforeprint", print);

        if (root) {
            observer.observe(root);
        }

        if (canvas) {
            resizer.observe(canvas);
        }

        return () => {
            removeEventListener("beforeprint", print);
            observer.disconnect();
            resizer.disconnect();
            spin.stop();
            playback.stop();
            cancelAnimationFrame(resizeFrame);
        };
    });

    const isEdited = $derived(editor !== undefined);
    /** What the cube shows, as text, since an editor makes these anew while only the angle changes. */
    const shown = $derived(JSON.stringify([alg, initial, faded, fades, view]));

    $effect(() => {
        void shown;
        untrack(isEdited ? recolour : reset);
    });

    $effect(() => {
        const next = camera;

        if (!next) {
            return;
        }

        untrack(() => {
            // The cube turns on in fractions of the degrees it reports, unless the angle came from elsewhere.
            if (!isSameView(next, rounded(current))) {
                spin.stop();
                current = { ...next };
            }

            draw();
        });
    });

    $effect(() => {
        if (centring.target !== middle()) {
            void centring.set(middle(), { duration: isCalm() ? 0 : GLIDE_MS });
        }
    });

    $effect(() => {
        const next = Number(isLettered || isPointed || isFocused);

        // A page can hold hundreds of cubes, and none has to start by fading to where it is.
        if (lettering.target !== next) {
            void lettering.set(next, { duration: isCalm() ? 0 : GLIDE_MS });
        }
    });

    $effect(() => {
        void [activeMode, arrows, editor?.held, centring.current, lettering.current, stickers.colors, stickers.style];
        untrack(draw);
    });

    function onEnter({ pointerType }: PointerEvent): void {
        isPointed = true;
        isTouched = pointerType === "touch";
    }

    /** Goes on with the letters after a tap, while a mouse that has left takes them along. */
    const onFocus = ({ target }: FocusEvent): void =>
        void (isFocused = isTouched || (target as Element).matches(":focus-visible"));

    function takeOver(): void {
        playback.takeOver();
        void wakeSound();
        // Tells the page around it, such as the first steps in Studio.
        root?.dispatchEvent(new CustomEvent("cube-play", { bubbles: true }));
    }

    function toggle(): void {
        takeOver();
        player.toggle();
        playback.run();
        redraw();
    }

    function step(direction: 1 | -1): void {
        const before = player.progress;

        takeOver();
        player.step(direction, isCalm());
        playback.hear(before);
        playback.run();
        redraw();

        const done = Math.round(before) + direction;

        told = done > 0 && done <= player.length ? `${player.moves[done - 1]?.label}, ${done}/${player.length}` : told;
    }

    function chooseView(next: ViewMode): void {
        mode = activeMode === next ? "cube" : next;
    }

    function onPointerDown(event: PointerEvent): void {
        if (!canvas || event.button) {
            return;
        }

        // Whoever takes hold of the cube wants to look at it, so it stops where it is.
        if (playback.isLooping) {
            playback.stopLooping();
            player.pause();
            playback.run();
        }

        grab.start(event, Boolean(editor));
        canvas.setPointerCapture(event.pointerId);
    }

    /** Returns where the pointer is on the picture of the cube. */
    function pointUnder(event: PointerEvent, target: HTMLCanvasElement, isBack: boolean): [x: number, y: number] {
        const box = target.getBoundingClientRect();
        const start = isBack ? 0 : inset();

        return [
            event.clientX - box.left - target.clientLeft - start,
            event.clientY - box.top - target.clientTop - start,
        ];
    }

    function slotUnder(event: PointerEvent, isBack: boolean): number | undefined {
        const target = isBack ? backCanvas : canvas;

        if (!target || player.isAnimating) {
            return undefined;
        }

        return stickerAt(
            isBack ? oppositeView() : current,
            isBack ? target.clientWidth : frontSize(),
            player.frame(stickers.style.isWorn),
            stickers.style,
            ...pointUnder(event, target, isBack),
        );
    }

    const spotUnder = (event: PointerEvent): Spot | undefined =>
        canvas && editor?.onspot ? spotAt(...pointUnder(event, canvas, false), frontSize()) : undefined;

    function pick(slot: number | undefined, spot?: Spot): void {
        if (player.isAnimating) {
            return;
        }

        if (slot !== undefined) {
            editor?.onpick(slot, movesDone);
        } else if (spot) {
            editor?.onspot?.(spot);
        }
    }

    function hover(event: PointerEvent, isBack = false): void {
        if (!editor || event.pointerType === "touch") {
            return;
        }

        const slot = slotUnder(event, isBack);

        hovered = slot === undefined ? null : { isBack, slots: editor.reach(slot, movesDone) };
        aim = slot ?? (isBack ? undefined : spotUnder(event));
        (event.currentTarget as HTMLElement).style.cursor = hovered ? "pointer" : editor.onspot ? "crosshair" : "";
        draw();
    }

    function leave(): void {
        if (!hovered && aim === undefined) {
            return;
        }

        hovered = null;
        aim = undefined;
        draw();
    }

    function rotateBy(yaw: number, pitch: number): boolean {
        current.yaw += yaw;
        current.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, current.pitch + pitch));

        if (camera) {
            camera = rounded(current);
        }

        draw();

        return Math.abs(current.pitch) < MAX_PITCH;
    }

    function onPointerMove(event: PointerEvent): void {
        if (!grab.isHeld) {
            return hover(event);
        }

        hovered = null;
        grab.move(event);
    }

    function endDrag(event: PointerEvent): void {
        if (grab.end(event, !isCalm())) {
            pick(slotUnder(event, false), spotUnder(event));
        }
    }

    function onKeydown(event: KeyboardEvent): void {
        const rotation = event.shiftKey ? ROTATE_KEYS[event.key] : undefined;

        if (event.key === " ") {
            event.preventDefault();

            if (hasMoves) {
                toggle();
            }
        } else if (rotation) {
            event.preventDefault();
            rotateBy(...rotation);
        } else if (event.key === "ArrowRight" && hasMoves) {
            step(1);
        } else if (event.key === "ArrowLeft" && hasMoves) {
            step(-1);
        } else if (event.key === "Home") {
            event.preventDefault();

            if (editor) {
                restart();
            } else {
                goHome();
            }
        }
    }
</script>

<!-- Holds the place of a cube that is not built yet, at exactly its size, so nothing moves once it is. -->
{#snippet blankCube(label: string, size: "card" | "hero", isStill: boolean, hasMoves: boolean)}
    <div class={["cube-view", size, { still: isStill }]} role="img" aria-label={label}>
        <div class="stage"><canvas></canvas></div>
        {#if !isStill}{@render blankControls(hasMoves)}{/if}
    </div>
{/snippet}

<div
    class={["cube-view", size, { still }]}
    bind:this={root}
    role="group"
    aria-label={label}
    onpointerenter={onEnter}
    onpointerleave={() => (isPointed = false)}
    onfocusin={onFocus}
    onfocusout={() => (isFocused = false)}
>
    <div class="stage">
        {#if still}
            <!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
            <canvas bind:this={canvas} role="img" aria-label={label}></canvas>
        {:else}
            <!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
            <canvas
                bind:this={canvas}
                tabindex="0"
                role="application"
                aria-label={`${label}. ${hasMoves ? `${t("cubePlayHelp")} ` : ""}${t("cubeHelp")}`}
                onpointerdown={onPointerDown}
                onpointermove={onPointerMove}
                onpointerup={endDrag}
                onpointercancel={endDrag}
                onpointerleave={leave}
                ondblclick={editor ? undefined : goHome}
                onkeydown={onKeydown}
            ></canvas>
        {/if}
        {#if hasViews && (!still || activeMode === "back")}
            <canvas
                class={["back", { editable: editor, gone: activeMode !== "back" }]}
                bind:this={backCanvas}
                aria-hidden="true"
                onpointermove={(event) => hover(event, true)}
                onpointerleave={leave}
                onpointerup={(event) => pick(slotUnder(event, true))}
            ></canvas>
        {/if}
        {#if hasViews && !still}
            <div class="views" role="group" aria-label={t("views")}>
                {#each VIEW_OPTIONS as option}
                    <button
                        type="button"
                        class={{ on: activeMode === option.mode }}
                        aria-pressed={activeMode === option.mode}
                        aria-label={t(option.label)}
                        data-tip={`${t(option.label)}: ${t(option.hint)}`}
                        onclick={() => chooseView(option.mode)}
                    >
                        <Icon name={option.icon} size={16} />
                    </button>
                {/each}
            </div>
        {/if}
    </div>

    {#if !still}
        <CubeControls
            moves={showMoves ? player.moves : []}
            length={player.length}
            {progress}
            {activeMove}
            {isPlaying}
            {stages}
            ontoggle={toggle}
            onstep={step}
            onrestart={restart}
            onseek={seek}
        />
    {/if}
    <span class="told" role="status">{told}</span>
</div>

<style lang="scss">
    @use "mixins" as *;

    .told {
        @include unseen;
    }

    .cube-view {
        position: relative;
        display: grid;
        justify-items: center;
        gap: 10px;
        width: 100%;
    }

    .stage {
        position: relative;
        width: 100%;
    }

    .back {
        position: absolute;
        right: 10px;
        bottom: 10px;
        width: 30%;
        aspect-ratio: 1;
        border: 1px solid var(--line);
        border-radius: var(--radius);
        background: var(--surface);
        pointer-events: none;
        transition:
            opacity var(--quick) var(--ease),
            visibility var(--quick);

        &.editable {
            cursor: default;
            pointer-events: auto;
        }

        &.gone {
            opacity: 0;
            visibility: hidden;
            pointer-events: none;
        }
    }

    // An inline canvas leaves a baseline gap that pushes the corner inset against the card's edge.
    canvas {
        display: block;
        width: 100%;
        aspect-ratio: 1;
        border-radius: var(--radius-lg);
        background: var(--stage);
        outline-offset: 2px;
        cursor: grab;
        touch-action: pan-y;
    }

    .views {
        position: absolute;
        top: 10px;
        right: 10px;
        display: grid;
        gap: 4px;

        // The larger buttons would touch the corner of a cube in the middle.
        @include touch {
            top: 6px;
            right: 6px;
        }

        button {
            display: grid;
            place-items: center;
            width: 30px;
            height: 30px;
            border: 1px solid var(--line);
            border-radius: var(--radius-small);
            background: color-mix(in srgb, var(--surface) 82%, transparent);
            color: var(--muted);
            cursor: pointer;

            @include pressable;

            // Quiet, so that only the button to play stands out.
            &.on {
                border-color: var(--ink);
                background: var(--surface);
                color: var(--ink);

                @include forced-choice;
            }

            @include hover-capable {
                &:not(.on):hover {
                    background: var(--wash);
                    color: var(--ink);
                }
            }

            @include finger-square;
        }
    }

    canvas:active {
        cursor: grabbing;
    }

    .still canvas {
        cursor: default;
        touch-action: auto;
    }

    .hero canvas {
        background: transparent;
    }

    .hero {
        max-width: 520px;
    }
</style>
