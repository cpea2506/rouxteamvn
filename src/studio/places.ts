// Finds the place in a text that a held block is meant for, from where everything in it is drawn.
import type { Node } from "prosemirror-model";
import { isEmptyLine } from "./blocks.ts";
import { children } from "./document.ts";
import { placeAmong } from "./drag.ts";
import type { Point, Span } from "./hold.ts";
import { nodes } from "./schema.ts";

export interface Box extends Span {
    left: number;
    right: number;
}

/** What can take a block, which is the page, a column or a row of cubes. */
export interface Room {
    box: Box;
    /** Set for cubes, which stand beside each other. */
    isRow: boolean;
    things: Thing[];
    /** Place in the text after the last thing. */
    end: number;
}

interface Thing {
    box: Box;
    /** Places in the text before and after this. */
    pos: number;
    end: number;
    /** What the held block can go into here. */
    rooms: Room[];
}

/** A held block, with the point of it that has to be in a room to go into it. */
export interface Reach extends Span, Point {}

/** Pixels a held block can leave what it is in before it is out, since its gap changes the size of that. */
const SLACK = 24;

const isIn = ({ left, right, top, bottom }: Box, { x, y }: Point, slack = 0): boolean =>
    x >= left - slack && x <= right + slack && y >= top - slack && y <= bottom + slack;

/** Compares two rooms by how near they are, where a short column still has all the room below it. */
const nearer =
    ({ x, y }: Point) =>
    ({ box: a }: Room, { box: b }: Room): number => {
        const aside = ({ left, right }: Box) => Math.max(left - x, x - right, 0);
        const away = ({ top, bottom }: Box) => Math.max(top - y, y - bottom, 0);

        return aside(a) - aside(b) || away(a) - away(b);
    };

/** Returns the place before a thing that something would push away, or else the one it has or the last. */
function placeInRow(things: readonly Thing[], held: Point, from?: number): number {
    const over = things.findIndex(({ box }) => isIn(box, held));

    if (over < 0) {
        return from ?? things.length;
    }

    return from !== undefined && over >= from ? over + 1 : over;
}

/** Returns the place in the text that a held block is meant for, where `now` is the one it has. */
export function placeAt(room: Room, held: Reach, now: number): number {
    const { things, end, isRow } = room;

    const inside = things.find(
        ({ rooms, box, pos, end }) => rooms.length && isIn(box, held, now > pos && now < end ? SLACK : 0),
    );

    if (inside) {
        const [near] = inside.rooms.toSorted(nearer(held));

        return placeAt(near!, held, now);
    }

    const next = things.findIndex(({ pos }) => pos >= now);
    const isHere = now === end || things.some(({ pos }) => pos === now);
    const from = isHere ? (next < 0 ? things.length : next) : undefined;

    // What the block could go into is passed by the point that would go in, and not by an edge before it.
    const spans = things.map(({ box, rooms }, i) => {
        const early = rooms.length ? held.y - (i < (from ?? things.length) ? held.top : held.bottom) : 0;

        return { top: box.top - early, bottom: box.bottom - early };
    });

    const place = isRow ? placeInRow(things, held, from) : placeAmong(spans, held, from);

    return things[place]?.pos ?? end;
}

/** Lists what is in the page, a column or a row of cubes, without the held block itself. */
export function roomOf(
    node: Node,
    start: number,
    held: { node: Node; pos: number },
    boxAt: (pos: number) => Box | undefined,
): Room {
    const isCube = held.node.type === nodes.cube || held.node.type === nodes.grid;
    const all = children(node);
    // The empty last line is never kept, so nothing goes below it.
    const isOpen = node.type === nodes.doc && all.length > 1 && isEmptyLine(all.at(-1)!);
    const things: Thing[] = [];
    let pos = start;

    for (const child of isOpen ? all.slice(0, -1) : all) {
        const at = pos;
        const box = boxAt(at);

        pos += child.nodeSize;

        if (at === held.pos || !box) {
            continue;
        }

        const rooms: Room[] = [];

        if (child.type === nodes.grid && isCube) {
            rooms.push(roomOf(child, at + 1, held, boxAt));
        } else if (child.type === nodes.columns && held.node.type !== nodes.columns) {
            child.forEach((column, offset) => rooms.push(roomOf(column, at + offset + 2, held, boxAt)));
        }

        things.push({ box, pos: at, end: pos, rooms });
    }

    const box = boxAt(start - 1) ?? { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };

    return { box, isRow: node.type === nodes.grid, things, end: pos };
}
