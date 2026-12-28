import { HUES } from "../content/palette.ts";
import type { Arrow, ArrowEnd, ArrowWidth, Spot } from "../content/types.ts";
import { slotsOf, type CubeSize } from "./model.ts";
import { dot, stickerPlace, sub } from "./geometry.ts";
import { cameraOf, toView } from "./renderer.ts";
import type { View } from "./view.ts";

type Point = readonly [x: number, y: number];

/** Thickness of the line, and length of the head, as shares of a sticker's width. */
const LINE_SHARES: Record<ArrowWidth, number> = { thin: 0.12, medium: 0.2, thick: 0.3 };
const HEAD_SHARES: Record<ArrowWidth, number> = { thin: 0.44, medium: 0.6, thick: 0.8 };
/** Half the width of a head beside its length. */
const HEAD_SPREAD = 0.6;
/** Light rim, which keeps an arrow apart from a sticker of its own colour. */
const RIM_COLOR = "#ffffff";
const RIM_SHARE = 0.05;

/** Returns a point that lies some way from another one towards a third. */
function towards([x, y]: Point, [toX, toY]: Point, distance: number): Point {
    const length = Math.hypot(toX - x, toY - y) || 1;

    return [x + ((toX - x) / length) * distance, y + ((toY - y) / length) * distance];
}

/** Returns the point that pulls the line aside, which bends it half as far as that point is away. */
function pullOf([x1, y1]: Point, [x2, y2]: Point, bend: number): Point {
    const share = bend / 100;

    return [(x1 + x2) / 2 + (y2 - y1) * share, (y1 + y2) / 2 - (x2 - x1) * share];
}

/** Returns the corners of a head whose tip is at a point, on a line that comes from another one. */
function headOf(tip: Point, from: Point, length: number): [Point, Point] {
    const [x, y] = towards(tip, from, length);
    const [dx, dy] = [(x - tip[0]) * HEAD_SPREAD, (y - tip[1]) * HEAD_SPREAD];

    return [
        [x - dy, y + dx],
        [x + dy, y - dx],
    ];
}

function strokeArrow(ctx: CanvasRenderingContext2D, arrow: Arrow, start: Point, end: Point, sticker: number): void {
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);

    if (!length) {
        return;
    }

    const { bend, width, heads, tip, hue } = arrow;
    const pull = pullOf(start, end, bend);
    const share = heads === "both" ? 0.4 : 0.6;
    const head = Math.min(sticker * HEAD_SHARES[width], length * share);
    const line = Math.max(1.5, Math.min(sticker * LINE_SHARES[width], head * 0.6));
    // A filled head covers the end of the line, which would show beside its point otherwise.
    const inset = tip === "filled" ? head * 0.8 : line * 0.5;
    const hasStart = heads === "both";
    const [x1, y1] = hasStart ? towards(start, pull, inset) : start;
    const [x2, y2] = towards(end, pull, inset);

    const body = new Path2D();
    const tips = new Path2D();

    body.moveTo(x1, y1);
    body.quadraticCurveTo(...pull, x2, y2);

    for (const [point, isShown] of [
        [end, true],
        [start, hasStart],
    ] as const) {
        if (isShown) {
            const [left, right] = headOf(point, pull, head);

            tips.moveTo(...left);
            tips.lineTo(...point);
            tips.lineTo(...right);

            if (tip === "filled") {
                tips.closePath();
            }
        }
    }

    const trace = (color: string, rim: number) => {
        ctx.strokeStyle = ctx.fillStyle = color;
        ctx.lineWidth = line + rim * 2;
        ctx.stroke(body);

        if (tip === "filled") {
            // A thin line around the head rounds its corners.
            ctx.lineWidth = line * 0.4 + rim * 2;
            ctx.fill(tips);
        }

        ctx.stroke(tips);
    };

    ctx.lineCap = ctx.lineJoin = "round";
    trace(RIM_COLOR, Math.max(1, sticker * RIM_SHARE));
    trace(HUES[hue], 0);
}

/** Returns where a place beside the cube is on its picture. */
const spotPoint = ({ x, y }: Spot, cssSize: number): Point => [
    (cssSize / 2) * (1 + x / 100),
    (cssSize / 2) * (1 + y / 100),
];

/** Returns the place beside the cube at a point of its picture, which stays within its edges. */
export const spotAt = (x: number, y: number, cssSize: number): Spot => {
    const share = (at: number) => Math.round(Math.max(-1, Math.min(1, (2 * at) / cssSize - 1)) * 100);

    return { x: share(x), y: share(y) };
};

interface ArrowOptions {
    size: CubeSize;
    alpha: number;
    /** Also draws arrows to stickers on the far side. */
    seeThrough?: boolean;
    /** Leaves out arrows from beside the cube, whose places are those of the large picture. */
    isBack?: boolean;
    /** The place that an arrow being drawn starts from. */
    held?: ArrowEnd;
}

/** Draws arrows over a cube that rests at its start, where both of their ends show. */
export function drawArrows(
    ctx: CanvasRenderingContext2D,
    cssSize: number,
    view: View,
    arrows: readonly Arrow[],
    { size, alpha, seeThrough = false, isBack = false, held }: ArrowOptions,
): void {
    const { position: camera, project, unit } = cameraOf(cssSize);

    const pointOf = (at: ArrowEnd): Point | undefined => {
        if (typeof at !== "number") {
            return isBack ? undefined : spotPoint(at, cssSize);
        }

        const { position, normal } = slotsOf(size)[at] ?? {};

        if (!position || !normal) {
            return undefined;
        }

        const placed = toView(stickerPlace(position, normal, size).centre, view);
        const isFacing = dot(toView(normal, view), sub(camera, placed)) > 0;

        return isFacing || seeThrough ? project(placed) : undefined;
    };

    const sticker = 2 * stickerPlace([0, 0, 0], [0, 0, 0], size).half * unit;

    ctx.globalAlpha = alpha;

    for (const arrow of arrows) {
        const [start, end] = [pointOf(arrow.from), pointOf(arrow.to)];

        if (start && end) {
            strokeArrow(ctx, arrow, start, end, sticker);
        }
    }

    ctx.globalAlpha = 1;

    const start = held === undefined || typeof held === "number" ? undefined : pointOf(held);

    if (start) {
        ctx.beginPath();
        ctx.arc(...start, 5, 0, 2 * Math.PI);
        ctx.fillStyle = "#0d0d0d";
        ctx.strokeStyle = RIM_COLOR;
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
    }
}
