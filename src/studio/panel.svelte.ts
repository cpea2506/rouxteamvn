import { flushSync } from "svelte";
import type { CubeDraft, DraftAlg } from "./draft.ts";

/** What can be chosen about a cube, one topic at a time. The names are those of their texts. */
export const CUBE_TABS = ["setup", "marks", "display"] as const;
export const COLUMN_TABS = ["arrangement", "motion"] as const;
export const PAGE_TABS = ["general", "display", "credits"] as const;

/** The open topics of the panel, which stay the same from one cube to the next. */
export const panel = $state<{
    cube: (typeof CUBE_TABS)[number];
    columns: (typeof COLUMN_TABS)[number];
    page: (typeof PAGE_TABS)[number];
    /** Place of the chosen button in the selected row of buttons. */
    button: number;
}>({ cube: "setup", columns: "arrangement", page: "general", button: 0 });

/** An algorithm that is being typed, with its moves from before. */
export interface SettledAlg extends DraftAlg {
    settled: Pick<DraftAlg, "text" | "alg">;
}

/**
 * Moves with a mistake in them, by cube, with what the cube held meanwhile. They wait here while
 * something else is selected, and no longer count once undo has changed the cube.
 */
export const unfinished = $state<{
    scrambles: Record<string, { text: string; scramble: string; settled: string }>;
    algs: Record<string, { algs: SettledAlg[]; held: string }>;
}>({ scrambles: {}, algs: {} });

/** Returns the algorithms of a cube in a form that can be compared. */
export const heldBy = ({ algs }: Pick<CubeDraft, "algs">): string => JSON.stringify(algs);

export const isUnfinished = (id: string, draft: CubeDraft): boolean =>
    unfinished.scrambles[id]?.scramble === draft.scramble || unfinished.algs[id]?.held === heldBy(draft);

/** Returns the place of the chosen button in a row, which can be shorter than the one before. */
export const chosenOf = (row: { items: readonly unknown[] }): number =>
    Math.max(Math.min(panel.button, row.items.length - 1), 0);

/** Opens the algorithm of the selected cube for typing, and returns its field. */
export function focusAlg(): HTMLTextAreaElement | undefined {
    const field = document.getElementById("alg");

    if (!(field instanceof HTMLTextAreaElement)) {
        return undefined;
    }

    // Drawn at once, since a hidden field cannot take the cursor or the key that is being typed.
    flushSync(() => {
        panel.cube = "setup";
    });
    field.focus({ preventScroll: true });

    return field;
}

/** Leads to the text of the chosen button. */
export function focusButton(): void {
    document.querySelector<HTMLElement>("#button textarea")?.focus({ preventScroll: true });
}
