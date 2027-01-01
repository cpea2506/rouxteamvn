import type { CubeSize } from "../cube/model.ts";
import { STICKER_NAMES, slotOf } from "../cube/stickers.ts";
import { isColor } from "../fields.ts";
import { HUES, exact, hueDrawnAs } from "./palette.ts";
import { ARROW_HEADS, ARROW_TIPS, MAX_BEND, type Arrow, type ArrowEnd, type ArrowStyle } from "./types.ts";

/** What an arrow is unless its text says otherwise. */
export const PLAIN_ARROW: ArrowStyle = { color: HUES.grey, bend: 0, heads: "end", tip: "filled" };

/** Farthest place beside a cube, which is the edge of its picture. */
export const MAX_SPOT = 100;

export const isSameEnd = (a: ArrowEnd, b: ArrowEnd): boolean =>
    typeof a === "number" || typeof b === "number" ? a === b : a.x === b.x && a.y === b.y;

function endOf(text: string, size: CubeSize): ArrowEnd {
    const [, x, y] = /^@(-?\d+),(-?\d+)$/.exec(text) ?? [];

    if (x === undefined || y === undefined) {
        return slotOf(text, size);
    }

    const spot = { x: Number(x), y: Number(y) };

    if (Math.max(Math.abs(spot.x), Math.abs(spot.y)) > MAX_SPOT) {
        throw new Error(`"${text}" is not on the picture`);
    }

    return spot;
}

const nameOf = (end: ArrowEnd, size: CubeSize): string =>
    typeof end === "number" ? (STICKER_NAMES[size][end] ?? "") : `@${end.x},${end.y}`;

/** Reads what follows the colour, such as `bend=30` or `heads=both`. */
function styleOf(parts: string[]): Partial<ArrowStyle> {
    return Object.fromEntries(
        parts.map((part) => {
            const [key = "", value = ""] = part.split("=");
            const bend = Number(value);

            const known =
                (key === "bend" && /^-?\d+$/.test(value) && Math.abs(bend) <= MAX_BEND) ||
                (key === "heads" && ARROW_HEADS.some((each) => each === value)) ||
                (key === "tip" && ARROW_TIPS.some((each) => each === value));

            if (!known) {
                throw new Error(`Unknown part "${part}" of an arrow`);
            }

            return [key, key === "bend" ? bend : value];
        }),
    );
}

/**
 * Reads `UFL>UFR:grey @80,-50>DB:purple:bend=30`, which names stickers by their places at the start and
 * places beside the cube by hundredths of half the picture from its middle.
 */
export const readArrows = (source: string, size: CubeSize = 3): Arrow[] =>
    source
        .split(/\s+/)
        .filter(Boolean)
        .map((text) => {
            const [ends = "", name = "", ...style] = text.split(":");
            const [from = "", to = "", ...rest] = ends.split(">");
            const color = exact(name);

            if (!isColor(color) || !from || !to || from === to || rest.length) {
                throw new Error(`Unknown arrow "${text}"`);
            }

            return { from: endOf(from, size), to: endOf(to, size), ...PLAIN_ARROW, color, ...styleOf(style) };
        });

const partsOf = (arrow: Arrow): string[] =>
    (["bend", "heads", "tip"] as const).flatMap((key) =>
        arrow[key] === PLAIN_ARROW[key] ? [] : [`${key}=${arrow[key]}`],
    );

export const writeArrows = (arrows: readonly Arrow[], size: CubeSize = 3): string =>
    arrows
        .map((arrow) =>
            [
                `${nameOf(arrow.from, size)}>${nameOf(arrow.to, size)}`,
                hueDrawnAs(arrow.color) ?? arrow.color,
                ...partsOf(arrow),
            ].join(":"),
        )
        .join(" ");
