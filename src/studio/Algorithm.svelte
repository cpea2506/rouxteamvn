<script lang="ts">
    import { onMount, tick, untrack } from "svelte";
    import Icon from "../lib/Icon.svelte";
    import { parseAlgText } from "../lib/content/algtext.ts";
    import { parseAlg } from "../lib/cube/notation.ts";
    import GrowingField from "./GrowingField.svelte";
    import {
        MAX_ALG,
        mainAlg,
        strayMove,
        tidyAlg,
        tidyName,
        unsolvedAlgs,
        type CubeDraft,
        type DraftAlg,
    } from "./draft.ts";
    import { say } from "./messages.ts";
    import { heldBy, unfinished, type SettledAlg } from "./panel.svelte.ts";

    interface Props {
        /** The cube these moves belong to. */
        id: string;
        draft: CubeDraft;
        onchange: (changes: Partial<CubeDraft>) => void;
    }

    let { id, draft, onchange }: Props = $props();

    // The cube is gone from the props by the time its fields are taken away.
    const own = untrack(() => id);

    interface Row extends SettledAlg {
        key: number;
    }

    let section = $state<HTMLElement>();
    let nextKey = 0;
    const settledOf = ({ text, alg }: DraftAlg) => ({ text, alg });
    const rowOf = (alg: DraftAlg | SettledAlg): Row => ({ settled: settledOf(alg), ...alg, key: nextKey++ });
    const EMPTY: DraftAlg = { text: "", alg: "", recommended: false, name: "" };
    const MAX_NAME = 40;

    /** What the cube held when this last changed it. Undo and others change it from outside. */
    let held = untrack(() => heldBy(draft));

    /** The lines as typed, which may hold a mistake while the cube has them as they were before. */
    let rows = $state<Row[]>(
        untrack(() => {
            const waiting = unfinished.algs[own];
            const algs = waiting?.held === heldBy(draft) ? waiting.algs : draft.algs;

            return algs.length ? algs.map(rowOf) : [rowOf(EMPTY)];
        }),
    );

    const movesOf = (text: string): string | undefined => (text ? parseAlgText(text, draft.size)?.alg : "");

    const wrongMove = (text: string): string | undefined =>
        movesOf(tidyAlg(text, draft.size)) === undefined
            ? (strayMove(text, draft.size) ?? tidyAlg(text, draft.size))
            : undefined;

    const wrong = $derived(rows.map(({ text }) => wrongMove(text)).find(Boolean));
    const moveCount = $derived(parseAlg(mainAlg(draft), draft.size).length);
    const unsolved = $derived(draft.scramble && moveCount ? unsolvedAlgs(draft) : []);

    onMount(() => {
        delete unfinished.algs[own];

        return () => {
            if (wrong) {
                unfinished.algs[own] = { algs: rows.map(({ key: _, ...alg }) => alg), held };
            }
        };
    });

    /** Returns the lines worth keeping, without the spaces typed around them. */
    const kept = (): DraftAlg[] =>
        rows
            // What was right up to a mistake is only the beginning of an algorithm.
            .map((row) => (wrongMove(row.text) ? { ...row, ...row.settled } : row))
            .filter(({ text }) => tidyAlg(text, draft.size))
            .map(({ text, alg, recommended, name }) => ({
                text: tidyAlg(text, draft.size),
                alg,
                recommended,
                name: tidyName(name),
            }));

    function send(): void {
        onchange({ algs: kept() });
        held = heldBy(draft);
    }

    function type(row: Row, text: string): void {
        row.text = text;
        const moves = movesOf(tidyAlg(text, draft.size));

        if (moves !== undefined) {
            row.alg = moves;
        }

        send();
    }

    /** Adds a line at the end, which can be far below the button, so the cursor goes there. */
    async function add(): Promise<void> {
        rows.push(rowOf(EMPTY));
        await tick();
        [...(section?.querySelectorAll("textarea") ?? [])].at(-1)?.focus();
    }

    // Undo and other changes from outside replace the lines, while typing here never does.
    $effect(() => {
        const incoming = heldBy(draft);

        untrack(() => {
            if (held === incoming) {
                return;
            }

            held = incoming;

            // Lines keep their key, or the field being typed in would be replaced and lose the cursor.
            const next = draft.algs.length ? draft.algs : [EMPTY];

            rows = next.map((alg, i) => ({ ...rowOf(alg), ...(rows[i] ? { key: rows[i].key } : {}) }));
        });
    });
</script>

<section bind:this={section}>
    <div class="head">
        <h2>{say("algorithm")}</h2>
        <button
            type="button"
            class="icon-button"
            disabled={!moveCount}
            aria-label={say("addAlgorithm")}
            data-tip={say("addAlgorithm")}
            onclick={add}
        >
            <Icon name="plus" />
        </button>
    </div>

    {#each rows as row, i (row.key)}
        <div class={["row", { step: draft.isStepped && rows.length > 1 }]}>
            {#if draft.isStepped && rows.length > 1}
                <input
                    type="text"
                    maxlength={MAX_NAME}
                    aria-label={say("stepName", { n: i + 1 })}
                    placeholder={say("stepName", { n: i + 1 })}
                    bind:value={
                        () => row.name,
                        (name) => {
                            row.name = name;
                            send();
                        }
                    }
                />
            {/if}
            <GrowingField
                id={i ? undefined : "alg"}
                isAlg
                autocapitalize="off"
                spellcheck="false"
                maxlength={MAX_ALG}
                aria-label={say("algorithmOf", { n: i + 1 })}
                placeholder={i ? undefined : "R U R' U'"}
                aria-invalid={Boolean(wrongMove(row.text))}
                aria-describedby="alg-note"
                bind:value={() => row.text, (text) => type(row, text)}
                onblur={() => {
                    if (!wrongMove(row.text)) {
                        row.text = tidyAlg(row.text, draft.size);
                        row.settled = settledOf(row);
                    }
                }}
            />
            {#if rows.length > 1}
                {#if !draft.isStepped}
                    <button
                        type="button"
                        class={["icon-button", "quiet", { best: row.recommended }]}
                        aria-pressed={row.recommended}
                        aria-label={say("best")}
                        data-tip={say("best")}
                        onclick={() => {
                            row.recommended = !row.recommended;
                            send();
                        }}
                    >
                        <Icon name="recommend" />
                    </button>
                {/if}
                <button
                    type="button"
                    class="icon-button quiet"
                    aria-label={say("removeAlgorithm", { n: i + 1 })}
                    data-tip={say("removeAlgorithm", { n: i + 1 })}
                    onclick={() => {
                        rows.splice(i, 1);
                        send();
                    }}
                >
                    <Icon name="close" />
                </button>
            {/if}
        </div>
    {/each}

    {#if draft.algs.length > 1 || (moveCount && !draft.scramble)}
        <div class="checks">
            {#if draft.algs.length > 1}
                <label class="check">
                    <input
                        type="checkbox"
                        bind:checked={() => draft.isStepped, (isStepped) => onchange({ isStepped })}
                    />
                    {say("stepByStep")}
                </label>
            {/if}
            {#if moveCount && !draft.scramble}
                <label class="check">
                    <input
                        type="checkbox"
                        bind:checked={() => draft.startsSolved, (startsSolved) => onchange({ startsSolved })}
                    />
                    {say("startsSolved")}
                </label>
            {/if}
        </div>
    {/if}

    <!-- Last, so a note that comes or goes moves nothing. -->
    <p id="alg-note" class={["note", { bad: wrong }]} role="status">
        {#if wrong}
            {say("unknownMove", { move: wrong })}
        {:else if unsolved.length}
            {draft.isStepped ? say("stepsUnsolved") : say("unsolved", { n: unsolved.join(", ") })}
        {:else if draft.size === 4}
            {say("wideHelp")}
        {/if}
    </p>
</section>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    @include section;

    .row {
        --button: 36px;

        display: flex;
        gap: 2px;
        align-items: center;

        > :global(textarea) {
            flex: 1;
            min-width: 0;
        }

        // Shown for the line in use, so a long list reads as moves and not as rows of buttons.
        @include hover-capable {
            &:not(:hover, :focus-within) .quiet:not(.best) {
                opacity: 0;
            }
        }
    }

    // The name stands over the moves of its step, which then have the whole width.
    .step {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 2px;

        > :global(textarea) {
            grid-row: 2;
            grid-column: 1 / -1;
        }
    }

    input[type="text"] {
        min-width: 0;
        padding: 4px 2px;
        border: 0;
        background: none;
        color: var(--ink);
        font-family: inherit;
        font-size: var(--size-control);
        font-weight: 600;
    }

    .best {
        color: var(--accent);

        :global(path) {
            fill: currentColor;
        }
    }

    .checks {
        display: grid;
    }

    .check {
        @include check;
    }
</style>
