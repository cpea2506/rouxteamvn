// Tells where the pieces of a cube and their stickers are, and which outline a sticker has in each style.
import {
    kindOf,
    layersOf,
    originsOf,
    outerLayer,
    slotsOf,
    type CubeSize,
    type Origin,
    type Slot,
    type Vec3,
} from "./model.ts";
import { CUBE_STYLES, type CubeStyle } from "./styles.ts";
import { wornShape } from "./wear.ts";

export const STICKER_LIFT = 0.004;
/** Straight lines that a round corner is drawn with. */
const CORNER_STEPS = 6;
/** Every cube is drawn this wide, whatever its size, so they look alike and share their cameras. */
const CUBE_WIDTH = 3;

const scaled = (v: Vec3, by: number): Vec3 => [v[0] * by, v[1] * by, v[2] * by];

export const moved = (v: Vec3, along: Vec3, by: number): Vec3 => [
    v[0] + along[0] * by,
    v[1] + along[1] * by,
    v[2] + along[2] * by,
];

export const cubieWidth = (size: CubeSize) => CUBE_WIDTH / size;

/** Returns the middle of a cubie's face, as drawn. */
export const faceCentre = (position: Vec3, normal: Vec3, size: CubeSize): Vec3 =>
    scaled(moved(position, normal, 0.5), cubieWidth(size));

/** Returns where a plain sticker is drawn, which an arrow to one shares. */
export const stickerPlace = (position: Vec3, normal: Vec3, size: CubeSize) => ({
    centre: moved(faceCentre(position, normal, size), normal, STICKER_LIFT),
    half: CUBE_STYLES.classic.cover * cubieWidth(size),
});

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];

export function faceCorners(center: Vec3, normal: Vec3, half: number): Vec3[] {
    const axes = ([0, 1, 2] as const).filter((a) => normal[a] === 0);
    const [a, b] = axes;

    if (a === undefined || b === undefined) {
        return [];
    }

    return [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
    ].map(([i = 0, j = 0]) => {
        const corner: [number, number, number] = [...center];

        corner[a] += i * half;
        corner[b] += j * half;

        return corner;
    });
}

function buildSides(size: CubeSize): Slot[] {
    const layers = layersOf(size);

    const normals: Vec3[] = [0, 1, 2].flatMap((axis) =>
        [-1, 1].map((sign): Vec3 => [axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0]),
    );

    return layers.flatMap((x) =>
        layers.flatMap((y) =>
            layers.flatMap((z) => normals.map((normal) => ({ position: [x, y, z] as const, normal }))),
        ),
    );
}

const SIDES = { 3: buildSides(3), 4: buildSides(4) };

/** Returns every side of every piece, also those inside the cube. */
export const sidesOf = (size: CubeSize): readonly Slot[] => SIDES[size];

/** Returns the points along a corner that is taken off, up to some way towards its neighbours. */
function cornerPoints(corner: Vec3, before: Vec3, after: Vec3, share: number, steps: number): Vec3[] {
    if (!share) {
        return [corner];
    }

    const start = moved(corner, sub(before, corner), share);
    const end = moved(corner, sub(after, corner), share);

    return Array.from({ length: steps + 1 }, (_, step) => {
        const t = step / steps;

        // A curve that starts at one side, is pulled to the corner and ends at the other side.
        return moved(moved(corner, sub(start, corner), (1 - t) ** 2), sub(end, corner), t ** 2);
    });
}

function buildOutline(slot: Slot, size: CubeSize, { cover, rim, inner, isCut }: CubeStyle): Vec3[] {
    const { position, normal } = slot;
    const half = cover * cubieWidth(size);
    const corners = faceCorners(stickerPlace(position, normal, size).centre, normal, half);
    const reach = half + outerLayer(size) * cubieWidth(size) - STICKER_LIFT;
    const isAtRim = (corner: Vec3) => corner.some((at, axis) => !normal[axis] && Math.abs(at) > reach);

    return corners.flatMap((corner, i) =>
        cornerPoints(
            corner,
            corners.at(i - 1) ?? corner,
            corners[(i + 1) % corners.length] ?? corner,
            isAtRim(corner) ? rim : inner[kindOf(slot, size)],
            isCut ? 1 : CORNER_STEPS,
        ),
    );
}

const outlines = new WeakMap<CubeStyle, Partial<Record<CubeSize, Vec3[][]>>>();

/** Returns the outlines of all stickers, worked out once since a lesson draws them thousands of times. */
function outlinesOf(size: CubeSize, style: CubeStyle): Vec3[][] {
    const known = outlines.get(style) ?? {};

    outlines.set(style, known);

    return (known[size] ??= slotsOf(size).map((slot) => buildOutline(slot, size, style)));
}

const STARTS = { 3: originsOf(3), 4: originsOf(4) };

/** Returns the outlines of all stickers as they are drawn, which pointing at one shares. */
export function stickerOutlines(size: CubeSize, style: CubeStyle, origins = STARTS[size]): Vec3[][] {
    if (!style.isWorn) {
        return outlinesOf(size, style);
    }

    const half = style.cover * cubieWidth(size);

    return slotsOf(size).map(({ position, normal }, i) => {
        const { slot, up }: Origin = origins[i]!;
        const { centre } = stickerPlace(position, normal, size);
        const side = cross(up, normal);

        return wornShape(slot, size).map(([x, y]) => moved(moved(centre, side, x * half), up, y * half));
    });
}
