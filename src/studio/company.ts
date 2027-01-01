// Shows in the text where the others are.
import type { Node } from "prosemirror-model";
import { Plugin, PluginKey, type Command, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { blockAt } from "./blocks.ts";
import type { Colleague } from "./shared/lessons.ts";
import { nodes } from "./schema.ts";

/** Colours that tell people apart, each readable beside white in both themes. */
const TONES = ["#2563eb", "#c2410c", "#15803d", "#9333ea", "#be185d", "#0f766e"];

/** Returns the colour of a tab, which stays the same as long as it is open. */
export const toneOf = (client: string): string =>
    TONES[[...client].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % TONES.length] ?? "";

/** Names the block with the cursor by its number on the page, and by its column and number inside columns. */
export function placeIn({ doc, selection }: EditorState): string {
    const found = blockAt(doc, selection.from);

    if (!found) {
        return "";
    }

    const $pos = doc.resolve(found.pos);

    return Array.from({ length: $pos.depth + 1 }, (_, depth) => $pos.index(depth)).join(".");
}

/** Returns the block at such a place, or nothing where the page no longer has it. */
export function blockIn(doc: Node, place: string): { node: Node; pos: number } | undefined {
    if (!/^\d+(\.\d+)*$/.test(place)) {
        return undefined;
    }

    let node = doc;
    let pos = -1;

    for (const step of place.split(".").map(Number)) {
        const child = node.maybeChild(step);

        if (!child) {
            return undefined;
        }

        pos += 1;

        for (let i = 0; i < step; i += 1) {
            pos += node.child(i).nodeSize;
        }

        node = child;
    }

    return { node, pos };
}

type Shown = Pick<Colleague, "client" | "name" | "place">;

const COMPANY = new PluginKey<Shown[]>("company");

/** Marks the blocks the others edit. */
export const showCompany =
    (shown: Shown[]): Command =>
    (state, dispatch) => {
        const before = COMPANY.getState(state) ?? [];
        const textOf = (all: Shown[]) => all.map(({ client, name, place }) => [client, name, place].join()).join(";");

        if (textOf(before) === textOf(shown)) {
            return false;
        }

        dispatch?.(state.tr.setMeta(COMPANY, shown).setMeta("addToHistory", false));

        return true;
    };

export const company = new Plugin<Shown[]>({
    key: COMPANY,
    state: {
        init: () => [],
        apply: (tr, value) => (tr.getMeta(COMPANY) as Shown[] | undefined) ?? value,
    },
    props: {
        decorations(state) {
            const found = (COMPANY.getState(state) ?? []).flatMap(({ client, name, place }) => {
                const block = blockIn(state.doc, place);

                return block && block.node.type !== nodes.column
                    ? [
                          Decoration.node(block.pos, block.pos + block.node.nodeSize, {
                              class: "taken",
                              "data-by": name,
                              style: `--by: ${toneOf(client)}`,
                          }),
                      ]
                    : [];
            });

            return DecorationSet.create(state.doc, found);
        },
    },
});
