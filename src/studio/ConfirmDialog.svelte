<script module lang="ts">
    export interface Question {
        title: string;
        text: string;
        /** Name of the button that goes on, which loses something. */
        yes: string;
        no: string;
        /** Another way to go on that loses nothing and stands out for it. Tells whether it worked. */
        also?: { name: string; act: () => Promise<boolean> };
    }
</script>

<script lang="ts">
    import { flushSync } from "svelte";
    import { dismissible } from "../lib/dismiss.ts";

    let dialog = $state<HTMLDialogElement>();
    let question = $state.raw<Question>();
    let answer: ((isSure: boolean) => void) | undefined;

    /** Asks before something is lost, where closing the question means no. */
    export function ask(next: Question): Promise<boolean> {
        answer?.(false);
        question = next;
        // Its buttons must be there first, since opening moves the focus to one of them.
        flushSync();
        dialog?.showModal();

        return new Promise((resolve) => (answer = resolve));
    }

    function settle(isSure: boolean): void {
        answer?.(isSure);
        answer = undefined;
        dialog?.close();
    }
</script>

<dialog
    bind:this={dialog}
    role="alertdialog"
    closedby="any"
    aria-labelledby={question && "question"}
    aria-describedby={question && "question-text"}
    onclose={() => settle(false)}
    {@attach dismissible}
>
    {#if question}
        <h2 id="question">{question.title}</h2>
        <p class="note" id="question-text">{question.text}</p>
        <div class="buttons">
            <!-- First, so it holds the focus and a hasty Enter loses nothing. -->
            <button type="button" class="button ghost" onclick={() => settle(false)}>{question.no}</button>
            <button type="button" class={["button", question.also ? "ghost" : "risky"]} onclick={() => settle(true)}>
                {question.yes}
            </button>
            {#if question.also}
                {const { name, act } = $derived(question.also)}
                <button type="button" class="button" onclick={async () => settle(await act())}>{name}</button>
            {/if}
        </div>
    {/if}
</dialog>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    dialog {
        @include dialog(460px);
    }

    .buttons {
        flex-wrap: wrap;
        margin-top: 24px;
    }

    .button {
        white-space: nowrap;
    }

    .risky {
        border-color: var(--bad);
        background: var(--bad);
    }
</style>
