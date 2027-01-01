<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import { MAX_NAME, type Me } from "./shared/lessons.ts";
    import { say } from "./messages.ts";
    import { MIN_PASSWORD, isWeak, newPassword } from "./shared/password.ts";

    interface Props {
        me: Me;
        /** Keeps a new name, and returns what is wrong if that fails. */
        onname: (name: string) => Promise<string>;
        /** Sets another password the same way. */
        onpassword: (old: string, next: string) => Promise<string>;
        onsignout: () => void;
        /** Set while something is half written. */
        isWriting: boolean;
    }

    let { me, onname, onpassword, onsignout, isWriting = $bindable() }: Props = $props();

    let name = $derived(me.name);
    let isKept = $state(false);
    let problem = $state("");

    /** What is typed to change the password, or nothing while nobody does. */
    let words = $state<{ old: string; next: string }>();
    let wrong = $state("");
    let isPasswordSet = $state(false);
    /** Set while the new password is one that Studio made, which has to be seen to be kept. */
    let isMade = $state(false);
    let isBusy = $state(false);

    const isChanged = $derived(name.trim() !== me.name);

    $effect(() => {
        isWriting = isChanged || Boolean(words?.old || words?.next);

        return () => (isWriting = false);
    });

    async function rename(event: SubmitEvent): Promise<void> {
        event.preventDefault();
        problem = await onname(name);
        isKept = !problem;
    }

    async function setPassword(event: SubmitEvent): Promise<void> {
        event.preventDefault();

        if (!words || isBusy) {
            return;
        }

        if (isWeak(me.email, words.next)) {
            wrong = say("passwordWeak");

            return;
        }

        isBusy = true;
        wrong = await onpassword(words.old, words.next);
        isBusy = false;

        if (!wrong) {
            words = undefined;
            isPasswordSet = true;
        }
    }

    function askPassword(): void {
        words = { old: "", next: "" };
        wrong = "";
        isPasswordSet = isMade = false;
    }

    function makePassword(): void {
        if (words) {
            words.next = newPassword();
            wrong = "";
            isMade = true;
        }
    }

    const focus = (field: HTMLElement): void => field.focus();
</script>

<form class="name" onsubmit={rename}>
    <label>
        <span>{say("ownName")}</span>
        <input
            maxlength={MAX_NAME}
            autocomplete="name"
            aria-describedby="own-name"
            bind:value={() => name, (next) => ((name = next), (isKept = false), (problem = ""))}
        />
    </label>
    <button class="chip" disabled={!isChanged}>{say("save")}</button>
    <p class={["note", { bad: problem }]} id="own-name" role="status">
        {problem || say(isKept ? "ownNameKept" : "ownNameHelp")}
    </p>
</form>

<dl>
    <div>
        <dt>{say("email")}</dt>
        <dd>{me.email}</dd>
    </div>
    <div>
        <dt>{say("role")}</dt>
        <dd>{say(me.role)}</dd>
    </div>
</dl>
<p class="note">{say("accountFixed")}</p>

<section>
    <h4>{say("signInPart")}</h4>
    {#if me.canSignOut}
        {#if words}
            <form class="password" onsubmit={setPassword}>
                <!-- Tells a password manager whose password it is. -->
                <input type="text" autocomplete="username" value={me.email} hidden />
                <label>
                    <span>{say("oldPassword")}</span>
                    <input
                        type="password"
                        autocomplete="current-password"
                        required
                        aria-invalid={Boolean(wrong)}
                        aria-describedby="own-password"
                        bind:value={words.old}
                        {@attach focus}
                    />
                </label>
                <label>
                    <span>{say("nextPassword")}</span>
                    <input
                        type={isMade ? "text" : "password"}
                        autocomplete="new-password"
                        required
                        minlength={MIN_PASSWORD}
                        aria-describedby="own-password"
                        bind:value={words.next}
                    />
                </label>
                <p class={["note", { bad: wrong }]} id="own-password" role="status">{wrong || say("passwordRule")}</p>
                <div class="choices">
                    <button class="chip" disabled={isBusy}>{say("changePassword")}</button>
                    <button type="button" class="chip" onclick={makePassword}>{say("makePassword")}</button>
                    <button type="button" class="chip" onclick={() => (words = undefined)}>{say("cancel")}</button>
                </div>
            </form>
        {:else}
            <div class="choices">
                <button type="button" class="chip" onclick={askPassword}>
                    <Icon name="key" size={18} />{say("changePassword")}
                </button>
                <button type="button" class="chip" onclick={onsignout}>
                    <Icon name="sign-out" size={18} />{say("signOut")}
                </button>
            </div>
            <p class="note" role="status">{isPasswordSet ? say("passwordChanged") : ""}</p>
        {/if}
    {:else}
        <p class="note">{say("signInNone")}</p>
    {/if}
</section>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    form {
        display: grid;
        gap: 8px;
        max-width: 440px;
    }

    .name {
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: end;

        .chip {
            min-height: $finger;
        }
    }

    .password {
        gap: 14px;
        width: 100%;
    }

    .choices {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }

    label {
        @include labelled;
    }

    input {
        @include field;
    }

    .chip {
        @include chip;
        display: inline-flex;
        gap: 8px;
        align-items: center;
    }

    .note {
        grid-column: 1 / -1;
        max-width: 34rem;
        margin: 0;
        color: var(--muted);
        font-size: var(--size-small);
        line-height: var(--leading-note);
    }

    .bad {
        color: var(--bad);
    }

    dl {
        display: grid;
        gap: 16px;
        margin: 28px 0 12px;
    }

    dt {
        margin-bottom: 2px;
        color: var(--muted);
        font-size: var(--size-small);
    }

    dd {
        margin: 0;
        overflow-wrap: anywhere;
    }

    section {
        display: grid;
        gap: 10px;
        justify-items: start;
        margin-top: 28px;
        padding-top: 24px;
        border-top: 1px solid var(--line);
    }

    h4 {
        margin: 0;
        font-size: var(--size-control);
    }
</style>
