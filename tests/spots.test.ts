// Checks which words count as the name of a place on the cube, and what the small cube shows for them.
import { describe, expect, test } from "bun:test";
import { SLOTS } from "../src/lib/cube/model.ts";
import { withMoveSets } from "../src/lib/cube/notation.ts";
import { cubeTurning, cubeWith, withSpots } from "../src/lib/cube/spots.ts";

const spotsIn = (text: string): string[] =>
    withSpots(text)
        .filter((piece) => piece.isSpot)
        .map((piece) => piece.text);

describe("the names of places in a text", () => {
    test("are found beside marks and in either order of their letters", () => {
        expect(spotsIn("Cạnh UL ở vị trí DF, góc (UBL). UF/DB: FD")).toEqual(["UL", "DF", "UBL", "UF", "DB", "FD"]);
    });

    test("are no moves, steps, methods or parts of a word", () => {
        expect(spotsIn("U R U' R2 F' M' UR' R'UF, FB SB LBL BLD ULUR, UD LR, uf Dr 3/1F")).toEqual([]);
    });

    test("leave every letter of the text where it was", () => {
        const text = "UF UR: M’ U2 M’ (FB), cạnh DL.";

        expect(
            withSpots(text)
                .map((piece) => piece.text)
                .join(""),
        ).toBe(text);
    });
});

test("the small cube has colour only at the place", () => {
    const shown = (name: string) =>
        cubeWith(name).flatMap((face, i) => (face ? [`${face} ${SLOTS[i]!.position.join()}`] : []));

    expect(shown("UL").sort()).toEqual(["L -1,1,0", "U -1,1,0"]);
    expect(shown("LU").sort()).toEqual(shown("UL").sort());
    expect(shown("DBR")).toHaveLength(3);
});

test("the small cube of a move has colour only on what turns", () => {
    const coloured = (move: string) => cubeTurning(move).filter(Boolean).length;

    // A side with its edge, a slice, both of them together, and the whole cube.
    expect(["R", "M'", "r2", "x"].map(coloured)).toEqual([9 + 12, 12, 9 + 24, 54]);
    expect(cubeTurning("U").every((face, i) => Boolean(face) === (SLOTS[i]!.position[1] === 1))).toBe(true);
});

describe("the sets of moves in a text", () => {
    test("are found with or without spaces, also beside a bracket", () => {
        expect(withMoveSets("dùng <R, U, M, r> hay (<M,U2>), < R >")).toEqual([
            { text: "dùng " },
            { text: "<R, U, M, r>", moves: ["R", "U", "M", "r"] },
            { text: " hay (" },
            { text: "<M,U2>", moves: ["M", "U2"] },
            { text: "), " },
            { text: "< R >", moves: ["R"] },
        ]);
    });

    test("hold nothing but moves", () => {
        for (const text of ["<R, U, F, D2,...>", "<abc>", "< >", "<(R, U)>", "a < b, c > d"]) {
            expect(withMoveSets(text).filter(({ moves }) => moves)).toEqual([]);
        }
    });
});
