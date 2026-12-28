// Tells how the stickers of an old cube are torn. Every sticker keeps its damage wherever it goes.
import { kindOf, slotsOf, type CubeSize } from "./model.ts";

type Point = readonly [x: number, y: number];

/** What is left of a sticker, where 1 is half its width and the corners go around. */
type Shape = readonly Point[];

interface Wear {
    shape: Shape;
    /** Degrees that it was stuck on askew. */
    tilt: number;
}

const WHOLE: Shape = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
];

const CHIPPED: Shape = [
    [-1, -1],
    [1, -1],
    [1, 0.42],
    [0.83, 0.55],
    [0.76, 0.78],
    [0.56, 0.86],
    [0.48, 1],
    [-1, 1],
];

/** A corner that came off along an uneven line. */
const RIPPED: Shape = [
    [-1, -1],
    [1, -1],
    [1, -0.12],
    [0.78, 0.04],
    [0.56, 0.1],
    [0.44, 0.36],
    [0.16, 0.48],
    [0.08, 0.72],
    [-0.18, 0.84],
    [-0.26, 1],
    [-1, 1],
];

/** A side that a nail went into. */
const SPLIT: Shape = [
    [-1, -1],
    [1, -1],
    [1, -0.42],
    [0.72, -0.26],
    [0.46, -0.2],
    [0.12, 0.02],
    [0.4, 0.1],
    [0.66, 0.26],
    [1, 0.3],
    [1, 1],
    [-1, 1],
];

/** A strip that is gone along one side. */
const FRAYED: Shape = [
    [-1, -1],
    [0.86, -1],
    [0.76, -0.62],
    [0.82, -0.2],
    [0.66, 0.16],
    [0.62, 0.5],
    [0.4, 0.74],
    [0.36, 1],
    [-1, 1],
];

const CENTRES: readonly Wear[] = [
    { shape: RIPPED, tilt: 8 },
    { shape: SPLIT, tilt: -7 },
    { shape: FRAYED, tilt: 6 },
    { shape: RIPPED, tilt: -9 },
    { shape: CHIPPED, tilt: 7 },
    { shape: SPLIT, tilt: -6 },
];

/** The others in turn, most of which are whole. */
const OTHERS: readonly Shape[] = [WHOLE, CHIPPED, WHOLE, WHOLE, RIPPED, WHOLE, WHOLE, CHIPPED, WHOLE, SPLIT, WHOLE];

const turned = ([x, y]: Point, degrees: number): Point => {
    const angle = (degrees * Math.PI) / 180;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];

    return [x * c - y * s, x * s + y * c];
};

function buildWear(size: CubeSize): Shape[] {
    let centres = 0;
    let others = 0;

    return slotsOf(size).map((slot, i) => {
        const { shape, tilt } =
            kindOf(slot, size) === "centre"
                ? CENTRES[centres++ % CENTRES.length]!
                : { shape: OTHERS[others++ % OTHERS.length]!, tilt: 0 };

        // Quarter turns keep the damage from pointing the same way on every sticker.
        return shape.map((point) => turned(point, tilt + (i % 4) * 90));
    });
}

const WORN = { 3: buildWear(3), 4: buildWear(4) };

/** Returns what is left of the sticker that starts in a slot. */
export const wornShape = (slot: number, size: CubeSize): Shape => WORN[size][slot] ?? WHOLE;
