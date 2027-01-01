import { sizeOf, type Face, type Facelets } from "./model.ts";
import { PIECES, SOLVED, isFlipped, twistOf } from "./pieces.ts";
import { recentred } from "./solved.ts";

/** A test of one piece, without an answer for a piece of another kind. */
type Test = (slots: readonly number[], colours: readonly Face[]) => boolean | undefined;

/**
 * What can be right about a piece, as seen from the centres, so it holds for every method and
 * however the cube is held. A new kind needs a line here and its name in `messages.ts`.
 */
const TESTS = {
    edges: (slots, colours) => (slots.length === 2 ? !isFlipped(slots, colours) : undefined),
    corners: (slots, colours) => (slots.length === 3 ? twistOf(slots, colours) === 0 : undefined),
    solved: (slots, colours) => slots.every((slot, i) => SOLVED[slot] === colours[i]),
} satisfies Record<string, Test>;

export type Check = keyof typeof TESTS;
export const CHECKS = Object.keys(TESTS) as Check[];

/** Lists the stickers of the pieces that pass every check about their kind, on a 3x3 without grey ones. */
export function rightPlaces(state: Facelets, checks: readonly Check[]): number[] {
    if (sizeOf(state) !== 3) {
        return [];
    }

    const fixed = recentred(state);

    return PIECES.filter(({ slots }) => slots.length > 1).flatMap(({ slots }) => {
        const colours = slots.flatMap((slot) => fixed[slot] ?? []);
        const results = checks.map((check) => TESTS[check](slots, colours)).filter((result) => result !== undefined);

        return results.length && results.every(Boolean) ? slots : [];
    });
}
