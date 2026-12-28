// Lets a block of the lesson be picked up, while the others make room for it wherever it could go.
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, TextSelection } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { isCalm } from "../lib/calm.ts";
import { curveOf, glideTime } from "../lib/motion.ts";
import { relocated } from "./blocks.ts";
import { Ghost } from "./ghost.ts";
import { Hold, Scroller, type Held, type Point } from "./hold.ts";
import { placeAt, roomOf, type Box, type Room } from "./places.ts";
import { nodes } from "./schema.ts";

/** Height of the zone at both ends of the window in which the page scrolls on, which the bars above lie in. */
const ZONE = 120;
/** Pixels beside the text at which a block goes back to its place, since nobody drops it there on purpose. */
const ASIDE = 90;
/** Name of the animations here, which tells them from those of the blocks themselves. */
const GLIDE = "glide";
/** What can be picked up by itself, since a press on it does not go into any text. */
const WHOLE = ".cell, .picture, .frame, .part";

/** Tells what a card answers by itself, while the rest of it selects or lifts the card. */
export const isControl = (target: EventTarget | null): boolean =>
    target instanceof Element && Boolean(target.closest("button, canvas"));

interface Carried {
    /** Place of the block that is away, or of its row when a cube stood there alone. */
    from: number;
    /** Place that the gap is in. */
    to: number;
    gap: HTMLElement;
    width: number;
}

interface Carrying {
    carried?: Carried;
    /** Place of a block whose picture is still on its way there. */
    landing?: number;
    /** Set while the chosen block is one that has only just been moved. */
    isDropped?: boolean;
}

const key = new PluginKey<Carrying>("carry");

export const isCarrying = (state: EditorState): boolean => Boolean(key.getState(state)?.carried);

/** Tells that a block is chosen because it was moved, and not to change what is in it. */
export const isDropped = (state: EditorState): boolean => Boolean(key.getState(state)?.isDropped);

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

/** Lists what can stand beside or below something else, each after what it stands in. */
function blocksOf(view: EditorView): { node: Node; dom: HTMLElement }[] {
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

/**
 * Changes the text, whose blocks then glide to their new places from wherever they are. Returns where they
 * belong, seen from the corner of the text.
 */
function glide(view: EditorView, change: () => void): Map<Element, Box> {
    const corner = () => view.dom.getBoundingClientRect();
    const { left, top } = corner();
    // By what a block says and by its element, since a change keeps only one of them.
    const before = new Map<Node | Element, Point>();

    for (const { node, dom } of blocksOf(view)) {
        const { x, y } = dom.getBoundingClientRect();
        const place = { x: x - left, y: y - top };

        before.set(node, place).set(dom, place);
    }

    change();

    const blocks = blocksOf(view);

    for (const { dom } of blocks) {
        dom.getAnimations()
            .filter(({ id }) => id === GLIDE)
            .forEach((each) => each.cancel());
    }

    const now = corner();

    const found = blocks.map(({ node, dom }) => {
        const { x, y, width, height } = dom.getBoundingClientRect();
        const box = { left: x - now.x, top: y - now.y, right: x - now.x + width, bottom: y - now.y + height };
        const old = before.get(node) ?? before.get(dom);
        const by = old && { x: old.x - box.left, y: old.y - box.top };
        const isSeen = [y, y + (by?.y ?? 0)].some((at) => at < innerHeight && at + height > 0);

        return { dom, box, by, isSeen: isSeen && !dom.matches(".away, .landing") };
    });

    const ways = new Map(found.map(({ dom, by }) => [dom as Element, by]));
    const timing = { id: GLIDE, duration: glideTime(), easing: curveOf("--ease") };

    for (const { dom, by, isSeen } of isCalm() ? [] : found) {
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

    return new Map(found.map(({ dom, box }) => [dom, box]));
}

/** Lets the blocks glide when a command moves one of them. */
export const gliding =
    (command: Command): Command =>
    (state, dispatch, view) => {
        let isDone = false;
        const run = () => void (isDone = command(state, dispatch, view));

        if (dispatch && view) {
            glide(view, run);
        } else {
            run();
        }

        return isDone;
    };

/** Carries one block of a text at a time, from the press to the place where it lands. */
class Carrier {
    private readonly hold: Hold;
    /** What is still on its way to its place. */
    private flying: Ghost | undefined;
    private isGone = false;

    constructor(private readonly view: EditorView) {
        this.hold = new Hold(view.dom);
    }

    destroy(): void {
        this.isGone = true;
        this.hold.destroy();
        this.flying?.remove();
    }

    press(event: PointerEvent, pos: number, isGrip = false): void {
        const isTouch = event.pointerType !== "mouse";

        this.hold.start(event, (from) => this.lift(pos, from, isTouch), isGrip);
    }

    private lift(pos: number, start: Point, isTouch: boolean): Held | undefined {
        const { view } = this;

        this.settle();

        const { doc } = view.state;
        const node = doc.nodeAt(pos);
        const block = view.nodeDOM(pos);
        const host = view.dom.parentElement;

        if (!node || !host || !(block instanceof HTMLElement)) {
            return undefined;
        }

        const isCube = node.type === nodes.cube;
        const $pos = doc.resolve(pos);
        // The row of a cube that stands alone goes along with it.
        const from = isCube && $pos.parent.childCount === 1 ? $pos.before() : pos;
        const thing = { node: doc.nodeAt(from)!, pos: from };
        const home = from + thing.node.nodeSize;
        const isInColumn = doc.resolve(from).parent.type === nodes.column;
        const ghost = new Ghost(host, block, node, start);
        const scroller = new Scroller(view.dom, start.y, ZONE);
        const { width } = block.getBoundingClientRect();

        // Taken before the block is hidden, which it must not have from it.
        const empty = block.cloneNode() as HTMLElement;
        const row = document.createElement("div");

        empty.removeAttribute("id");
        empty.classList.remove("ProseMirror-selectednode");
        empty.classList.add("gap");
        row.className = "gallery alone gap";

        let to = home;
        let room: Room;
        let height = 0;
        let isFitted = false;

        /** Moves the gap, which the text then lays itself out around as if the block were there. */
        const open = (next: number) => {
            const isRow = doc.resolve(next).parent.type === nodes.grid;
            const gap = (isCube && !isRow ? row : empty).cloneNode() as HTMLElement;

            to = next;

            const boxes = glide(view, () => {
                view.dispatch(view.state.tr.setMeta(key, { carried: { from, to, gap, width } }));
                // Some blocks are only as wide as what is in them, which the gap has nothing of.
                isFitted ||= !height && Math.abs(gap.offsetWidth - width) > 1;

                const most = isFitted ? Math.min(width, gap.parentElement?.clientWidth ?? width) : gap.offsetWidth;

                height = ghost.fit(isCube && !isRow ? width : most);
                gap.style.height = `${height}px`;
            });

            room = roomOf(doc, 0, thing, (at) => {
                const dom = view.nodeDOM(at);
                const box = dom instanceof Element ? boxes.get(dom) : undefined;

                return box && box.right > box.left ? box : undefined;
            });
        };

        const placeOf = ({ x }: Point): number => {
            const corner = view.dom.getBoundingClientRect();
            const box = ghost.box;
            const middle = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };

            if (x < corner.left - ASIDE || x > corner.right + ASIDE) {
                return home;
            }

            // A cube pushes others away from its middle, and anything else with its upper and lower edge.
            const reach = isCube
                ? { ...middle, top: middle.y, bottom: middle.y }
                : {
                      x: isInColumn ? box.left + 8 : x,
                      y: box.top + Math.min(height / 2, 20),
                      top: box.top,
                      bottom: box.top + height,
                  };

            const place = placeAt(
                room,
                {
                    x: reach.x - corner.left,
                    y: reach.y - corner.top,
                    top: reach.top - corner.top,
                    bottom: reach.bottom - corner.top,
                },
                to,
            );

            return place >= from && place <= home ? home : place;
        };

        const land = (place: number, speed: Point) => {
            const { state } = view;
            const isKnown = isCarrying(state);
            const isMoved = isKnown && place !== home;
            const { tr, pos: at } = isMoved ? relocated(state, from, place) : { tr: state.tr, pos };

            this.flying = ghost;

            if (this.isGone || !isKnown) {
                // Somebody else has changed the text, so the block is wherever that has put it.
                return this.settle();
            }

            const boxes = glide(view, () => view.dispatch(tr.setMeta(key, { landing: at, isDropped: isMoved })));
            const { landing } = key.getState(view.state) ?? {};
            const target = landing === undefined ? null : view.nodeDOM(landing);
            const box = target instanceof HTMLElement ? boxes.get(target) : undefined;

            if (isMoved && !isTouch) {
                view.focus();
            }

            if (!(target instanceof HTMLElement) || !box || isCalm()) {
                return this.settle();
            }

            const isLike = ghost.isLike(box);
            const corner = view.dom.getBoundingClientRect();

            if (!isLike) {
                this.uncover();
                target.animate([{ opacity: 0 }, { opacity: 1 }], glideTime() / 2);
            }

            void ghost
                .land({ left: box.left + corner.left, top: box.top + corner.top }, speed, !isLike)
                .then(() => this.flying === ghost && this.settle());
        };

        open(home);

        return {
            follow: (at, elapsed) => {
                if (!isCarrying(view.state)) {
                    return this.hold.letGo();
                }

                scroller.step(at.y, elapsed);
                ghost.follow(at);

                const next = placeOf(at);

                if (next !== to) {
                    open(next);
                }
            },
            drop: (speed) => land(to, speed),
            putBack: () => land(home, { x: 0, y: 0 }),
        };
    }

    /** Shows the block itself again in place of its picture. */
    private settle(): void {
        const { flying } = this;

        this.flying = undefined;
        flying?.remove();

        if (flying && !this.isGone) {
            this.uncover();
        }
    }

    private uncover(): void {
        const { state } = this.view;
        const { landing, isDropped } = key.getState(state) ?? {};

        if (landing !== undefined) {
            this.view.dispatch(state.tr.setMeta(key, { isDropped }));
        }
    }
}

const carriers = new WeakMap<EditorView, Carrier>();

/** Waits for a press on the grip of a block to become a drag of the block. */
export const pickUp = (view: EditorView, event: PointerEvent, pos: number): void =>
    carriers.get(view)?.press(event, pos, true);

export const carrier = new Plugin<Carrying>({
    key,
    state: {
        init: () => ({}),
        apply(tr, value) {
            const change = tr.getMeta(key) as Carrying | undefined;

            if (change || !(tr.docChanged || tr.selectionSet)) {
                return change ?? value;
            }

            if (value.carried) {
                return tr.docChanged ? {} : value;
            }

            return value.landing === undefined ? {} : { landing: tr.mapping.map(value.landing) };
        },
    },
    props: {
        attributes: (state): Record<string, string> => (isCarrying(state) ? { class: "carrying" } : {}),
        decorations(state) {
            const { carried, landing } = key.getState(state) ?? {};

            const dressed = (pos: number, attrs: Record<string, string>) =>
                Decoration.node(pos, pos + (state.doc.nodeAt(pos)?.nodeSize ?? 0), attrs);

            if (carried) {
                const { from, to, gap, width } = carried;

                return DecorationSet.create(state.doc, [
                    dressed(from, { class: "away", style: `width: ${width}px` }),
                    Decoration.widget(to, gap, { side: -1, ignoreSelection: true }),
                ]);
            }

            return landing === undefined
                ? DecorationSet.empty
                : DecorationSet.create(state.doc, [dressed(landing, { class: "landing" })]);
        },
        handleDOMEvents: {
            pointerdown(view, event) {
                const { target } = event;
                const block = target instanceof Element && !isControl(target) && target.closest(WHOLE);
                const pos = block ? posOf(view, block) : undefined;

                if (pos !== undefined) {
                    carriers.get(view)?.press(event, pos);
                }

                return false;
            },
            // A press on it chooses it once more, which changes nothing that would be heard otherwise.
            click(view) {
                if (isDropped(view.state)) {
                    view.dispatch(view.state.tr.setMeta(key, {}));
                }

                return false;
            },
            // The browser would drag a picture of its own, while only selected text is left to it.
            dragstart(view, event) {
                const isWhole = event.target instanceof Element && event.target.closest(WHOLE);

                if (isWhole || !(view.state.selection instanceof TextSelection)) {
                    event.preventDefault();
                }

                return false;
            },
        },
    },
    view(view) {
        const each = new Carrier(view);

        carriers.set(view, each);

        return { destroy: () => each.destroy() };
    },
});
