// Checks what a cube fades by itself, where the centres, the way it is held or a step change what is right.
import { describe, expect, test } from "bun:test";
import { buildFigure, cubeSpec } from "../src/lib/content/case.ts";
import type { CubeFields } from "../src/lib/content/types.ts";
import { CubePlayer } from "../src/lib/cube/player.ts";
import { fadesOf, lookOf } from "../src/lib/cube/snapshot.ts";
import { slotOf } from "../src/lib/cube/stickers.ts";
import { draftOf, fieldsOf, resized } from "../src/studio/draft.ts";

const LAST_SIX = ["UF", "UB", "UL", "UR", "DF", "DB"];
const figure = (fields: CubeFields) => buildFigure("a", cubeSpec(fields));

/** Lists which of these pieces still stand out after every move that is given. */
function bright(fields: CubeFields, pieces: readonly string[], movesDone = 0, chosen = 0): string[] {
    const cube = figure(fields);
    const alg = cube.steps ? cube.algs.map((each) => each.alg).join(" ") : (cube.algs[chosen]?.alg ?? "");
    const player = new CubePlayer({ alg, ...lookOf(cube), fades: fadesOf(cube, chosen) });

    player.seek(movesDone);

    const { faded } = player.frame();

    return pieces.filter((piece) => !faded?.[slotOf(piece)]);
}

describe("edges that fade once they are oriented", () => {
    test("leave the case that the algorithm leads to", () => {
        const fields = { alg: "M' U' M U' → 3/1F", scramble: "U M' U M U M' U M", dims: "edges" };

        expect(bright(fields, LAST_SIX)).toEqual(["UB", "DF"]);
        expect(bright(fields, LAST_SIX, 4)).toEqual(["UF", "UL", "UR", "DF"]);
    });

    test("follow the centres, which a slice or a turn of the whole cube moves", () => {
        expect(bright({ scramble: "M'", dims: "edges" }, LAST_SIX)).toEqual([]);
        // F flips its four edges, unless the cube is then held with that face up.
        expect(bright({ scramble: "F z2", dims: "edges" }, ["UF", "DF", "FL", "FR", "UB"])).toEqual([
            "UF",
            "DF",
            "FL",
            "FR",
        ]);
        expect(bright({ scramble: "F x", dims: "edges" }, ["UF", "UB", "UL", "UR"])).toEqual([]);
    });

    test("end as the chosen algorithm leaves them", () => {
        const fields = { alg: "M' U' M' | R", scramble: "M U M", dims: "edges" };

        expect(bright(fields, LAST_SIX, 3, 0)).toEqual([]);
        expect(bright(fields, LAST_SIX, 1, 1)).not.toEqual([]);
    });
});

test("each step is judged when it ends, and not halfway", () => {
    const fields = { alg: "M' U' M' | U", steps: "true", scramble: "U' M U M", dims: "solved" };

    expect(bright(fields, LAST_SIX, 3).length).toBeGreaterThan(0);
    expect(bright(fields, LAST_SIX, 4)).toEqual([]);
});

test("a piece has to pass every check about its kind", () => {
    // U leaves every piece oriented, and R twists corners without flipping an edge.
    expect(bright({ scramble: "U", dims: "edges corners" }, ["UF", "UFR"])).toEqual([]);
    expect(bright({ scramble: "R", dims: "edges corners" }, ["UR", "UFR"])).toEqual(["UFR"]);
    expect(bright({ scramble: "U", dims: "edges corners solved" }, ["UF", "UFR", "DF"])).toEqual(["UF", "UFR"]);
});

test("stickers faded by hand stay faded, and are kept apart from the others", () => {
    const fields = { alg: "R", scramble: "R'", faded: String(slotOf("UF")), dims: "corners" };

    expect(bright(fields, ["UF", "UB"])).toEqual(["UB"]);
    expect(fieldsOf(draftOf(fields))).toMatchObject({ faded: fields.faded, dims: "corners" });
});

test("a 4x4 has no check", () => {
    const draft = draftOf({ dims: "edges" });

    expect(fieldsOf({ ...draft, ...resized(draft, 4) })).not.toHaveProperty("dims");
    expect(figure({ size: "4", dims: "edges" }).cube.faded).toEqual([]);
});
