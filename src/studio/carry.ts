// Shows a block that is dragged as a card under the pointer, and lets the blocks glide when they change places.
import type { Node } from "prosemirror-model";
import { NodeSelection, Plugin, PluginKey, type Command, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { isCalm } from "../lib/calm.ts";
import { curveOf, glideTime } from "../lib/motion.ts";
import { nodes } from "./schema.ts";

interface Point {
    x: number;
    y: number;
}

/** Largest picture of a block, so the place it is dragged to stays in sight. */
const WIDTH = 320;
const HEIGHT = 240;
/** Name of the animations here, which tells them from those of the blocks themselves. */
const GLIDE = "glide";

const key = new PluginKey<DecorationSet>("carry");

/** Returns where a block of the page is that draws this element. */
export function posOf(view: EditorView, dom: Element): number | undefined {
    let found: number | undefined;

    view.state.doc.descendants((node, pos) => {
        if (found === undefined && view.nodeDOM(pos) === dom) {
            found = pos;
        }

        return found === undefined && !node.isTextblock;
    });

    return found;
}

/** Dims a block while it is away, or none again. */
export const dimmed = (tr: Transaction, at?: number): Transaction => tr.setMeta(key, { at });

/** Copies a block as it looks. A copied canvas is empty, and a copied frame would load its website again. */
function copyOf(block: HTMLElement): HTMLElement {
    const copy = block.cloneNode(true) as HTMLElement;
    const drawn = block.querySelectorAll("canvas");

    copy.querySelectorAll("canvas").forEach((canvas, i) => {
        const picture = drawn[i];

        if (picture?.width && picture.height) {
            canvas.getContext("2d")?.drawImage(picture, 0, 0);
        }
    });
    copy.querySelectorAll("iframe").forEach((frame) => frame.removeAttribute("src"));
    copy.classList.remove("ProseMirror-selectednode");

    return copy;
}

/** Moves the blocks of one text to their new places, instead of letting them jump. */
class Glide {
    /** Where each block was, by what it says and by its element, since a change keeps only one of them. */
    private before: Map<Node | Element, Point> | undefined;
    /** Where the block on the card is, seen from the pointer. */
    private held: Point = { x: 0, y: 0 };

    constructor(private readonly view: EditorView) {}

    /** Puts the card under the pointer in place of the picture that the browser would take. */
    lift({ dataTransfer, clientX, clientY }: DragEvent, pos: number): void {
        const { view } = this;
        const block = view.nodeDOM(pos);
        const host = view.dom.parentElement;

        if (!(block instanceof HTMLElement) || !host || !dataTransfer) {
            return;
        }

        const { left, top, width, height } = block.getBoundingClientRect();
        const type = view.state.doc.nodeAt(pos)?.type;
        const isText = type?.isTextblock || type === nodes.bullet_list || type === nodes.ordered_list;
        // Text and a cube fit into less room, while anything else only looks right in the width it was made for.
        const wide = isText || type === nodes.cube ? Math.min(width, WIDTH) : width;
        const card = document.createElement("div");
        const copy = copyOf(block);

        card.className = "carried";
        card.append(document.createElement("div"));
        card.firstElementChild?.append(copy);
        copy.style.width = `${wide}px`;
        host.append(card);

        // Only the end of a long text is cut off, since small letters could not be read.
        if (!isText) {
            copy.style.zoom = String(Math.min(WIDTH / wide, HEIGHT / copy.offsetHeight, 1));
        }

        const outer = card.getBoundingClientRect();
        const inner = copy.getBoundingClientRect();
        const share = (at: number, size: number, whole: number) => Math.min(Math.max(at / size, 0), 1) * whole;
        const x = share(clientX - left, width, outer.width);
        const y = share(clientY - top, height, outer.height);

        this.held = { x: inner.x - outer.x - x, y: inner.y - outer.y - y };
        dataTransfer.setDragImage(card, x, y);
        // The browser takes its picture once this event is over.
        setTimeout(() => card.remove());
    }

    /** Notes where everything is, right before a change. A block that is dropped comes from the pointer. */
    remember(dropped?: { node: Node; at: Point }): void {
        const { left, top } = this.view.dom.getBoundingClientRect();

        this.before = new Map();

        for (const { node, dom } of this.blocks) {
            const { x, y } = dom.getBoundingClientRect();
            const place = { x: x - left, y: y - top };

            this.before.set(node, place).set(dom, place);
        }

        if (dropped) {
            const { node, at } = dropped;

            this.before.set(node, { x: at.x + this.held.x - left, y: at.y + this.held.y - top });
        }

        // A change that comes to nothing must not leave this behind for the next one.
        queueMicrotask(() => (this.before = undefined));
    }

    play(): void {
        const { before, view, blocks } = this;

        this.before = undefined;

        if (!before || isCalm()) {
            return;
        }

        for (const { dom } of blocks) {
            dom.getAnimations()
                .filter(({ id }) => id === GLIDE)
                .forEach((each) => each.cancel());
        }

        const { left, top } = view.dom.getBoundingClientRect();
        const timing = { id: GLIDE, duration: glideTime(), easing: curveOf("--ease") };

        const found = blocks.map(({ node, dom }) => {
            const { x, y, height } = dom.getBoundingClientRect();
            const old = before.get(node) ?? before.get(dom);
            const by = old && { x: old.x + left - x, y: old.y + top - y };
            const isSeen = [y, y + (by?.y ?? 0)].some((at) => at < innerHeight && at + height > 0);

            return { dom, by, isSeen };
        });

        const ways = new Map(found.map(({ dom, by }) => [dom as Element, by]));

        for (const { dom, by, isSeen } of found) {
            let around = dom.parentElement;

            while (around && !ways.has(around)) {
                around = around.parentElement;
            }

            // What stands in a moving column already goes along with it.
            const { x, y } = (around && ways.get(around)) ?? { x: 0, y: 0 };
            const way = by && { x: by.x - x, y: by.y - y };

            if (way && isSeen && Math.hypot(way.x, way.y) > 1) {
                dom.animate([{ translate: `${way.x}px ${way.y}px` }, { translate: "0 0" }], timing);
            }
        }
    }

    /** Lists what can stand beside or below something else, each after what it stands in. */
    private get blocks(): { node: Node; dom: HTMLElement }[] {
        const { view } = this;
        const found: { node: Node; dom: HTMLElement }[] = [];

        view.state.doc.descendants((node, pos) => {
            const dom = view.nodeDOM(pos);

            if (dom instanceof HTMLElement) {
                found.push({ node, dom });
            }

            return node.type === nodes.grid || node.type === nodes.columns || node.type === nodes.column;
        });

        return found;
    }
}

const glides = new WeakMap<EditorView, Glide>();

/** Lets the blocks glide when a command moves one of them. */
export const gliding =
    (command: Command): Command =>
    (state, dispatch, view) => {
        if (dispatch && view) {
            glides.get(view)?.remember();
        }

        return command(state, dispatch, view);
    };

/** Shows a block as the card that is dragged, and dims it where it still is. */
export function carry(view: EditorView, event: DragEvent, pos: number): void {
    glides.get(view)?.lift(event, pos);
    view.dispatch(dimmed(view.state.tr, pos));
}

export const carrier = new Plugin<DecorationSet>({
    key,
    state: {
        init: () => DecorationSet.empty,
        apply(tr, away) {
            const change = tr.getMeta(key) as { at?: number } | undefined;

            if (!change) {
                return tr.getMeta("uiEvent") === "drop" ? DecorationSet.empty : away.map(tr.mapping, tr.doc);
            }

            const { at } = change;
            const node = at === undefined ? null : tr.doc.nodeAt(at);

            return node && at !== undefined
                ? DecorationSet.create(tr.doc, [Decoration.node(at, at + node.nodeSize, { class: "away" })])
                : DecorationSet.empty;
        },
    },
    props: {
        decorations: (state) => key.getState(state),
        handleDrop(view, { clientX: x, clientY: y }, { content, openStart }, isMoved) {
            const node = content.firstChild;

            if (isMoved && node && !openStart) {
                glides.get(view)?.remember({ node, at: { x, y } });
            }

            return false;
        },
    },
    view(view) {
        const glide = new Glide(view);

        // The text editor hears this first, so what is dragged is known by now.
        const start = (event: DragEvent) => {
            const { selection } = view.state;
            const { node } = (view.dragging ?? {}) as { node?: NodeSelection };
            const dragged = node ?? (selection instanceof NodeSelection ? selection : undefined);

            if (view.dragging && dragged) {
                carry(view, event, dragged.from);
            }
        };

        const end = () => view.dispatch(dimmed(view.state.tr));

        glides.set(view, glide);
        view.dom.addEventListener("dragstart", start);
        view.dom.addEventListener("dragend", end);

        return {
            update: (_view, { doc }) => doc !== view.state.doc && glide.play(),
            destroy() {
                glides.delete(view);
                view.dom.removeEventListener("dragstart", start);
                view.dom.removeEventListener("dragend", end);
            },
        };
    },
});
