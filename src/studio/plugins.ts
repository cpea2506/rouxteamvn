import { baseKeymap, chainCommands, exitCode } from "prosemirror-commands";
import { dropCursor } from "prosemirror-dropcursor";
import { history, redo, redoDepth, undo, undoDepth } from "prosemirror-history";
import { InputRule, inputRules, wrappingInputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { DOMSerializer, Fragment, Slice, type Node } from "prosemirror-model";
import { splitListItem } from "prosemirror-schema-list";
import {
    NodeSelection,
    Plugin,
    Selection,
    TextSelection,
    type Command,
    type EditorState,
    type Transaction,
} from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { headingLevels, isLinked, toneOf } from "../lib/content/present.ts";
import type { PageLayout, Run } from "../lib/content/types.ts";
import { STICKER_COLORS } from "../lib/cube/renderer.ts";
import { facesOf } from "../lib/cube/spots.ts";
import { normalizeText } from "../lib/text.ts";
import { frameDepth, insertAfter, isAwaitingText, move } from "./blocks.ts";
import { columnsOf, marker, placeOf } from "./columns.ts";
import { carrier, gliding } from "./carry.ts";
import { company } from "./company.ts";
import { TRANSLATED, linkAt, setStyle, spotsIn, toggleBold, toggleBox, toggleItalic, waiting } from "./commands.ts";
import { indent, listOf, outdent } from "./lists.ts";
import { children, lacksTranslation, otherFrom, runsOf, type Other } from "./document.ts";
import { SOURCE, type Locale } from "../lib/types.ts";
import { nodes, schema } from "./schema.ts";
import { actionOf, habits, type Action } from "./shortcuts.ts";

interface Place {
    node: Node;
    pos: number;
}

const textsOf = (doc: Node): Place[] => {
    const found: Place[] = [];

    doc.descendants((node, pos) => {
        if ("other" in node.attrs) {
            found.push({ node, pos });
        }
    });

    return found;
};

/** Leaves the translation of a split block on the half that has text. */
function keepOnOneHalf(tr: Transaction): void {
    const owners = new Map<Other, Place[]>();

    for (const place of textsOf(tr.doc)) {
        const { other } = place.node.attrs;

        if (other) {
            owners.set(other, [...(owners.get(other) ?? []), place]);
        }
    }

    for (const places of owners.values()) {
        const kept = places.find(({ node }) => node.textContent) ?? places[0];

        for (const { node, pos } of places) {
            if (pos !== kept?.pos) {
                tr.setNodeMarkup(pos, null, {
                    ...node.attrs,
                    other: null,
                    isHalf: Boolean(node.textContent),
                });
            }
        }
    }
}

/** Returns what another language shows for a block, which is the original without a translation. */
function otherText(locale: Locale, node: Node): Run[] {
    const other = node.attrs.other as Other | null;

    return other?.[locale] ?? other?.[SOURCE] ?? (node.attrs.isHalf ? [] : runsOf(node));
}

/**
 * Keeps the other languages in step. Splitting a block leaves its translations on one half, and
 * joining two blocks joins them.
 */
function keepTranslations(transactions: readonly Transaction[], old: Node, tr: Transaction): void {
    keepOnOneHalf(tr);

    const map = (at: number, side: -1 | 1) => transactions.reduce((pos, each) => each.mapping.map(pos, side), at);
    const joined = new Map<number, Node[]>();

    for (const { node, pos } of textsOf(old)) {
        const from = map(pos + 1, 1);
        const to = map(pos + node.nodeSize - 1, -1);

        // Deleted text takes its translation with it. Text that moved into a neighbour does not.
        if (!node.textContent || to <= from) {
            continue;
        }

        const $from = tr.doc.resolve(from);

        if (!$from.depth || !("other" in $from.parent.attrs)) {
            continue;
        }

        joined.set($from.before(), [...(joined.get($from.before()) ?? []), node]);
    }

    const kept = new Set(textsOf(tr.doc).map(({ node }) => node.attrs.other));

    for (const [pos, parts] of joined) {
        const isMoved = parts.length === 1 && kept.has(parts[0]?.attrs.other);

        if (isMoved || parts.every(({ attrs }) => !attrs.other)) {
            continue;
        }

        const other = otherFrom((locale) => {
            // What nobody has translated in any of the parts goes on following the original.
            if (parts.every(({ attrs }) => !attrs.other?.[locale])) {
                return null;
            }

            const texts = parts.map((part) => otherText(locale, part)).filter((runs) => runs.length);

            return texts.flatMap((runs, i) => (i ? [{ text: " " }, ...runs] : runs));
        });

        tr.setNodeMarkup(pos, null, { ...tr.doc.nodeAt(pos)?.attrs, other });
    }
}

const MAX_PREFIX = 40;

/** Returns how the ids of a lesson's new cubes begin, which no other lesson may share. */
export function cubePrefixOf(path: string): string {
    const name = normalizeText(path)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    if (name === path.replaceAll("/", "-") && name.length <= MAX_PREFIX) {
        return `${name}-c`;
    }

    // Lost accents and a cut end can make two names equal, which the number tells apart.
    const sum = [...path].reduce((all, letter) => (all * 31 + letter.codePointAt(0)!) >>> 0, 7);

    return `${name.slice(0, MAX_PREFIX - 8)}-${sum.toString(36)}-c`;
}

/** Tells ids made for one lesson, and not those of a lesson whose name only begins the same. */
const isOwnId = (id: string, prefix: string): boolean => id.startsWith(prefix) && /^\d+$/.test(id.slice(prefix.length));

/** Gives a copied cube an id of its own, because readers mark cubes as learned by their id. */
function keepCubesApart(tr: Transaction, prefix: string, known: Set<string>): void {
    const used = new Set<string>();
    const copies: Place[] = [];

    tr.doc.descendants((node, pos) => {
        if (node.type !== nodes.cube) {
            return !node.isTextblock;
        }

        const { id } = node.attrs;
        // A cube pasted from another lesson would share its id with the one there.
        const isForeign = !known.has(id) && !isOwnId(id, prefix);

        if (used.has(id) || isForeign) {
            copies.push({ node, pos });
        }

        used.add(id);

        return false;
    });

    for (const { node, pos } of copies) {
        const id = nextId(used, prefix);

        used.add(id);
        tr.setNodeMarkup(pos, null, {
            ...node.attrs,
            id,
        });
    }
}

export function nextId(used: Set<string>, prefix: string): string {
    const numbers = [...used].flatMap((id) => (isOwnId(id, prefix) ? [Number(id.slice(prefix.length))] : []));

    return `${prefix}${Math.max(0, ...numbers) + 1}`;
}

function dropEmptyGrids(tr: Transaction): void {
    const empty: { pos: number; isAlone: boolean }[] = [];

    tr.doc.descendants((node, pos, parent) => {
        if (node.type === nodes.grid && !node.childCount) {
            empty.push({ pos, isAlone: parent?.childCount === 1 });
        }

        return !node.isTextblock;
    });

    for (const { pos, isAlone } of empty.reverse()) {
        tr.replaceWith(pos, pos + 2, isAlone ? nodes.paragraph.create() : []);
    }
}

/** Keeps one width and one place for each column, also when one of them was deleted with the text in it. */
function keepWidths(tr: Transaction): void {
    tr.doc.forEach((node, pos) => {
        const { widths = [], places } = node.attrs;
        const isUneven = [widths, places ?? widths].some(({ length }) => length !== node.childCount);

        if (node.type === nodes.columns && isUneven) {
            const each = children(node);

            tr.setNodeAttribute(
                pos,
                "widths",
                each.map((_, i) => widths[i] ?? 1),
            );

            if (places) {
                tr.setNodeAttribute(
                    pos,
                    "places",
                    each.map((_, i) => places[i] ?? "start"),
                );
            }
        }
    });
}

const keeper = (prefix: string, known: Set<string>) =>
    new Plugin({
        appendTransaction(transactions, old, state) {
            if (!transactions.some((tr) => tr.docChanged)) {
                return null;
            }

            if (transactions.some((tr) => tr.getMeta("history$") || tr.getMeta(TRANSLATED))) {
                // Cubes of others can come in with a save, and their ids are as good as those from before.
                for (const id of cubeIds(state.doc)) {
                    known.add(id);
                }

                return null;
            }

            const tr = state.tr;

            keepTranslations(transactions, old.doc, tr);
            keepCubesApart(tr, prefix, known);
            dropEmptyGrids(tr);
            keepWidths(tr);

            return tr.docChanged ? tr : null;
        },
    });

/** Marks what is left to translate and shows cubes and names of places as on the reading page. */
function decorationsOf(state: EditorState): DecorationSet {
    const { doc, selection } = state;
    const here = columnsOf(state);
    const found: Decoration[] = [];
    const isRange = !(selection instanceof NodeSelection) && !selection.empty;
    const levelOf = headingLevels(!(doc.attrs.layout as PageLayout | undefined)?.hides?.includes("title"));

    doc.descendants((node, pos) => {
        const end = pos + node.nodeSize;

        // The browser marks only text, so a cube or a picture between two lines would look left out.
        if (isRange && node.isAtom && !node.isText && pos >= selection.from && end <= selection.to) {
            found.push(Decoration.node(pos, end, { class: "in-selection" }));
        }

        if (doc.attrs.locale !== SOURCE && lacksTranslation(doc.attrs.locale, node)) {
            found.push(Decoration.node(pos, end, { class: "untranslated" }));
        }

        if (node.type === nodes.heading) {
            const level = levelOf(node.attrs.level as number);

            // Looks as large as on the page, where a heading without one above it moves up.
            if (level !== node.attrs.level) {
                found.push(Decoration.node(pos, end, { class: `as-h${level}` }));
            }

            if (isLinked(runsOf(node))) {
                found.push(Decoration.node(pos, end, { class: "linked" }));
            }
        }

        if (node.attrs.look === "badge") {
            const tone = toneOf(runsOf(node));

            found.push(...(tone ? [Decoration.node(pos, end, { style: `--tone: ${tone}` })] : []));
        }

        if (node.type === nodes.columns && node.attrs.order === "steps") {
            const at = (here?.pos === pos && here.at) || 0;

            const start = placeOf({ node, pos }, at);

            found.push(Decoration.node(start, start + node.child(at).nodeSize, { class: "active" }));

            node.forEach((column, offset) => {
                const title = children(column).find(({ type }) => type === nodes.heading);
                const tone = title && toneOf(runsOf(title));
                const from = pos + 1 + offset;

                if (tone) {
                    found.push(Decoration.node(from, from + column.nodeSize, { style: `--tone: ${tone}` }));
                }
            });
        }

        if (node.type === nodes.grid) {
            found.push(Decoration.node(pos, end, { class: node.childCount > 1 ? "gallery" : "gallery alone" }));
        }

        return !node.isTextblock;
    });

    const link = linkAt(state);

    // Tells the popup beside the link where it is.
    if (link) {
        found.push(Decoration.inline(link.from, link.to, { class: "at-link" }));
    }

    for (const { from, name, isPlain } of spotsIn(doc)) {
        if (!isPlain) {
            found.push(
                ...facesOf(name).map((face, i) =>
                    Decoration.inline(from + i, from + i + 1, {
                        class: "face",
                        style: `--face: ${STICKER_COLORS[face]}`,
                    }),
                ),
            );
        }
    }

    return DecorationSet.create(doc, found);
}

const painter = new Plugin<DecorationSet>({
    state: {
        init: (_, state) => decorationsOf(state),
        apply: (tr, value, _old, state) => (tr.docChanged || tr.selectionSet ? decorationsOf(state) : value),
    },
    props: {
        decorations(state) {
            return this.getState(state);
        },
    },
});

/** Steps through the history. Changing the language is no edit, so it never takes its own press. */
const travel =
    (go: Command, depthOf: (state: EditorState) => number): Command =>
    (state, dispatch, view) => {
        if (!go(state, dispatch)) {
            return false;
        }

        const hasSwitched = view && view.state.doc.attrs.locale !== state.doc.attrs.locale;

        if (dispatch && hasSwitched && depthOf(view.state)) {
            go(view.state, dispatch);
        }

        return true;
    };

export const stepBack = travel(undo, undoDepth);
export const stepForward = travel(redo, redoDepth);

const breakLine: Command = (state, dispatch) => {
    dispatch?.(state.tr.replaceSelectionWith(nodes.hard_break.create()).scrollIntoView());

    return true;
};

/** Looks that often run over several lines. Every other look is for one line alone. */
const CONTINUED = new Set(["moves", "note"]);

/** Goes on with the same look on the next line, and leaves it from an empty one. */
const continueLook: Command = (state, dispatch) => {
    const { $from, empty } = state.selection;
    const { parent } = $from;
    const { look, color, other } = parent.attrs;

    if (!empty || !CONTINUED.has(look) || $from.parentOffset < parent.content.size) {
        return false;
    }

    const tr = parent.content.size
        ? state.tr.split($from.pos, 1, [{ type: parent.type, attrs: { look, color } }])
        : state.tr.setNodeMarkup($from.before(), null, { look: null, other });

    dispatch?.(tr.scrollIntoView());

    return true;
};

/**
 * Moves the cursor past an emptied English line instead of deleting it, since that would delete
 * its Vietnamese text as well. The block menu still deletes both.
 */
const passAwaiting =
    (side: -1 | 1): Command =>
    (state, dispatch) => {
        const { $from, empty } = state.selection;
        const isAtEdge = $from.parentOffset === (side < 0 ? 0 : $from.parent.content.size);

        if (!(state.selection instanceof TextSelection) || !empty || !isAtEdge) {
            return false;
        }

        const edge = state.doc.resolve(side < 0 ? $from.before() : $from.after());
        const next = Selection.findFrom(edge, side, true);
        const isNear = [$from.parent, next?.$from.parent].some((node) => node && isAwaitingText(state.doc, node));

        if (!isNear) {
            return false;
        }

        if (next) {
            dispatch?.(state.tr.setSelection(next).scrollIntoView());
        }

        return true;
    };

export const writeBelow: Command = (state, dispatch) =>
    state.selection instanceof NodeSelection && insertAfter(nodes.paragraph.create())(state, dispatch);

const isWritten = ({ isTextblock, type }: Node): boolean =>
    isTextblock || type === nodes.bullet_list || type === nodes.ordered_list;

/** Starts a line below the last block. A lesson that ends with text already has a place to go on. */
export const writeAtEnd: Command = ({ doc, tr }, dispatch) => {
    if (!doc.lastChild || isWritten(doc.lastChild)) {
        return false;
    }

    const end = doc.content.size;

    tr.insert(end, nodes.paragraph.create());
    dispatch?.(tr.setSelection(TextSelection.create(tr.doc, end + 1)).scrollIntoView());

    return true;
};

/** Takes a press on the empty space below the last block as the wish to write there. */
const space = new Plugin({
    props: {
        handleClick(view, _at, { target, clientY }) {
            const last = view.dom.lastElementChild?.getBoundingClientRect();
            const isBelow = target === view.dom && last && clientY > last.bottom;

            return Boolean(isBelow) && writeAtEnd(view.state, view.dispatch, view);
        },
    },
});

/** Selects one text first and the lesson on a second press, so typing rarely replaces it all. */
const selectText: Command = (state, dispatch) => {
    const { $from, $to, from, to } = state.selection;
    const start = $from.start();
    const end = $from.end();
    const isWhole = from === start && to === end;

    if (!$from.parent.isTextblock || !$from.sameParent($to) || isWhole) {
        return false;
    }

    dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, start, end)));

    return true;
};

const keys: Record<string, Command> = {
    "Mod-a": (state, dispatch) => !habits.selectsPage && selectText(state, dispatch),
    "Shift-Mod-z": stepForward,
    Enter: chainCommands(writeBelow, splitListItem(nodes.list_item), continueLook),
    "Shift-Enter": chainCommands(writeBelow, exitCode, breakLine),
    Backspace: passAwaiting(-1),
    "Mod-Backspace": passAwaiting(-1),
    "Shift-Backspace": passAwaiting(-1),
    Delete: passAwaiting(1),
    "Mod-Delete": passAwaiting(1),
    // Stays in the list even where an item cannot go deeper, or typing would go on elsewhere.
    Tab: (state, dispatch) => indent(state, dispatch) || Boolean(listOf(state)),
    "Shift-Tab": outdent,
};

/** What the combinations do that each person can change. Saving and adding a cube belong to the page. */
const CHOSEN: Partial<Record<Action, Command>> = {
    undo: stepBack,
    redo: stepForward,
    bold: toggleBold,
    italic: toggleItalic,
    text: setStyle("text"),
    h2: setStyle("h2"),
    h3: setStyle("h3"),
    h4: setStyle("h4"),
    moves: toggleBox("moves"),
    result: toggleBox("result"),
    note: toggleBox("note"),
    up: gliding(move(-1)),
    down: gliding(move(1)),
};

const chosenKeys = new Plugin({
    props: {
        handleKeyDown(view, event) {
            const action = actionOf(event);
            const command = action && CHOSEN[action];

            return Boolean(command?.(view.state, view.dispatch, view));
        },
    },
});

/** Typing `## ` at the start of a line makes a heading, as many writing apps do. */
const headingRule = new InputRule(/^(#{1,3})\s$/, (state, match, start, end) => {
    const $start = state.doc.resolve(start);

    if ($start.depth !== frameDepth($start) + 1) {
        return null;
    }

    return state.tr.delete(start, end).setNodeMarkup($start.before(), nodes.heading, {
        level: (match[1]?.length ?? 1) + 1,
        id: "",
        other: $start.parent.attrs.other,
    });
});

const rules = inputRules({
    rules: [
        headingRule,
        wrappingInputRule(/^\s*[-*]\s$/, nodes.bullet_list),
        wrappingInputRule(
            /^(\d+)\.\s$/,
            nodes.ordered_list,
            (match) => ({ order: Number(match[1]) }),
            (match, node) => node.childCount + node.attrs.order === Number(match[1]),
        ),
    ],
});

const withoutOther = (fragment: Fragment): Fragment =>
    Fragment.from(
        children(schema.topNodeType.create(null, fragment)).map((node) =>
            node.isText || node.isAtom
                ? node
                : node.type.create(
                      "other" in node.attrs ? { ...node.attrs, other: null } : node.attrs,
                      withoutOther(node.content),
                      node.marks,
                  ),
        ),
    );

/**
 * Notes the language on copied text. Pasted into another language it leaves its translations
 * behind, or two languages would change places.
 */
function clipboard(): Plugin {
    let copiedIn = "";
    let pastedFrom = "";

    const serializer = DOMSerializer.fromSchema(schema);

    const noting = Object.assign(Object.create(serializer) as DOMSerializer, {
        serializeFragment(...args: Parameters<DOMSerializer["serializeFragment"]>) {
            const result = serializer.serializeFragment(...args);

            for (const element of (result as DocumentFragment).querySelectorAll("[data-other]")) {
                element.setAttribute("data-in", copiedIn);
            }

            return result;
        },
    });

    return new Plugin({
        props: {
            clipboardSerializer: noting,
            transformCopied(slice, view) {
                copiedIn = view.state.doc.attrs.locale;

                return slice;
            },
            transformPastedHTML(html) {
                pastedFrom = /data-in="(\w+)"/.exec(html)?.[1] ?? "";

                return html;
            },
            transformPasted(slice, view) {
                const isForeign = pastedFrom !== "" && pastedFrom !== view.state.doc.attrs.locale;

                pastedFrom = "";

                return isForeign ? new Slice(withoutOther(slice.content), slice.openStart, slice.openEnd) : slice;
            },
        },
    });
}

export const pluginsOf = (cubePrefix: string, doc: Node): Plugin[] => [
    rules,
    chosenKeys,
    space,
    keymap(keys),
    // Escape closes what is on top, while the text would answer it first and select a block.
    keymap({ ...baseKeymap, Escape: () => false }),
    history({ depth: 500 }),
    dropCursor({ width: 3, class: "drop-line", color: false }),
    keeper(cubePrefix, cubeIds(doc)),
    clipboard(),
    painter,
    marker,
    waiting,
    company,
    carrier,
];

export function cubeIds(doc: Node): Set<string> {
    const ids = new Set<string>();

    doc.descendants((node) => {
        if (node.type === nodes.cube) {
            ids.add(node.attrs.id as string);
        }

        return !node.isTextblock;
    });

    return ids;
}
