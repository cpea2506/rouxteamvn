// Tells in a new step what belongs where, which readers never see.
import type { Node } from "prosemirror-model";
import { Plugin, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { isEmptyLine, isUnnamed } from "./blocks.ts";
import { columnsOf, placeOf } from "./columns.ts";
import { children } from "./document.ts";
import { say } from "./messages.ts";
import { nodes } from "./schema.ts";

/** What a step shows beside its text. */
const PICTURES = new Set([nodes.grid, nodes.image, nodes.embed]);

const ROOM = { side: 1, ignoreSelection: true, stopEvent: () => true };

/** Shows where the cube of a step goes, and leaves the press to the editor. */
function roomForCube(): HTMLElement {
    const room = document.createElement("div");
    const button = document.createElement("button");

    room.className = "room";
    room.contentEditable = "false";
    button.type = "button";
    button.className = "chip";
    button.textContent = say("addCube");
    room.append(button);

    return room;
}

/** Says what belongs into the lines of a new step, without writing anything into them. */
function hintsOf(step: Node, start: number): Decoration[] {
    const [name, text] = children(step);

    if (name?.type !== nodes.heading) {
        return [];
    }

    const hint = (pos: number, node: Node, words: string) =>
        Decoration.node(pos, pos + node.nodeSize, { class: "hint", "data-hint": words });

    return [
        ...(isUnnamed(name) ? [hint(start, name, say("stepTitle"))] : []),
        ...(text && isEmptyLine(text) ? [hint(start + name.nodeSize, text, say("stepText"))] : []),
    ];
}

function hintsIn(state: EditorState): DecorationSet {
    const { doc } = state;
    const here = columnsOf(state);
    const found: Decoration[] = [];

    doc.forEach((node, pos) => {
        if (node.type !== nodes.columns || node.attrs.order !== "steps") {
            return;
        }

        const chosen = (here?.pos === pos && here.at) || 0;

        node.forEach((step, _, at) => {
            const start = placeOf({ node, pos }, at);

            found.push(...hintsOf(step, start + 1));

            if (at === chosen && !children(step).some(({ type }) => PICTURES.has(type))) {
                found.push(Decoration.widget(start + step.nodeSize - 1, roomForCube, ROOM));
            }
        });
    });

    return DecorationSet.create(doc, found);
}

export const hints = new Plugin<DecorationSet>({
    state: {
        init: (_, state) => hintsIn(state),
        apply: (tr, value, _old, state) => (tr.docChanged || tr.selectionSet ? hintsIn(state) : value),
    },
    props: {
        decorations(state) {
            return this.getState(state);
        },
    },
});
