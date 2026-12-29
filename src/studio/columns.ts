// Sets blocks side by side.
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, Plugin, PluginKey, TextSelection } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { MAX_COLUMNS, type ColumnOrder, type Place } from "../lib/content/types.ts";
import { isEmptyLine, isUnnamed } from "./blocks.ts";
import { children } from "./document.ts";
import { nodes } from "./schema.ts";

interface Found {
    node: Node;
    pos: number;
    /** The column with the cursor in it, or none while all of them are selected. */
    at?: number;
}

/** Returns the columns around the cursor, or the ones that are selected. */
export function columnsOf({ selection }: EditorState): Found | undefined {
    const { $from } = selection;

    if (selection instanceof NodeSelection && selection.node.type === nodes.columns) {
        return { node: selection.node, pos: selection.from };
    }

    for (let depth = $from.depth; depth > 0; depth -= 1) {
        const node = $from.node(depth);

        if (node.type === nodes.columns) {
            return { node, pos: $from.before(depth), at: $from.index(depth) };
        }
    }

    return undefined;
}

/** An empty column to write in, where a step starts with the name that the list of steps shows. */
const emptyColumn = (order?: ColumnOrder | null): Node =>
    nodes.column.create(null, [
        ...(order === "steps" ? [nodes.heading.create({ level: 3 })] : []),
        nodes.paragraph.create(),
    ]);

export const newColumns = (count: number, order?: ColumnOrder): Node =>
    nodes.columns.create(
        { widths: Array.from({ length: count }, () => 1), order: order ?? null },
        Array.from({ length: count }, () => emptyColumn(order)),
    );

/** A column with what the frame around it keeps about it. */
interface Part {
    column: Node;
    width: number;
    place: Place;
}

const partsOf = (node: Node): Part[] =>
    children(node).map((column, i) => ({
        column,
        width: node.attrs.widths[i] ?? 1,
        place: node.attrs.places?.[i] ?? "start",
    }));

/** Returns where a column begins, counted from the start of the page. */
export const placeOf = ({ node, pos }: Pick<Found, "node" | "pos">, at: number): number =>
    children(node)
        .slice(0, at)
        .reduce((sum, { nodeSize }) => sum + nodeSize, pos + 1);

/** Changes which columns there are. A column that stays is the same node, so its cubes are not drawn anew. */
const change =
    (
        changed: (parts: Part[], order: ColumnOrder | null) => Part[] | undefined,
        cursorAt?: (count: number) => number,
    ): Command =>
    (state, dispatch) => {
        const found = columnsOf(state);
        const parts = found && changed(partsOf(found.node), found.node.attrs.order);

        if (!found || !parts?.length || parts.length > MAX_COLUMNS) {
            return false;
        }

        const { node, pos } = found;

        const next = nodes.columns.create(
            {
                ...node.attrs,
                widths: parts.map(({ width }) => width),
                places: parts.some(({ place }) => place !== "start") ? parts.map(({ place }) => place) : null,
            },
            parts.map(({ column }) => column),
        );

        const tr = state.tr.replaceWith(pos, pos + node.nodeSize, next);

        // The columns stay selected as a whole, or the panel would turn to a cube that the cursor lands on.
        dispatch?.(
            tr.setSelection(
                cursorAt
                    ? TextSelection.near(tr.doc.resolve(placeOf({ node: next, pos }, cursorAt(parts.length)) + 1))
                    : NodeSelection.create(tr.doc, pos),
            ),
        );

        return true;
    };

/** Adds an empty column at the end and goes there, as wide as the one before it. */
export const addColumn: Command = change(
    (parts, order) => [...parts, { column: emptyColumn(order), width: parts.at(-1)?.width ?? 1, place: "start" }],
    (count) => count - 1,
);

export const moveColumn = (from: number, to: number): Command =>
    change((parts) => {
        const moving = parts[from];

        return moving && parts[to] && from !== to
            ? parts.filter((each) => each !== moving).toSpliced(to, 0, moving)
            : undefined;
    });

export const removeColumn = (at: number): Command =>
    change((parts) => (parts.length > 1 ? parts.filter((_, i) => i !== at) : undefined));

export const duplicateColumn = (at: number): Command =>
    change((parts) => {
        const part = parts[at];

        // A copy of its own, or the two would look like one that was split.
        return (
            part &&
            parts.toSpliced(at + 1, 0, {
                ...part,
                column: part.column.type.schema.nodeFromJSON(structuredClone(part.column.toJSON())),
            })
        );
    });

/** Puts the blocks of the columns below each other in place of the columns. */
export const dissolveColumns: Command = (state, dispatch) => {
    const found = columnsOf(state);

    if (!found) {
        return false;
    }

    const { node, pos } = found;

    const inner = children(node)
        .flatMap(children)
        .filter((each) => !isEmptyLine(each) && !isUnnamed(each));

    const tr = state.tr.replaceWith(pos, pos + node.nodeSize, inner.length ? inner : nodes.paragraph.create());

    dispatch?.(tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(pos + 1, tr.doc.content.size)))));

    return true;
};

const MARKED = new PluginKey<number | undefined>("marked");

/** Outlines the column whose settings are open in the panel, or none. */
export const markColumn =
    (pos?: number): Command =>
    (state, dispatch) => {
        if (MARKED.getState(state) === pos) {
            return false;
        }

        dispatch?.(state.tr.setMeta(MARKED, { pos }).setMeta("addToHistory", false));

        return true;
    };

export const marker = new Plugin<number | undefined>({
    key: MARKED,
    state: {
        init: () => undefined,
        apply(tr, value) {
            const next = tr.getMeta(MARKED) as { pos?: number } | undefined;

            return next ? next.pos : value === undefined ? undefined : tr.mapping.map(value);
        },
    },
    props: {
        decorations(state) {
            const pos = MARKED.getState(state);
            const node = pos === undefined || pos > state.doc.content.size ? undefined : state.doc.nodeAt(pos);

            return pos !== undefined && node?.type === nodes.column
                ? DecorationSet.create(state.doc, [Decoration.node(pos, pos + node.nodeSize, { class: "marked" })])
                : undefined;
        },
    },
});
