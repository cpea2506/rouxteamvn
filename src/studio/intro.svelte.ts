/** The main places of Studio, in the order that somebody uses them. */
export const STOPS = ["list", "page", "details", "save"] as const;

export type Stop = (typeof STOPS)[number];

/** Which place is being introduced. */
export const intro = $state<{ at: number | undefined }>({ at: undefined });

export const stopOf = (): Stop | undefined => (intro.at === undefined ? undefined : STOPS[intro.at]);

export const startIntro = (): void => {
    intro.at = 0;
};

export const closeIntro = (): void => {
    intro.at = undefined;
};
