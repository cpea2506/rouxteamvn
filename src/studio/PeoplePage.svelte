<script lang="ts">
    import { tick } from "svelte";
    import Icon from "../lib/Icon.svelte";
    import Skeleton from "../lib/Skeleton.svelte";
    import { dayIn } from "../lib/content/values.ts";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { calledBy } from "../lib/text.ts";
    import Avatar from "./Avatar.svelte";
    import StudioPage from "./StudioPage.svelte";
    import Menu from "../lib/Menu.svelte";
    import { MAX_NAME, ROLES, type Member, type Person, type PersonChange, type Role } from "./lessons.ts";
    import { say } from "./messages.ts";
    import { MIN_PASSWORD, isWeak, newPassword } from "./shared/password.ts";

    interface Props {
        isOpen: boolean;
        /** Everybody who is listed, or nothing while the list is on its way. */
        people: Member[] | undefined;
        /** Address of the person who is signed in. */
        own: string;
        /** Where Studio is on the web, which goes with the password to somebody new. */
        studio: string;
        /** Set on the own computer, whose accounts have to be copied to the web first. */
        isLocal: boolean;
        /** Clears what went wrong before, as another part of the page opens. */
        onclear: () => void;
        onload: () => Promise<void>;
        /** Each of these tells whether it worked. */
        onadd: (person: Person, password: string) => Promise<boolean>;
        onchange: (change: PersonChange, password?: string) => Promise<boolean>;
        /** Asks first, since it cannot be undone. */
        onremove: (person: Person) => Promise<boolean>;
    }

    let { isOpen, people, own, studio, isLocal, onclear, onload, onadd, onchange, onremove }: Props = $props();

    /** The person in the form, with the address they have now, which is empty for somebody new. */
    interface Form extends Person {
        old: string;
        password: string;
        /** Set when only the password changes. */
        isReset: boolean;
    }

    let page = $state<StudioPage>();
    let form = $state<Form>();
    /** The form as it was opened, to tell whether something is half written. */
    let opened = "";
    /** Set when the typed password is easy to guess. */
    let isGuessed = $state(false);
    /** Whose password was set just now. Nobody can read it again later. */
    let letter = $state.raw<Person & { password: string; isNew: boolean }>();
    let isCopied = $state(false);
    let isBusy = $state(false);
    /** Set when no list came, so that it can be asked for again. */
    let hasFailed = $state(false);

    const title = $derived.by(() => {
        if (form) {
            return say(form.isReset ? "resetPassword" : form.old ? "editPerson" : "invite");
        }

        return say(letter ? "invitation" : "people");
    });

    const isWriting = $derived(Boolean(form && JSON.stringify(form) !== opened));
    /** A password only fits the address it was made for. */
    const needsPassword = $derived(
        Boolean(form && (!form.old || form.isReset || form.email.trim().toLowerCase() !== form.old)),
    );
    /** Told before anything is sent, right at the field it is about. */
    const isTaken = $derived.by(() => {
        const address = form?.email.trim().toLowerCase();

        return Boolean(address && address !== form?.old && people?.some(({ email }) => email === address));
    });

    const addressNote = $derived.by(() => {
        if (isTaken) {
            return say("failedPersonExists");
        }

        return form?.old ? say(form.old === own ? "ownAddressHelp" : "newAddressHelp") : "";
    });

    const words = $derived(
        letter
            ? say(letter.isNew ? "inviteText" : "resetText", {
                  name: nameOf(letter),
                  email: letter.email,
                  password: letter.password,
                  address: studio,
              })
            : "",
    );
    const mail = $derived(
        letter
            ? `mailto:${encodeURIComponent(letter.email)}?${Object.entries({
                  subject: say(letter.isNew ? "inviteSubject" : "resetSubject"),
                  body: words,
              })
                  // A mail app shows a plus as it is, so spaces are written the other way.
                  .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
                  .join("&")}`
            : "",
    );

    function nameOf({ name, email }: Person): string {
        return calledBy(name, email);
    }

    function stateOf({ email, isOff, isHere, hasPassword, seen }: Member): string {
        if (isOff) {
            return say("switchedOff");
        }

        if (isHere) {
            return say("hereNow");
        }

        if (!hasPassword && email !== own) {
            return say("noPassword");
        }

        if (seen === null) {
            // Only the web knows whether somebody has signed in there.
            return isLocal ? "" : say("isInvited");
        }

        const [day = "", now] = [seen, Date.now()].map((time) => new Date(time).toLocaleDateString("sv"));

        return day === now ? say("lastToday") : say("lastHere", { day: dayIn(i18n.locale, day) });
    }

    async function load(): Promise<void> {
        hasFailed = false;
        await onload();
        hasFailed = !people;
    }

    /** Leads to the top of the part that opens, since the button that opened it is gone. */
    async function lead(): Promise<void> {
        await tick();
        page?.focus();
    }

    function list(): void {
        form = letter = undefined;
        isGuessed = false;
        onclear();
        void lead();
    }

    function edit(person?: Member, isReset = false): void {
        const { email = "", name = "", role = "editor" } = person ?? {};

        onclear();
        form = { email, name, role, old: email, password: newPassword(), isReset };
        opened = JSON.stringify(form);
        void lead();
    }

    async function keep(event: SubmitEvent): Promise<void> {
        event.preventDefault();

        if (!form || isTaken || isBusy) {
            return;
        }

        const { old, email, name, role, password } = $state.snapshot(form);
        const person = { email: email.trim().toLowerCase(), name, role };
        const { email: address } = person;
        const isTold = needsPassword;

        isGuessed = isTold && isWeak(address, password);

        if (isGuessed) {
            return;
        }

        isBusy = true;

        const isDone = await (old
            ? onchange({ email: old, name, role, ...(address !== old && { address }) }, isTold ? password : undefined)
            : onadd(person, password));

        isBusy = false;

        if (isDone) {
            list();
            isCopied = false;
            letter = isTold ? { ...person, password, isNew: !old } : undefined;
        }
    }

    async function copy(): Promise<void> {
        try {
            await navigator.clipboard.writeText(words);
            isCopied = true;
        } catch {
            // The text is on screen to select, for a browser that does not let a page copy.
        }
    }
</script>

<StudioPage bind:this={page} {title} note={form || letter ? undefined : say("peopleHelp")} {isOpen} onopen={load}>
    {#if form}
        <form id="person" onsubmit={keep}>
            {#if form.isReset}
                <p class="note">{say("resetHelp", { name: nameOf(form) })}</p>
            {:else}
                <label>
                    <span>{say("email")} <span class="star" aria-hidden="true">*</span></span>
                    <input
                        type="email"
                        required
                        maxlength="200"
                        disabled={form.old === own}
                        aria-invalid={isTaken}
                        aria-describedby="person-email"
                        bind:value={form.email}
                    />
                </label>
                <p class={["note", { bad: isTaken }]} id="person-email" role="status">
                    {addressNote}
                </p>
                <label>
                    <span>{say("personName")}</span>
                    <input maxlength={MAX_NAME} bind:value={form.name} />
                </label>
                <label>
                    <span>{say("role")}</span>
                    <select bind:value={() => form!.role, (role: Role) => (form!.role = role)}>
                        {#each ROLES as role}<option value={role}>{say(role)}</option>{/each}
                    </select>
                </label>
                <p class="note">{say(form.role === "publisher" ? "publisherHelp" : "editorHelp")}</p>
            {/if}
            {#if needsPassword}
                <label>
                    <span>{say("password")} <span class="star" aria-hidden="true">*</span></span>
                    <input
                        class="password"
                        required
                        minlength={MIN_PASSWORD}
                        maxlength="200"
                        autocomplete="off"
                        autocapitalize="off"
                        spellcheck="false"
                        aria-invalid={isGuessed}
                        aria-describedby="person-password"
                        bind:value={form.password}
                    />
                </label>
                <p class={["note", { bad: isGuessed }]} id="person-password" role="status">
                    {say(isGuessed ? "passwordWeak" : "passwordMade")}
                </p>
            {/if}
        </form>
    {:else if letter}
        <section role="status">
            <p class="note">{say(letter.isNew ? "inviteReady" : "resetReady", { name: nameOf(letter) })}</p>
            <p class="letter">{words}</p>
            <p class="note">{say("passwordOnce")}</p>
            {#if isLocal}<p class="note bad">{say("pushFirst")}</p>{/if}
        </section>
    {:else}
        {#if people}
            <ul>
                {#each people as person (person.email)}
                    <li class={{ off: person.isOff }}>
                        <Avatar name={nameOf(person)} isIdle={person.isOff} />
                        <p>
                            <strong>{nameOf(person)}</strong>
                            <span>{person.email}</span>
                            <span>{[say(person.role), stateOf(person)].filter(Boolean).join(" · ")}</span>
                        </p>
                        <Menu label={say("morePerson", { name: nameOf(person) })} icon="rest">
                            {#snippet children(close)}
                                <button type="button" class="item" onclick={() => (close(), edit(person))}>
                                    <Icon name="pencil" size={18} />{say("editPerson")}
                                </button>
                                {#if person.email !== own}
                                    {#if !person.isOff}
                                        <button
                                            type="button"
                                            class="item"
                                            onclick={() => (close(), edit(person, true))}
                                        >
                                            <Icon name="key" size={18} />{say("resetPassword")}
                                        </button>
                                    {/if}
                                    <button
                                        type="button"
                                        class="item"
                                        onclick={() => {
                                            close();
                                            void onchange({ email: person.email, isOff: !person.isOff });
                                        }}
                                    >
                                        <Icon name="switch-off" size={18} />
                                        {say(person.isOff ? "switchOn" : "switchOff")}
                                    </button>
                                    <button
                                        type="button"
                                        class="item risky"
                                        onclick={() => (close(), void onremove(person))}
                                    >
                                        <Icon name="trash" size={18} />{say("deletePerson")}
                                    </button>
                                {/if}
                            {/snippet}
                        </Menu>
                    </li>
                {/each}
            </ul>
        {:else if hasFailed}
            <button type="button" class="button ghost" onclick={load}>{say("tryAgain")}</button>
        {:else}
            <Skeleton kind="form" label={say("people")} />
        {/if}
    {/if}
    <div class="buttons">
        {#if form}
            <button type="button" class="button ghost" onclick={list}>{say("cancel")}</button>
            <button
                class="button"
                form="person"
                disabled={isBusy || isTaken || (Boolean(form.old) && !form.isReset && !isWriting)}
            >
                {say(form.isReset ? "resetPassword" : form.old ? "save" : "invite")}
            </button>
        {:else if letter}
            <button type="button" class="button ghost" onclick={list}>{say("back")}</button>
            <a class="button ghost" href={mail}><Icon name="mail" size={18} />{say("openMail")}</a>
            <button type="button" class="button" onclick={copy}>
                <Icon name={isCopied ? "check" : "copy"} size={18} />{say(isCopied ? "copied" : "copyInvite")}
            </button>
        {:else}
            <button type="button" class="button" disabled={!people} onclick={() => edit()}>
                <Icon name="plus" size={18} />{say("invite")}
            </button>
        {/if}
    </div>
</StudioPage>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    ul {
        display: grid;
        gap: 4px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        gap: 14px;
        align-items: center;
        padding: 8px 0;

        &:not(:last-child) {
            border-bottom: 1px solid var(--line);
        }

        p {
            display: grid;
            margin: 0;
            line-height: var(--leading-control);
        }

        span {
            color: var(--muted);
            font-size: var(--size-small);
        }

        strong,
        span {
            overflow-wrap: anywhere;
        }
    }

    .off strong {
        color: var(--muted);
        font-weight: 400;
    }

    .risky {
        color: var(--bad) !important;
    }

    input {
        @include field;
    }

    select {
        @include dropdown;
    }

    .password {
        font-family: var(--font-mono);
    }

    form,
    section {
        display: grid;
        gap: 14px;
        max-width: 520px;
    }

    form .note {
        margin-top: -8px;
        font-size: var(--size-small);

        &:empty {
            display: none;
        }
    }

    section .note {
        margin: 0;
    }

    .letter {
        margin: 0;
        padding: 12px 14px;
        border-radius: var(--radius);
        background: var(--wash);
        overflow-wrap: anywhere;
        white-space: pre-line;
    }

    label {
        @include labelled;
    }

    .buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 24px;
    }
</style>
