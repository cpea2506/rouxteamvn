<script lang="ts">
    import type { ComponentProps } from "svelte";
    import WaitingDialog from "./WaitingDialog.svelte";
    import { MAX_TASK, type Task } from "./lessons.ts";
    import { say } from "./messages.ts";

    interface Props extends Pick<
        ComponentProps<typeof WaitingDialog<Task>>,
        "lessons" | "problem" | "onretry" | "onopen" | "onsettle" | "onremove"
    > {
        /** What is to be done, or nothing while it is on its way. */
        tasks: Task[] | undefined;
        /** Whether this person may also delete what others wrote. */
        canRemoveAny: boolean;
        /** Address and name of the lesson that is open, which a task can be about. */
        path: string;
        title: string;
        /** Tells whether the task was kept. */
        onadd: (text: string, path: string) => Promise<boolean>;
    }

    let { tasks, canRemoveAny, path, title, onadd, ...rest }: Props = $props();

    let dialog = $state<{ show: () => void }>();
    let text = $state("");
    let isAbout = $state(false);
    let isSending = $state(false);

    export const show = (): void => dialog?.show();

    async function add(event: SubmitEvent): Promise<void> {
        event.preventDefault();

        if (!text.trim() || isSending) {
            return;
        }

        isSending = true;

        // What was written stays when it could not be kept.
        if (await onadd(text, isAbout ? path : "")) {
            text = "";
            isAbout = false;
        }

        isSending = false;
    }
</script>

<WaitingDialog
    {...rest}
    bind:this={dialog}
    items={tasks}
    name={say("tasks")}
    words={{
        open: say("tasksOpen"),
        done: say("tasksDone"),
        none: say("tasksNone"),
        noneDone: say("tasksNoneDone"),
        settle: say("taskSettle"),
    }}
    canRemove={({ isMine }) => isMine || canRemoveAny}
>
    {#snippet top()}
        <form onsubmit={add}>
            <textarea
                rows="2"
                maxlength={MAX_TASK}
                aria-label={say("taskNew")}
                placeholder={say("taskNew")}
                bind:value={text}></textarea>
            <div>
                {#if path}
                    <label><input type="checkbox" bind:checked={isAbout} />{say("taskAbout", { title })}</label>
                {/if}
                <button type="submit" class="button" disabled={!text.trim() || isSending}>{say("taskAdd")}</button>
            </div>
        </form>
    {/snippet}
    {#snippet about(task)}{" · "}{task.author}{/snippet}
</WaitingDialog>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    form {
        display: grid;
        gap: 12px;
        margin-top: 16px;

        div {
            display: flex;
            gap: 16px;
            align-items: center;
        }
    }

    textarea {
        @include field;

        padding: 8px 12px;
        line-height: var(--leading-note);
        resize: vertical;
    }

    label {
        @include check;
        min-width: 0;
        overflow-wrap: anywhere;
    }

    .button {
        flex: none;
        margin-left: auto;
    }
</style>
