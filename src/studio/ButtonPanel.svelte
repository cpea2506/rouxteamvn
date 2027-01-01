<script lang="ts">
    import type { Widgets } from "../lib/content/widgets.ts";
    import Icon from "../lib/Icon.svelte";
    import SettingFields from "./SettingFields.svelte";
    import { BUTTON_FIELDS, removeButton } from "./buttons.ts";
    import { setAttrs } from "./blocks.ts";
    import type { LessonEditor } from "./editor.svelte.ts";
    import type { LessonLink } from "./shared/lessons.ts";
    import { say } from "./messages.ts";
    import { chosenOf } from "./panel.svelte.ts";

    interface Props {
        editor: LessonEditor;
        /** Place of the row in the text. */
        at: number;
        row: Widgets["buttons"];
        lessons: LessonLink[];
    }

    let { editor, at, row, lessons }: Props = $props();

    const chosen = $derived(chosenOf(row));

    const change = (next: Record<string, unknown>) =>
        editor.run(setAttrs(at, { data: { items: row.items.map((item, i) => (i === chosen ? next : item)) } }), false);
</script>

<div id="button">
    {#key chosen}
        <SettingFields
            fields={BUTTON_FIELDS}
            content={{ ...row.items[chosen] }}
            {lessons}
            place={`widget.items.${chosen}.`}
            onchange={change}
        />
    {/key}
</div>

{#if row.items.length > 1}
    <button type="button" class="chip" onclick={() => editor.run(removeButton(chosen), false)}>
        <Icon name="trash" size={16} />{say("remove")}
    </button>
{/if}

<style lang="scss">
    .chip {
        justify-self: start;
    }
</style>
