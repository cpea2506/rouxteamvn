// What the toolbar and the keyboard can do to a piece of text.
import { toggleMark } from "prosemirror-commands";
import type { Attrs, MarkType, Node, ResolvedPos } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection } from "prosemirror-state";
import type { Align, Look, SiteValue } from "../lib/content/types.ts";
import { withSpots } from "../lib/cube/spots.ts";
import { frameDepth, insertAfter, isFrame } from "./blocks.ts";
import { children } from "./document.ts";
import { liftLines } from "./lists.ts";
import type { StudioKey } from "./messages.ts";
import { marks, nodes } from "./schema.ts";

/** Marks a change that takes care of the translations itself. */
export const TRANSLATED = "translated";

export type Style = "text" | "h1" | "h2" | "h3" | "h4" | Look;

/** Kinds of text to choose from. */
export const LINES = ["text", "h1", "h2", "h3", "h4"] as const satisfies readonly Style[];
const INTRODUCING = ["kicker", "lead", "label"] as const satisfies readonly Style[];
const SPECIAL = ["caption", "big", "badge"] as const satisfies readonly Style[];

export const STYLES = [...LINES, ...INTRODUCING, ...SPECIAL] as const;

export type Kind = (typeof STYLES)[number];

/** The styles by what they are for, where the first ones need no name. */
export const STYLE_GROUPS = [
    { name: undefined, styles: LINES },
    { name: "stylesAround", styles: INTRODUCING },
    { name: "stylesSpecial", styles: SPECIAL },
] as const satisfies readonly { name?: StudioKey; styles: readonly Kind[] }[];

/** Looks that set text apart from the prose with a frame or a line beside it. */
export const BOXES = ["moves", "result", "note"] as const satisfies readonly Style[];

type Box = (typeof BOXES)[number];

const isBox = (look: string | null): look is Box => BOXES.some((each) => each === look);

/** Returns the look all selected text shares, or nothing when it differs. */
export function styleOf({ doc, selection }: EditorState): Style | undefined {
    const found = new Set<Style | undefined>();

    doc.nodesBetween(selection.from, selection.to, (node) => {
        if (node.type === nodes.heading) {
            found.add(`h${node.attrs.level}` as Style);
        } else if (node.type === nodes.paragraph) {
            found.add(node.attrs.look ?? "text");
        }

        return !node.isTextblock;
    });

    return found.size === 1 ? [...found][0] : undefined;
}

/** Returns the kind of text a look counts as, where text in a box is still text. */
export const kindOf = (style: Style): Kind => STYLES.find((each) => each === style) ?? "text";

/** Changes the look of the selected text, taking it out of a list first. */
export const setStyle =
    (style: Style): Command =>
    (state, dispatch) => {
        const tr = liftLines(state, true);
        const { doc, selection } = tr;
        const level = /^h([1234])$/.exec(style)?.[1];

        doc.nodesBetween(selection.from, selection.to, (node, pos, parent) => {
            if (node.type === nodes.columns || node.type === nodes.column) {
                return true;
            }

            if (!parent || !isFrame(parent) || !node.isTextblock) {
                return false;
            }

            const { id = "", color, align, other, isHalf } = node.attrs;
            const look = style === "text" ? null : style;

            if (level) {
                tr.setNodeMarkup(pos, nodes.heading, { level: Number(level), id, align, other, isHalf });
            } else {
                const box = isBox(look);

                tr.setNodeMarkup(pos, nodes.paragraph, {
                    look,
                    color: box ? color : null,
                    align: box ? null : align,
                    other,
                    isHalf,
                });
            }

            return false;
        });

        if (!tr.docChanged) {
            return false;
        }

        dispatch?.(tr);

        return true;
    };

/** Puts the selected text in a box, or takes it out when all of it is in one already. */
export const toggleBox =
    (box: Box): Command =>
    (state, dispatch, view) =>
        setStyle(styleOf(state) === box ? "text" : box)(state, dispatch, view);

/** Returns the box around the cursor. Its lines are neighbours that readers see as one. */
export function boxOf({ selection: { $from } }: EditorState) {
    const depth = frameDepth($from);
    const frame = $from.node(depth);
    const at = $from.index(depth);
    const look = frame.maybeChild(at)?.attrs.look;

    if (!isBox(look)) {
        return undefined;
    }

    const lines = children(frame);
    // A result is one line, and the next one is a box of its own.
    const isApart = (node: Node) => node.attrs.look !== look || look === "result";
    const first = look === "result" ? at : lines.slice(0, at).findLastIndex(isApart) + 1;
    const next = look === "result" ? at + 1 : lines.findIndex((node, i) => i > at && isApart(node));
    const end = next < 0 ? lines.length : next;
    let pos = $from.start(depth);

    const places = lines.flatMap((node, i) => {
        const place = pos;

        pos += node.nodeSize;

        return i >= first && i < end ? [place] : [];
    });

    return { color: (lines[at]?.attrs.color ?? undefined) as string | undefined, places };
}

/** Gives the box around the cursor a colour of its own, or the usual one back. */
export const setBoxColor =
    (color?: string): Command =>
    (state, dispatch) => {
        const box = boxOf(state);

        if (!box) {
            return false;
        }

        dispatch?.(box.places.reduce((tr, pos) => tr.setNodeAttribute(pos, "color", color ?? null), state.tr));

        return true;
    };

/** Tells whether anything written lies in a range, which a value of the site counts as too. */
function hasText(doc: Node, { from, to }: { from: number; to: number }): boolean {
    let isFound = false;

    doc.nodesBetween(from, to, (node) => {
        isFound ||= node.isInline;

        return !isFound;
    });

    return isFound;
}

/** Turns a look on or off for the selected text or the word at the cursor, as a colour does. */
const toggleLook =
    (type: MarkType): Command =>
    (state, dispatch) => {
        const { doc, selection, tr } = state;
        const { $from: cursor } = selection;
        const { from, to } = wordRange(cursor);

        // A whole block or empty lines have no text that could take the look.
        if (selection instanceof NodeSelection || (!selection.empty && !hasText(doc, selection))) {
            return false;
        }

        // At the end of a word the look is for what is typed next, not for the word just written.
        if (!selection.empty || cursor.pos >= to || !cursor.parent.type.allowsMarkType(type)) {
            return toggleMark(type)(state, dispatch);
        }

        const isOn = hasMark(state, type.name);

        dispatch?.(isOn ? tr.removeMark(from, to, type) : tr.addMark(from, to, type.create()));

        return true;
    };

export const toggleBold = toggleLook(marks.strong);
export const toggleItalic = toggleLook(marks.em);

export const hasMark = ({ doc, selection, storedMarks }: EditorState, name: string): boolean => {
    const type = marks[name]!;

    if (selection.empty) {
        return Boolean(type.isInSet(storedMarks ?? selection.$from.marks()));
    }

    return doc.rangeHasMark(selection.from, selection.to, type);
};

export const markAttr = ({ doc, selection }: EditorState, name: string): Attrs | undefined => {
    let found: Attrs | undefined;
    const type = marks[name]!;

    if (selection.empty) {
        return type.isInSet(selection.$from.marks())?.attrs;
    }

    doc.nodesBetween(selection.from, selection.to, (node) => {
        found ??= type.isInSet(node.marks)?.attrs;
    });

    return found;
};

/** Sets a colour or a link on the selected text or the word at the cursor, or takes it off. */
export const setMark =
    (name: "color" | "link", attrs?: Attrs): Command =>
    (state, dispatch) => {
        const type = marks[name];
        const { selection } = state;

        if (selection instanceof NodeSelection) {
            return false;
        }

        const { from, to } = selection.empty ? markRange(selection.$from, name) : selection;

        if (from === to) {
            return false;
        }

        const tr = state.tr.removeMark(from, to, type);

        dispatch?.(attrs ? tr.addMark(from, to, type.create(attrs)) : tr);

        return true;
    };

/** Finds the word at the cursor, so a colour or a link needs no selection first. */
function wordRange({ parent, parentOffset, pos }: ResolvedPos): { from: number; to: number } {
    const text = parent.textBetween(0, parent.content.size, "", " ");
    const before = /[\p{L}\p{M}\p{N}']*$/u.exec(text.slice(0, parentOffset))?.[0] ?? "";
    const after = /^[\p{L}\p{M}\p{N}']*/u.exec(text.slice(parentOffset))?.[0] ?? "";

    return { from: pos - before.length, to: pos + after.length };
}

interface NamedSpot {
    from: number;
    to: number;
    name: string;
    isPlain: boolean;
}

/** Finds the names of edges and corners in a range, one piece of text at a time like the page. */
export function spotsIn(doc: Node, { from, to } = { from: 0, to: doc.content.size }): NamedSpot[] {
    const found: NamedSpot[] = [];

    doc.nodesBetween(from, to, ({ text = "", marks: own }, pos) => {
        let at = pos;

        for (const { text: name, isSpot } of withSpots(text)) {
            const end = at + name.length;

            if (isSpot && at < to && end > from) {
                found.push({ from: at, to: end, name, isPlain: Boolean(marks.plain.isInSet(own)) });
            }

            at = end;
        }
    });

    return found;
}

/** Finds the names in the selected text, or the one at the cursor. */
export const chosenSpots = ({ doc, selection }: EditorState): NamedSpot[] =>
    spotsIn(doc, selection.empty ? wordRange(selection.$from) : selection);

/** Shows the chosen names of edges and corners with their colours or without. */
export const colorSpots =
    (isColored: boolean): Command =>
    (state, dispatch) => {
        const spots = chosenSpots(state);

        if (!spots.length) {
            return false;
        }

        const { tr } = state;

        for (const { from, to } of spots) {
            if (isColored) {
                tr.removeMark(from, to, marks.plain);
            } else {
                tr.addMark(from, to, marks.plain.create());
            }
        }

        dispatch?.(tr);

        return true;
    };

function markRange($pos: ResolvedPos, name: string): { from: number; to: number } {
    const type = marks[name]!;
    const { parent } = $pos;
    const start = $pos.start();
    let from = $pos.pos;
    let to = $pos.pos;
    let offset = 0;

    for (const child of children(parent)) {
        const begin = start + offset;
        const end = begin + child.nodeSize;

        if (type.isInSet(child.marks) && begin <= $pos.pos && end >= $pos.pos) {
            from = Math.min(from, begin);
            to = Math.max(to, end);
        }

        offset += child.nodeSize;
    }

    return from === to ? wordRange($pos) : { from, to };
}

/** Adds text that the site writes at the cursor, or in a line of its own below a block. */
export const insertValue =
    (name: SiteValue, at?: number): Command =>
    (state, dispatch, view) => {
        const value = nodes.value.create({ name });

        if (at !== undefined || !state.selection.$from.parent.inlineContent) {
            return insertAfter(nodes.paragraph.create(null, value), at)(state, dispatch, view);
        }

        dispatch?.(state.tr.replaceSelectionWith(value).scrollIntoView());

        return true;
    };

/** Takes every look off the selected text, or off the word at the cursor. */
export const clearFormat: Command = ({ doc, selection, tr }, dispatch) => {
    const { empty, $from } = selection;

    for (const mark of Object.values(marks)) {
        const { from, to } = empty ? markRange($from, mark.name) : selection;

        if (doc.rangeHasMark(from, to, mark)) {
            tr.removeMark(from, to, mark);
        }
    }

    if (!tr.docChanged) {
        return false;
    }

    dispatch?.(tr);

    return true;
};

/** Tells text or a picture that can stand elsewhere than at the left. */
const canAlign = ({ isTextblock, type, attrs }: Node, parent: Node | null): boolean =>
    (isTextblock || type === nodes.image) && parent !== null && isFrame(parent) && !isBox(attrs.look);

/** Returns where the selected lines stand, or nothing when they differ or cannot be moved. */
export function alignOf({ doc, selection }: EditorState): Align | "start" | undefined {
    const found = new Set<Align | "start" | undefined>();

    doc.nodesBetween(selection.from, selection.to, (node, _pos, parent) => {
        if (node.isTextblock || node.type === nodes.image) {
            found.add(canAlign(node, parent) ? (node.attrs.align ?? "start") : undefined);
        }

        return !node.isTextblock;
    });

    return found.size === 1 ? [...found][0] : undefined;
}

export const setAlign =
    (align: Align | "start"): Command =>
    (state, dispatch) => {
        const { doc, selection, tr } = state;

        doc.nodesBetween(selection.from, selection.to, (node, pos, parent) => {
            if (canAlign(node, parent)) {
                tr.setNodeAttribute(pos, "align", align === "start" ? null : align);
            }

            return !node.isTextblock;
        });

        if (!tr.docChanged) {
            return false;
        }

        dispatch?.(tr);

        return true;
    };
