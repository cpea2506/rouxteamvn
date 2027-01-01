// Checks what the cube panel stores about stickers, and that the site then shows the same.
import { describe, expect, test } from "bun:test";
import { readArrows, writeArrows } from "../src/lib/content/arrows.ts";
import { buildFigure, cubeSpec, isCubeFields } from "../src/lib/content/case.ts";
import { applyMoves, solvedFacelets } from "../src/lib/cube/model.ts";
import { parseAlg } from "../src/lib/cube/notation.ts";
import { slotOf } from "../src/lib/cube/stickers.ts";
import {
    fieldsOf,
    CORNERS,
    anyArrow,
    isSeenFrom,
    draftOf,
    fadedPlaces,
    inverted,
    problemOf,
    reachOf,
    startOf,
    toggled,
    unsolvedAlgs,
    type CubeDraft,
    type Mark,
    type Scope,
} from "../src/studio/draft.ts";

const draftFrom = (fields: Record<string, string>) => draftOf(fields);

/** Presses a sticker, named by where it is at that moment. */
const press = (draft: CubeDraft, tool: Mark, name: string, scope: Scope = "sticker", movesDone = 0): CubeDraft => ({
    ...draft,
    ...toggled(draft, tool, scope, slotOf(name), movesDone),
});

describe("an arrow", () => {
    const draft = draftFrom({ alg: "R U R'", arrows: "UFL>UFR:grey" });

    test("can be drawn without pointing at the cube, each time between other stickers", () => {
        let drawn: CubeDraft = { ...draft, arrows: [] };

        for (let i = 0; i < 12; i += 1) {
            drawn = { ...drawn, ...anyArrow(drawn) };
        }

        expect(new Set(drawn.arrows.map(({ from, to }) => JSON.stringify([from, to]))).size).toBe(12);
        expect(problemOf(drawn)).toBeUndefined();
    });

    test("keeps a colour without a name, and the name of one that has it", () => {
        const arrows = "UFL>UFR:#12ab9f UBL>UBR:red:bend=30";

        expect(writeArrows(readArrows(arrows))).toBe(arrows);
        expect(writeArrows(readArrows("UFL>UFR:#FF0000"))).toBe("UFL>UFR:red");
    });

    test.each([
        "UFL>UFL:grey",
        "UFL>XX:grey",
        "UFL>UFR:nothing",
        "UFL>UFR:#12ab9",
        "UFL",
        "@-101,0>UF:grey",
        "UFL>UFR:grey:bend=101",
        "UFL>UFR:grey:bend=x",
        "UFL>UFR:grey:heads=three",
        "UFL>UFR:grey:size=1",
    ])("cannot be %s", (arrows) => {
        expect(() => cubeSpec({ arrows })).toThrow();
    });
});

test("a corner is chosen only while the cube is seen from exactly its angle", () => {
    for (const angle of CORNERS) {
        expect(CORNERS.filter((each) => isSeenFrom(angle, each))).toEqual([angle]);
        expect(isSeenFrom({ ...angle, yaw: angle.yaw - 360 }, angle)).toBe(true);
        expect(isSeenFrom({ ...angle, yaw: angle.yaw + 1 }, angle)).toBe(false);
        expect(isSeenFrom({ ...angle, pitch: angle.pitch + 0.5 }, angle)).toBe(false);
    }
});

describe("a press", () => {
    test("reaches both inner layers of a 4x4, which M turns as well", () => {
        const reached = (name: string) => reachOf(draftFrom({ size: "4" }), "layer", slotOf(name, 4), 0);

        expect(reached("UFl")).toHaveLength(32);
        expect(reached("UFL")).toHaveLength(32);
    });
});

describe("steps", () => {
    const fields = {
        alg: "R U | U' R'",
        steps: "true",
        names: "Một | ",
        scramble: "R U R' U'",
        plays: "true",
        frame: "none",
    };

    test("keep their names, also where one has none", () => {
        const draft = draftOf(fields);

        expect(draft.algs.map(({ name }) => name)).toEqual(["Một", ""]);
        expect(fieldsOf(draft)).toMatchObject({ names: "Một | ", plays: "true", frame: "none" });
        expect(buildFigure("a", cubeSpec(fields)).algs.map(({ name }) => name)).toEqual(["Một", undefined]);
    });

    test("have no names once they are ways to choose from", () => {
        expect(fieldsOf({ ...draftOf(fields), isStepped: false })).not.toHaveProperty("names");
    });
});

describe("marks", () => {
    test("are put on the stickers pressed, also halfway through the moves", () => {
        // U takes the front of the top layer to the left.
        const marked = press(draftFrom({ alg: "U" }), "fade", "LU", "sticker", 1);

        expect(fadedPlaces(marked)).toEqual([slotOf("FU")]);
    });

    test("give way to the last one of the two tools", () => {
        const faded = press(draftFrom({}), "fade", "UF");

        expect(press(faded, "grey", "UF")).toMatchObject({ faded: [], hidden: [slotOf("UF")] });
        expect(press(press(faded, "grey", "UF"), "fade", "UF")).toEqual(faded);
    });

    test("may not leave a cube without colours", () => {
        const draft = draftFrom({});

        expect(problemOf({ ...draft, ...inverted(draft, "grey") })).toBe("grey");
        expect(problemOf({ ...draft, ...inverted(draft, "fade") })).toBe("grey");
    });
});

test("has no other start than the moves of a cube", () => {
    expect(isCubeFields({ facelets: "U".repeat(54) })).toBe(false);
});

describe("a scramble", () => {
    const scrambled = applyMoves(solvedFacelets(), parseAlg("R U R'"));

    test("tells which algorithms solve it, also when they turn the whole cube", () => {
        expect(unsolvedAlgs(draftFrom({ scramble: "R U R'", alg: "R U' R' | R U R' | y R U' R'" }))).toEqual([2, 3]);
        expect(unsolvedAlgs(draftFrom({ scramble: "R U R'", alg: "R U' R' y" }))).toEqual([]);
    });

    test("can be left off the page and is still kept", () => {
        const fields = fieldsOf({ ...draftFrom({ scramble: "R U R'" }), showsScramble: false });

        expect(buildFigure("a", cubeSpec(fields)).scramble).toBeUndefined();
        expect(draftFrom(fields)).toMatchObject({ scramble: "R U R'", showsScramble: false });
        expect(startOf(draftFrom(fields))).toEqual(scrambled);
    });
});
