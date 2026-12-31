<script module lang="ts">
    export { blankControls };
</script>

<script lang="ts">
    import Icon from "./Icon.svelte";
    import { t } from "./i18n.svelte.ts";
    import { isRotation } from "./cube/notation.ts";
    import { changePace, pace } from "./pace.svelte.ts";
    import { walk } from "./walk.ts";
    import { slidable } from "./slide.ts";

    interface Props {
        /** Moves to list under the buttons, empty when the text beside the cube shows them. */
        moves: readonly { label: string }[];
        /** Number of moves the cube plays. */
        length: number;
        /** Moves done so far, with the share of the one under way. */
        progress: number;
        /** Index of the move being played, or -1. */
        activeMove: number;
        isPlaying: boolean;
        stages: readonly { label: string; moves: number }[];
        ontoggle: () => void;
        onstep: (direction: 1 | -1) => void;
        onrestart: () => void;
        onseek: (movesDone: number) => void;
    }

    let { moves, length, progress, activeMove, isPlaying, stages, ontoggle, onstep, onrestart, onseek }: Props =
        $props();

    const speed = $derived(`${pace.value}×`);

    const stageStarts = $derived(stages.map((_, i) => stages.slice(0, i).reduce((sum, stage) => sum + stage.moves, 0)));

    const activeStage = $derived(
        stageStarts.findLastIndex((start) => start <= Math.min(Math.floor(progress + 1e-6), length - 1)),
    );
</script>

<!-- As large as the controls of a cube, however they wrap, for one that is not built yet. -->
{#snippet blankControls(hasMoves: boolean)}
    <div class="controls" aria-hidden="true">
        {#if hasMoves}<div class="group"><i></i><i class="primary"></i><i></i></div>{/if}
        <div class="group">
            <i></i>
            {#if hasMoves}<i></i>{/if}
        </div>
    </div>
{/snippet}

<div class="controls" role="group" aria-label={t("controls")}>
    {#if length}
        <div class="group">
            <button type="button" onclick={() => onstep(-1)} aria-label={t("stepBack")} data-tip={t("stepBack")}>
                <Icon name="previous" size={18} />
            </button>
            <button
                type="button"
                class="primary"
                onclick={ontoggle}
                aria-label={isPlaying ? t("pause") : t("play")}
                data-tip={isPlaying ? t("pause") : t("play")}
            >
                <Icon name={isPlaying ? "pause" : "play"} size={22} />
            </button>
            <button type="button" onclick={() => onstep(1)} aria-label={t("stepForward")} data-tip={t("stepForward")}>
                <Icon name="next" size={18} />
            </button>
        </div>
    {/if}
    <div class="group">
        <button type="button" onclick={onrestart} aria-label={t("resetCube")} data-tip={t("resetCube")}>
            <Icon name="reset" size={18} />
        </button>
        {#if length}
            <!-- Kept for every cube, so somebody who follows slowly sets it once. -->
            <button
                type="button"
                class="pace"
                onclick={changePace}
                aria-label={t("speed", { speed })}
                data-tip={t("speed", { speed })}
            >
                {speed}
            </button>
        {/if}
    </div>
</div>

{#if stages.length}
    <ol class="stages" aria-label={t("stages")} {@attach slidable({ isLive: true })}>
        {#each stages as stage, i}
            <li>
                <button
                    type="button"
                    class={{ active: i === activeStage, done: i < activeStage }}
                    aria-current={i === activeStage}
                    onclick={() => onseek(stageStarts[i] ?? 0)}
                >
                    <span class="mono">{i + 1}</span>
                    {stage.label}
                </button>
            </li>
        {/each}
    </ol>
{/if}

{#if moves.length}
    <div role="toolbar" aria-label={t("moves")} tabindex="-1" onkeydown={walk} {@attach slidable({ isLive: true })}>
        <ol class="sequence">
            {#each moves as move, i}
                <li>
                    <button
                        type="button"
                        class={{ active: i === activeMove, whole: isRotation(move.label) }}
                        aria-current={i === activeMove}
                        tabindex={i === Math.max(activeMove, 0) ? 0 : -1}
                        data-tip={isRotation(move.label) ? t("wholeCube") : undefined}
                        onclick={() => onseek(i + 1)}
                    >
                        {move.label}
                    </button>
                </li>
            {/each}
        </ol>
    </div>
{/if}

<style lang="scss">
    @use "mixins" as *;

    .controls,
    .group {
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 4px;

        // Five of them fit under a cube on the smallest screen.
        @include touch {
            gap: 2px;
        }
    }

    // In a narrow column the second group goes below the first, and the ends stay as round.
    .controls {
        flex-wrap: wrap;
        padding: 4px;
        border: 1px solid var(--line);
        border-radius: var(--radius-window);
        background: var(--surface);

        :is(button, i) {
            display: grid;
            place-items: center;
            width: 36px;
            height: 36px;
            border: 0;
            border-radius: 50%;
            background: none;
            color: var(--ink);
            cursor: pointer;

            @include pressable;

            &.primary {
                width: 42px;
                height: 42px;
                background: var(--tone, var(--accent, var(--ink)));
                color: var(--bg);

                @include touch {
                    width: 46px;
                    height: 46px;
                }
            }

            @include hover-capable {
                &:not(.primary):hover {
                    background: var(--wash);
                }
            }

            @include finger-square;

            &.pace {
                font-size: var(--size-small);
                font-weight: 600;
                font-variant-numeric: tabular-nums;
            }
        }
    }

    // Holds against the lists of a lesson, which the cube can stand among.
    .stages li,
    .sequence li {
        margin: 0;
        padding: 0;
    }

    .stages {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
        margin: 0;
        padding: 0;
        list-style: none;

        button {
            @include chip;
            color: var(--muted);

            &.done {
                color: var(--ink);
            }

            &.active {
                @include chosen;
            }
        }
    }

    .sequence {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 3px;
        margin: 0;
        padding: 0;
        list-style: none;
        font-family: var(--font-mono);
        font-size: var(--size-small);

        button {
            min-width: 28px;
            padding: 2px 6px;
            border: 0;
            border-radius: var(--radius-small);
            background: none;
            color: var(--muted);
            font: inherit;
            cursor: pointer;

            @include pressable;

            @include finger-square;

            // Turning the whole cube changes nothing about the case.
            &.whole {
                font-style: italic;
            }

            &.active {
                @include chosen;
            }

            @include hover-capable {
                &:not(.active):hover {
                    color: var(--ink);
                }
            }
        }
    }
</style>
