// Puts a cube with its arrows and marks on the canvases of a page.
import type { Arrow, ArrowEnd } from "../content/types.ts";
import { drawArrows } from "./arrows.ts";
import { outlineStickers } from "./hit.ts";
import { dot, sub } from "./geometry.ts";
import { cameraOf, drawCube, toView, type Frame, type StickerColors } from "./renderer.ts";
import type { CubeSize, Face, Vec3 } from "./model.ts";
import type { CubeStyle } from "./styles.ts";
import type { View } from "./view.ts";

/** What there is to see of a cube at one moment. */
export interface Scene {
    frame: Frame;
    view: View;
    /** Layers along an edge. */
    size: CubeSize;
    colors: StickerColors;
    style: CubeStyle;
    arrows: readonly Arrow[];
    arrowAlpha: number;
    /** Stickers to mark. */
    outlined: readonly number[];
}

/** How the cube lies on the large canvas, which leaves room for the back view. */
interface Front {
    width: number;
    /** Space above and to the left. */
    inset: number;
    isSeeThrough: boolean;
    /** Where an arrow starts that is not finished, and the arrow up to the pointer. */
    held?: ArrowEnd;
    next: readonly Arrow[];
    /** How clearly the letters of the faces show beside the cube, from 0 to 1. */
    lettered: number;
}

/** Directions of the faces, whose letters tell how to hold the cube. */
const FACES: readonly (readonly [Face, Vec3])[] = [
    ["U", [0, 1, 0]],
    ["D", [0, -1, 0]],
    ["L", [-1, 0, 0]],
    ["R", [1, 0, 0]],
    ["F", [0, 0, 1]],
    ["B", [0, 0, -1]],
];

/** Distance of a letter from the middle of the cube, which is 3 wide. */
const LETTER_REACH = 3.15;
/** Height of the letters at the sides, which keeps them clear of the back view. */
const LETTER_LIFT = 0.4;
/** Smallest cube, in pixels, with room for letters. */
const LETTERED = 110;

function prepare(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; width: number } | undefined {
    const width = canvas.clientWidth;
    const ctx = canvas.getContext("2d");

    if (!width || !ctx) {
        return undefined;
    }

    const ratio = window.devicePixelRatio || 1;
    const pixels = Math.round(width * ratio);

    if (canvas.width !== pixels || canvas.height !== pixels) {
        canvas.width = canvas.height = pixels;
    }

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, width);

    return { ctx, width };
}

/** Frees the pixels of a cube out of sight, since phones limit them and a lesson has hundreds. */
export function release(...canvases: (HTMLCanvasElement | undefined)[]): void {
    for (const canvas of canvases) {
        if (canvas) {
            canvas.width = canvas.height = 0;
        }
    }
}

export function drawFront(canvas: HTMLCanvasElement, scene: Scene, front: Front): void {
    const { ctx } = prepare(canvas) ?? {};

    if (!ctx) {
        return;
    }

    const { frame, view, size, colors, style, arrows, arrowAlpha, outlined } = scene;
    const { width, inset, isSeeThrough: seeThrough, held, next, lettered } = front;

    ctx.translate(inset, inset);
    drawCube(ctx, width, view, frame, { seeThrough, colors, style });
    drawArrows(ctx, width, view, arrows, { size, alpha: arrowAlpha, seeThrough });

    if (held !== undefined) {
        drawArrows(ctx, width, view, next, { size, alpha: 0.6, seeThrough, held });
    }

    outlineStickers(ctx, width, view, frame, style, outlined);

    if (lettered && width >= LETTERED) {
        drawLetters(ctx, width, view, lettered);
    }
}

/** Names the sides in sight, the front the clearest, since holding a cube starts there. */
function drawLetters(ctx: CanvasRenderingContext2D, width: number, view: View, alpha: number): void {
    const { position: camera, project } = cameraOf(width);
    const style = getComputedStyle(ctx.canvas);
    const { color, backgroundColor, fontFamily } = style;
    // A cube without a frame lies on the page itself.
    const ground = backgroundColor === "rgba(0, 0, 0, 0)" ? style.getPropertyValue("--bg") : backgroundColor;
    const { e: left, a: ratio } = ctx.getTransform();
    const inset = left / ratio;
    const end = ctx.canvas.clientWidth - inset;

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 4;
    ctx.strokeStyle = ground;

    for (const [face, normal] of FACES) {
        const [x, y, z] = normal;
        const placed = toView([x * LETTER_REACH, y ? y * LETTER_REACH : LETTER_LIFT, z * LETTER_REACH], view);
        const facing = dot(toView(normal, view), sub(camera, placed)) / camera[2];

        if (facing <= 0) {
            continue;
        }

        const isFront = face === "F";
        const height = Math.max(13, Math.min(18, width * 0.09)) * (isFront ? 1 : 0.85);
        const [across, down] = project(placed);
        const within = (at: number): number => Math.min(end - height * 0.6, Math.max(height * 0.6 - inset, at));
        // Near its edge a side is hardly seen, so its letter comes and goes with it.
        const seen = Math.min(1, facing * 4);

        ctx.font = `${isFront ? 700 : 500} ${height}px ${fontFamily}`;
        // Mixed and not see-through, since a letter can lie over the cube once it is turned.
        ctx.fillStyle = isFront ? color : `color-mix(in srgb, ${color} 80%, ${ground})`;
        ctx.globalAlpha = alpha * seen;
        ctx.strokeText(face, within(across), within(down));
        ctx.fillText(face, within(across), within(down));
    }

    ctx.globalAlpha = 1;
}

/** Draws the sides that the large picture hides. */
export function drawBack(canvas: HTMLCanvasElement, scene: Scene): void {
    const { ctx, width } = prepare(canvas) ?? {};

    if (!ctx || !width) {
        return;
    }

    const { frame, view, size, colors, style, arrows, arrowAlpha, outlined } = scene;

    drawCube(ctx, width, view, frame, { colors, style });
    drawArrows(ctx, width, view, arrows, { size, alpha: arrowAlpha, isBack: true });
    outlineStickers(ctx, width, view, frame, style, outlined);
}
