<script lang="ts">
    import { dismissible } from "../lib/dismiss.ts";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { href } from "../lib/router.svelte.ts";
    import type { LessonLink } from "./lessons.ts";
    import { say } from "./messages.ts";

    interface Props {
        onpublish: (lessons: LessonLink[]) => void;
    }

    let { onpublish }: Props = $props();

    const id = $props.id();

    let dialog = $state<HTMLDialogElement>();
    /** What was there when the list opened, so nothing goes online that was not in it. */
    let lessons = $state.raw<LessonLink[]>([]);
    /** Paths of those that go online, which are all of them until somebody leaves one out. */
    let chosen = $state<string[]>([]);

    export function show(waiting: LessonLink[]): void {
        lessons = waiting;
        chosen = waiting.map(({ path }) => path);
        dialog?.showModal();
    }

    function publish(): void {
        dialog?.close();
        onpublish(lessons.filter(({ path }) => chosen.includes(path)));
    }
</script>

<dialog bind:this={dialog} closedby="any" aria-labelledby={id} {@attach dismissible}>
    <h2 {id}>{say("publishAll")}</h2>
    <ul>
        {#each lessons as { path, title, author, published } (path)}
            <li>
                <label class="check">
                    <input
                        type="checkbox"
                        value={path}
                        aria-label={title[i18n.locale] || title.vi}
                        bind:group={chosen}
                    />
                </label>
                <a href={href(path)} onclick={() => dialog?.close()}>{title[i18n.locale] || title.vi}</a>
                <small>{published ? author : `${say("neverOnline")} · ${author}`}</small>
            </li>
        {/each}
    </ul>
    <div class="buttons">
        <button type="button" class="button ghost" onclick={() => dialog?.close()}>{say("cancel")}</button>
        <button type="button" class="button" disabled={!chosen.length} onclick={publish}>
            {say("publishCount", { count: chosen.length })}
        </button>
    </div>
</dialog>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    dialog {
        @include dialog(460px, flex);
        flex-direction: column;
        gap: 16px;
        max-height: calc(100dvh - 32px);
    }

    // Only the list scrolls, so the buttons stay in sight below many lessons.
    ul {
        min-height: 0;
        margin: 0;
        padding: 0;
        overflow: auto;
        overscroll-behavior: contain;
        list-style: none;
    }

    li {
        display: flex;
        gap: 12px;
        align-items: center;
        justify-content: space-between;
        border-bottom: 1px solid var(--line);
    }

    .check {
        @include check;
    }

    a {
        flex: 1;
        padding: 8px 0;
        color: var(--ink);
        overflow-wrap: anywhere;

        @include finger;
    }

    small {
        color: var(--muted);
        font-size: var(--size-small);
    }
</style>
