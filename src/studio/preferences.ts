// Lists what people can set for their own Studio. No page of the site ever holds any of it.
import { choice, toggle, type Setting } from "../lib/fields.ts";
import {
    FACES,
    PREFERENCES as SHARED,
    changedFrom,
    preferencesIn,
    type Preferences as Shared,
} from "../lib/preferences.ts";
import type { StudioKey } from "./messages.ts";

export interface Preferences extends Shared {
    density: "roomy" | "compact";
    autosaves: boolean;
    snaps: boolean;
    selects: "text" | "page";
}

/** The form of the settings, where Studio adds its own to those of the site. */
export const PREFERENCES: { [Name in keyof Preferences]: Setting<StudioKey> } = {
    ...SHARED,
    density: { ...choice("density", ["roomy", "compact"], (density) => `density-${density}`), help: "densityHelp" },
    sound: { ...SHARED.sound, help: "soundHelp" },
    textSize: { ...SHARED.textSize, help: "textSizeHelp" },
    autosaves: { ...toggle("autosaves", true), help: "autosavesHelp" },
    snaps: { ...toggle("snaps", true), help: "snapsHelp" },
    selects: { ...choice("selects", ["text", "page"], (what) => `selects-${what}`), help: "selectsHelp" },
};

/** The groups that the settings are in, each on a page of its own. */
export const CATEGORIES = {
    appearance: ["theme", "density"],
    cubes: ["cubeStyle", "cubeFinish", ...FACES, "sound", "volume"],
    keys: [],
    editing: ["autosaves", "snaps", "selects"],
    access: ["textSize", "contrast", "motion"],
    about: [],
} as const satisfies Record<string, (keyof Preferences)[]>;

export type Category = keyof typeof CATEGORIES;

export const preferencesFrom = (saved: unknown): Preferences => preferencesIn<Preferences>(PREFERENCES, saved);

export const USUAL = preferencesFrom({});

export const changedIn = (preferences: Partial<Preferences>): Partial<Preferences> => changedFrom(USUAL, preferences);

/** Choices that a person finds again on every computer. The others depend on its screen, speakers and keyboard. */
export const FOLLOWING = ["cubeStyle", "cubeFinish", ...FACES, ...CATEGORIES.editing] as const;

/** What a person chose of them, without what is as usual. */
export type Following = Partial<Pick<Preferences, (typeof FOLLOWING)[number]>>;

/** Reads choices sent by a browser, where null stands for the usual one. Whatever is not a choice is left out. */
export function followedIn(sent: object): object {
    const given = sent as Record<string, unknown>;
    const known = changedIn(preferencesFrom(sent)) as Record<string, unknown>;

    return Object.fromEntries(
        FOLLOWING.filter((name) => given[name] === null || name in known).map((name) => [name, known[name] ?? null]),
    );
}

/** Returns what went from one state of the choices to the other, where null goes back to the usual one. */
export function choicesBetween(old: Following, next: Following): Record<string, unknown> {
    return Object.fromEntries(
        FOLLOWING.filter((name) => old[name] !== next[name]).map((name) => [name, next[name] ?? null]),
    );
}

/** Sets the choices that follow a person, where one that is missing is the usual one. */
export const withChoices = (preferences: Preferences, choices: Following): Preferences => ({
    ...preferences,
    ...Object.fromEntries(FOLLOWING.map((name) => [name, choices[name] ?? USUAL[name]])),
});

/** Joins what was chosen here and on other computers since `old`, or for the first time without it. */
export const joinedChoices = (old: Following | undefined, mine: Following, theirs: Following): Following =>
    Object.fromEntries(
        FOLLOWING.map((name) => {
            const isMine = old ? mine[name] !== old[name] : !(name in theirs);

            return [name, isMine ? mine[name] : theirs[name]] as const;
        }).filter(([, value]) => value !== undefined),
    );

export const followingOf = (preferences: Preferences): Following =>
    changedIn(Object.fromEntries(FOLLOWING.map((name) => [name, preferences[name]])));
