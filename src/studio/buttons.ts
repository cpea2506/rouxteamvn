// Works on one button of a row, which only holds several because they stand side by side.
import type { Node } from "prosemirror-model";
import { type Command, NodeSelection } from "prosemirror-state";
import type { ButtonLink, Widgets } from "../lib/content/widgets.ts";
import { blockAt, insertAfter, setAttrs } from "./blocks.ts";
import { nodes } from "./schema.ts";
import { WIDGETS, tidiedAll } from "./shared/forms.ts";

type Row = Widgets["buttons"];

const { items: list } = WIDGETS.buttons;

/** The settings of one button. */
export const BUTTON_FIELDS = list.type === "list" ? list.fields : {};

const newButton = (): ButtonLink => tidiedAll(BUTTON_FIELDS, {}) as unknown as ButtonLink;

/** Returns the row of buttons that a block is, if it is one. */
export const rowOf = (node: Node | null | undefined): Row | undefined =>
    node?.type === nodes.widget && node.attrs.kind === "buttons" ? (node.attrs.data as Row) : undefined;

/** Adds a button at the end of the row at a place or at the cursor, or a new row where there is none. */
export const insertButton =
    (at?: number): Command =>
    (state, dispatch) => {
        const near = blockAt(state.doc, at ?? state.selection.from);
        const row = rowOf(near?.node);

        if (!near || !row) {
            return insertAfter(nodes.widget.create({ kind: "buttons", data: { items: [newButton()] } }), at)(
                state,
                dispatch,
            );
        }

        return setAttrs(near.pos, { data: { ...row, items: [...row.items, newButton()] } })(state, dispatch);
    };

/** Takes one button out of the selected row. The last one is left to the command that removes blocks. */
export const removeButton =
    (which: number): Command =>
    (state, dispatch) => {
        const { selection } = state;
        const row = selection instanceof NodeSelection ? rowOf(selection.node) : undefined;

        if (!row || row.items.length < 2) {
            return false;
        }

        const items = row.items.filter((_, i) => i !== which);

        return setAttrs(selection.from, { data: { ...row, items } })(state, dispatch);
    };
