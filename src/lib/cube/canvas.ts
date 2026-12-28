// Puts a cube with its arrows and marks on the canvases of a page.
import type { Arrow, ArrowEnd } from "../content/types.ts";
import { drawArrows } from "./arrows.ts";
import { outlineStickers } from "./hit.ts";
import { drawCube, type Frame, type StickerColors } from "./renderer.ts";
import type { CubeSize } from "./model.ts";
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
}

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
    const { width, inset, isSeeThrough: seeThrough, held, next } = front;

    ctx.translate(inset, inset);
    drawCube(ctx, width, view, frame, { seeThrough, colors, style });
    drawArrows(ctx, width, view, arrows, { size, alpha: arrowAlpha, seeThrough });

    if (held !== undefined) {
        drawArrows(ctx, width, view, next, { size, alpha: 0.6, seeThrough, held });
    }

    outlineStickers(ctx, width, view, frame, style, outlined);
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
