<script lang="ts">
    import WaitingPage from "./WaitingPage.svelte";
    import { MAX_TASK, type Task } from "./shared/lessons.ts";
    import { say } from "./messages.ts";
    import { shell } from "./shell.ts";

    const { session, ask } = shell();
    const { task, presence } = session;
    const title = $derived(session.titleOf(session.path) ?? "");

    let isSending = $state(false);

    async function add(event: SubmitEvent): Promise<void> {
        event.preventDefault();

        if (!task.text.trim() || isSending) {
            return;
        }

        isSending = true;

        // What was written stays when it could not be kept.
        if (await session.addTask(task.text, task.isAbout ? session.path : "")) {
            task.text = "";
            task.isAbout = false;
        }

        isSending = false;
    }

    async function remove(item: Task): Promise<void> {
        const isSure = await ask({
            title: say("deleteTaskTitle"),
            text: say("deleteTaskText"),
            yes: say("deleteReport"),
            no: say("cancel"),
        });

        if (isSure) {
            await session.removeTask(item);
        }
    }
</script>

<WaitingPage
    items={session.tasks}
    waiting={presence.tasks}
    lessons={session.menu}
    onload={() => session.loadTasks()}
    onsettle={session.settleTask}
    onremove={remove}
    name={say("tasks")}
    words={{ none: say("tasksNone"), noneDone: say("tasksNoneDone") }}
    canRemove={({ isMine }) => isMine || session.isPublisher}
>
    {#snippet top()}
        <form onsubmit={add}>
            <textarea
                rows="2"
                maxlength={MAX_TASK}
                aria-label={say("taskNew")}
                placeholder={say("taskNew")}
                bind:value={task.text}></textarea>
            <div>
                {#if session.path}
                    <label><input type="checkbox" bind:checked={task.isAbout} />{say("taskAbout", { title })}</label>
                {/if}
                <button type="submit" class="button" disabled={!task.text.trim() || isSending}>{say("taskAdd")}</button>
            </div>
        </form>
    {/snippet}
    {#snippet about({ author })}{" · "}{author}{/snippet}
</WaitingPage>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    form {
        display: grid;
        gap: 12px;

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
