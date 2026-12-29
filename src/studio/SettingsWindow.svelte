<script lang="ts">
    import { flushSync } from "svelte";
    import { version } from "../../package.json";
    import CloseButton from "../lib/CloseButton.svelte";
    import Icon, { type IconName } from "../lib/Icon.svelte";
    import { dayIn } from "../lib/content/values.ts";
    import { i18n } from "../lib/i18n.svelte.ts";
    import { dismissible } from "../lib/dismiss.ts";
    import { STUDIO_NAME } from "../lib/identity.ts";
    import { href } from "../lib/router.svelte.ts";
    import Account from "./Account.svelte";
    import CubeCard from "./CubeCard.svelte";
    import SettingFields from "./SettingFields.svelte";
    import ShortcutList from "./ShortcutList.svelte";
    import { draftOf, fieldsOf, newCube } from "./draft.ts";
    import { FIRST, GUIDE } from "./guide.ts";
    import type { Me } from "./lessons.ts";
    import { say } from "./messages.ts";
    import { CATEGORIES, FOLLOWING, PREFERENCES, changedIn, type Category, type Preferences } from "./preferences.ts";
    import { own } from "./preferences.svelte.ts";
    import { SHORTCUTS } from "./shortcuts.ts";

    interface Props {
        me: Me | undefined;
        /** Keeps a new name, and returns what is wrong if that fails. */
        onname: (name: string) => Promise<string>;
        /** Sets another password the same way. */
        onpassword: (old: string, next: string) => Promise<string>;
        onsignout: () => void;
        onintro: () => void;
        /** Asks before everything goes back to what it was at first. */
        onrestore: () => void;
    }

    let { me, onname, onpassword, onsignout, onintro, onrestore }: Props = $props();

    type Group = "account" | Category;

    const ICONS: Record<Group, IconName> = {
        account: "person",
        appearance: "sun",
        cubes: "cube",
        keys: "keyboard",
        editing: "pencil",
        access: "access",
        about: "help",
    };
    const GROUPS = Object.keys(ICONS) as Group[];
    const ALG = "r U R' U' r' F R F'";

    const id = $props.id();

    let dialog = $state<HTMLDialogElement>();
    let content = $state<HTMLElement>();
    let row = $state<HTMLElement>();
    let group = $state<Group>("account");
    /** Set as long as it can be seen, so no cube plays behind the page. */
    let isShown = $state(false);
    /** Set while a name is half written, which a press beside the window must not lose. */
    let isWriting = $state(false);

    const names = $derived<readonly (keyof Preferences)[]>(group === "account" ? [] : CATEGORIES[group]);
    const isFollowing = $derived(names.some((name) => (FOLLOWING as readonly string[]).includes(name)));

    const isUsual = $derived(
        !Object.keys(changedIn(Object.fromEntries(names.map((name) => [name, own.all[name]])))).length,
    );
    const isAllUsual = $derived(
        !Object.keys(changedIn(own.all)).length && JSON.stringify(own.shortcuts) === JSON.stringify(SHORTCUTS),
    );

    /** Turns some layers, so the choices show. */
    const sample = newCube("sample");

    sample.fields = fieldsOf({
        ...draftOf(sample.fields),
        algs: [{ text: ALG, alg: ALG, recommended: false, name: "" }],
    });

    /** Opens the window at the group that was open last, or at the one that is asked for. */
    export function show(at: Group = group): void {
        isShown = true;
        choose(at);
        flushSync();
        dialog?.showModal();
        chosen()?.focus();
    }

    const close = (): void => dialog?.close();
    const chosen = () => row?.querySelector<HTMLElement>(`[data-group="${group}"]`);

    function choose(next: Group): void {
        group = next;
        content?.scrollTo(0, 0);
    }

    // Brings the chosen group into sight, where all of them stand in one row.
    $effect(() => {
        if (isShown) {
            chosen()?.scrollIntoView({ block: "nearest", inline: "center" });
        }
    });
</script>

<dialog
    bind:this={dialog}
    closedby={isWriting ? "closerequest" : "any"}
    aria-labelledby={id}
    ontransitionend={() => (isShown = Boolean(dialog?.open))}
    {@attach dismissible}
>
    <div class="window">
        <div class="side">
            <h2 {id}>{say("preferences")}</h2>
            <nav aria-labelledby={id} bind:this={row}>
                {#each GROUPS as each (each)}
                    <button
                        type="button"
                        class={["group", { active: each === group }]}
                        data-group={each}
                        aria-current={each === group ? "true" : undefined}
                        onclick={() => choose(each)}
                    >
                        <Icon name={ICONS[each]} size={18} />
                        {say(`prefs-${each}`)}
                    </button>
                {/each}
            </nav>
        </div>
        <CloseButton onclick={close} />
        <div class="content" bind:this={content}>
            {#if isShown}
                <h3>{say(`prefs-${group}`)}</h3>
                {#if names.length || group === "keys"}
                    <p class="purpose">{say(isFollowing ? "preferencesFollow" : "preferencesNote")}</p>
                {/if}
                {#if group === "account"}
                    {#if me}<Account {me} {onname} {onpassword} {onsignout} bind:isWriting />{/if}
                {:else if group === "keys"}
                    <ShortcutList />
                {:else if group === "about"}
                    <ul>
                        <li>
                            <button type="button" class="chip" onclick={() => (close(), onintro())}>
                                {say("replayIntro")}
                            </button>
                            <span>{say("replayIntroNote")}</span>
                        </li>
                        <li>
                            <a class="chip" href={href(`${GUIDE}/${FIRST}`)} onclick={close}>{say("firstLesson")}</a>
                            <span>{say("firstLessonNote")}</span>
                        </li>
                        <li>
                            <a class="chip" href={href(`${GUIDE}/text`)} onclick={close}>{say("allTools")}</a>
                            <span>{say("allToolsNote")}</span>
                        </li>
                        <li>
                            <button type="button" class="chip" disabled={isAllUsual} onclick={onrestore}>
                                {say("restoreAll")}
                            </button>
                            <span>{say("restoreText")}</span>
                        </li>
                    </ul>
                    <p class="version">{STUDIO_NAME}. {say("version", { version })}</p>
                    {#if me?.backup}
                        {const { day, isLate } = $derived(me.backup)}
                        <p class={["version", { bad: isLate }]}>
                            {day ? say("lastBackup", { day: dayIn(i18n.locale, day) }) : say("noBackup")}
                        </p>
                    {/if}
                {:else}
                    <div class={["form", { beside: group === "cubes" }]}>
                        <div>
                            <SettingFields
                                fields={Object.fromEntries(names.map((name) => [name, PREFERENCES[name]]))}
                                content={{ ...own.all }}
                                onchange={(next) => own.change(next)}
                            />
                        </div>
                        {#if group === "cubes"}
                            <div class="sample" role="group" aria-label={say("sampleCube")}>
                                {#key own.all.cubeView}<CubeCard cube={{ type: "cube", ...sample }} />{/key}
                            </div>
                        {/if}
                    </div>
                {/if}
            {/if}
        </div>
        {#if isShown && names.length}
            <footer>
                <button type="button" class="chip" disabled={isUsual} onclick={() => own.reset(names)}>
                    {say("restore")}
                </button>
            </footer>
        {/if}
    </div>
</dialog>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    // Below this the groups stand in one row above their settings.
    $beside: 760px;

    dialog {
        @include dialog(900px);
        padding: 0;
        overflow: hidden;
    }

    // Keeps its height, so nothing moves when another group is chosen.
    .window {
        position: relative;
        display: grid;
        grid-template: minmax(0, 1fr) auto / 216px minmax(0, 1fr);
        height: min(660px, calc(100dvh - 32px));

        @include below($beside) {
            grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr);
        }
    }

    .side {
        grid-row: 1 / -1;
        min-width: 0;
        padding: 20px 12px;
        border-right: 1px solid var(--line);
        overflow: auto;

        @include below($beside) {
            grid-row: auto;
            padding: 14px 0 0;
            border-right: 0;
            border-bottom: 1px solid var(--line);
        }
    }

    h2 {
        padding: 0 12px 12px;

        @include below($beside) {
            padding-inline: 20px;
        }
    }

    nav {
        display: grid;
        gap: 2px;

        @include below($beside) {
            position: relative;
            display: flex;
            gap: 4px;
            padding: 2px 12px 10px;
            --past: 12px;

            @include sideways(var(--surface));
        }
    }

    .group {
        @include menu-item;
        flex: none;

        &.active {
            @include current;
        }

        @include below($beside) {
            width: auto;
            white-space: nowrap;
        }
    }

    .content {
        padding: 24px 32px 32px;
        overflow: auto;
        overscroll-behavior: contain;

        // Clear of the button that closes the window.
        &:not(:has(> .purpose)) {
            padding-top: 48px;
        }

        @include below($beside) {
            padding: 20px 20px 28px;
        }
    }

    // The chosen group in the list says the same to everybody who sees it.
    h3 {
        @include unseen;
    }

    .purpose {
        margin: 0 40px 24px 0;
        color: var(--muted);
        font-size: var(--size-control);
        line-height: var(--leading-note);
    }

    .chip {
        @include chip;
        text-decoration: none;
    }

    .form {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 28px 32px;
        align-items: start;

        &.beside {
            grid-template-columns: minmax(0, 1fr) 220px;

            @include below(860px) {
                grid-template-columns: minmax(0, 1fr);
            }
        }

        // One below the other, so each setting stands with what is said about it.
        :global(.fields) {
            grid-template-columns: minmax(0, 1fr);
            gap: 24px;
        }

        :global(.fields:has(> .inline)) {
            gap: 8px;
        }
    }

    // Below what scrolls, so it stays where it is in every group.
    footer {
        padding: 16px 32px;
        border-top: 1px solid var(--line);

        @include below($beside) {
            padding-inline: 20px;
        }
    }

    .sample {
        max-width: 260px;

        // Stands alone here, with nothing above it to be told apart from.
        :global(figure) {
            padding-top: 0;
            border-top: 0;
        }
    }

    ul {
        margin: 8px 0 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: grid;
        grid-template-columns: 220px minmax(0, 1fr);
        gap: 8px 24px;
        align-items: center;
        padding: 12px 0;
        border-bottom: 1px solid var(--line);

        @include below($beside) {
            grid-template-columns: minmax(0, 1fr);
        }

        .chip {
            justify-self: start;
        }

        span {
            color: var(--muted);
            font-size: var(--size-control);
            line-height: var(--leading-note);
        }
    }

    .version {
        margin: 24px 0 0;
        color: var(--muted);
        font-size: var(--size-small);

        & + & {
            margin-top: 4px;
        }

        &.bad {
            color: var(--red);
        }
    }
</style>
