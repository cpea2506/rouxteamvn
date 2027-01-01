import type { CubeSnapshot, FigureData } from "../content/types.ts";
import { playedAlg } from "../content/algtext.ts";
import { sizeOf, type Facelet, type Facelets } from "./model.ts";
import { parseAlg } from "./notation.ts";
import type { Fade } from "./player.ts";
import type { View } from "./view.ts";

const FACES = new Set(["U", "R", "F", "D", "L", "B"]);

export function snapshotFacelets(snapshot: CubeSnapshot): Facelets {
    return [...snapshot.facelets].map((char): Facelet => (FACES.has(char) ? (char as Facelet) : null));
}

export const faceletString = (facelets: readonly Facelet[]): string =>
    facelets.map((facelet) => facelet ?? ".").join("");

const viewOf = ({ yaw, pitch }: CubeSnapshot): View => ({ yaw, pitch });

/** Returns how a cube looks, the same wherever it is shown. */
export const lookOf = ({ cube, still, loops }: Pick<FigureData, "cube" | "still" | "loops">) => ({
    initial: snapshotFacelets(cube),
    faded: cube.faded,
    arrows: cube.arrows,
    view: viewOf(cube),
    still: Boolean(still),
    mode: still,
    loops,
});

/** Lists what fades anew while a cube plays its steps, or the way that was chosen. */
export function fadesOf({ algs, steps, cube }: FigureData, chosen = 0): Fade[] {
    const played = steps ? algs : algs.slice(chosen, chosen + 1);
    const size = sizeOf(snapshotFacelets(cube));

    return played.flatMap(({ faded }, i) =>
        faded ? [{ after: parseAlg(playedAlg(played.slice(0, i + 1), true), size).length, faded }] : [],
    );
}
