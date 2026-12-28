import { describe, expect, test } from "bun:test";
import type { Node } from "prosemirror-model";
import { EditorState, NodeSelection } from "prosemirror-state";
import { relocated } from "../src/studio/blocks.ts";
import { placeAmong } from "../src/studio/drag.ts";
import { placeAt, roomOf, type Box, type Room } from "../src/studio/places.ts";
import { nodes } from "../src/studio/schema.ts";

const line = (text = ""): Node => nodes.paragraph.create(null, text ? nodes.paragraph.schema.text(text) : null);
const cube = (id: string): Node => nodes.cube.create({ id, fields: { title: id } });
const row = (...ids: string[]): Node => nodes.grid.create(null, ids.map(cube));

const columns = (...all: Node[][]): Node =>
    nodes.columns.create(
        null,
        all.map((blocks) => nodes.column.create(null, blocks)),
    );

const page = (...blocks: Node[]): Node => nodes.doc.create(null, blocks);

/** Writes what a page holds in one line, with cubes in round and columns in square brackets. */
function outline(node: Node): string {
    const inner = node.children.map(outline);

    switch (node.type) {
        case nodes.paragraph:
            return node.textContent || "_";
        case nodes.cube:
            return String(node.attrs["id"]);
        case nodes.grid:
            return `(${inner.join(" ")})`;
        case nodes.columns:
            return `[${inner.join("|")}]`;
        case nodes.column:
            return inner.join("+");
        default:
            return inner.join(" ");
    }
}

/** Returns where the block or the cube is that is written like this. */
function at(doc: Node, name: string): number {
    let found = -1;

    doc.descendants((node, pos) => {
        if (found < 0 && node.type !== nodes.column && outline(node) === name) {
            found = pos;
        }
    });

    expect(found, name).toBeGreaterThanOrEqual(0);

    return found;
}

const after = (doc: Node, name: string): number => at(doc, name) + doc.nodeAt(at(doc, name))!.nodeSize;

describe("putting a block somewhere else", () => {
    const put = (doc: Node, name: string, to: number) => {
        const { tr, pos } = relocated(EditorState.create({ doc }), at(doc, name), to);

        tr.doc.check();
        expect(tr.steps.length).toBeGreaterThan(0);
        expect(tr.selection instanceof NodeSelection || tr.selection.$from.pos >= pos).toBe(true);

        return outline(tr.doc);
    };

    const doc = page(line("a"), row("1", "2"), columns([line("l")], [line("r"), line("s")]), row("3"), line("z"));

    test("works in both directions on the page", () => {
        expect(put(doc, "a", after(doc, "(3)"))).toBe("(1 2) [l|r+s] (3) a z");
        expect(put(doc, "z", 0)).toBe("z a (1 2) [l|r+s] (3)");
    });

    test("leaves a line to write in where a column would be empty, and takes the place of such a line", () => {
        expect(put(doc, "l", at(doc, "s"))).toBe("a (1 2) [_|r+l+s] (3) z");

        const open = page(line("a"), columns([line()], [line("r")]), line("z"));

        expect(put(open, "a", at(open, "_"))).toBe("[a|r] z");
    });

    test("gives a cube outside of a row one of its own", () => {
        expect(put(doc, "1", 0)).toBe("(1) a (2) [l|r+s] (3) z");
        expect(put(doc, "2", after(doc, "l"))).toBe("a (1) [l+(2)|r+s] (3) z");
    });

    test("lets a cube that stands alone join others, without leaving its row behind", () => {
        expect(put(doc, "(3)", at(doc, "2"))).toBe("a (1 3 2) [l|r+s] z");
        expect(put(doc, "2", at(doc, "1"))).toBe("a (2 1) [l|r+s] (3) z");
    });
});

test("a gap among others goes to the place whose neighbours are passed by half", () => {
    const others = [
        { top: 0, bottom: 40 },
        { top: 100, bottom: 140 },
    ];

    expect(placeAmong(others, { top: -30, bottom: 10 }, 0)).toBe(0);
    expect(placeAmong(others, { top: 45, bottom: 85 }, 1)).toBe(1);
    expect(placeAmong(others, { top: 85, bottom: 125 }, 1)).toBe(2);
});

describe("the place that a held block is meant for", () => {
    const doc = page(line("a"), row("1", "2"), columns([line("l")], [line("r"), line("s")]), line("z"));
    const box = (left: number, top: number, right: number, bottom: number): Box => ({ left, top, right, bottom });

    const boxes = new Map([
        [at(doc, "a"), box(0, 0, 600, 40)],
        [at(doc, "(1 2)"), box(0, 60, 600, 260)],
        [at(doc, "1"), box(0, 60, 290, 260)],
        [at(doc, "2"), box(310, 60, 600, 260)],
        [at(doc, "[l|r+s]"), box(0, 280, 600, 380)],
        [at(doc, "[l|r+s]") + 1, box(0, 280, 290, 320)],
        [at(doc, "l"), box(0, 280, 290, 320)],
        [at(doc, "r") - 1, box(310, 280, 600, 380)],
        [at(doc, "r"), box(310, 280, 600, 320)],
        [at(doc, "s"), box(310, 340, 600, 380)],
        [at(doc, "z"), box(0, 400, 600, 440)],
    ]);

    const roomFor = (name: string): Room =>
        roomOf(doc, 0, { node: doc.nodeAt(at(doc, name))!, pos: at(doc, name) }, (pos) => boxes.get(pos));

    const place = (name: string, x: number, y: number, now = after(doc, name)): number => {
        const isCube = /\d/.test(name);

        return placeAt(roomFor(name), { x, y, top: isCube ? y : y - 10, bottom: isCube ? y : y + 10 }, now);
    };

    test("is its own while nothing is passed", () => {
        expect(place("a", 20, 20)).toBe(after(doc, "a"));
        expect(place("z", 20, 420)).toBe(after(doc, "z"));
    });

    test("is a column for text, also in the free room below a short one", () => {
        expect(place("a", 20, 285)).toBe(at(doc, "l"));
        expect(place("a", 20, 375)).toBe(after(doc, "l"));
        expect(place("a", 400, 285)).toBe(at(doc, "r"));
        expect(place("a", 400, 375)).toBe(after(doc, "s"));
    });

    test("is a row for a cube and never for text", () => {
        expect(place("1", 400, 160)).toBe(after(doc, "2"));
        expect(doc.resolve(place("a", 400, 160)).parent.type).toBe(nodes.doc);
    });
});
