import { stickers } from "../lib/cube/colors.svelte.ts";
import { Chosen, savedIn } from "../lib/preferences.svelte.ts";
import { readSaved, save } from "../lib/storage.ts";
import { isMac } from "../lib/system.ts";
import {
    PREFERENCES,
    choicesBetween,
    followingOf,
    joinedChoices,
    withChoices,
    type Following,
    type Preferences,
} from "./shared/preferences.ts";
import { store } from "./client.ts";
import { StudioError } from "./shared/lessons.ts";
import { SHORTCUTS, bindShortcuts, habits, keysIn, shortcutsFrom, type Action, type Shortcuts } from "./shortcuts.ts";

const SHORTCUTS_KEY = "shortcuts";
const ACCOUNT_KEY = "account-preferences";

/** What one person set for their own Studio. This browser keeps it, and some of it follows the account. */
class Own extends Chosen<Preferences> {
    shortcuts = $state.raw<Shortcuts>(shortcutsFrom(savedIn(SHORTCUTS_KEY)));

    /** What the account had when this browser last heard of it, or nothing before the first time. */
    private known = $state.raw(readSaved(ACCOUNT_KEY) ? (savedIn(ACCOUNT_KEY) as Following) : undefined);

    /** Choices made here that the account does not have yet. */
    readonly unsent = $derived(this.known ? choicesBetween(this.known, followingOf(this.all)) : {});

    constructor() {
        super(PREFERENCES);
        bindShortcuts(this.shortcuts, isMac);
        stickers.keepsWords = true;
    }

    /** Takes over what the person chose on other computers, except where this one has a newer choice. */
    follow(theirs: Following): void {
        const mine = followingOf(this.all);

        this.change(withChoices(this.all, joinedChoices(this.known, mine, theirs)));
        this.learn(theirs);
    }

    private learn(choices: Following): void {
        this.known = choices;
        save(ACCOUNT_KEY, JSON.stringify(choices));
    }

    /** Sends the new choices to the account. What does not arrive goes along with the next ones. */
    async send(): Promise<void> {
        const next = followingOf(this.all);

        try {
            await store.choose(this.unsent);
            this.learn(next);
        } catch (error) {
            if (!(error instanceof StudioError)) {
                throw error;
            }
        }
    }

    resetAll(): void {
        this.change(this.usual);
        this.setShortcuts(SHORTCUTS);
    }

    setShortcuts(next: Shortcuts): void {
        this.shortcuts = next;
        bindShortcuts(next, isMac);

        const own = Object.entries(next).filter(([action, combo]) => combo !== SHORTCUTS[action as Action]);

        save(SHORTCUTS_KEY, JSON.stringify(Object.fromEntries(own)));
    }

    protected override apply(): void {
        super.apply();
        document.documentElement.dataset.density = this.kept.density;
        habits.selectsPage = this.kept.selects === "page";
    }
}

export const own = new Own();

/** Adds the keys of an action to its name, as they are now. */
export const withKeys = (name: string, action: Action): string => `${name} (${keysOf(action)})`;

export const keysOf = (action: Action): string => keysIn(own.shortcuts[action], isMac).join(isMac ? " " : " + ");

/** Draws cubes as readers will see them for a while. Returns how to go back to the colours chosen here. */
export function showSiteColors(): () => void {
    stickers.isUsual = true;

    return () => {
        stickers.isUsual = false;
    };
}
