// Finds the names of edges and corners in a text, such as UL and UBL, and shows where on the cube they are.
import { isInLayer, slotsOf, solvedFacelets, type CubeSize, type Face, type Facelets } from "./model.ts";
import { parseAlg } from "./notation.ts";
import { slotOf, slotsOfPiece } from "./stickers.ts";
import { DEFAULT_VIEW, type View } from "./view.ts";

interface Piece {
    text: string;
    isSpot: boolean;
}

/** Faces with each beside its opposite. */
const FACES = "UDLRFB";

/** A word made of the letters of faces, except the short name of solving blindfolded. */
const WORD = /(?<![\p{L}\p{N}'’])(?!BLD)([UDLRFB]{2,3})(?![\p{L}\p{N}'’])/u;

/** Tells whether the faces meet, since no piece lies on two opposite ones. */
const isSpot = (name: string): boolean =>
    new Set([...name].map((face) => FACES.indexOf(face) >> 1)).size === name.length;

/** Splits a text at the edges and corners it names. */
export const withSpots = (text: string): Piece[] =>
    text
        .split(WORD)
        .map((part, i) => ({ text: part, isSpot: i % 2 === 1 && isSpot(part) }))
        .filter((piece) => piece.text);

export const facesOf = (name: string): Face[] => [...name] as Face[];

/** Returns a cube with colour only at the named place. */
export function cubeWith(name: string): Facelets {
    const lit = new Set(slotsOfPiece(slotOf(name)));

    return solvedFacelets().map((face, i) => (lit.has(i) ? face : null));
}

/** Returns a cube with colour only on the layers that a move turns. */
export function cubeTurning(move: string, size: CubeSize): Facelets {
    const moves = parseAlg(move, size);
    const slots = slotsOf(size);

    return solvedFacelets(size).map((face, i) =>
        moves.some((each) => isInLayer(slots[i]!.position, each)) ? face : null,
    );
}

/** Returns the side to look from, which always has the front in sight. */
export const viewOf = (name: string): View => ({
    ...DEFAULT_VIEW,
    yaw: name.includes("R") ? -DEFAULT_VIEW.yaw : DEFAULT_VIEW.yaw,
});
