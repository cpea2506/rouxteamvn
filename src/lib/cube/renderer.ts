import type { Move } from "./notation.ts";
import {
    isInLayer,
    rotateAngle,
    sizeOf,
    slotsOf,
    type Face,
    type Facelet,
    type Facelets,
    type Origin,
    type Vec3,
} from "./model.ts";
import {
    STICKER_LIFT,
    cubieWidth,
    dot,
    faceCentre,
    faceCorners,
    moved,
    sidesOf,
    stickerOutlines,
    sub,
} from "./geometry.ts";
import { CUBE_STYLES, type CubeStyle } from "./styles.ts";
import type { View } from "./view.ts";

export interface Frame {
    state: Facelets;
    /** Stickers to fade so the others stand out, laid out like `state` so they travel with it. */
    faded?: Facelets;
    /** Where each sticker came from, without which a worn one has the damage of its place. */
    origins?: readonly Origin[];
    /** The move being animated and how far it has turned (0..1), if any. */
    move?: Move;
    fraction?: number;
}

export type StickerColors = Readonly<Record<Face, string>>;

// Flat colours taken from the diagrams on the original site.
export const STICKER_COLORS: StickerColors = {
    U: "#f5d90a",
    D: "#ffffff",
    L: "#d92f1f",
    R: "#ff8a1c",
    F: "#5fd23a",
    B: "#2f6fdc",
};

export const MASKED_COLOR = "#3a3a3a";
/** Brightness below which a sticker looks like a masked one. */
const MIN_BRIGHTNESS = 0x66;

const channelOf = (hex: string, i: number): number => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);

export const looksMasked = (color: string): boolean => [0, 1, 2].every((i) => channelOf(color, i) < MIN_BRIGHTNESS);

const PLASTIC_COLOR = "#0d0d0d";
/** How much darker plastic is than the colour it was made in, as the gaps between pieces show. */
const BODY_SHADE = 0.34;

// A faded sticker is darkened, not greyed, because grey would make all colours alike.
const FADE_AMOUNT = 0.62;
/**
 * Camera distance in cube units, the same for every cube. A closer one pinches the far side, and
 * without perspective the far side seems to swell.
 */
const CAMERA_DISTANCE = 24;
/** Distance from the cube centre to its farthest corner, in cube units. */
const CORNER_REACH = 2.6;
const FIT_MARGIN = 1.05;
// Perspective enlarges near corners, so they need more room than the cube itself.
const SPAN = 2 * CORNER_REACH * (CAMERA_DISTANCE / (CAMERA_DISTANCE - CORNER_REACH)) * FIT_MARGIN;
const CAMERA: Vec3 = [0, 0, CAMERA_DISTANCE];

function mixColors(color: string, towards: string, amount: number): string {
    const mixed = [0, 1, 2].map((i) => Math.round(channelOf(color, i) * (1 - amount) + channelOf(towards, i) * amount));

    return `#${mixed.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export const stickerColor = (facelet: Facelet, isFaded = false, colors = STICKER_COLORS): string => {
    if (!facelet) {
        return MASKED_COLOR;
    }

    const color = colors[facelet];

    return isFaded ? mixColors(color, PLASTIC_COLOR, FADE_AMOUNT) : color;
};

interface Polygon {
    points: [number, number][];
    depth: number;
    fill: string;
    alpha: number;
    /** Line-only drawing, so a face can be seen through. */
    outline: boolean;
}

interface FaceStyle {
    alpha: number;
    /** Alpha of the face when it points away from the camera, and such faces draw only if set. */
    backAlpha?: number;
    outline?: boolean;
}

const SOLID: FaceStyle = { alpha: 1 };

// See-through style where grey stickers become glass and coloured ones show from both sides.
const GLASS_PLASTIC: FaceStyle = { alpha: 0.5, outline: true };
const GLASS_MASKED: FaceStyle = { alpha: 0.14 };
const GLASS_COLOURED: FaceStyle = { alpha: 1, backAlpha: 0.6 };

interface DrawOptions {
    seeThrough?: boolean;
    colors?: StickerColors;
    style?: CubeStyle;
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

export function toView(v: Vec3, view: View): Vec3 {
    return rotateAngle(rotateAngle(v, 1, toRadians(view.yaw)), 0, toRadians(view.pitch));
}

/** Returns the camera that drawing and pointing share, so a click lands on what is drawn. */
export function cameraOf(cssSize: number) {
    const unit = cssSize / SPAN;

    const project = ([x, y, z]: Vec3): [number, number] => {
        const k = CAMERA_DISTANCE / (CAMERA_DISTANCE - z);

        return [cssSize / 2 + x * unit * k, cssSize / 2 - y * unit * k];
    };

    return { position: CAMERA, project, unit };
}

export function drawCube(
    ctx: CanvasRenderingContext2D,
    cssSize: number,
    view: View,
    frame: Frame,
    { seeThrough = false, colors, style: cubeStyle = CUBE_STYLES.classic }: DrawOptions = {},
): void {
    const { position: camera, project } = cameraOf(cssSize);
    const angle = frame.move ? (frame.fraction ?? 0) * frame.move.turns * (Math.PI / 2) : 0;
    const animating = Boolean(frame.move) && angle !== 0;

    const place = (point: Vec3, moving: boolean): Vec3 =>
        toView(moving && frame.move ? rotateAngle(point, frame.move.axis, angle) : point, view);

    const size = sizeOf(frame.state);
    const plasticHalf = cubieWidth(size) / 2;
    const polygons: Polygon[] = [];
    const plasticStyle = seeThrough ? GLASS_PLASTIC : SOLID;

    const pushFace = (
        center: Vec3,
        normal: Vec3,
        outline: Vec3[],
        offset: number,
        moving: boolean,
        fill: string,
        style: FaceStyle = SOLID,
    ) => {
        const lifted = moved(center, normal, offset);
        const placedNormal = place(normal, moving);
        const placedCenter = place(lifted, moving);
        const facing = dot(placedNormal, sub(camera, placedCenter)) > 0;

        if (!facing && style.backAlpha === undefined) {
            return;
        }

        const points = outline.map((c) => project(place(c, moving)));

        polygons.push({
            points,
            depth: placedCenter[2] + offset * 0.01,
            fill,
            alpha: facing ? style.alpha : (style.backAlpha ?? style.alpha),
            outline: style.outline ?? false,
        });
    };

    const colorAt = (i: number): string => stickerColor(frame.state[i] ?? null, Boolean(frame.faded?.[i]), colors);

    // Mid-turn, the cut faces of the moving layer become visible, so every side of a piece is needed.
    for (const { position, normal } of animating ? sidesOf(size) : slotsOf(size)) {
        const moving = frame.move ? isInLayer(position, frame.move) : false;
        const centre = faceCentre(position, normal, size);

        pushFace(centre, normal, faceCorners(centre, normal, plasticHalf), 0, moving, PLASTIC_COLOR, plasticStyle);
    }

    const shapes = stickerOutlines(size, cubeStyle, frame.origins);
    // A see-through cube shows its plastic only as lines.
    const bodies = cubeStyle.body && !seeThrough ? stickerOutlines(size, cubeStyle.body) : [];

    slotsOf(size).forEach(({ position, normal }, i) => {
        const moving = frame.move ? isInLayer(position, frame.move) : false;
        const centre = faceCentre(position, normal, size);
        const stickerStyle = !seeThrough ? SOLID : frame.state[i] ? GLASS_COLOURED : GLASS_MASKED;

        const color = colorAt(i);
        const body = bodies[i];

        if (body) {
            pushFace(centre, normal, body, STICKER_LIFT / 2, moving, mixColors(color, PLASTIC_COLOR, BODY_SHADE));
        }

        pushFace(centre, normal, shapes[i] ?? [], STICKER_LIFT, moving, color, stickerStyle);
    });

    polygons.sort((a, b) => a.depth - b.depth);

    ctx.lineJoin = "round";

    for (const { points, fill, alpha, outline } of polygons) {
        ctx.lineWidth = Math.max(1, cssSize / 220);
        ctx.beginPath();
        points.forEach(([px, py], index) => (index ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        ctx.closePath();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = fill;
        ctx.strokeStyle = fill;

        if (!outline) {
            ctx.fill();
        }

        ctx.stroke();
    }

    ctx.globalAlpha = 1;
}
