<script lang="ts">
    import CubeView from "../lib/CubeView.svelte";
    import { CUBE_FRAMES } from "../lib/content/types.ts";
    import type { Facelets } from "../lib/cube/model.ts";
    import Segments from "../lib/Segments.svelte";
    import { CORNERS, isSeenFrom, type CubeDraft, type Problem } from "./draft.ts";
    import { say } from "./messages.ts";

    interface Props {
        draft: CubeDraft;
        /** The cube at its start, which each angle shows. */
        initial: Facelets;
        faded: readonly number[];
        /** Why the last change was not kept, which shows beside the setting it is about. */
        problem: Problem | undefined;
        onchange: (changes: Partial<CubeDraft>) => void;
    }

    let { draft, initial, faded, problem, onchange }: Props = $props();

    const badAngle = $derived(problem === "view" ? "pitch" : undefined);
    const shownAngle = (field: "yaw" | "pitch"): number => Math.round(draft.camera[field] * 10) / 10;

    const angleOf = (corner: string | null) => CORNERS.find((each) => each.corner === corner);

    function turnTo(corner: string | null): void {
        const angle = angleOf(corner);

        if (angle) {
            onchange({ camera: { yaw: angle.yaw, pitch: angle.pitch } });
        }
    }

    function setAngle(field: "yaw" | "pitch", value: number): void {
        if (Number.isFinite(value)) {
            onchange({ camera: { ...draft.camera, [field]: value } });
        }
    }
</script>

<section>
    <h2>{say("angle")}</h2>
    <Segments
        label={say("angle")}
        options={CORNERS.map(({ corner, name }) => ({ value: corner, label: corner, tip: say(name) }))}
        value={CORNERS.find((each) => isSeenFrom(draft.camera, each))?.corner ?? null}
        onpick={(corner) => turnTo(corner)}
    >
        {#snippet picture(corner)}
            <span class="picture" aria-hidden="true">
                <CubeView {initial} {faded} view={angleOf(corner)} label={corner ?? ""} size="hero" still />
            </span>
        {/snippet}
    </Segments>
    <div class="numbers">
        {#each ["yaw", "pitch"] as const as field}
            <label>
                <span class={{ bad: field === badAngle }}>
                    {say(field === badAngle ? "problemView" : field)}
                    <span class="star" aria-hidden="true">*</span>
                </span>
                <input
                    type="number"
                    step="any"
                    required
                    value={shownAngle(field)}
                    aria-invalid={field === badAngle}
                    oninput={(event) => setAngle(field, event.currentTarget.valueAsNumber)}
                    onblur={(event) => {
                        // An emptied field was never kept, so it shows the angle the cube still has.
                        if (!event.currentTarget.value) {
                            event.currentTarget.value = String(shownAngle(field));
                        }
                    }}
                />
            </label>
        {/each}
    </div>
</section>

<section class="row">
    <span id="cube-frame">{say("frame")}</span>
    <Segments
        labelledby="cube-frame"
        options={[null, ...CUBE_FRAMES].map((value) => ({ value, label: say(`frame-${value ?? "full"}`) }))}
        value={draft.frame}
        onpick={(frame) => onchange({ frame })}
    />
</section>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    @include section;

    .picture {
        width: 60px;
        pointer-events: none;
    }

    .row {
        @include named-switch;
    }

    .numbers {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;

        label {
            @include labelled;

            > .bad {
                color: var(--bad);
            }
        }
    }

    input[type="number"] {
        @include field;

        font-family: var(--font-mono);

        &:invalid {
            border-color: var(--bad);
        }
    }
</style>
