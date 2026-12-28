<script lang="ts">
    import { dismissible } from "../lib/dismiss.ts";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { LOCALES, SOURCE, localized, type Localized } from "../lib/types.ts";
    import { inMenuOrder, type LessonLink } from "./lessons.ts";
    import { say } from "./messages.ts";

    interface Props {
        lessons: LessonLink[];
        /** What went wrong, shown in the dialog because it covers the page. */
        problem?: string;
        /** Makes the lesson, and tells whether that worked. */
        oncreate: (title: Localized<string>, parent: string) => Promise<boolean>;
    }

    let { lessons, problem = "", oncreate }: Props = $props();

    const id = $props.id();

    let dialog = $state<HTMLDialogElement>();
    let title = $state<Localized<string>>(localized(() => ""));
    let parent = $state("");

    const levelOf = ({ path }: LessonLink): number => path.split("/").length;

    export function ask(under = ""): void {
        parent = under;
        title = localized(() => "");
        dialog?.showModal();
    }

    async function create(event: SubmitEvent): Promise<void> {
        event.preventDefault();

        if (await oncreate($state.snapshot(title), parent)) {
            dialog?.close();
        }
    }
</script>

<dialog
    bind:this={dialog}
    closedby={Object.values(title).some(Boolean) ? "closerequest" : "any"}
    aria-labelledby={id}
    {@attach dismissible}
>
    <form onsubmit={create}>
        <h2 {id}>{say("newLesson")}</h2>
        {#each LOCALES as locale}
            {const isOriginal = $derived(locale === SOURCE)}
            <label>
                <span>
                    {say(`name-${locale}`)}
                    {#if isOriginal}<span class="star" aria-hidden="true">*</span>{/if}
                </span>
                <input required={isOriginal} maxlength="80" bind:value={title[locale]} />
            </label>
        {/each}
        <label>
            <span>{say("under")}</span>
            <select bind:value={parent}>
                <option value="">{say("topLevel")}</option>
                {#each inMenuOrder(lessons).filter((each) => levelOf(each) < 3) as each (each.path)}
                    <option value={each.path}>
                        {"\u00a0\u00a0".repeat(levelOf(each) - 1)}{each.title[i18n.locale]}
                    </option>
                {/each}
            </select>
        </label>
        {#if problem}<p class="note bad" role="alert">{problem}</p>{/if}
        <div class="buttons">
            <button type="button" class="button ghost" onclick={() => dialog?.close()}>
                {say("cancel")}
            </button>
            <button class="button">{say("create")}</button>
        </div>
    </form>
</dialog>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    dialog {
        @include dialog(420px);

        // The list it belongs to may be out of sight, which would hide this as well.
        visibility: visible;
    }

    form {
        display: grid;
        gap: 16px;
    }

    label {
        @include labelled;
    }

    input {
        @include field;
    }

    select {
        @include dropdown;
    }
</style>
