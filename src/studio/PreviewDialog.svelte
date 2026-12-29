<script lang="ts">
    import type { Snippet } from "svelte";
    import CloseButton from "../lib/CloseButton.svelte";
    import Icon from "../lib/Icon.svelte";
    import Languages from "../lib/Languages.svelte";
    import { dismissible } from "../lib/dismiss.ts";
    import { say } from "./messages.ts";

    interface Props {
        /** Who saved the copy that is shown. */
        author: string | undefined;
        canPublish: boolean;
        onpublish: () => void;
        /** Called once the dialog has faded out, for what it showed to be dropped. */
        onclosed: () => void;
        body?: HTMLElement;
        /** Whether what changed since the copy on the site is marked. */
        isMarking: boolean;
        /** Shows or hides these marks, where there is something to mark. */
        onmark?: () => void;
        /** More buttons for what changed. */
        tools?: Snippet;
        children: Snippet;
    }

    let {
        author,
        canPublish,
        onpublish,
        onclosed,
        body = $bindable(),
        isMarking,
        onmark,
        tools,
        children,
    }: Props = $props();

    const id = $props.id();

    let dialog = $state<HTMLDialogElement>();
    let opener: Element | null = null;

    export function show(from: Element | null): void {
        opener = from;
        dialog?.showModal();
    }

    async function clear(): Promise<void> {
        if (opener instanceof HTMLElement) {
            opener.focus();
        }

        await Promise.allSettled(dialog?.getAnimations().map(({ finished }) => finished) ?? []);

        if (!dialog?.open) {
            onclosed();
        }
    }

    function publish(): void {
        dialog?.close();
        onpublish();
    }

    /** Keeps a link to another page from taking the preview away. */
    function stay(event: MouseEvent): void {
        const anchor = event.target instanceof Element && event.target.closest("a");

        if (anchor && !anchor.target) {
            event.preventDefault();
        }
    }
</script>

<dialog bind:this={dialog} closedby="any" aria-labelledby={id} onclose={clear} {@attach dismissible}>
    <header>
        <h2 {id}>{say(canPublish ? "review" : "preview")}</h2>
        <span class="author" data-tip={say("savedBy", { name: author ?? "" })}>
            <Icon name="people" size={16} />{author}
        </span>
        {#if onmark}
            <div class="tools">
                {@render tools?.()}
                <button
                    type="button"
                    class={["icon-button", { active: isMarking }]}
                    aria-pressed={isMarking}
                    aria-label={say("changes")}
                    data-tip={say("changes")}
                    onclick={onmark}
                >
                    <Icon name="marks" />
                </button>
            </div>
        {/if}
        <div class="actions">
            <Languages />
            {#if canPublish}
                <button type="button" class="button" onclick={publish}>{say("publish")}</button>
            {/if}
        </div>
    </header>
    <CloseButton onclick={() => dialog?.close()} />
    <div class="body" role="none" bind:this={body} onclick={stay}>{@render children()}</div>
</dialog>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    // Nearly as large as the window, so the lesson is laid out as on the site.
    dialog {
        width: min(1240px, calc(100vw - 32px));
        max-width: none;
        max-height: none;
        padding: 0;
        overflow: hidden;

        @include floating-dialog(flex);
        flex-direction: column;
        height: calc(100dvh - 32px);
    }

    header {
        display: flex;
        flex: none;
        gap: 12px;
        align-items: center;
        min-height: 64px;
        padding: 8px 64px 8px 24px;
        border-bottom: 1px solid var(--line);
    }

    h2 {
        margin: 0;
        font-size: var(--size-title);
    }

    .author {
        display: flex;
        gap: 6px;
        align-items: center;
        min-width: 0;
        color: var(--muted);
        font-size: var(--size-small);
        overflow: hidden;
        white-space: nowrap;
    }

    .tools {
        display: flex;
        gap: 4px;
        margin-left: auto;

        :global(.active) {
            @include chosen;
        }

        + .actions {
            margin-left: 0;
        }
    }

    .actions {
        display: flex;
        gap: 8px;
        align-items: center;
        margin-left: auto;

        .button {
            @include small-button;
            font-size: var(--size-control);
        }
    }

    .body {
        flex: 1;
        min-height: 0;
        padding: 40px 32px 80px;
        overflow: auto;
        overscroll-behavior: contain;

        @include paper;
    }

    // Marks change no size, so the lesson keeps the lines it has on the site.
    .body :global(:is(ins, del)) {
        border-radius: 3px;
        text-decoration: none;
        box-decoration-break: clone;
    }

    .body :global(ins) {
        background: color-mix(in srgb, var(--ok) 22%, transparent);
    }

    .body :global(del) {
        background: color-mix(in srgb, var(--bad) 16%, transparent);
        text-decoration: line-through;
    }

    .body :global(:is(.added, .removed)) {
        outline: 3px solid var(--ok);
        outline-offset: 4px;
        border-radius: var(--radius);
    }

    .body :global(.removed) {
        outline-color: var(--bad);
        opacity: 0.6;
    }

    @include narrow {
        dialog {
            inset: 0;
            width: 100vw;
            height: 100dvh;
            margin: 0;
            border: 0;
            border-radius: 0;
        }

        header {
            flex-wrap: wrap;
            gap: 6px 8px;
            padding: 6px 56px 6px 16px;
        }

        // Takes a row of its own below the marks, with the main button in its usual corner.
        .tools + .actions {
            width: 100%;

            .button {
                margin-left: auto;
            }
        }

        h2 {
            display: none;
        }

        .author {
            display: none;
        }

        .body {
            padding: 28px 16px 60px;
        }
    }
</style>
