// Checks what the cube panel stores about stickers, and that the site then shows the same.
import { describe, expect, test } from "bun:test";
import { buildFigure, cubeSpec, isCubeFields } from "../src/lib/content/case.ts";
import { applyMoves, slotsOf, solvedFacelets } from "../src/lib/cube/model.ts";
import { parseAlg } from "../src/lib/cube/notation.ts";
import { CubePlayer } from "../src/lib/cube/player.ts";
import { snapshotFacelets } from "../src/lib/cube/snapshot.ts";
import { slotOf } from "../src/lib/cube/stickers.ts";
import {
    fieldsOf,
    CORNERS,
    anyArrow,
    arrowBetween,
    isSeenFrom,
    draftOf,
    fadedPlaces,
    inverted,
    marking,
    newCube,
    placeAtStart,
    pointed,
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

    test("reaches the site as it was drawn", () => {
        const fields = fieldsOf({ ...draft, ...pointed(draft, slotOf("UFL"), slotOf("BU")) });

        expect(fields.arrows).toBe("UFL>UFR:grey UFL>BU:grey");
        expect(buildFigure("a", cubeSpec(fields)).cube.arrows).toEqual(draftOf(fields).arrows);
    });

    test("looks like the one before it, and is not drawn twice", () => {
        const bent = draftFrom({ alg: "R U R'", arrows: "UFL>UFR:red:bend=40:width=thick:tip=open" });
        const next = { ...bent, ...pointed(bent, slotOf("UF"), slotOf("DF")) };

        expect(fieldsOf(next).arrows).toEndWith(" UF>DF:red:bend=40:width=thick:tip=open");
        expect(pointed(next, slotOf("UF"), slotOf("DF"))).toEqual({});
        expect(arrowBetween(next, slotOf("UF"), slotOf("DF"))).toBe(1);
    });

    test("starts beside the cube, and stays there through a save", () => {
        const next = { ...draft, ...pointed(draft, { x: -90, y: 40 }, slotOf("UF")) };
        const fields = fieldsOf(next);

        expect(fields.arrows).toEndWith("@-90,40>UF:grey");
        expect(draftOf(fields).arrows).toEqual(next.arrows);
    });

    test("can be drawn without pointing at the cube, each time between other stickers", () => {
        let drawn: CubeDraft = { ...draft, arrows: [] };

        for (let i = 0; i < 12; i += 1) {
            drawn = { ...drawn, ...anyArrow(drawn) };
        }

        expect(new Set(drawn.arrows.map(({ from, to }) => JSON.stringify([from, to]))).size).toBe(12);
        expect(problemOf(drawn)).toBeUndefined();
    });

    test("points at the place a sticker had before the moves", () => {
        const moved = draftFrom({ alg: "U R", start: "solved" });

        expect(placeAtStart(moved, slotOf("UFL"), 1)).toBe(slotOf("UFR"));
    });

    test.each([
        "UFL>UFL:grey",
        "UFL>XX:grey",
        "UFL>UFR:nothing",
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
    const reach = (draft: CubeDraft, scope: Scope, name: string, movesDone = 0) =>
        reachOf(draft, scope, slotOf(name), movesDone);

    test("is about a sticker, its piece, its layer or its colour", () => {
        const draft = draftFrom({ alg: "R U R'" });

        expect(reach(draft, "sticker", "UFR")).toEqual([slotOf("UFR")]);
        expect(reach(draft, "piece", "UFR")).toHaveLength(3);
        expect(reach(draft, "layer", "U")).toHaveLength(21);
        expect(reach(draft, "colour", "U")).toHaveLength(9);
        expect(reach(draftFrom({ size: "4" }), "layer", "UFR")).toHaveLength(32);
    });

    test("follows a colour to where the moves have put it", () => {
        const slots = reach(draftFrom({ alg: "R" }), "colour", "U", 0);

        // The start is one R' away from solved, which leaves two thirds of the top yellow.
        expect(slots.filter((slot) => slot < 0 || solvedFacelets()[slot] === "U")).toHaveLength(6);
        expect(slots).toHaveLength(9);
    });

    test("marks all it is about, and takes the mark off again", () => {
        const draft = draftFrom({ alg: "R U R'" });
        const marked = press(draft, "fade", "L", "layer");

        expect(marked.faded).toHaveLength(21);
        expect(press(marked, "fade", "L", "layer").faded).toEqual([]);
    });

    test("fills in the rest where only some of it is marked", () => {
        const one = press(draftFrom({}), "fade", "UF");

        expect(press(one, "fade", "U", "layer").faded).toHaveLength(21);
    });

    test("picks out both blocks in three presses", () => {
        const sides = press(press(draftFrom({}), "fade", "L", "layer"), "fade", "R", "layer");
        // The top corner is marked by now, so this press takes the mark off its whole layer.
        const blocks = press(sides, "fade", "UFL", "layer");
        const layers = (slot: number) => slotsOf(3)[slot]?.position ?? [0, 0, 0];

        expect(blocks.faded).toHaveLength(26);
        expect(blocks.faded.every((slot) => layers(slot)[0] !== 0 && layers(slot)[1] < 1)).toBe(true);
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
    test("travel with their pieces while the cube plays", () => {
        const { cube } = buildFigure("a", cubeSpec(fieldsOf(press(draftFrom({ alg: "U" }), "fade", "LUF"))));
        const player = new CubePlayer({ alg: "U", initial: snapshotFacelets(cube), faded: cube.faded });
        const placesNow = () => player.frame().faded?.flatMap((mark, slot) => (mark ? [slot] : []));

        expect(placesNow()).toEqual([slotOf("LUF")]);
        player.seek(1);
        expect(placesNow()).toEqual([slotOf("BUL")]);
    });

    test("are kept by their place at the start and read back", () => {
        for (const draft of [draftFrom({ alg: "M' U' M'" }), draftFrom({ scramble: "R U R' F2 M" })]) {
            const marked = press(press(draft, "fade", "FD"), "grey", "RF");

            expect(draftFrom(fieldsOf(marked))).toEqual(marked);
            expect(fieldsOf(marked).faded).toBe(String(slotOf("FD")));
        }
    });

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

    test("can be turned around and cleared", () => {
        const top = press(draftFrom({}), "grey", "U", "colour");
        const rest = { ...top, ...inverted(top, "grey") };

        expect(startOf(rest).filter(Boolean)).toEqual(solvedFacelets().filter((facelet) => facelet === "U"));
        expect({ ...rest, ...marking(rest, "grey", []) }).toEqual(draftFrom({}));
    });

    test("may not leave a cube without colours", () => {
        const draft = draftFrom({});

        expect(problemOf({ ...draft, ...inverted(draft, "grey") })).toBe("grey");
        expect(problemOf({ ...draft, ...inverted(draft, "fade") })).toBe("grey");
    });
});

describe("a new cube", () => {
    const fieldsAfter = (before?: CubeDraft) => newCube("a", before).fields ?? {};

    test("shows every colour when it is the first", () => {
        expect(startOf(draftFrom(fieldsAfter()))).toEqual(solvedFacelets());
    });

    test("looks like the one before it, without its moves", () => {
        const before = press(draftFrom({ alg: "R U R'", view: "-45,20" }), "grey", "L", "layer");
        const made = draftFrom(fieldsAfter(before));

        expect(startOf(made)).toEqual(startOf({ ...before, algs: [] }));
        expect(made).toMatchObject({ camera: before.camera, algs: [] });
    });
});

test("has no other start than the moves of a cube", () => {
    expect(isCubeFields({ facelets: "U".repeat(54) })).toBe(false);
});

describe("a scramble", () => {
    const scrambled = applyMoves(solvedFacelets(), parseAlg("R U R'"));

    test("decides the start, whatever the algorithm is", () => {
        const fields = { scramble: "R U R'", alg: "F" };

        expect(startOf(draftFrom(fields))).toEqual(scrambled);
        expect(snapshotFacelets(buildFigure("a", cubeSpec(fields)).cube)).toEqual(scrambled);
        expect(unsolvedAlgs(draftFrom(fields))).toEqual([1]);
    });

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

    test("is solved by its steps in order", () => {
        const fields = { scramble: "R U R'", alg: "R | U' R'", steps: "true" };

        expect(unsolvedAlgs(draftFrom(fields))).toEqual([]);
        expect(unsolvedAlgs(draftFrom({ ...fields, steps: "" }))).toEqual([1, 2]);
        expect(fieldsOf(draftFrom(fields))).toMatchObject(fields);
        expect(buildFigure("a", cubeSpec(fields)).steps).toBe(true);
    });
});

test("a still picture keeps the way it is drawn", () => {
    const fields = fieldsOf({ ...draftFrom({ alg: "R U R'" }), still: "see-through" });

    expect(buildFigure("a", cubeSpec(fields)).still).toBe("see-through");
    expect(draftFrom(fields).still).toBe("see-through");
    expect(draftFrom({ alg: "R U R'", still: "other" }).still).toBeNull();
    expect(fieldsOf(draftFrom({ alg: "R U R'" }))).not.toHaveProperty("still");
});
