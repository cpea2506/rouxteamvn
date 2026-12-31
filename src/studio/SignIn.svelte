<script lang="ts">
    import Brand from "../lib/Brand.svelte";
    import Icon from "../lib/Icon.svelte";
    import { dismissible } from "../lib/dismiss.ts";
    import { i18n, setLocale } from "../lib/i18n.svelte.ts";
    import { SITE } from "../lib/identity.ts";
    import { messages } from "../lib/messages.ts";
    import { LOCALES } from "../lib/types.ts";
    import { say } from "./messages.ts";

    interface Props {
        /** Set while nobody is signed in, so there is nothing to go back to. */
        isGate?: boolean;
        /** The address to start with. */
        email?: string;
        /** Signs somebody in, for long if the browser is kept, and returns what is wrong if that fails. */
        onsignin: (email: string, password: string, isKept: boolean) => Promise<string>;
        /** Leads back to where somebody was writing. */
        ondone?: () => void;
    }

    let { isGate = false, email = "", onsignin, ondone }: Props = $props();

    const id = $props.id();

    let dialog = $state<HTMLDialogElement>();
    let name = $state<HTMLInputElement>();
    let field = $state<HTMLInputElement>();
    let address = $derived(email);
    let password = $state("");
    let isKept = $state(false);
    let problem = $state("");
    let isBusy = $state(false);

    /** Asks for the password again over the lesson, which stays as it is. */
    export function ask(): void {
        password = problem = "";
        dialog?.showModal();
        (address ? field : name)?.focus();
    }

    $effect(() => {
        if (isGate && !dialog?.open) {
            ask();
        }
    });

    async function enter(event: SubmitEvent): Promise<void> {
        event.preventDefault();

        if (isBusy) {
            return;
        }

        isBusy = true;
        problem = "";
        problem = await onsignin(address.trim(), password, isKept);
        isBusy = false;

        if (problem) {
            field?.select();
        } else {
            password = "";
            dialog?.close();
            ondone?.();
        }
    }
</script>

<dialog
    bind:this={dialog}
    class={{ gate: isGate }}
    closedby={isGate ? "none" : "closerequest"}
    aria-labelledby={id}
    oncancel={(event) => isGate && event.preventDefault()}
    {@attach dismissible}
>
    <form onsubmit={enter}>
        {#if isGate}
            <Brand href="/"><span>{SITE.name} <span class="muted">Studio</span></span></Brand>
        {/if}
        <h2 {id} aria-level={isGate ? 1 : undefined}>{say(isGate ? "signIn" : "signInAgain")}</h2>
        <label>
            <span>{say("email")}</span>
            <input
                type="email"
                name="email"
                autocomplete="username"
                required
                maxlength="200"
                bind:this={name}
                bind:value={address}
            />
        </label>
        <label>
            <span>{say("password")}</span>
            <input
                type="password"
                name="password"
                autocomplete="current-password"
                required
                aria-invalid={Boolean(problem)}
                aria-describedby={`${id}-problem ${id}-hint`}
                bind:this={field}
                bind:value={() => password, (next) => ((password = next), (problem = ""))}
            />
        </label>
        <div class="notes">
            <p class="note" id={`${id}-hint`}>{say("forgot")}</p>
            <p class="note bad" id={`${id}-problem`} role="status">{problem}</p>
        </div>
        <label class="keep">
            <input type="checkbox" name="keep" bind:checked={isKept} />
            <span>{say("rememberMe")}</span>
        </label>
        <div class="buttons">
            {#if isGate}
                <!-- The settings are behind this page, so the language can be chosen here. -->
                <div class="locales">
                    {#each LOCALES.filter((locale) => locale !== i18n.locale) as locale}
                        <button type="button" class="button ghost" lang={locale} onclick={() => setLocale(locale)}>
                            {messages[locale].language}
                        </button>
                    {/each}
                </div>
            {:else}
                <button type="button" class="button ghost" onclick={() => dialog?.close()}>{say("cancel")}</button>
            {/if}
            <button class="button" disabled={isBusy}>
                <Icon name="sign-in" size={18} />{say(isBusy ? "signingIn" : "signIn")}
            </button>
        </div>
    </form>
</dialog>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    dialog {
        @include dialog(400px);
    }

    // Nothing of Studio shows before somebody is signed in.
    .gate::backdrop {
        background: var(--bg);
        backdrop-filter: none;
    }

    form {
        display: grid;
        gap: 16px;
    }

    label:not(.keep) {
        @include labelled;

        input {
            @include field;
            min-height: $finger;
        }
    }

    .keep {
        @include check;
        min-height: $finger;
        margin-block: -10px;
    }

    // Room for a message of two lines is kept free, so nothing moves when it comes.
    .notes {
        min-height: calc(3 * 1.5 * var(--size-small) + 4px);
        margin-top: -6px;
    }

    .note {
        margin: 0;
        font-size: var(--size-small);
    }

    .bad {
        margin-top: 4px;
    }

    .locales {
        margin-right: auto;
    }

    @include below(360px) {
        .button {
            padding-inline: 14px;
            white-space: nowrap;
        }
    }
</style>
