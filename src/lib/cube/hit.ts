import { sizeOf, slotsOf } from "./model.ts";
import { dot, stickerOutlines, stickerPlace, sub } from "./geometry.ts";
import { cameraOf, toView, type Frame } from "./renderer.ts";
import type { CubeStyle } from "./styles.ts";
import type { View } from "./view.ts";

interface FacingSticker {
    slot: number;
    points: [number, number][];
    center: [number, number];
}

// White around black, so the outline shows on every sticker colour.
const OUTLINE = [
    { width: 5, color: "#ffffff" },
    { width: 2, color: "#0d0d0d" },
];

/** Returns where the stickers that face the camera are drawn while no move is playing. */
function stickersFacing(view: View, cssSize: number, frame: Frame, style: CubeStyle): FacingSticker[] {
    const size = sizeOf(frame.state);
    const outlines = stickerOutlines(size, style, frame.origins);
    const { position: camera, project } = cameraOf(cssSize);

    return slotsOf(size).flatMap(({ position, normal }, slot) => {
        const { centre } = stickerPlace(position, normal, size);
        const placed = toView(centre, view);

        if (dot(toView(normal, view), sub(camera, placed)) <= 0) {
            return [];
        }

        const points = (outlines[slot] ?? []).map((c) => project(toView(c, view)));

        return [{ slot, points, center: project(placed) }];
    });
}

function contains(points: [number, number][], x: number, y: number): boolean {
    let isInside = false;

    points.forEach(([x1, y1], i) => {
        const [x2, y2] = points.at(i - 1) ?? [0, 0];

        if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) {
            isInside = !isInside;
        }
    });

    return isInside;
}

export const stickerAt = (
    view: View,
    cssSize: number,
    frame: Frame,
    style: CubeStyle,
    x: number,
    y: number,
): number | undefined => stickersFacing(view, cssSize, frame, style).find(({ points }) => contains(points, x, y))?.slot;

export function outlineStickers(
    ctx: CanvasRenderingContext2D,
    cssSize: number,
    view: View,
    frame: Frame,
    style: CubeStyle,
    slots: readonly number[],
): void {
    for (const { points } of stickersFacing(view, cssSize, frame, style).filter((s) => slots.includes(s.slot))) {
        ctx.beginPath();
        points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();

        for (const { width, color } of OUTLINE) {
            ctx.lineWidth = width;
            ctx.strokeStyle = color;
            ctx.stroke();
        }
    }
}
