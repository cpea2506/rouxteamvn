<script lang="ts">
    import { untrack } from "svelte";
    import Palette from "../lib/Palette.svelte";
    import { boxOf, markAttr, setBoxColor, setMark } from "./commands.ts";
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

<style lang="scss">
    .places {
        margin: 4px;
    }
</style>
