<script lang="ts">
    import { tick, untrack } from "svelte";
    import CubeView from "../CubeView.svelte";
    import Icon from "../Icon.svelte";
    import LoadFailed from "../LoadFailed.svelte";
    import Segments from "../Segments.svelte";
    import Skeleton from "../Skeleton.svelte";
    import { isCalm } from "../calm.ts";
    import { playedAlg } from "../content/algtext.ts";
    import type { PracticeAnswer, PracticeSet, Widgets } from "../content/widgets.ts";
    import { said, t } from "../i18n.svelte.ts";
    import { lookOf } from "../cube/snapshot.ts";
    import { Round, type TrainerCase } from "../content/trainer.ts";
    import { href } from "../router.svelte.ts";
    import { readSaved, save } from "../storage.ts";
    import { widgetSite } from "./site.ts";

    let { sets, right, wrong, next: nextText, showsScore }: Widgets["practice"] = $props();

    const { titleOf, casesOf } = widgetSite();

    /** The record of each lesson is its own, and the first one was kept before there were several. */
    const BEST_KEY = "trainer-best";
    const bestKeyOf = ({ source }: PracticeSet): string => `${BEST_KEY}:${source}`;

    function bestOf(of: PracticeSet): number {
        const best = Number(readSaved(bestKeyOf(of)) ?? (sets.length === 1 ? readSaved(BEST_KEY) : 0));

        return Number.isFinite(best) ? best : 0;
    }

    let round = $state.raw<Round<TrainerCase>>();
    let hasFailed = $state(false);
    let nextButton = $state<HTMLButtonElement>();
    let options = $state<HTMLDivElement>();
    let board = $state<HTMLElement>();
    let current = $state.raw<TrainerCase>();
    let answer = $state("");
    let streak = $state(0);
    let best = $state(0);

    let chosen = $state(0);
    const set = $derived<PracticeSet | undefined>(sets[chosen] ?? sets[0]);
    /** What the questions are made from. The words around them can change without a new round. */
    const topic = $derived(set && JSON.stringify([set.source, set.groups.map(({ name }) => name)]));

    /** Starts a round, and returns what stops it from arriving after another one was chosen. */
    function start(of: PracticeSet | undefined): () => void {
        let isCurrent = true;

        streak = 0;
        best = of ? bestOf(of) : 0;
        round = undefined;
        current = undefined;
        answer = "";
        hasFailed = false;

        if (of) {
            casesOf(of).then(
                (loaded) => {
                    if (isCurrent) {
                        round = new Round(loaded);
                        current = round.next();
                    }
                },
                () => (hasFailed = isCurrent),
            );
        }

        return () => (isCurrent = false);
    }

    $effect(() => {
        void topic;

        return untrack(() => start(set));
    });

    const isAnswered = $derived(answer !== "");
    const isCorrect = $derived(answer === current?.group);

    const labelOf = ({ name, label }: PracticeAnswer): string => said(label) || name;
    const rightAnswer = $derived(set?.groups.find(({ name }) => name === current?.group));
    const question = $derived((set && said(set.question)) || t("trainerQuestion"));

    /** The words after an answer, with the right one where the text asks for it. */
    const verdict = $derived.by(() => {
        const name = rightAnswer ? labelOf(rightAnswer) : "";

        return isCorrect
            ? said(right) || t("trainerCorrect")
            : said(wrong).replaceAll("{answer}", name) || t("trainerWrong", { answer: name });
    });

    const look = $derived(current && lookOf(current.figure));

    /** The best way to solve the case, which would give the answer away before there is one. */
    const solution = $derived.by(() => {
        const { algs = [], steps } = current?.figure ?? {};

        if (steps) {
            return { text: algs.map(({ text }) => text).join(" "), alg: playedAlg(algs, true) };
        }

        return algs.find(({ recommended }) => recommended) ?? algs[0];
    });

    // The pressed button is disabled or gone after an answer, which would drop the keyboard focus.
    async function focus(target: () => HTMLElement | null | undefined): Promise<void> {
        await tick();
        target()?.focus({ preventScroll: true });
    }

    function guess(group: string): void {
        if (isAnswered || !current) {
            return;
        }

        answer = group;
        round?.note(current, isCorrect);
        void focus(() => nextButton);

        if (isCorrect) {
            streak += 1;

            if (streak > best) {
                best = streak;

                if (set) {
                    save(bestKeyOf(set), String(best));
                }
            }
        } else {
            streak = 0;
        }
    }

    function next(): void {
        current = round?.next(current);
        answer = "";

        // The answers stand below the cube on a phone, where the next case would start out of sight.
        if (board && board.getBoundingClientRect().top < 0) {
            board.scrollIntoView({ behavior: isCalm() ? "auto" : "smooth" });
        }

        void focus(() => options?.querySelector("button"));
    }
</script>

<div class="trainer">
    {#if sets.length > 1}
        <div class="sets">
            <Segments
                options={sets.map((each, i) => ({ value: i, label: said(each.name) || titleOf(each.source) }))}
                value={set ? sets.indexOf(set) : 0}
                label={t("trainerSets")}
                onpick={(next) => (chosen = next)}
            />
        </div>
    {/if}

    {#if hasFailed}
        <LoadFailed />
    {:else if current && set && look}
        <div class="board" bind:this={board}>
            <div class="case">
                {#key current.figure.id}
                    <CubeView
                        {...look}
                        alg={isAnswered ? solution?.alg : ""}
                        showMoves={false}
                        label={question}
                        size="card"
                    />
                {/key}
            </div>

            <div class="quiz">
                {#if showsScore}
                    <p class="stats">
                        <span>{t("trainerStreak", { count: streak })}</span>
                        <span>{t("trainerBest", { count: best })}</span>
                    </p>
                {/if}
                <p class="question">{question}</p>
                <div class="options" bind:this={options} role="group" aria-label={question}>
                    {#each set.groups as group (group.name)}
                        {const isRight = $derived(isAnswered && group.name === current.group)}
                        {const isWrong = $derived(isAnswered && group.name === answer && !isRight)}
                        <button
                            type="button"
                            class={{ right: isRight, wrong: isWrong }}
                            disabled={isAnswered}
                            onclick={() => guess(group.name)}
                        >
                            {labelOf(group)}
                            {#if isRight || isWrong}<Icon name={isRight ? "check" : "close"} size={14} />{/if}
                        </button>
                    {/each}
                </div>

                <div class="feedback" aria-live="polite">
                    {#if isAnswered}
                        <p class={isCorrect ? "good" : "bad"}>{verdict}</p>
                        {#if rightAnswer && said(rightAnswer.hint)}<p>{said(rightAnswer.hint)}</p>{/if}
                        {#if solution}
                            <p class="solution">
                                <span>{t("trainerSolution")}</span>
                                <span class="mono">{solution.text}</span>
                                <a href={href(set.source, current.figure.id)}>{t("trainerLesson")}</a>
                            </p>
                        {/if}
                        <button type="button" class="button" bind:this={nextButton} onclick={next}>
                            {said(nextText) || t("trainerNext")}
                            <Icon name="arrow-right" size={18} />
                        </button>
                    {/if}
                </div>
            </div>
        </div>
    {:else if round || !set}
        <p class="empty">{t("trainerEmpty")}</p>
    {:else}
        <Skeleton kind="practice" label={t("openingCases")} />
    {/if}
</div>

<style lang="scss">
    @use "mixins" as *;

    // As tall as the cube with its controls, so nothing below moves when they arrive.
    .trainer {
        min-height: 440px;
    }

    .board {
        display: grid;
        grid-template-columns: minmax(220px, 380px) 1fr;
        align-items: start;
        gap: 32px;
    }

    .sets {
        margin-bottom: 24px;
    }

    .stats {
        display: flex;
        gap: 16px;
        margin: 0 0 8px;
        color: var(--muted);
        font-size: var(--size-small);
    }

    .question {
        margin: 0 0 12px;

        @include section-heading;
    }

    .options {
        display: grid;

        // Four in a row, or fewer where the names need it.
        grid-template-columns: repeat(auto-fit, minmax(max(64px, 22%), 1fr));
        gap: 8px;

        button {
            position: relative;
            min-height: 52px;
            padding: 4px 8px;
            overflow-wrap: anywhere;
            border: 1px solid var(--line-strong);
            border-radius: var(--radius);
            background: var(--surface);
            color: var(--ink);
            font: 700 1rem var(--font-mono);
            cursor: pointer;

            @include pressable;
            @include hover-moves(translateY(-2px));

            &:disabled {
                cursor: default;
            }

            &.right {
                border-color: var(--ok);
                background: var(--ok);
                color: var(--bg);
            }

            // In the corner, so the name of the case stays where it was.
            :global(svg) {
                position: absolute;
                top: 4px;
                right: 4px;
            }

            &.wrong {
                border-color: var(--bad);
                background: var(--bad);
                color: var(--bg);
            }

            @include hover-capable {
                &:not(:disabled, :active):hover {
                    border-color: var(--ink);
                }
            }
        }
    }

    .feedback {
        min-height: 170px;
        margin-top: 16px;

        > p {
            margin: 0 0 12px;
        }
    }

    // The moves stand on a line of their own between what they are and where to read more.
    .solution {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 16px;
        justify-content: space-between;
        color: var(--muted);
        font-size: var(--size-small);

        .mono {
            order: 1;
            flex-basis: 100%;
            color: var(--ink);
            font-size: 1rem;
        }

        a {
            @include text-link;

            @include touch {
                padding-block: 10px;
            }
        }
    }

    .empty {
        @include empty;
    }

    .good {
        color: var(--ok);
        font-weight: 600;
    }

    .bad {
        color: var(--bad);
        font-weight: 600;
    }

    @container (max-width: 620px) {
        .trainer {
            min-height: min(560px, 80dvh);
        }

        .board {
            grid-template-columns: 1fr;
            gap: 20px;
        }

        // Leaves room for the question and its answers on the same screen.
        .case {
            width: min(100%, 40dvh);
            margin-inline: auto;
        }
    }
</style>
