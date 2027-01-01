<script lang="ts">
    import { isCalm } from "./calm.ts";
    import CubeView from "./CubeView.svelte";
    import { stickers } from "./cube/colors.svelte.ts";
    import { applyMoves, type CubeSize } from "./cube/model.ts";
    import { isMove, parseAlg } from "./cube/notation.ts";
    import { cubeTurning, cubeWith, facesOf, viewOf } from "./cube/spots.ts";
    import { t } from "./i18n.svelte.ts";
    import { route } from "./router.svelte.ts";
    import { barsEnd, isBehindBars } from "./scroll.ts";

    const ANCHOR = "anchor-name";
    /** Pause before the cube opens, so a pointer that passes by brings up none. */
    const PAUSE = 250;
    /** Time to get from the name to the cube before it closes. */
    const GRACE = 250;

    let panel = $state<HTMLDivElement>();
    let name = $state("");
    /** A move to play in place of a name to find. */
    let move = $state("");
    let size = $state<CubeSize>(3);
    /** Counts the openings, so a move that the reader stopped plays again. */
    let openings = $state(0);
    let trigger: HTMLElement | undefined;
    let bars = $state(0);
    let timer: ReturnType<typeof setTimeout> | undefined;
    /** Set by a press, after which the cube stays until the next one. */
    let isPinned = false;
    /** Whether the cube was to stay as a press began, which closes it before the click arrives. */
    let wasPinned = false;

    const faces = $derived(facesOf(name));

    const isOpen = (): boolean => Boolean(panel?.matches(":popover-open"));

    const spotAt = ({ target }: Event): HTMLElement | null =>
        target instanceof Element ? target.closest<HTMLElement>("[data-spot], [data-move]") : null;

    function open(next: HTMLElement): void {
        panel?.hidePopover();
        trigger?.style.removeProperty(ANCHOR);
        next.style.setProperty(ANCHOR, "--spot");
        trigger = next;
        name = next.dataset.spot ?? "";
        move = next.dataset.move ?? "";
        size = next.closest("[data-big-cubes]") || !isMove(move) ? 4 : 3;
        openings += 1;
        bars = barsEnd();
        // Knowing its button, the browser leads the Tab key from there into the cube.
        panel?.showPopover({ source: next });
    }

    function onHover(event: PointerEvent): void {
        if (event.pointerType !== "mouse" || event.buttons || isPinned) {
            return;
        }

        const next = spotAt(event);

        // Each letter is an element of its own, and going to the next one is no new visit.
        if (next?.contains(event.relatedTarget as Node | null)) {
            return;
        }

        const isHere = panel?.contains(event.target as Node) || (next === trigger && isOpen());

        clearTimeout(timer);

        if (next && !isHere) {
            timer = setTimeout(() => {
                const other = document.querySelector('[popover="auto"]:popover-open');

                // Opening this one would close a menu that somebody is using.
                if (next.isConnected && (!other || other === panel)) {
                    open(next);
                }
            }, PAUSE);
        } else if (!isHere && isOpen()) {
            timer = setTimeout(() => panel?.hidePopover(), GRACE);
        }
    }

    function onPress({ target }: PointerEvent): void {
        clearTimeout(timer);
        wasPinned = isPinned;

        // Whoever turns the cube may leave it with the pointer.
        if (isOpen() && panel?.contains(target as Node)) {
            isPinned = true;
        }
    }

    function onClick(event: MouseEvent): void {
        const next = spotAt(event);

        clearTimeout(timer);

        if (next && next === trigger && (wasPinned || isPinned)) {
            panel?.hidePopover();
        } else if (next) {
            open(next);
            isPinned = true;
        }

        wasPinned = false;
    }

    /** Opens a move of a text like a button and goes along its row, which has a single stop for the Tab key. */
    function onKey(event: KeyboardEvent): void {
        const { key, target } = event;

        if (!(target instanceof HTMLElement) || !target.matches(".move[data-move]")) {
            return;
        }

        const step = { ArrowLeft: -1, ArrowRight: 1 }[key];

        if (step) {
            const moves = [...document.querySelectorAll<HTMLElement>(".move[data-move]")];

            moves[moves.indexOf(target) + step]?.focus();
        } else if (key === "Enter" || key === " ") {
            event.preventDefault();
            target.click();
        }
    }

    /** Makes way for what has the focus now, which the cube could cover. */
    function onFocus({ target }: FocusEvent): void {
        if (isOpen() && target !== trigger && !panel?.contains(target as Node)) {
            panel?.hidePopover();
        }
    }

    function onScroll(): void {
        if (isOpen() && (isBehindBars(trigger) || isBehindBars(panel))) {
            panel?.hidePopover();
        }
    }

    // One listener for the page, since a lesson can name a hundred places.
    $effect(() => {
        const listeners = new AbortController();
        const { signal } = listeners;

        addEventListener("pointerdown", onPress, { signal, capture: true });
        addEventListener("click", onClick, { signal });
        addEventListener("keydown", onKey, { signal });
        addEventListener("pointerover", onHover, { signal });
        addEventListener("focusin", onFocus, { signal });
        // A page inside a window scrolls by itself, which only a capturing listener hears.
        addEventListener("scroll", onScroll, { signal, capture: true, passive: true });

        return () => {
            clearTimeout(timer);
            listeners.abort();
        };
    });

    $effect(() => {
        void route.path;
        clearTimeout(timer);
        panel?.hidePopover();
        trigger = undefined;
    });
</script>

<div
    class="spot"
    popover="auto"
    role="dialog"
    aria-label={name || move}
    style:--bars={`${bars}px`}
    bind:this={panel}
    onbeforetoggle={({ newState }) => (isPinned &&= newState === "open")}
>
    {#if name}
        {#key name}
            <CubeView
                initial={cubeWith(name)}
                view={viewOf(name)}
                label={name}
                mode="see-through"
                showMoves={false}
                isLettered
            />
        {/key}
        <ul>
            {#each faces as face}
                <li><i style:background={stickers.colors[face]}></i>{t(`face${face}`)}</li>
            {/each}
        </ul>
    {:else if move}
        {#key openings}
            <!-- All but L show from one side, or the front would change along a row of keys. -->
            <!-- Without movement the turned layer has to tell. -->
            <CubeView
                alg={isCalm() ? "" : move}
                initial={isCalm() ? applyMoves(cubeTurning(move, size), parseAlg(move, size)) : cubeTurning(move, size)}
                view={viewOf(/^l/i.test(move) ? "L" : "R")}
                label={move}
                mode="cube"
                showMoves={false}
                isLettered
                autoplay
                loops
            />
        {/key}
    {/if}
</div>

<style lang="scss">
    @use "mixins" as *;

    .spot {
        @include beside-button;
        @include above-words(top span-right);
        position-anchor: --spot;
        // Light enough in both themes for the lines of a see-through cube.
        --stage: color-mix(in srgb, var(--muted) var(--haze), var(--surface));
        width: 200px;
        padding: 12px;

        // The cube has no moves, and at this size its buttons would lie over the place.
        :global(:is(.controls, .views)) {
            display: none;
        }
    }

    ul {
        display: grid;
        gap: 4px;
        margin: 8px 0 0;
        padding: 0;
        font-size: var(--size-small);
        list-style: none;
    }

    li {
        display: flex;
        gap: 8px;
        align-items: center;
    }

    i {
        width: 12px;
        height: 12px;
        border: 1px solid var(--line-strong);
        border-radius: 3px;

        // The colour is what it says, also in a contrast theme.
        forced-color-adjust: none;
    }
</style>
