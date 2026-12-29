<script lang="ts">
    import { onMount, untrack } from "svelte";
    import AmountField from "../AmountField.svelte";
    import CubeView from "../CubeView.svelte";
    import Icon from "../Icon.svelte";
    import Segments from "../Segments.svelte";
    import type { SolvingGoal, Widgets } from "../content/widgets.ts";
    import { DEFAULT_VIEW } from "../cube/view.ts";
    import { said, t } from "../i18n.svelte.ts";
    import { goalOf, lookAfter } from "../solving/goal.ts";
    import { prepare, waysOf, type Task } from "../solving/search.ts";
    import { inSlices } from "../solving/slices.ts";
    import { readSaved, save } from "../storage.ts";

    let { goals }: Widgets["solving"] = $props();

    const GOAL_KEY = "solving-goal";
    const LEVEL_KEY = "solving-level";

    /** Difficulty of a goal that nobody has chosen one for, easy enough to begin with. */
    const FIRST_LEVEL = 4;
    /** Ways that show at first, and how many more each time. */
    const FEW = 5;
    const MORE = 20;
    /** Milliseconds before a wait is mentioned, since most of them are over sooner. */
    const PATIENCE = 250;

    const savedNumber = (key: string): number => Number(readSaved(key) ?? NaN);
    const levelKey = (of: SolvingGoal): string => `${LEVEL_KEY}:${of.pieces}:${of.placed}`;

    function levelFor(of: SolvingGoal): number {
        const level = savedNumber(levelKey(of));

        return Math.min(of.most, Math.max(of.least, Number.isInteger(level) ? level : FIRST_LEVEL));
    }

    let chosen = $state(Math.max(0, savedNumber(GOAL_KEY) || 0));
    const current = $derived<SolvingGoal | undefined>(goals[chosen] ?? goals[0]);
    const goal = $derived(current && goalOf(current));

    /** Goals of one name stand behind one choice, in the order they were written. */
    const names = $derived([...new Set(goals.map(({ name }) => said(name)))]);
    const parts = $derived(
        goals.flatMap(({ name, part }, i) =>
            current && said(name) === said(current.name) ? [{ value: i, label: said(part) || said(name) }] : [],
        ),
    );

    /** A goal without parts keeps the row of the others, or everything below would move. */
    const hasParts = $derived(names.length < goals.length);

    let picked = $state<number>();
    const level = $derived(current ? (picked ?? levelFor(current)) : 0);

    let task = $state.raw<Task>();
    let isLate = $state(false);
    let hasFailed = $state(false);
    /** Nothing is worked out for a trainer that nobody has scrolled to. */
    let isNear = $state(false);

    let ways = $state.raw<string[][]>();
    let isOpen = $state(false);
    let count = $state(FEW);
    let playing = $state.raw<readonly string[]>();

    let root = $state<HTMLElement>();

    const look = $derived(goal && task && lookAfter(goal, task.scramble));

    /** Changes with every new choice, so what was asked for before it is dropped. */
    let round = 0;
    /** The scramble after this one, made while the reader solves. */
    let ahead: Promise<Task | undefined> | undefined;

    function make(): Promise<Task | undefined> {
        const own = round;

        return goal ? inSlices(prepare(goal, level), () => own === round) : Promise.resolve(undefined);
    }

    async function next(): Promise<void> {
        const own = round;
        const made = ahead ?? make();
        const timer = setTimeout(() => (isLate = own === round), PATIENCE);

        ahead = undefined;

        const found = await made;

        clearTimeout(timer);

        if (own !== round) {
            return;
        }

        isLate = false;
        hasFailed = !found;
        task = found;
        ways = undefined;
        isOpen = false;
        count = FEW;
        playing = undefined;
        ahead = found && make();
    }

    /** What a scramble is made from. The words around it can change without a new one. */
    const topic = $derived(isNear && goal ? `${goal.id} ${level}` : "");

    $effect(() => {
        if (topic) {
            untrack(() => {
                round += 1;
                ahead = undefined;
                void next();
            });
        }

        return () => (round += 1);
    });

    onMount(() => {
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry?.isIntersecting) {
                    isNear = true;
                    observer.disconnect();
                }
            },
            { rootMargin: "200px" },
        );

        if (root) {
            observer.observe(root);
        }

        return () => observer.disconnect();
    });

    function choose(index: number): void {
        chosen = index;
        picked = undefined;
        save(GOAL_KEY, String(index));
    }

    function chooseLevel(value: number): void {
        picked = value;

        if (current) {
            save(levelKey(current), String(value));
        }
    }

    async function toggleWays(): Promise<void> {
        isOpen = !isOpen;

        if (!isOpen) {
            playing = undefined;
        } else if (!ways && goal && task) {
            const asked = task;
            const found = await inSlices(waysOf(goal, asked), () => task === asked);

            ways = task === asked ? found : ways;
        }
    }
</script>

<div class="solving" bind:this={root}>
    {#if !current}
        <p class="empty">{t("solvingEmpty")}</p>
    {:else}
        <div class="choices">
            {#if names.length > 1}
                <Segments
                    options={names.map((label) => ({ value: label, label }))}
                    value={said(current.name)}
                    label={t("solvingGoal")}
                    onpick={(name) => choose(goals.findIndex((each) => said(each.name) === name))}
                />
            {/if}
            {#if hasParts}
                <Segments
                    options={parts}
                    value={goals.indexOf(current)}
                    label={t("solvingPart")}
                    onpick={(index) => choose(index)}
                />
            {/if}
            {#if current.most > current.least}
                <div class="level">
                    <p>{t("solvingLevel")} <small>{t("solvingLevelNote")}</small></p>
                    <AmountField
                        field={{ type: "number", min: current.least, max: current.most, step: 1, start: current.least }}
                        value={level}
                        label={t("solvingLevel")}
                        onchange={chooseLevel}
                    />
                </div>
            {/if}
        </div>

        {#if !goal || hasFailed}
            <p class="empty">{t("solvingBroken")}</p>
        {:else}
            <div class="board">
                <div class="scramble">
                    <p class="caption">{t("solvingScramble")}</p>
                    <p class="mono" aria-live="polite">
                        {#if isLate || !task}{isLate ? t("solvingWaiting") : ""}{:else}{task.scramble.join(" ")}{/if}
                    </p>
                </div>

                <div class="cube">
                    {#if look}
                        <CubeView
                            initial={look.initial}
                            view={{ ...DEFAULT_VIEW, yaw: look.isRight ? -DEFAULT_VIEW.yaw : DEFAULT_VIEW.yaw }}
                            alg={playing?.join(" ") ?? ""}
                            autoplay={Boolean(playing)}
                            showMoves={false}
                            label={t("solvingScramble")}
                        />
                    {/if}
                </div>

                <div class="desk">
                    <p class="moves">{t("solvingMoves", { moves: goal.letters.join(" ") })}</p>

                    <div class="actions">
                        <button
                            type="button"
                            class="button ghost"
                            aria-expanded={isOpen}
                            disabled={!task}
                            onclick={toggleWays}
                        >
                            {isOpen ? t("solvingHide") : t("solvingShow")}
                        </button>
                        <button type="button" class="button" disabled={!task} onclick={next}>
                            {t("solvingNext")}
                            <Icon name="arrow-right" size={18} />
                        </button>
                    </div>

                    {#if isOpen}
                        <div class="ways">
                            {#if ways}
                                <p class="caption">{t("solvingWays", { count: ways.length })}</p>
                                <ol>
                                    {#each ways.slice(0, count) as way (way)}
                                        <li>
                                            <button
                                                type="button"
                                                class={{ active: way === playing }}
                                                aria-pressed={way === playing}
                                                onclick={() => (playing = way === playing ? undefined : way)}
                                            >
                                                <Icon name="play" size={14} />
                                                <span class="mono">{way.join(" ")}</span>
                                            </button>
                                        </li>
                                    {/each}
                                </ol>
                                {#if ways.length > count}
                                    <button type="button" class="more" onclick={() => (count += MORE)}>
                                        {t("solvingMore", { count: Math.min(MORE, ways.length - count) })}
                                    </button>
                                {/if}
                            {:else}
                                <p class="note" role="status">{t("solvingSearching")}</p>
                            {/if}
                        </div>
                    {/if}
                </div>
            </div>
        {/if}
    {/if}
</div>

<style lang="scss">
    @use "mixins" as *;

    // As tall as a trainer that is ready, so nothing below moves when it is.
    .solving {
        min-height: 520px;
    }

    .choices {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
        gap: 12px 32px;
        align-items: end;
        margin-bottom: 24px;
    }

    .level p {
        margin: 0 0 2px;
        font-size: var(--size-control);
        font-weight: 600;
    }

    small {
        color: var(--muted);
        font-size: var(--size-small);
        font-weight: 400;
    }

    .board {
        display: grid;
        grid-template: "scramble scramble" auto "cube desk" auto / minmax(220px, 380px) minmax(0, 1fr);
        gap: 20px 32px;
        align-items: start;
    }

    .scramble {
        grid-area: scramble;

        .mono {
            min-height: 1.5em;
            margin: 0;
            font-size: var(--size-title);
            line-height: var(--leading-note);
            overflow-wrap: anywhere;
        }
    }

    .caption {
        margin: 0 0 4px;
        color: var(--muted);
        font-size: var(--size-small);
        font-weight: 600;
    }

    .cube {
        grid-area: cube;

        // Room for the controls, so nothing below moves once a solution plays.
        aspect-ratio: 1 / 1.18;
    }

    .desk {
        display: grid;
        grid-area: desk;
        gap: 14px;
        min-width: 0;
    }

    .moves {
        margin: 0;
        color: var(--muted);
        font-size: var(--size-control);
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;

        .button {
            flex: 1 1 auto;
            justify-content: center;
        }
    }

    ol {
        display: grid;
        gap: 2px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li button {
        @include menu-item;

        border: 1px solid transparent;

        > :global(svg) {
            flex: none;
            color: var(--muted);
        }

        .mono {
            flex: 1;
            overflow-wrap: anywhere;
        }

        &.active {
            @include current;
        }
    }

    .more {
        @include chip;

        margin-top: 8px;
    }

    .note {
        @include note;
    }

    .empty {
        @include empty;
    }

    @container (max-width: 620px) {
        .board {
            grid-template: "scramble" auto "cube" auto "desk" auto / minmax(0, 1fr);
            gap: 12px;
        }

        // Leaves room for the scramble above and the buttons below on the same screen.
        .cube {
            aspect-ratio: auto;
            width: min(100%, 36dvh);
            min-height: calc(36dvh + 68px);
            margin-inline: auto;
        }

        // Two lines, so a longer text moves nothing below it.
        .scramble .mono {
            min-height: 3em;
            font-size: var(--size-lead);
        }
    }
</style>
