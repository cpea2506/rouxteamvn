<script lang="ts">
    import { untrack } from "svelte";
    import Palette from "../lib/Palette.svelte";
    import { boxOf, chosenSpots, colorSpots, markAttr, setBoxColor, setMark } from "./commands.ts";
    import type { LessonEditor } from "./editor.svelte.ts";
    import { say } from "./messages.ts";
    import Segments from "../lib/Segments.svelte";

    interface Props {
        editor: LessonEditor;
        close: () => void;
    }

    let { editor, close }: Props = $props();

    const PLACES = ["text", "box"] as const;

    const box = $derived(boxOf(editor.state));
    /** Selected text is what a colour is for, while a cursor alone in a box means the box. */
    let place = $state<(typeof PLACES)[number]>(untrack(() => (box && editor.state.selection.empty ? "box" : "text")));

    const spots = $derived(chosenSpots(editor.state));

    const value = $derived(
        place === "box" ? box?.color : (markAttr(editor.state, "color")?.color as string | undefined),
    );

    function pick(color: string | undefined): void {
        editor.run(place === "box" ? setBoxColor(color) : setMark("color", color ? { color } : undefined));
        close();
    }
</script>

{#if box}
    <div class="places">
        <Segments
            options={PLACES.map((value) => ({ value, label: say(value === "box" ? "box" : "letters") }))}
            value={place}
            label={say("colorOf")}
            onpick={(next) => (place = next)}
        />
    </div>
{/if}
<Palette {value} none={place === "box" ? "usualColor" : "noColor"} onpick={pick} />
{#if spots.length}
    <label class="check">
        <input
            type="checkbox"
            bind:checked={
                () => spots.some(({ isPlain }) => !isPlain), (isColored) => editor.run(colorSpots(isColored), false)
            }
        />
        {say("spotColors")}
    </label>
{/if}

<style lang="scss">
    @use "mixins" as *;

    .places {
        margin: 4px;
    }

    .check {
        margin-top: 6px;
        padding: 6px 12px 0;
        border-top: 1px solid var(--line);

        @include check;
    }
</style>
