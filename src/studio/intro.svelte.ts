import { readSaved, save } from "../lib/storage.ts";

const STORAGE_KEY = "intro";

/** The main places of Studio, in the order that somebody uses them. */
export const STOPS = ["list", "page", "details", "save"] as const;

export type Stop = (typeof STOPS)[number];

/** Which place is being introduced. It comes up by itself only once, and never again after it was closed. */
export const intro = $state<{ at: number | undefined }>({ at: readSaved(STORAGE_KEY) ? undefined : 0 });

export const stopOf = (): Stop | undefined => (intro.at === undefined ? undefined : STOPS[intro.at]);

export const startIntro = (): void => {
    intro.at = 0;
};

export function closeIntro(): void {
    intro.at = undefined;
    save(STORAGE_KEY, "seen");
}
