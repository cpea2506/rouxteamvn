// Checks the 4x4 cube, above all how its moves are written in the lessons.
import { describe, expect, test } from "bun:test";
import { isMove, parseAlg } from "../src/lib/cube/notation.ts";
import { fieldsOf, draftOf, problemOf, resized } from "../src/studio/draft.ts";

const draftFrom = (fields: Record<string, string>) => draftOf(fields);

describe("moves", () => {
    test("only a 4x4 knows them", () => {
        expect(isMove("Rr2", 4)).toBe(true);
        expect(isMove("Rr2")).toBe(false);
        expect(isMove("Rl", 4)).toBe(false);
        expect(parseAlg("r")[0]?.layers).toHaveLength(2);
    });
});

// Known algorithms do what they are for only if a small letter is the inner layer alone.

describe("a cube in the editor", () => {
    const fields = { size: "4", alg: "Rr2 U2 Rr2 Uu2 Rr2 Uu2", hide: "Ubl UFr", view: "45,33.5" };

    test("changes its size and drops what the other cube cannot do", () => {
        const draft = draftFrom({ hide: "UF UB U", alg: "R U | r U", view: "45,33.5" });
        const big = { ...draft, ...resized(draft, 4) };

        expect(fieldsOf(big)).toMatchObject({ size: "4", alg: "R U | r U", view: "45,33.5" });
        // Every edge of a 3x3 is two on a 4x4, and every centre is four.
        expect(big.hidden).toHaveLength(8);
        expect(resized(big, 3).hidden).toEqual(draft.hidden.toSorted((a, b) => a - b));
        expect(problemOf(big)).toBeUndefined();

        const wide = draftFrom(fields);
        const small = { ...wide, ...resized(wide, 3) };

        expect(small.algs).toEqual([]);
        expect(problemOf(small)).toBeUndefined();
    });
});
