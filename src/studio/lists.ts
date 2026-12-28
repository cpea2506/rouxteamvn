// Makes lists, and moves their items in and out.
import { liftListItem, sinkListItem } from "prosemirror-schema-list";
import { type Command, EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { MARKER, withoutPrefix } from "../lib/content/present.ts";
import { mapOther } from "./document.ts";
import { frameDepth } from "./blocks.ts";
import { TRANSLATED } from "./commands.ts";
import { children } from "./document.ts";
import { nodes } from "./schema.ts";

export function listOf({ selection: { $from } }: EditorState) {
    for (let depth = $from.depth; depth > 0; depth -= 1) {
        const node = $from.node(depth);

        if (node.type === nodes.bullet_list || node.type === nodes.ordered_list) {
            return { node, pos: $from.before(depth), depth, isInner: $from.node(depth - 1).type === nodes.list_item };
        }
    }

    return undefined;
}

const lift = liftListItem(nodes.list_item);

/**
 * Takes the selected lines one level out, or out of their lists altogether. It goes line by line from the
 * last one, since items with a list of their own cannot leave together.
 */
export function liftLines({ doc, selection, tr }: EditorState, isWhole = false): Transaction {
    const lines: number[] = [];

    doc.nodesBetween(selection.from, selection.to, (node, pos, parent) => {
        if (node.isTextblock && parent?.type === nodes.list_item) {
            lines.unshift(pos + 1);
        }

        return !node.isTextblock;
    });

    for (const line of lines) {
        const from = tr.steps.length;
        const place = () => tr.mapping.slice(from).map(line);
        const now = () => EditorState.create({ doc: tr.doc, selection: TextSelection.create(tr.doc, place()) });

        while (lift(now(), (each) => each.steps.forEach((step) => tr.step(step))) && isWhole);
    }

    return tr;
}

/** Turns the selected lines into one list, which counts by itself instead of by typed numbers. */
const makeList =
    (kind: "bullet_list" | "ordered_list"): Command =>
    ({ selection: { $from, $to }, tr }, dispatch) => {
        const depth = frameDepth($from);
        const first = $from.index(depth);
        const isApart = $from.sharedDepth($to.pos) < depth;
        const lines = isApart ? [] : children($from.node(depth)).slice(first, $to.indexAfter(depth));

        if (!lines.length || lines.some((line) => !line.isTextblock)) {
            return false;
        }

        const typed = lines.map((line) => MARKER.exec(line.textContent)?.[0] ?? "");

        const items = lines.map((line, i) => {
            const { other, isHalf } = line.attrs;
            const attrs = { other: typed[i] ? mapOther(other, (runs) => withoutPrefix(runs, MARKER)) : other, isHalf };

            return nodes.list_item.create(null, nodes.paragraph.create(attrs, line.content.cut(typed[i]!.length)));
        });

        const order = Number.parseInt(typed[0]!, 10) || 1;
        const start = $from.posAtIndex(first, depth);
        const end = $from.posAtIndex(first + lines.length, depth);
        const list = nodes[kind].create(kind === "ordered_list" ? { order } : null, items);

        tr.replaceWith(start, end, list).setMeta(TRANSLATED, true);

        // The text now sits two levels deeper, and what was selected at either end stays selected.
        const anchor = start + 3 + Math.max(0, ($from.depth > depth ? $from.parentOffset : 0) - typed[0]!.length);
        const tail = $to.depth > depth ? $to.parent.content.size - $to.parentOffset : 0;

        tr.setSelection(TextSelection.create(tr.doc, anchor, Math.max(anchor, start + list.nodeSize - 3 - tail)));
        dispatch?.(tr);

        return true;
    };

/** Turns text into a list, a list into the other kind, or a list of the same kind into text. */
export const toggleList =
    (kind: "bullet_list" | "ordered_list"): Command =>
    (state, dispatch) => {
        const list = listOf(state);

        if (!list) {
            return makeList(kind)(state, dispatch);
        }

        if (list.node.type === nodes[kind]) {
            return outdent(state, dispatch);
        }

        dispatch?.(state.tr.setNodeMarkup(list.pos, nodes[kind], kind === "ordered_list" ? { order: 1 } : null));

        return true;
    };

/** Moves an item one level in. The lesson format stops at two levels, each of one kind. */
export const indent: Command = (state, dispatch) => {
    const list = listOf(state);
    const { $from, $to } = state.selection;

    const at = list ? $from.index(list.depth) : 0;

    if (!list || list.isInner || !at || $from.sharedDepth($to.pos) < list.depth) {
        return false;
    }

    const inner = list.node.child(at - 1).maybeChild(1);
    const items = children(list.node).slice(at, $to.index(list.depth) + 1);

    if (items.some((item) => item.childCount > 1) || (inner && inner.type !== list.node.type)) {
        return false;
    }

    return sinkListItem(nodes.list_item)(state, dispatch);
};

export const outdent: Command = (state, dispatch) => {
    const tr = liftLines(state);

    if (!tr.docChanged) {
        return false;
    }

    dispatch?.(tr.scrollIntoView());

    return true;
};

export const setListStart =
    (order: number): Command =>
    (state, dispatch) => {
        const list = listOf(state);

        // An inner list always starts at one, because the lesson format has no place for its number.
        if (list?.node.type !== nodes.ordered_list || list.isInner) {
            return false;
        }

        dispatch?.(state.tr.setNodeMarkup(list.pos, null, { order }));

        return true;
    };

/** Counts on from the numbered list above, for a list that a cube or a note interrupts. */
export const continueList: Command = (state, dispatch) => {
    const list = listOf(state);

    if (!list || list.isInner || list.node.type !== nodes.ordered_list) {
        return false;
    }

    const { $from } = state.selection;
    const depth = list.depth - 1;
    let next = 0;

    $from.node(depth).forEach((node, offset) => {
        if ($from.start(depth) + offset < list.pos && node.type === nodes.ordered_list) {
            next = node.attrs.order + node.childCount;
        }
    });

    return next > 1 && list.node.attrs.order !== next ? setListStart(next)(state, dispatch) : false;
};
