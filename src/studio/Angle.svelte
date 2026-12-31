<script lang="ts">
    import CubeView from "../lib/CubeView.svelte";
    import { CUBE_FRAMES } from "../lib/content/types.ts";
    import type { Facelets } from "../lib/cube/model.ts";
    import { MAX_PITCH } from "../lib/cube/view.ts";
    import Segments from "../lib/Segments.svelte";
    import { CORNERS, isSeenFrom, type CubeDraft } from "./draft.ts";
    import { say } from "./messages.ts";
    import { resultOf } from "./sum.ts";

    interface Props {
        draft: CubeDraft;
        /** The cube at its start, which each angle shows. */
        initial: Facelets;
        faded: readonly number[];
        onchange: (changes: Partial<CubeDraft>) => void;
    }

    let { draft, initial, faded, onchange }: Props = $props();

    const shownAngle = (field: "yaw" | "pitch"): number => Math.round(draft.camera[field] * 10) / 10;

    const angleOf = (corner: string | null) => CORNERS.find((each) => each.corner === corner);

    function turnTo(corner: string | null): void {
        const angle = angleOf(corner);

        if (angle) {
            onchange({ camera: { yaw: angle.yaw, pitch: angle.pitch } });
        }
    }

    /** Shows the angle the cube has afterwards, which is the old one where the text gives none. */
    function enter(input: HTMLInputElement, field: "yaw" | "pitch", step = 0): void {
        setAngle(field, resultOf(input.value) + step);
        input.value = String(shownAngle(field));
    }

    /** Steps with the arrow keys, which a field for numbers would do but one for sums does not. */
    function press(event: KeyboardEvent & { currentTarget: HTMLInputElement }, field: "yaw" | "pitch"): void {
        const step = { ArrowUp: 1, ArrowDown: -1 }[event.key];

        if (step) {
            event.preventDefault();
            enter(event.currentTarget, field, step);
        }
    }

    function setAngle(field: "yaw" | "pitch", value: number): void {
        if (Number.isFinite(value)) {
            const kept = field === "pitch" ? Math.max(-MAX_PITCH, Math.min(MAX_PITCH, value)) : value;

            onchange({ camera: { ...draft.camera, [field]: kept } });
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
                <span>{say(field)}</span>
                <input
                    autocomplete="off"
                    value={shownAngle(field)}
                    onchange={({ currentTarget }) => enter(currentTarget, field)}
                    onkeydown={(event) => press(event, field)}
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
        }
    }

    input {
        @include field;

        font-family: var(--font-mono);
    }
</style>
