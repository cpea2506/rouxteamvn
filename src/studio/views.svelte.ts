// Draws cubes, pictures and embeds in the document with the site's own components.
import { DOMSerializer, type Node } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";
import type { EditorView, NodeView, NodeViewConstructor } from "prosemirror-view";
import { mount, unmount } from "svelte";
import { frameOf } from "../lib/content/embeds.ts";
import { i18n } from "../lib/i18n.svelte.ts";
import { ALIGNS, type SiteValue } from "../lib/content/types.ts";
import { SOURCE, type Locale } from "../lib/types.ts";
import { valueIn } from "../lib/content/values.ts";
import type { WidgetSite } from "../lib/widgets/site.ts";
import { isControl } from "./carry.ts";
import CubeCard from "./CubeCard.svelte";
import { cubeOf, widgetOf } from "./document.ts";
import { drawSoon } from "./filling.ts";
import { store } from "./client.ts";
import { nodes } from "./schema.ts";
import { say } from "./messages.ts";
import { panel } from "./panel.svelte.ts";
import { captionIn } from "./shared/lessons.ts";
import WidgetCard from "./WidgetCard.svelte";
import { siteTotals, today } from "./widgets.ts";

const block = (className: string): HTMLElement => {
    const dom = document.createElement("div");

    dom.className = className;
    dom.contentEditable = "false";

    return dom;
};

/** Pixels a press on a cube may move and still select its card instead of turning it. */
const CLICK_SLOP = 6;

/** Selects a block after a press on it, which the browser can answer with a cursor beside it. */
function select(view: EditorView, pos: number): void {
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
    view.focus();
}

/** The card plays and turns as on the reading page, and none of that changes the lesson. */
const cube: NodeViewConstructor = (node, view, getPos): NodeView => {
    const dom = block("cell");
    const inner = document.createElement("div");

    inner.className = "card";
    dom.append(inner);

    let press = { x: 0, y: 0 };

    dom.addEventListener("pointerdown", ({ target, clientX: x, clientY: y }) => {
        press = { x, y };
        // A held cube turns, so only the rest of the card can be dragged to another place.
        dom.draggable = !isControl(target);
    });

    // A card left like that makes Edge and Chrome lose the selection of another block after it.
    for (const end of ["pointerup", "pointercancel"]) {
        dom.addEventListener(end, () => (dom.draggable = true));
    }

    dom.addEventListener("click", (event) => {
        const { target } = event;
        const pos = getPos();

        if (target instanceof Element && target.closest("a")) {
            event.preventDefault();
        }

        if (
            pos === undefined ||
            !(target instanceof HTMLCanvasElement) ||
            Math.hypot(event.clientX - press.x, event.clientY - press.y) > CLICK_SLOP
        ) {
            return;
        }

        select(view, pos);
    });

    const props = $state({ cube: cubeOf(node) });
    let card: ReturnType<typeof mount> | undefined;
    const forget = drawSoon(() => (card = mount(CubeCard, { target: inner, props })));
    let shown = node;

    return {
        dom,
        update(next: Node) {
            if (next.type !== nodes.cube) {
                return false;
            }

            if (next !== shown) {
                props.cube = cubeOf(next);
            }

            shown = next;

            return true;
        },
        // Something dragged over a cube still lands beside its card.
        stopEvent: ({ type, target }) => !/^(drag|drop)/.test(type) && isControl(target),
        ignoreMutation: () => true,
        destroy() {
            forget();

            if (card) {
                void unmount(card);
            }
        },
    };
};

/** Shows a caption in the language of the page, which can change while the block stays as it is. */
function captionOn(dom: HTMLElement, node: Node) {
    const caption = document.createElement("figcaption");
    let shown = $state.raw(node);

    caption.className = "caption";

    const destroy = $effect.root(() => {
        $effect(() => {
            caption.textContent = captionIn(i18n.locale, shown.attrs);

            if (caption.textContent) {
                dom.append(caption);
            } else {
                caption.remove();
            }
        });
    });

    return { show: (next: Node) => void (shown = next), destroy };
}

const image: NodeViewConstructor = (node): NodeView => {
    const dom = block("picture");
    const picture = document.createElement("img");

    dom.append(picture);

    const caption = captionOn(dom, node);

    const draw = ({ attrs }: Node) => {
        dom.classList.remove(...ALIGNS);
        dom.classList.add(...[attrs.align].filter(Boolean));
        picture.src = store.pictureUrl(attrs.file);
        picture.alt = attrs.alt[SOURCE];
        picture.className = ["photo", attrs.size].filter(Boolean).join(" ");
    };

    draw(node);

    return {
        dom,
        update(next) {
            if (next.type !== nodes.image) {
                return false;
            }

            draw(next);
            caption.show(next);

            return true;
        },
        ignoreMutation: () => true,
        destroy: caption.destroy,
    };
};

const embed: NodeViewConstructor = (node): NodeView => {
    const dom = block("frame");
    const frame = document.createElement("iframe");

    const draw = (src: string) => {
        frame.removeAttribute("sandbox");
        frame.removeAttribute("title");
        Object.entries(frameOf(src)).forEach(([name, value]) => frame.setAttribute(name, value));
    };

    frame.inert = true;
    frame.loading = "lazy";
    draw(node.attrs.src);
    let shown = node;

    dom.append(frame);

    const caption = captionOn(dom, node);

    return {
        dom,
        update(next) {
            if (next.type !== nodes.embed) {
                return false;
            }

            if (next.attrs.src !== shown.attrs.src) {
                draw(next.attrs.src);
            }

            shown = next;
            caption.show(next);

            return true;
        },
        // A frame keeps every click to itself, so it answers only once it is selected.
        selectNode() {
            dom.classList.add("ProseMirror-selectednode");
            frame.inert = false;
        },
        deselectNode() {
            dom.classList.remove("ProseMirror-selectednode");
            frame.inert = true;
        },
        ignoreMutation: () => true,
        destroy: caption.destroy,
    };
};

/** Shows a part as readers see it. A press only selects it, and its form is in the panel. */
const widget =
    (site: WidgetSite): NodeViewConstructor =>
    (node, view, getPos): NodeView => {
        // The kind lets the page give a part its place, as on the site.
        const dom = block(`part ${node.attrs.kind}`);
        const inner = document.createElement("div");
        const props = $state({ widget: widgetOf(node), site, isSelected: false });
        let pressed = 0;

        inner.inert = true;
        dom.append(inner);

        // A press selects the whole row, and also says which of its buttons is meant.
        dom.addEventListener("pointerdown", ({ clientX: x, clientY: y }) => {
            const at = [...inner.querySelectorAll("a")].findIndex((each) => {
                const { left, right, top, bottom } = each.getBoundingClientRect();

                return x >= left && x <= right && y >= top && y <= bottom;
            });

            pressed = Math.max(at, 0);

            if (props.isSelected && at >= 0) {
                panel.button = at;
            }
        });

        dom.addEventListener("click", () => {
            const pos = getPos();

            if (pos !== undefined) {
                select(view, pos);
            }
        });

        const card = mount(WidgetCard, { target: inner, props });
        let shown = node;

        return {
            dom,
            update(next) {
                if (next.type !== nodes.widget || next.attrs.kind !== shown.attrs.kind) {
                    return false;
                }

                if (next !== shown) {
                    props.widget = widgetOf(next);
                }

                shown = next;

                return true;
            },
            selectNode() {
                dom.classList.add("ProseMirror-selectednode");
                props.isSelected = true;
                panel.button = pressed;
                pressed = 0;
            },
            deselectNode() {
                dom.classList.remove("ProseMirror-selectednode");
                props.isSelected = false;
            },
            ignoreMutation: () => true,
            destroy: () => void unmount(card),
        };
    };

/** Shows the value as it is now, where the lesson only keeps which one it is. */
const value: NodeViewConstructor = ({ attrs: { name } }, view): NodeView => {
    const dom = document.createElement("span");

    dom.className = "value";
    dom.dataset.tip = say(`value-${name as SiteValue}`);
    dom.textContent = "…";

    void siteTotals().then(
        (totals) => (dom.textContent = valueIn(view.state.doc.attrs.locale as Locale, name, totals, today())),
        () => undefined,
    );

    return { dom, ignoreMutation: () => true };
};

/** Gives an element the attributes of another one, and leaves the classes that the editor added. */
function dress(element: HTMLElement, before: HTMLElement, after: HTMLElement): void {
    element.classList.remove(...before.classList);
    element.classList.add(...after.classList);

    for (const { name, value } of after.attributes) {
        if (name !== "class") {
            element.setAttribute(name, value);
        }
    }
}

/** Keeps the blocks inside while the frame around them changes, since new cubes would show a blink. */
const frame: NodeViewConstructor = (node): NodeView => {
    const drawn = (each: Node) => DOMSerializer.renderSpec(document, each.type.spec.toDOM!(each));
    const { dom, contentDOM } = drawn(node);

    let last = drawn(node);

    return {
        dom,
        contentDOM: contentDOM!,
        update(next: Node) {
            if (next.type !== node.type) {
                return false;
            }

            const now = drawn(next);

            dress(dom, last.dom, now.dom);

            if (contentDOM && contentDOM !== dom) {
                dress(contentDOM, last.contentDOM!, now.contentDOM!);
            }

            last = now;

            return true;
        },
    };
};

export const nodeViewsOf = (site: WidgetSite) => ({
    cube,
    image,
    embed,
    value,
    widget: widget(site),
    grid: frame,
    columns: frame,
});
