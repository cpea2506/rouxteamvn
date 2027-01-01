// Checks which words count as the name of a place on the cube.
import { describe, expect, test } from "bun:test";
import { withMoveSets } from "../src/lib/cube/notation.ts";
import { withSpots } from "../src/lib/cube/spots.ts";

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
