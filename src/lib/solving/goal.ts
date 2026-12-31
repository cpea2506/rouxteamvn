// What is to be solved, as pieces and the moves that may be used. No solving method is known here.
import { SLOTS, applyMoves, permutationOf, solvedFacelets, type Facelets, type Vec3 } from "../cube/model.ts";
import { parseAlg, type Axis } from "../cube/notation.ts";

/** What Studio keeps of a goal, as names with spaces between them. */
interface GoalText {
    pieces: string;
    placed: string;
    moves: string;
    rarest?: Rarest;
}

/** The few arrangements of a level that a try at random would never find, as numbers of their map. */
export interface Rarest {
    level: number;
    ids: readonly number[];
}

export interface Turn {
    label: string;
    axis: Axis;
    /** Place of its letter in the list of moves, which gives turns that can be swapped one order. */
    order: number;
    /** Where the sticker of each slot goes. */
    to: Uint8Array;
}

export interface Goal {
    /** The same for goals that need the same work. */
    id: string;
    /** Slot of one sticker of each piece when it is solved, which tells its place and how it is turned. */
    pieces: readonly number[];
    /** The ones among them that a scramble leaves alone. */
    placed: readonly number[];
    letters: readonly string[];
    turns: readonly Turn[];
    rarest?: Rarest;
}

const SIDES: Record<string, Vec3> = {
    U: [0, 1, 0],
    D: [0, -1, 0],
    R: [1, 0, 0],
    L: [-1, 0, 0],
    F: [0, 0, 1],
    B: [0, 0, -1],
};

/** Letters of the turns that keep the centres of the left and the right side in place. */
const LETTERS = new Set(["U", "D", "L", "R", "F", "B", "M", "r", "l"]);

/** More would take minutes to search. */
const MOST_PIECES = 10;

const listed = (text: string): string[] => [...new Set(text.split(/[\s,]+/).filter(Boolean))];

/** Returns the slot of the sticker that a piece is followed by, such as the lower one of `DFL`. */
function slotOf(name: string): number | undefined {
    const sides = [...name].map((letter) => SIDES[letter]);
    const [first] = sides;

    if (!first || sides.length < 2 || sides.length > 3 || sides.includes(undefined)) {
        return undefined;
    }

    const position = [0, 1, 2].map((axis) => sides.reduce((sum, side) => sum + (side?.[axis] ?? 0), 0));
    const isAt = (own: Vec3, other: readonly number[]) => own.every((each, axis) => each === other[axis]);
    const slot = SLOTS.findIndex((each) => isAt(each.position, position) && isAt(each.normal, first));

    // Opposite sides cancel each other out and leave the middle of a side.
    return slot >= 0 && kindOf(slot) === sides.length ? slot : undefined;
}

/** Number of sides a piece shows, 2 for an edge and 3 for a corner. */
export const kindOf = (slot: number): number => SLOTS[slot]?.position.filter((each) => each !== 0).length ?? 0;

const cubieOf = (slot: number): string => SLOTS[slot]?.position.join() ?? "";

const turnsOf = (letters: readonly string[]): Turn[] =>
    letters.flatMap((letter, order) =>
        ["", "2", "'"].flatMap((end) =>
            parseAlg(letter + end).map((move): Turn => {
                const to = Uint8Array.from(SLOTS, (_, i) => i);

                for (const [from, next] of permutationOf(move)) {
                    to[from] = next;
                }

                return { label: move.label, axis: move.axis, order, to };
            }),
        ),
    );

/** Reads a goal, unless something in it is missing or unknown. */
export function goalOf({ pieces, placed, moves, rarest }: GoalText): Goal | undefined {
    const letters = listed(moves);
    const slots = listed(pieces).map(slotOf);
    const still = listed(placed).map(slotOf);
    const known = slots.filter((slot) => slot !== undefined);
    const cubies = known.map(cubieOf);

    const isWhole =
        letters.length > 0 &&
        letters.every((letter) => LETTERS.has(letter)) &&
        known.length > 0 &&
        known.length === slots.length &&
        known.length <= MOST_PIECES &&
        new Set(cubies).size === cubies.length &&
        still.every((slot) => slot !== undefined && cubies.includes(cubieOf(slot))) &&
        still.length < slots.length;

    if (!isWhole) {
        return undefined;
    }

    const placedAt = new Set(still.map((slot) => cubieOf(slot ?? 0)));

    return {
        id: [known, still, letters].join("|"),
        pieces: known,
        placed: known.filter((slot) => placedAt.has(cubieOf(slot))),
        letters,
        turns: turnsOf(letters),
        rarest,
    };
}

/** Returns where the pieces are after some moves from the solved cube. */
export function spotsAfter({ pieces }: Pick<Goal, "pieces">, moves: readonly string[]): number[] {
    const maps = parseAlg(moves.join(" ")).map((move) => new Map(permutationOf(move)));

    return pieces.map((slot) => maps.reduce((at, map) => map.get(at) ?? at, slot));
}

/** Returns the middles of sides that a corner and both edges next to it make a square with. */
function middlesOf(pieces: readonly number[]): string[] {
    const cubies = new Set(pieces.map(cubieOf));
    const corners = pieces.filter((slot) => kindOf(slot) === 3).map((slot) => SLOTS[slot]!.position);

    return corners.flatMap((corner) =>
        [0, 1, 2].flatMap((side) => {
            const without = (axis: number): string => corner.map((each, i) => (i === axis ? 0 : each)).join();
            const beside = [0, 1, 2].filter((axis) => axis !== side).map(without);

            return beside.every((edge) => cubies.has(edge))
                ? [corner.map((each, i) => (i === side ? each : 0)).join()]
                : [];
        }),
    );
}

export interface Look {
    initial: Facelets;
    /** Whether most of what is to be solved belongs on the right. */
    isRight: boolean;
}

/** Shows a scramble with only the pieces of the goal, and the middles that belong to them, in colour. */
export function lookAfter({ pieces, placed }: Pick<Goal, "pieces" | "placed">, scramble: readonly string[]): Look {
    const cubies = new Set([...pieces.map(cubieOf), ...middlesOf(pieces)]);
    const open = pieces.filter((slot) => !placed.includes(slot));

    return {
        initial: applyMoves(
            solvedFacelets().map((face, slot) => (cubies.has(cubieOf(slot)) ? face : null)),
            parseAlg(scramble.join(" ")),
        ),
        isRight: open.reduce((sum, slot) => sum + (SLOTS[slot]?.position[0] ?? 0), 0) > 0,
    };
}
