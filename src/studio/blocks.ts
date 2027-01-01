// Moves, copies, adds and removes the blocks of a page, also inside columns.
import type { Attrs, Node, ResolvedPos } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, TextSelection, type Transaction } from "prosemirror-state";
import { children, cubeOf } from "./document.ts";
import type { WidgetKind } from "../lib/content/widgets.ts";
import { SOURCE } from "../lib/types.ts";
import type { CubeBlock } from "./shared/lessons.ts";
import { nodes } from "./schema.ts";
import { WIDGETS, missingIn } from "./shared/forms.ts";

export const isFrame = ({ type }: Node): boolean => type === nodes.doc || type === nodes.column;

/** Returns how deep the page or the column lies whose blocks are around a place. */
export function frameDepth($pos: ResolvedPos): number {
    let depth = $pos.depth;

    while (!isFrame($pos.node(depth))) {
        depth -= 1;
    }

    return depth;
}

/** Returns the block a position belongs to, which is a cube of a grid or a block of the page. */
export function blockAt(doc: Node, pos: number): { node: Node; pos: number } | undefined {
    const $pos = doc.resolve(pos);
    const depth = frameDepth($pos) + 1;
    const isBefore = $pos.depth < depth || $pos.node(depth).type === nodes.grid;
    const at = isBefore ? pos : $pos.before(depth);
    const node = doc.nodeAt(at);

    return node ? { node, pos: at } : undefined;
}

/** Finds the first part that lacks something, and the entry in it, such as one button of several. */
export function firstUnfinished(doc: Node): { pos: number; entry: number } | undefined {
    let found: { pos: number; entry: number } | undefined;

    doc.descendants(({ type, attrs }, pos) => {
        const [missing] =
            found || type !== nodes.widget ? [] : missingIn(WIDGETS[attrs.kind as WidgetKind], attrs.data);

        if (missing) {
            found = { pos, entry: Number(/\d+/.exec(missing.place)?.[0] ?? 0) };
        }

        return !found;
    });

    return found;
}

/** Puts the cursor into a block, or selects one that has no text of its own. */
function chosen(tr: Transaction, pos: number): Transaction {
    const node = tr.doc.nodeAt(pos);

    return node && NodeSelection.isSelectable(node) && node.isAtom
        ? tr.setSelection(NodeSelection.create(tr.doc, pos))
        : tr.setSelection(TextSelection.near(tr.doc.resolve(pos + 1)));
}

const selected = (tr: Transaction, pos: number): Transaction => chosen(tr, pos).scrollIntoView();

/** Returns how deep the list or the page lies in which the place at the cursor can move. */
function depthToMove($pos: ResolvedPos): number {
    for (let depth = $pos.depth; depth > 0; depth -= 1) {
        if ($pos.node(depth).type === nodes.list_item) {
            return depth - 1;
        }
    }

    return frameDepth($pos);
}

/** Moves a cube within its grid, an item within its list, or a block within the page. */
export const move =
    (direction: -1 | 1, at?: number): Command =>
    (state, dispatch) => {
        const { $from } = state.selection;
        const $pos = at === undefined ? $from : state.doc.resolve(at);
        const isCube = $pos.nodeAfter?.type === nodes.cube;
        const depth = isCube || at !== undefined ? $pos.depth : depthToMove($from);

        const parent = $pos.node(depth);
        const index = $pos.index(depth);
        const target = index + direction;

        // The first cube of a grid has nowhere left to go inside it, so it leaves the grid.
        if (isCube && (target < 0 || target >= parent.childCount)) {
            return leaveGrid(direction, $pos)(state, dispatch);
        }

        if (target < 0 || target >= parent.childCount) {
            return parent.type === nodes.column && leaveColumn(direction, $pos, depth)(state, dispatch);
        }

        if (!dispatch) {
            return true;
        }

        const start = $pos.start(depth);
        const from = start + offsetOf(parent, index);
        const node = parent.child(index);
        const neighbour = parent.child(target);
        const to = direction < 0 ? from - neighbour.nodeSize : from + neighbour.nodeSize;
        const inner = state.selection.from - from;

        const tr = state.tr.delete(from, from + node.nodeSize).insert(to, node);
        const isText = state.selection instanceof TextSelection && inner >= 0 && inner < node.nodeSize;

        if (isText) {
            tr.setSelection(TextSelection.near(tr.doc.resolve(to + inner))).scrollIntoView();
        } else {
            selected(tr, to);
        }

        dispatch(tr);

        return true;
    };

const offsetOf = (parent: Node, index: number): number =>
    children(parent)
        .slice(0, index)
        .reduce((sum, child) => sum + child.nodeSize, 0);

const leaveGrid =
    (direction: -1 | 1, $pos: ResolvedPos): Command =>
    (state, dispatch) => {
        const grid = $pos.parent;
        const node = $pos.nodeAfter;

        if (!node) {
            return false;
        }

        if (grid.childCount === 1) {
            return move(direction, $pos.before())(state, dispatch);
        }

        if (!dispatch) {
            return true;
        }

        const at = direction < 0 ? $pos.before() : $pos.after();
        const tr = state.tr;
        const alone = nodes.grid.create(null, node);

        if (direction < 0) {
            tr.delete($pos.pos, $pos.pos + node.nodeSize).insert(at, alone);
        } else {
            tr.insert(at, alone).delete($pos.pos, $pos.pos + node.nodeSize);
        }

        dispatch(selected(tr, direction < 0 ? at + 1 : at - node.nodeSize + 1));

        return true;
    };

/**
 * Puts a block into another place of the page or of a column, and a cube also into a row of cubes. Returns the
 * change with the place that the block or the cube then has.
 */
export function relocated({ doc, tr }: EditorState, from: number, to: number): { tr: Transaction; pos: number } {
    const node = doc.nodeAt(from)!;
    const { parent } = doc.resolve(from);
    const isIntoRow = doc.resolve(to).parent.type === nodes.grid;
    const isNewRow = node.type === nodes.cube && !isIntoRow;
    const cubes = node.type === nodes.grid ? node.content : node;
    // A column cannot be without a line to write in.
    const rest = parent.type === nodes.column && parent.childCount === 1 ? nodes.paragraph.create() : [];

    tr.replaceWith(from, from + node.nodeSize, rest);

    const place = tr.mapping.map(to);
    const { parent: frame } = tr.doc.resolve(place);
    const block = isNewRow ? nodes.grid.create(null, node) : isIntoRow ? cubes : node;
    // The line that keeps an empty column open gives way to the first block.
    const isOpen = frame.type === nodes.column && frame.childCount === 1 && isEmptyLine(frame.child(0));
    const start = isOpen ? tr.doc.resolve(place).start() : place;
    const pos = isNewRow || (node.type === nodes.grid && !isIntoRow) ? start + 1 : start;

    tr.replaceWith(start, isOpen ? start + frame.content.size : start, block);

    return { tr: chosen(tr, pos), pos };
}

/** Moves a block at the edge of a column into the next one, or out of the outermost. */
const leaveColumn =
    (direction: -1 | 1, $pos: ResolvedPos, depth: number): Command =>
    (state, dispatch) => {
        // One step further lies inside the column beside this one, or outside all of them.
        const to = (direction < 0 ? $pos.before(depth) : $pos.after(depth)) + direction;

        dispatch?.(relocated(state, $pos.posAtIndex($pos.index(depth), depth), to).tr.scrollIntoView());

        return true;
    };

export const duplicate =
    (at: number): Command =>
    (state, dispatch) => {
        const node = state.doc.nodeAt(at);

        if (!node) {
            return false;
        }

        // A copy of its own, or the two blocks would look like one that was split.
        const copy = state.schema.nodeFromJSON(structuredClone(node.toJSON()));

        dispatch?.(selected(state.tr.insert(at + node.nodeSize, copy), at + node.nodeSize));

        return true;
    };

export const remove =
    (at: number): Command =>
    (state, dispatch) => {
        const node = state.doc.nodeAt(at);

        if (!node) {
            return false;
        }

        dispatch?.(state.tr.deleteRange(at, at + node.nodeSize).scrollIntoView());

        return true;
    };

/** Starts a new row of cubes at this one, or joins the row with the one above. */
export const splitGrid =
    (at: number): Command =>
    (state, dispatch) => {
        const $pos = state.doc.resolve(at);

        if ($pos.parent.type !== nodes.grid || !$pos.index()) {
            return false;
        }

        dispatch?.(selected(state.tr.split(at), at + 2));

        return true;
    };

export const joinGrid =
    (at: number): Command =>
    (state, dispatch) => {
        const $pos = state.doc.resolve(at);

        if ($pos.parent.type !== nodes.grid || $pos.index()) {
            return false;
        }

        const before = $pos.before();

        if (state.doc.resolve(before).nodeBefore?.type !== nodes.grid) {
            return false;
        }

        dispatch?.(selected(state.tr.join(before), at - 2));

        return true;
    };

/** Tells a translated line that was emptied, while its original is still in the lesson. */
export const isAwaitingText = (doc: Node, node: Node): boolean =>
    doc.attrs.locale !== SOURCE && !node.content.size && Boolean(node.attrs.other);

/** Tells a place in a step, which shows its cube beside the whole list. */
export function isInStep($pos: ResolvedPos): boolean {
    const frame = frameDepth($pos);

    return frame > 0 && $pos.node(frame - 1).attrs.order === "steps";
}

/** Adds a cube to a step, whose cubes stand together below its text and above its buttons. */
function cubeInStep(tr: Transaction, cube: Node, step: Node, start: number): Transaction {
    const blocks = children(step);
    const end = blocks.findIndex(({ type }) => type === nodes.grid || type === nodes.widget);
    const above = end < 0 ? blocks : blocks.slice(0, end);
    const pos = above.reduce((sum, { nodeSize }) => sum + nodeSize, start);
    const grid = end < 0 ? undefined : blocks[end];

    if (grid?.type === nodes.grid) {
        const last = pos + grid.nodeSize - 1;

        return selected(tr.insert(last, cube), last);
    }

    return selected(tr.insert(pos, nodes.grid.create(null, cube)), pos + 1);
}

/** Adds a block after the one at a position, or in place of an empty line. */
export const insertAfter =
    (node: Node, at?: number): Command =>
    (state, dispatch) => {
        const $at = state.doc.resolve(at ?? state.selection.from);
        const frame = frameDepth($at);
        const near = blockAt(state.doc, node.type === nodes.columns && frame ? $at.before(frame - 1) : $at.pos);
        const isInGrid = near?.node.type === nodes.cube;

        const isEmptyLine =
            near?.node.type === nodes.paragraph && !near.node.content.size && !isAwaitingText(state.doc, near.node);

        const tr = state.tr;

        if (node.type === nodes.cube && !isInGrid && isInStep($at)) {
            dispatch?.(cubeInStep(tr, node, $at.node(frame), $at.start(frame)));
        } else if (!near) {
            const block = node.type === nodes.cube ? nodes.grid.create(null, node) : node;
            const end = $at.end(frame);

            dispatch?.(selected(tr.insert(end, block), end + (block === node ? 0 : 1)));
        } else if (isInGrid && node.type === nodes.cube) {
            const to = near.pos + near.node.nodeSize;

            dispatch?.(selected(tr.insert(to, node), to));
        } else {
            const block = node.type === nodes.cube ? nodes.grid.create(null, node) : node;
            const inner = node.type === nodes.cube ? 1 : 0;
            const end = isInGrid ? state.doc.resolve(near.pos).after() : near.pos + near.node.nodeSize;

            if (isEmptyLine) {
                tr.replaceWith(near.pos, end, block);
            } else {
                tr.insert(end, block);
            }

            dispatch?.(selected(tr, (isEmptyLine ? near.pos : end) + inner));
        }

        return true;
    };

export const setAttrs =
    (at: number, attrs: Attrs): Command =>
    (state, dispatch) => {
        const node = state.doc.nodeAt(at);

        if (!node) {
            return false;
        }

        const tr = state.tr.setNodeMarkup(at, null, { ...node.attrs, ...attrs });

        if (state.selection instanceof NodeSelection && state.selection.from === at) {
            tr.setSelection(NodeSelection.create(tr.doc, at));
        }

        dispatch?.(tr);

        return true;
    };

export function findCube(doc: Node, id: string): { cube: CubeBlock; pos: number } | undefined {
    let found: { cube: CubeBlock; pos: number } | undefined;

    doc.descendants((node, pos) => {
        if (node.type === nodes.cube && node.attrs.id === id) {
            found = { cube: cubeOf(node), pos };
        }

        return !node.isTextblock;
    });

    return found;
}

export const isEmptyLine = (node: Node): boolean =>
    node.type === nodes.paragraph && !node.content.size && !node.attrs.other;

/** Tells a heading that nobody has written yet, in any language. */
export const isUnnamed = (node: Node): boolean =>
    node.type === nodes.heading && !node.content.size && !node.attrs.other;

/** Leaves out an empty last line. It is never kept, so having one is no change. */
export function withoutLastLine(doc: Node): Node {
    const { lastChild } = doc;

    return lastChild && doc.childCount > 1 && isEmptyLine(lastChild)
        ? doc.cut(0, doc.content.size - lastChild.nodeSize)
        : doc;
}
