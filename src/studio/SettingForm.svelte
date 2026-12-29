<script lang="ts">
    import SettingFields from "./SettingFields.svelte";
    import StudioPage from "./StudioPage.svelte";
    import type { LessonLink } from "./lessons.ts";
    import { say } from "./messages.ts";
    import type { SettingEditor } from "./setting.svelte.ts";
    import { SETTINGS } from "./settings.ts";

    interface Props {
        editor: SettingEditor;
        lessons: LessonLink[];
    }

    let { editor, lessons }: Props = $props();
</script>

{#if editor.path}
    <StudioPage title={say(`page-${editor.path}`)} isOpen>
        <SettingFields
            fields={SETTINGS[editor.path]}
            content={editor.content}
            {lessons}
            onchange={(content, place) => editor.change(content, place)}
        />
    </StudioPage>
{/if}
