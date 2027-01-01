<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import SettingFields from "./SettingFields.svelte";
    import StudioPage from "./StudioPage.svelte";
    import type { LessonLink } from "./shared/lessons.ts";
    import { say } from "./messages.ts";
    import type { SettingEditor } from "./setting.svelte.ts";
    import { SETTINGS } from "./shared/forms.ts";

    interface Props {
        editor: SettingEditor;
        lessons: LessonLink[];
    }

    let { editor, lessons }: Props = $props();
</script>

{#if editor.path}
    <StudioPage title={say(`page-${editor.path}`)}>
        <!-- A phone has no keys to take back a link that was removed. -->
        <button type="button" class="chip" disabled={!editor.canUndo} onclick={() => editor.step(false)}>
            <Icon name="undo" size={16} />{say("undo")}
        </button>
        <SettingFields
            fields={SETTINGS[editor.path]}
            content={editor.content}
            {lessons}
            onchange={(content, place) => editor.change(content, place)}
        />
    </StudioPage>
{/if}

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .chip {
        @include chip;
        justify-self: start;
    }
</style>
