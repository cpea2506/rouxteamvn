// Compares the turns of this engine with another one, since a mistake of its own would agree with itself.
import { expect, test } from "bun:test";
import { cube3x3x3 } from "cubing/puzzles";
import { applyMoves, solvedFacelets } from "../src/lib/cube/model.ts";
import { parseAlg } from "../src/lib/cube/notation.ts";
import { isSolvedBy } from "../src/lib/cube/solved.ts";

const MOVES = ["U", "D", "L", "R", "F", "B", "M", "E", "S", "r", "u", "f", "x", "y", "z"];
/** More than any two turns need to come back to a solved cube. */
const MOST = 200;

const kpuzzle = await cube3x3x3.kpuzzle();
const held = ["", "x", "x2", "x'", "z", "z'"].flatMap((tilt) => ["", "y", "y2", "y'"].map((turn) => `${tilt} ${turn}`));

const solved = new Set(held.map((alg) => piecesAfter(kpuzzle.algToTransformation(alg.trim()))));

/** Writes where the pieces are, without how centres are turned, which no sticker shows. */
function piecesAfter({ transformationData }: { transformationData: unknown }): string {
    const { EDGES, CORNERS, CENTERS } = transformationData as Record<
        string,
        { permutation: number[]; orientationDelta: number[] }
    >;

    return JSON.stringify([EDGES, CORNERS, CENTERS?.permutation]);
}

/** Returns how often some moves have to be repeated until the cube is solved again. */
function theirOrder(alg: string): number {
    const once = kpuzzle.algToTransformation(alg);
    let all = once;

    for (let times = 1; times < MOST; times += 1) {
        if (solved.has(piecesAfter(all))) {
            return times;
        }

        all = all.applyTransformation(once);
    }

    return MOST;
}

function ourOrder(alg: string): number {
    const moves = parseAlg(alg);
    let state = applyMoves(solvedFacelets(), moves);

    for (let times = 1; times < MOST; times += 1) {
        if (isSolvedBy(state, "")) {
            return times;
        }

        state = applyMoves(state, moves);
    }

    return MOST;
}

test("two turns lead back to a solved cube as often as in cubing.js", () => {
    const pairs = MOVES.flatMap((first) => MOVES.flatMap((second) => [`${first} ${second}`, `${first} ${second}'`]));
    const wrong = pairs.filter((alg) => ourOrder(alg) !== theirOrder(alg));

    expect(wrong).toEqual([]);
});
