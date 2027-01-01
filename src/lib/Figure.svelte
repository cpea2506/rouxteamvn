<script lang="ts">
    import { flushSync, tick, untrack } from "svelte";
    import CubeView, { blankCube } from "./CubeView.svelte";
    import Icon from "./Icon.svelte";
    import Runs from "./Runs.svelte";
    import { isCalm } from "./calm.ts";
    import { chooseAlg, chosenAlg } from "./chosen-algs.ts";
    import { playedAlg } from "./content/algtext.ts";
    import type { FigureAlg, FigureData } from "./content/types.ts";
    import { favourites, learned } from "./reader-marks.svelte.ts";
    import { fadesOf, lookOf } from "./cube/snapshot.ts";
    import { sizeOf } from "./cube/model.ts";
    import { isMove, isRotation, parseAlg, straight } from "./cube/notation.ts";
    import { Copying } from "./copying.svelte.ts";
    import { inOwnColors } from "./own-colors.svelte.ts";
    import { plainText } from "./content/runs.ts";
    import { t } from "./i18n.svelte.ts";
    import { curveOf, glideTime } from "./motion.ts";
    import { whenNear } from "./near.ts";
    import { route } from "./router.svelte.ts";
    import { walk } from "./walk.ts";
    import { slidable } from "./slide.ts";

    interface Props {
        figure: FigureData;
        /** Address of this cube alone, for sharing it. */
        address?: string;
        /** Whether it is one row of a list, which opens to all of it. */
        isRow?: boolean;
    }

    interface Token {
        text: string;
        /** Position among the moves of the algorithm, or -1 for remarks such as "→ 3/1F". */
        move: number;
    }

    interface Line {
        tokens: Token[];
        /** Place of the first written move in what the cube plays, or -1 when they do not match. */
        offset: number;
    }

    const FILLS = { favourite: "currentColor", learned: "var(--ok)" } as const;

    let { figure, address, isRow = false }: Props = $props();

    let root = $state<HTMLElement>();
    let isOpen = $state(false);
    let resizing: Animation | undefined;

    // A link to this cube is about all of it.
    $effect(() => {
        if (route.anchor === figure.id) {
            isOpen = true;
        }
    });

    /** Glides from the height it has at this moment, so another press on the way turns it around. */
    async function toggleRow(): Promise<void> {
        const from = root?.getBoundingClientRect().height;

        isOpen = !isOpen;
        await tick();
        resizing?.cancel();

        if (root && !isCalm()) {
            resizing = root.animate(
                { height: [`${from}px`, `${root.getBoundingClientRect().height}px`] },
                { duration: glideTime(), easing: curveOf("--ease") },
            );
        }
    }

    /** The algorithm on show, which is the one chosen the last time. */
    let selected = $state(
        untrack(() =>
            Math.max(
                figure.algs.findIndex(({ text }) => text === chosenAlg(figure.id)),
                0,
            ),
        ),
    );

    const copying = new Copying();
    let cube = $state<CubeView>();
    /** Stays once it is so, or a cube would forget how it was turned. */
    let isNear = $state(false);
    const activeIndex = $derived(cube?.moveAt() ?? -1);

    const caption = $derived(inOwnColors(plainText(figure.title)));
    const current = $derived(figure.algs[selected] ?? figure.algs[0]);
    const look = $derived(lookOf(figure));
    const size = $derived(sizeOf(look.initial));
    const hasAlgs = $derived(figure.algs.length > 0);
    const hasCaption = $derived(!figure.frame && (hasAlgs || figure.title.length > 0 || Boolean(figure.scramble)));

    const marks = $derived([
        {
            kind: "favourite",
            isOn: favourites.has(figure.id),
            label: favourites.has(figure.id) ? t("unmarkFavourite") : t("markFavourite"),
            toggle: () => favourites.toggle(figure.id),
        },
        {
            kind: "learned",
            isOn: learned.has(figure.id),
            label: learned.has(figure.id) ? t("unmarkLearned") : t("markLearned"),
            toggle: () => learned.toggle(figure.id),
        },
    ] as const);

    // The moves tell cubes of the same name apart.
    const label = $derived([caption, current?.text].filter(Boolean).join(", ") || t("cube"));

    /** How many other ways to solve the case a closed row leaves out. */
    const others = $derived(figure.steps ? 0 : Math.max(figure.algs.length - 1, 0));

    const isStepped = $derived(Boolean(figure.steps) && figure.algs.length > 1);

    /** Steps to name under a cube without a card, which lists their moves. */
    const stages = $derived(
        figure.frame && isStepped
            ? figure.algs.map(({ name, alg }, i) => ({
                  label: name ?? t("algChoice", { n: i + 1 }),
                  moves: lengthOf(alg),
              }))
            : [],
    );

    const played = $derived(isStepped ? playedAlg(figure.algs, true) : (current?.alg ?? ""));

    function lengthOf(alg: string): number {
        try {
            return parseAlg(alg, size).length;
        } catch {
            return -1;
        }
    }

    function lineOf({ text, alg }: Pick<FigureAlg, "text" | "alg">, before = 0): Line {
        let move = 0;

        const tokens = straight(text)
            .replace(/(\.{3}|…)/g, " $1")
            .split(/\s+/)
            .filter(Boolean)
            .map((token) => ({ text: token, move: alg && isMove(token, size) ? move++ : -1 }));

        // The cube may start with a setup turn that the written algorithm leaves out, so the
        // written moves are matched against the end of the played sequence.
        const skipped = lengthOf(alg) - move;

        // A still picture has no moves to jump to.
        return { tokens, offset: move && skipped >= 0 && !figure.still ? before + skipped : -1 };
    }

    const lines = $derived(
        isStepped
            ? figure.algs.map((alg, i) => lineOf(alg, lengthOf(playedAlg(figure.algs.slice(0, i), true))))
            : current
              ? [lineOf(current)]
              : [],
    );

    /** The move that the Tab key stops at, which is the one being played or the first. */
    const reachable = (tokens: Token[], offset: number): number =>
        tokens.some(({ move }) => move >= 0 && move + offset === activeIndex) ? activeIndex - offset : 0;

    const isLinked = $derived(lines.length > 0 && lines.every(({ offset }) => offset >= 0));

    const cubeSize = $derived(figure.frame === "none" ? "hero" : "card");
    const showMoves = $derived(!isLinked && !figure.frame);
    const hasMoves = $derived(lengthOf(played) > 0);
    /** Whether text stands below the cube, whose height only the text itself tells. */
    const hasText = $derived(!figure.still && hasMoves && (showMoves || stages.length > 0));
    const isBuilt = $derived(isNear || hasText);

    function build(isPrinted: boolean): void {
        isNear = true;

        // The paper does not wait, and a cube made during the event no longer hears of it.
        if (isPrinted) {
            flushSync();
            cube?.print();
        }
    }

    function choose(at: number): void {
        selected = at;
        chooseAlg(figure.id, figure.algs[at]?.text ?? "");
    }

    /** Arrow keys move between variants, like the options of a radio group. */
    function onChoiceKeydown(event: KeyboardEvent): void {
        const step =
            event.key === "ArrowRight" || event.key === "ArrowDown"
                ? 1
                : event.key === "ArrowLeft" || event.key === "ArrowUp"
                  ? -1
                  : 0;

        if (!step) {
            return;
        }

        event.preventDefault();
        choose((selected + step + figure.algs.length) % figure.algs.length);
        const group = event.currentTarget as HTMLElement;

        (group.children[selected] as HTMLElement | undefined)?.focus();
    }

    async function copy(): Promise<void> {
        if (!current) {
            return;
        }

        const text = isStepped ? figure.algs.map((alg) => alg.text).join("\n") : current.text;

        if (await copying.copy(straight(text))) {
            navigator.vibrate?.(10);
        }
    }
</script>

{#snippet moves({ tokens, offset }: Line, isRecommended = false)}
    <div
        class={["alg mono", { recommended: isRecommended }]}
        role="toolbar"
        aria-label={t("moves")}
        tabindex="-1"
        onkeydown={walk}
        {@attach slidable({ isLive: true })}
    >
        {#each tokens as token}
            {const isWhole = $derived(token.move >= 0 && isRotation(token.text))}
            {#if offset >= 0 && token.move >= 0}
                <button
                    type="button"
                    class={["move", { active: activeIndex === token.move + offset, whole: isWhole }]}
                    aria-current={activeIndex === token.move + offset}
                    tabindex={token.move === reachable(tokens, offset) ? 0 : -1}
                    data-tip={isWhole ? t("wholeCube") : undefined}
                    onclick={() => cube?.seek(token.move + offset + 1)}
                >
                    {token.text}
                </button>
            {:else}
                <span
                    class={["move", { extra: token.move < 0 && tokens.some(({ move }) => move >= 0), whole: isWhole }]}
                >
                    {token.text}
                </span>
            {/if}{" "}
        {/each}
    </div>
{/snippet}

<figure
    id={figure.id}
    class={["figure", figure.mark, { bare: figure.frame, row: isRow, closed: isRow && !isOpen }]}
    bind:this={root}
>
    {#if isRow}
        <button
            type="button"
            class="opener"
            aria-expanded={isOpen}
            aria-label={others ? `${label}, ${t("moreAlgs", { n: others })}` : label}
            data-tip={isOpen ? t("fold") : undefined}
            onclick={toggleRow}
        >
            <Icon name="chevron" size={18} />
        </button>
    {/if}
    {#if hasCaption}
        <figcaption>
            {#if figure.title.length}
                <p class="title">
                    {#if address && !figure.title.some((run) => run.href)}
                        <a href={address} data-tip={t("cubeAddress")}><Runs runs={figure.title} isStill /></a>
                    {:else}
                        <Runs runs={figure.title} isStill />
                    {/if}
                    {#if isRow && others}<span class="others" aria-hidden="true">+{others}</span>{/if}
                </p>
            {/if}

            <div class="bar">
                {#if figure.algs.length > 1 && !isStepped}
                    <div
                        class="choices"
                        role="radiogroup"
                        aria-label={t("algChoice", { n: "" })}
                        tabindex="-1"
                        onkeydown={onChoiceKeydown}
                        {@attach slidable()}
                    >
                        {#each figure.algs as alg, i}
                            <button
                                type="button"
                                role="radio"
                                aria-checked={i === selected}
                                tabindex={i === selected ? 0 : -1}
                                class={{ active: i === selected, recommended: alg.recommended }}
                                data-tip={alg.recommended ? t("recommendedAlg") : t("algChoice", { n: i + 1 })}
                                onclick={() => choose(i)}
                            >
                                {i + 1}{#if alg.recommended}<Icon name="recommend" size={13} />{/if}
                            </button>
                        {/each}
                    </div>
                {/if}

                <div class="tools">
                    {#if current}
                        <button
                            type="button"
                            class="icon-button"
                            onclick={copy}
                            aria-label={copying.isDone ? t("copied") : t("copyAlg")}
                            data-tip
                        >
                            <Icon name={copying.isDone ? "check" : "copy"} />
                        </button>
                    {/if}
                    {#if hasAlgs}
                        {#each marks as { kind, isOn, label: action, toggle } (kind)}
                            <button
                                type="button"
                                class={["icon-button", isOn ? kind : "open"]}
                                aria-pressed={isOn}
                                onclick={toggle}
                                aria-label={action}
                                data-tip
                            >
                                <Icon name={kind} fill={isOn ? FILLS[kind] : undefined} />
                            </button>
                        {/each}
                    {/if}
                </div>
            </div>

            <div class="written">
                <!-- Variants share one grid cell so the card keeps the height of the longest. -->
                {#if isStepped}
                    <ol class="steps">
                        {#each lines as line, i}
                            <li>
                                {#if figure.algs[i]?.name}<span class="name">{figure.algs[i].name}</span>{/if}
                                {@render moves(line)}
                            </li>
                        {/each}
                    </ol>
                {:else}
                    <div class="slot">
                        {#each figure.algs as alg, i}
                            {#if i === selected && lines[0]}
                                {@render moves(lines[0], alg.recommended)}
                            {:else}
                                <p class={["alg mono ghost", { recommended: alg.recommended }]} aria-hidden="true">
                                    {alg.text}
                                </p>
                            {/if}
                        {/each}
                    </div>
                {/if}

                {#if figure.scramble}
                    <p class="scramble">
                        <span>Scramble:</span> <span class="mono">{figure.scramble}</span>
                    </p>
                {/if}
            </div>
        </figcaption>
    {/if}

    <div class="stage" {@attach !isBuilt && whenNear(build)}>
        {#if isBuilt}
            {#key `${figure.still} ${figure.frame}`}
                <CubeView
                    bind:this={cube}
                    alg={played}
                    {...look}
                    fades={fadesOf(figure, selected)}
                    {label}
                    size={cubeSize}
                    autoplay={figure.plays}
                    {stages}
                    {showMoves}
                />
            {/key}
        {:else}
            {@render blankCube(label, cubeSize, Boolean(figure.still), hasMoves)}
        {/if}
    </div>
</figure>

<style lang="scss">
    @use "mixins" as *;

    // Names, choices, moves and cubes each share a row with the cards beside them.
    .figure {
        display: grid;
        grid-template-rows: subgrid;
        grid-template-columns: minmax(0, 1fr);
        grid-row: span 4;
        place-items: start center;
        gap: 0;
        margin: 0;
        padding: 20px 0 40px;
        border-top: 1px solid var(--line);
        text-align: center;
    }

    figcaption {
        display: grid;
        grid-template-rows: subgrid;
        grid-template-columns: minmax(0, 1fr);
        grid-row: 1 / 4;
        gap: 0;
        width: 100%;
    }

    // Without a width, a cube without moves would be as small as its only button.
    .stage {
        grid-row: 4;
        width: min(100%, 240px);
    }

    // Only the cube, as large as its place allows.
    .bare {
        padding: 0;
        border-top: 0;

        .stage {
            width: min(100%, 520px);
        }
    }

    .title {
        grid-row: 1;
        margin: 0 0 8px;
        color: var(--muted);
        font-size: var(--size-control);
        font-weight: 600;
        overflow-wrap: anywhere;

        a {
            text-decoration: none;

            @include hover-capable {
                &:hover {
                    color: var(--ink);
                }
            }
        }
    }

    .bar {
        grid-row: 2;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        margin-bottom: 6px;
    }

    .choices {
        @include segments;
        max-width: 100%;

        button {
            display: inline-flex;

            // Grows with the number in it for readers with large text, and shrinks where many share a row.
            flex: 0 1 auto;
            width: 2rem;
            min-width: 0;
            gap: 3px;
            align-items: center;
            justify-content: center;
            font-family: var(--font-mono);
            font-weight: 500;

            // Lessons call it the one in bold, and it needs room for the thumb beside its number.
            &.recommended {
                width: 2.75rem;
                color: var(--ink);
                font-weight: 700;
            }

            @include touch {
                width: $finger;
            }
        }
    }

    .tools {
        --button: 36px;

        display: flex;
        gap: 4px;

        .open {
            color: var(--muted);
        }

        // The lines take the colour of the page, so the tick shows on its filled disc.
        .learned {
            color: var(--bg);
        }
    }

    .written {
        grid-row: 3;
        margin-bottom: 12px;
    }

    .slot {
        display: grid;

        > .alg {
            grid-area: 1 / 1;
        }
    }

    // Numbers hang beside the moves, so every step starts at one edge of the centred card.
    .steps {
        display: inline-block;
        margin: 0;
        padding: 0 0 0 2em;
        text-align: left;

        li {
            padding: 0;
        }

        li::marker {
            color: var(--muted);
            font-size: 0.7em;
        }
    }

    .name {
        display: block;
        color: var(--muted);
        font: 600 var(--size-small) / var(--leading-control) var(--font-text);
    }

    .alg {
        margin: 0;
        font-size: var(--size-title);
        font-weight: 600;
        line-height: var(--leading-lesson);
        letter-spacing: 0.01em;

        // Lines of about the same length, so no move is left alone on the last one.
        text-wrap: balance;
        overflow-wrap: anywhere;

        &.ghost {
            visibility: hidden;
        }
    }

    .move {
        display: inline-block;
        padding: 0 4px;
        margin: 0 -1px;
        border: 0;
        border-radius: var(--radius-small);
        background: none;
        color: inherit;
        font: inherit;
        letter-spacing: inherit;
        cursor: default;
        transition:
            background-color var(--tint),
            color var(--tint);
    }

    button.move {
        min-width: 24px;
        cursor: pointer;

        @include pressable;
    }

    .move.extra {
        color: var(--muted);
        font-size: 0.8em;
        font-weight: 400;
    }

    // Turning the whole cube changes nothing about the case.
    .move.whole {
        font-style: italic;
    }

    .move.active {
        @include chosen;
    }

    @include hover-capable {
        button.move:not(.active):hover {
            background: var(--line);
        }
    }

    @include touch {
        button.move {
            padding: 4px 6px;
        }

        // Keeps the cube clear of the larger view buttons.
        .stage {
            width: min(100%, 264px);
        }
    }

    @include below(560px) {
        .stage {
            width: min(100%, 264px);
        }
    }

    .scramble {
        margin: 0;
        font-size: var(--size-small);
        color: var(--muted);
        overflow-wrap: anywhere;
    }

    .opener,
    .others {
        display: none;
    }

    // A list of many cases would be a dozen screens long, so each is a row until it is opened.
    // Paper has nothing to press and shows all of them.
    @media screen {
        .row {
            position: relative;

            // Its height glides, which the rows that cards share would hold back.
            grid-row: auto;
            grid-template-rows: auto;
            align-content: start;
            overflow: clip;

            > figcaption {
                grid-template-rows: auto;
            }
        }

        .opener {
            position: absolute;
            top: 6px;
            right: 0;
            z-index: 1;
            display: grid;
            place-items: center;
            width: $finger;
            height: $finger;
            padding: 0;
            border: 0;
            border-radius: var(--radius);
            background: none;
            color: var(--muted);
            outline-offset: -3px;
            cursor: pointer;

            :global(svg) {
                transition: transform var(--slow) var(--ease);
                transform: rotate(180deg);
            }
        }

        .closed {
            grid-template-columns: clamp(104px, 10vw, 128px) minmax(0, 1fr);
            align-items: center;
            column-gap: 12px;
            padding: 8px 32px 8px 0;
            text-align: left;

            // All of the row opens it.
            > .opener {
                inset: 0;
                width: 100%;
                height: 100%;
                justify-content: end;
                padding-right: 8px;

                &:active {
                    background: color-mix(in srgb, var(--ink) 5%, transparent);
                }

                @include hover-capable {
                    &:hover:not(:active) {
                        background: color-mix(in srgb, var(--ink) 3%, transparent);
                    }
                }

                :global(svg) {
                    transform: none;
                }
            }

            > figcaption {
                grid-area: 1 / 2;
                display: grid;
                grid-template: auto auto / minmax(0, 1fr) auto;
                align-items: center;
            }

            > .stage {
                grid-area: 1 / 1;
                width: 100%;

                :global(:is(.cube-view > .controls, .cube-view > [role="toolbar"], .views, .back)) {
                    display: none;
                }

                :global(canvas) {
                    background: none;
                }
            }

            .title {
                grid-area: 1 / 1;
                margin: 0;
            }

            .others {
                display: inline;
                margin-left: 2px;
                font: 500 var(--size-tiny) var(--font-mono);
            }

            .written {
                grid-area: 2 / 1 / auto / -1;
                margin: 0;
            }

            .alg {
                font-size: 1rem;
                line-height: var(--leading-short);
                text-wrap: wrap;
            }

            :is(.choices, .ghost, .scramble) {
                display: none;
            }

            // Lies over the button that is the row, and reaches a finger without making the row higher.
            .bar {
                z-index: 1;
                grid-area: 1 / 2;
                margin: 0;

                @include touch {
                    margin: -8px -8px -8px 0;
                }
            }

            .tools {
                --button: 30px;
                gap: 0;

                > :not(:is(.open, .favourite, .learned)) {
                    display: none;
                }
            }

            // A mark not set yet waits for the pointer or the keyboard, where there is one.
            @include precise-pointer {
                &:not(:hover, :focus-within) .open {
                    opacity: 0;
                }
            }

            // The row is one button, so its moves need no room for a finger.
            .move {
                min-width: 0;
                padding: 0 2px;
            }
        }
    }
</style>
