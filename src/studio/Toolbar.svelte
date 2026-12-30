<script lang="ts">
    import Icon, { type IconName } from "../lib/Icon.svelte";
    import type { Command } from "prosemirror-state";
    import type { Snippet } from "svelte";
    import type { LessonLink } from "./lessons.ts";
    import { shade } from "../lib/content/palette.ts";
    import ColorMenu from "./ColorMenu.svelte";
    import InsertParts from "./InsertParts.svelte";
    import LinkForm from "./LinkForm.svelte";
    import Menu from "../lib/Menu.svelte";
    import {
        BOXES,
        LINES,
        STYLE_GROUPS,
        alignOf,
        boxOf,
        clearFormat,
        hasMark,
        kindOf,
        markAttr,
        setAlign,
        setMark,
        setStyle,
        styleOf,
        toggleBold,
        toggleBox,
        toggleItalic,
        type Kind,
        type Style,
    } from "./commands.ts";
    import { continueList, indent, listOf, outdent, setListStart, toggleList } from "./lists.ts";
    import type { LessonEditor } from "./editor.svelte.ts";
    import { say, type StudioKey } from "./messages.ts";
    import { stepBack, stepForward } from "./plugins.ts";
    import { keysOf, withKeys } from "./preferences.svelte.ts";
    import { SHORTCUTS, type Action } from "./shortcuts.ts";

    interface Props {
        editor: LessonEditor;
        lessons: LessonLink[];
        oncube: () => void;
        /** Left out where a picture would have nowhere to go. */
        onpicture?: () => void;
        embedMenu: Snippet<[close: () => void]>;
    }

    let { editor, lessons, oncube, onpicture, embedMenu }: Props = $props();

    /** Widths of the bar, in pixels, from which it can show more without a second row. */
    const ROOM = { small: 750, full: 920, lists: 995, words: 1230 };

    const ALIGNMENTS = ["start", "center", "end"] as const;

    const LEVELS = [
        ["indent", indent],
        ["outdent", outdent],
    ] as const;

    let width = $state(0);

    const hasLists = $derived(width >= ROOM.lists);
    const hasWords = $derived(width >= ROOM.words);

    /** The text to tell the look of, which is none until the writer is somewhere in it. */
    const text = $derived(editor.hasCursor ? editor.state : undefined);
    const can = (command: Command): boolean => Boolean(text) && editor.can(command);

    const style = $derived(text && styleOf(text));
    const box = $derived(BOXES.find((each) => each === style));
    const canBox = $derived(BOXES.some((name) => can(toggleBox(name))));
    const kind = $derived(style && kindOf(style));
    const list = $derived(text && listOf(text));
    const canStyle = $derived(can(setStyle("text")));
    /** A page that shows its name as the heading has no place for another one as large. */
    const isOffered = (name: Kind): boolean => name !== "h1" || Boolean(editor.layout?.hides?.includes("title"));
    const align = $derived(text && alignOf(text));
    const canColor = $derived(Boolean(box) || can(setMark("color", { color: "" })));
    const canLink = $derived(can(setMark("link", { href: "" })));
    const isOrdered = $derived(list?.node.type.name === "ordered_list");
    /** Only a numbered list of its own can start at another number. */
    const canCount = $derived(isOrdered && !list?.isInner);
    const color = $derived(text && ((markAttr(text, "color")?.color as string | undefined) ?? boxOf(text)?.color));
    const href = $derived(text && (markAttr(text, "link")?.href as string | undefined));

    /** Whether the name of a style alone does not tell what it is for. */
    const isTold = (name: Kind): name is Exclude<Kind, (typeof LINES)[number]> => !LINES.some((line) => line === name);

    const styleName = (name: Style): string => say(`style-${name}` as StudioKey);

    /** Kinds of text that have keys of their own. */
    const isAction = (name: string): name is Action => name in SHORTCUTS;

    const labelOf = (key: StudioKey): string => (isAction(key) ? withKeys(say(key), key) : say(key));

    const hold = (event: MouseEvent) => event.preventDefault();
</script>

{#snippet action(name: IconName, key: StudioKey, command: Command, isActive = false, isOff = !can(command))}
    <button
        type="button"
        class={["icon-button", { active: isActive }]}
        disabled={isOff}
        aria-pressed={isActive}
        aria-label={labelOf(key)}
        data-tip={labelOf(key)}
        onmousedown={hold}
        onclick={() => editor.run(command)}
    >
        <Icon {name} />
    </button>
{/snippet}

<div
    class={["toolbar", { dense: width < ROOM.full, tight: width < ROOM.small }]}
    role="toolbar"
    aria-label={say("format")}
    bind:clientWidth={width}
>
    <div class="group">
        {@render action("undo", "undo", stepBack, false, !editor.can(stepBack))}
        {@render action("redo", "redo", stepForward, false, !editor.can(stepForward))}
    </div>

    <div class="kinds">
        <Menu
            label={say("style")}
            caption={kind ? styleName(kind) : say(canStyle ? "mixed" : "style")}
            disabled={!canStyle}
        >
            {#snippet children(close)}
                {#each STYLE_GROUPS as { name: group, styles }}
                    <div class="styles" role="group" aria-label={group && say(group)}>
                        {#if group}<p aria-hidden="true">{say(group)}</p>{/if}
                        {#each styles.filter(isOffered) as name}
                            <button
                                type="button"
                                class="item"
                                aria-pressed={kind === name}
                                onclick={() => {
                                    editor.run(setStyle(name));
                                    close();
                                }}
                            >
                                <span class="kind">
                                    <span class={["sample", name]}>{styleName(name)}</span>
                                    {#if isTold(name)}<small>{say(`about-${name}`)}</small>{/if}
                                </span>
                                {#if isAction(name)}<kbd>{keysOf(name)}</kbd>{/if}
                            </button>
                        {/each}
                    </div>
                {/each}
            {/snippet}
        </Menu>
    </div>

    <div class="group">
        {@render action("bold", "bold", toggleBold, Boolean(text && hasMark(text, "strong")))}
        {@render action("italic", "italic", toggleItalic, Boolean(text && hasMark(text, "em")))}
        <Menu label={say("color")} icon="color" fill={shade(color)} disabled={!canColor}>
            {#snippet children(close)}<ColorMenu {editor} {close} />{/snippet}
        </Menu>
        <Menu label={say("link")} icon="link" isActive={Boolean(href)} disabled={!canLink}>
            {#snippet children(close)}
                <LinkForm
                    {href}
                    {lessons}
                    onapply={(next) => {
                        editor.run(setMark("link", next ? { href: next } : undefined));
                        close();
                    }}
                />
            {/snippet}
        </Menu>
        {@render action("clear", "clear", clearFormat)}
    </div>

    <div class="group">
        <Menu label={say("align")} icon={`align-${align ?? "start"}`} disabled={!align}>
            {#snippet children(close)}
                {#each ALIGNMENTS as name}
                    <button
                        type="button"
                        class="item"
                        aria-pressed={align === name}
                        onclick={() => {
                            editor.run(setAlign(name));
                            close();
                        }}
                    >
                        <Icon name={`align-${name}`} size={18} />{say(`align-${name}`)}
                    </button>
                {/each}
            {/snippet}
        </Menu>
        {@render action("bullets", "bullets", toggleList("bullet_list"), list?.node.type.name === "bullet_list")}
        {@render action("numbers", "numbers", toggleList("ordered_list"), isOrdered)}
        {#if hasLists}
            {@render action("outdent", "outdent", outdent)}
            {@render action("indent", "indent", indent)}
        {/if}
        {#if hasLists ? canCount : list}<Menu label={say(hasLists ? "startAt" : "listOptions")} icon="chevron" isNarrow>
                {#snippet children(close)}
                    {#each hasLists ? [] : LEVELS as [name, command]}
                        <button
                            type="button"
                            class="item"
                            disabled={!editor.can(command)}
                            onclick={() => {
                                editor.run(command);
                                close();
                            }}
                        >
                            <Icon {name} size={18} />{say(name)}
                        </button>
                    {/each}
                    {#if canCount}<div class="form">
                            <label>
                                <span>{say("startAt")}</span>
                                <input
                                    type="number"
                                    min="1"
                                    value={list?.node.attrs.order ?? 1}
                                    oninput={({ currentTarget: { valueAsNumber } }) =>
                                        valueAsNumber >= 1 &&
                                        editor.run(setListStart(Math.floor(valueAsNumber)), false)}
                                />
                            </label>
                            <button
                                type="button"
                                class="chip"
                                disabled={!editor.can(continueList)}
                                onclick={() => {
                                    editor.run(continueList);
                                    close();
                                }}
                            >
                                {say("continueList")}
                            </button>
                        </div>{/if}
                {/snippet}
            </Menu>{/if}
    </div>

    <div class="group">
        <Menu
            label={say("box")}
            chosen={box && styleName(box)}
            icon={box ?? "note"}
            word={width < ROOM.small ? undefined : say("box")}
            isActive={Boolean(box)}
            disabled={!canBox}
        >
            {#snippet children(close)}
                {#each BOXES as name}
                    <button
                        type="button"
                        class="item"
                        aria-pressed={box === name}
                        onclick={() => {
                            editor.run(toggleBox(name));
                            close();
                        }}
                    >
                        <Icon {name} size={18} />{styleName(name)}<kbd>{keysOf(name)}</kbd>
                    </button>
                {/each}
            {/snippet}
        </Menu>
    </div>

    <div class="group inserts" role="group" aria-label={say("insert")}>
        {#each [["cube", oncube], ["picture", onpicture]] as const as [name, onadd]}
            {#if onadd}
                <button
                    type="button"
                    class={["icon-button", { worded: hasWords }]}
                    aria-label={labelOf(name)}
                    data-tip={labelOf(name)}
                    onmousedown={hold}
                    onclick={onadd}
                >
                    <Icon {name} />{hasWords ? say(name) : ""}
                </button>
            {/if}
        {/each}
        <Menu label={say("embed")} icon="embed" word={hasWords ? say("embedShort") : undefined}>
            {#snippet children(close)}{@render embedMenu(close)}{/snippet}
        </Menu>
        <Menu label={say("parts")} icon={width < ROOM.full ? undefined : "part"} word={say("parts")}>
            {#snippet children(close)}<InsertParts {editor} {close} />{/snippet}
        </Menu>
    </div>
</div>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    // Always one row, which slides where it has no room.
    .toolbar {
        display: flex;
        --gap: 17px;
        --button: 36px;
        gap: 4px var(--gap);
        align-items: center;

        @include sideways;

        > * {
            flex: none;
        }

        &.dense {
            --gap: 9px;
            --button: 34px;

            @include below(1490px) {
                --button: 32px;
            }

            @include below($tree) {
                --button: 30px;
            }

            &.tight {
                --gap: 7px;
                --button: 30px;
            }

            // Its padding goes first, so that the word stays.
            :global(> .group > .worded) {
                padding-inline: 6px;
            }
        }

        @include touch {
            &,
            &.dense {
                --button: #{$finger};
            }
        }
    }

    // Closer together on a small laptop, which keeps all of the bar in sight there.
    @include below(1490px) {
        .toolbar {
            margin-inline: -8px;
        }

        .kinds.kinds :global(> button) {
            width: 7rem;
        }
    }

    .toolbar.tight .kinds :global(> button) {
        width: 6.75rem;
    }

    @include below($tree) {
        .toolbar {
            --gap: 9px;
        }
    }

    @include below($panel) {
        .toolbar {
            --past: 10px;
            margin-inline: -10px;
            padding-inline: 10px;
        }
    }

    .group {
        display: flex;
        gap: 2px;
        align-items: center;
    }

    // A line between the groups tells what belongs together, which space alone did not.
    .group + .group,
    .kinds + .group,
    .group + .kinds {
        position: relative;

        &::before {
            content: "";
            position: absolute;
            top: 8px;
            bottom: 8px;
            left: calc(var(--gap) / -2);
            width: 1px;
            background: var(--line);
        }
    }

    // Marked global to reach the buttons that open a menu, which another component draws.
    // What stays chosen has soft corners, and what only acts is round.
    .group :global(> .icon-button[aria-pressed]) {
        border-radius: var(--radius-small);
    }

    .group :global(> .icon-button.worded) {
        display: inline-flex;
        gap: 6px;
        width: auto;
        padding-inline: 10px;
        font-size: var(--size-control);
    }

    // What is added stands apart at the far end, so both ends of the bar are easy to find.
    .inserts {
        margin-left: auto;
    }

    // Belongs to the list button before it, so it stands closer and thinner than a tool of its own.
    .group :global(> .icon-button.narrow) {
        width: 22px;
        margin-left: -4px;

        @include touch {
            width: 32px;
            min-width: 0;
        }
    }

    .group :global(> .icon-button.active) {
        @include chosen;
    }

    input {
        @include field;
    }

    // As wide as its longest name, so the buttons beside it stay where they are.
    .kinds :global(> button) {
        width: 8rem;
    }

    .styles + .styles {
        margin-top: 6px;
        padding-top: 6px;
        border-top: 1px solid var(--line);
    }

    .styles p {
        margin: 0;
        padding: 6px 12px 2px;
        color: var(--muted);
        font-size: var(--size-small);
    }

    .kind {
        display: grid;
        flex: 1;
        justify-items: start;
    }

    small {
        color: var(--muted);
        font-size: var(--size-small);
    }

    // Each kind of text is shown the way it looks in the lesson, only smaller.
    .sample {
        &.h2 {
            font-size: var(--size-heading);
            font-weight: 600;
        }

        &.h3 {
            font-size: var(--size-title);
            font-weight: 600;
        }

        &.h4 {
            font-weight: 600;
        }

        &.label {
            font-weight: 600;
        }
    }

    .sample.h1 {
        font-size: var(--size-heading);
        font-weight: 600;
    }

    .sample:is(.kicker, .caption) {
        font-size: var(--size-small);
    }

    .sample.badge {
        margin-block: 2px;
        padding: 2px 12px;
        border-radius: var(--radius-full);
        background: color-mix(in srgb, currentColor 12%, transparent);
    }

    // The chosen one is written on a dark ground, where grey is hard to read.
    [aria-pressed="true"] small {
        color: inherit;
    }

    .sample.big {
        font-size: var(--size-heading);
        font-weight: 600;
        letter-spacing: -0.03em;
    }

    kbd {
        margin-left: auto;
        padding-left: 24px;
        color: var(--muted);
        font: var(--size-tiny) var(--font-mono);

        [aria-pressed="true"] > & {
            color: inherit;
        }

        @include touch {
            display: none;
        }
    }

    label {
        @include labelled;
    }

    .chip {
        @include chip;
    }
</style>
