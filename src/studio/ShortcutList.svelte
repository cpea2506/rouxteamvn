<script lang="ts">
    import Icon from "../lib/Icon.svelte";
    import { say, type StudioKey } from "./messages.ts";
    import { isMac } from "../lib/system.ts";
    import { keysOf, own } from "./preferences.svelte.ts";
    import { ACTIONS, SHORTCUTS, clashOf, comboOf, isModifier, keysIn, type Action } from "./shortcuts.ts";

    const NAMES: Record<Action, StudioKey> = {
        save: "save",
        cube: "addCube",
        undo: "undo",
        redo: "redo",
        bold: "bold",
        italic: "italic",
        text: "style-text",
        h2: "style-h2",
        h3: "style-h3",
        h4: "style-h4",
        moves: "style-moves",
        result: "style-result",
        note: "style-note",
        up: "blockUp",
        down: "blockDown",
    };

    /** Keys with one meaning everywhere, which a change would only make harder to find. */
    const FIXED = [
        ["key-play", ["Space"]],
        ["key-step", ["ArrowLeft", "ArrowRight"]],
        ["key-turn", ["Shift-ArrowLeft", "Shift-ArrowRight", "Shift-ArrowUp", "Shift-ArrowDown"]],
        ["key-start", ["Home"]],
        ["key-indent", ["Tab", "Shift-Tab"]],
        ["key-break", ["Shift-Enter"]],
        ["key-close", ["Escape"]],
    ] as const satisfies [StudioKey, string[]][];

    /** The action whose new keys are being waited for. */
    let waiting = $state<Action>();
    let problem = $state("");

    /** What one of the keys has to be, by the names on this keyboard. */
    const holding = { main: keysIn("Mod", isMac).join(), other: keysIn("Alt", isMac).join() };

    const wordsOf = (combo: string): string => keysIn(combo, isMac).join(isMac ? " " : " + ");

    function ask(action: Action): void {
        waiting = action;
        problem = "";
    }

    function stop(): void {
        waiting = undefined;
        problem = "";
    }

    const set = (action: Action, combo: string): void => {
        own.setShortcuts({ ...own.shortcuts, [action]: combo });
        stop();
    };

    /** Takes the next keys as the new ones, so they do nothing else while they are asked for. */
    function listen(event: KeyboardEvent, action: Action): void {
        // Tab goes on to the next button, as everywhere.
        if (waiting !== action || event.key === "Tab") {
            return;
        }

        event.preventDefault();
        event.stopPropagation();

        if (event.key === "Escape") {
            return stop();
        }

        if (isModifier(event)) {
            return;
        }

        const combo = comboOf(event, isMac);

        if (!combo) {
            problem = say("keysPlain", holding);

            return;
        }

        const clash = clashOf(combo, action, own.shortcuts);

        if (!clash) {
            return set(action, combo);
        }

        problem =
            clash === "taken"
                ? say("keysTaken", { keys: wordsOf(combo) })
                : say("keysUsed", { keys: wordsOf(combo), name: say(NAMES[clash]) });
    }
</script>

{#snippet keys(combos: readonly string[])}
    <span class="keys">
        {#each combos as combo}
            <span class="combo">
                {#each keysIn(combo, isMac) as key}<kbd>{key}</kbd>{/each}
            </span>
        {/each}
    </span>
{/snippet}

<p class="lead">{say("keysNote", holding)}</p>

<h4>{say("ownKeys")}</h4>
<ul>
    {#each ACTIONS as action (action)}
        {const usual = $derived(SHORTCUTS[action])}
        {const isWaiting = $derived(waiting === action)}
        <li>
            <span class="name">{say(NAMES[action])}</span>
            {@render keys([own.shortcuts[action]])}
            <span class="buttons">
                {#if own.shortcuts[action] !== usual}
                    <button
                        type="button"
                        class="icon-button"
                        disabled={Boolean(clashOf(usual, action, own.shortcuts))}
                        aria-label={say("usualKeys", { keys: wordsOf(usual) })}
                        data-tip={say("usualKeys", { keys: wordsOf(usual) })}
                        onclick={() => set(action, usual)}
                    >
                        <Icon name="undo" size={18} />
                    </button>
                {/if}
                <button
                    type="button"
                    class={["chip", { active: isWaiting }]}
                    aria-label={isWaiting
                        ? say("pressKeys")
                        : `${say("changeKeysOf", { name: say(NAMES[action]) })} (${keysOf(action)})`}
                    onclick={() => ask(action)}
                    onkeydown={(event) => listen(event, action)}
                    onblur={() => isWaiting && stop()}
                >
                    {say(isWaiting ? "pressKeys" : "changeKeys")}
                </button>
            </span>
            <p class={["note", { bad: isWaiting && problem }]} role="status">
                {#if isWaiting}{problem || say("pressKeysHelp")}{/if}
            </p>
        </li>
    {/each}
</ul>

<h4>{say("fixedKeys")}</h4>
<ul>
    {#each FIXED as [name, combos] (name)}
        <li><span class="name">{say(name)}</span>{@render keys(combos)}</li>
    {/each}
</ul>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    h4 {
        margin: 28px 0 4px;
        font-size: var(--size-control);
        font-weight: 600;
    }

    ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto minmax(132px, auto);
        gap: 0 16px;
        align-items: center;
        min-height: 48px;
        padding: 5px 0;
        border-bottom: 1px solid var(--line);

        @include narrow {
            grid-template-columns: minmax(0, 1fr) auto;

            .name {
                grid-column: 1 / -1;
            }
        }
    }

    .name {
        overflow-wrap: anywhere;
    }

    .keys {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
    }

    .combo {
        display: flex;
        gap: 4px;
    }

    kbd {
        @include keycap;
    }

    .buttons {
        display: flex;
        gap: 4px;
        align-items: center;
        justify-content: flex-end;
    }

    .chip {
        @include chip;

        &.active {
            @include chosen;
        }
    }

    .note {
        grid-column: 1 / -1;
        margin: 0;
        color: var(--muted);
        font-size: var(--size-small);
        line-height: var(--leading-note);
        text-align: right;

        &.bad {
            color: var(--bad);
        }

        &:empty {
            display: none;
        }
    }

    .lead {
        margin: 0;
        line-height: var(--leading-short);
    }
</style>
