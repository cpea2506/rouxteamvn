// Draws a block that was picked up as large as it is, at the pointer and above everything else on the page.
import type { Node } from "prosemirror-model";
import { glideTime } from "../lib/motion.ts";
import { springFrom } from "./drag.ts";
import type { Point } from "./hold.ts";
import type { Box } from "./places.ts";
import { nodes } from "./schema.ts";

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

/** A held block, which follows the pointer and then flies to its place. */
export class Ghost {
    /** Size of the block that was picked up, and where the pointer took it. */
    private readonly size: { width: number; height: number };
    private readonly grab: Point;
    private readonly element = document.createElement("div");
    private readonly copy: HTMLElement;
    private pointer: Point;

    constructor(host: Element, block: HTMLElement, node: Node, { x, y }: Point) {
        const { left, top, width, height } = block.getBoundingClientRect();
        const { element } = this;

        this.size = { width, height };
        this.grab = { x: x - left, y: y - top };
        this.pointer = { x, y };
        this.copy = copyOf(block);

        if (node.type === nodes.cube) {
            // A card takes its rows from the row of cubes that it stands in.
            const row = document.createElement("div");

            row.className = "gallery alone";
            row.append(this.copy);
            this.copy = row;
        }

        element.className = "carried";
        element.popover = "manual";
        element.inert = true;
        element.append(this.copy);
        host.append(element);
        element.showPopover();
        this.fit(width);
    }

    /** Takes the width that the block would have, and returns how much room it needs there. */
    fit(width: number): number {
        const { element, copy, size, grab } = this;

        copy.style.width = `${width}px`;
        // A narrow one is still held where the pointer is.
        element.style.transformOrigin = `${(grab.x * width) / size.width}px ${grab.y}px`;
        this.follow(this.pointer);

        return Math.abs(width - size.width) < 1 ? size.height : copy.offsetHeight;
    }

    follow(pointer: Point): void {
        this.pointer = pointer;

        const { left, top } = this.box;

        this.element.style.translate = `${left}px ${top}px`;
    }

    /** Where it is, leaving out how much it has grown. */
    get box(): Box {
        const { pointer, grab, size, copy } = this;
        const width = copy.offsetWidth;
        const left = pointer.x - (grab.x * width) / size.width;
        const top = pointer.y - grab.y;

        return { left, top, right: left + width, bottom: top + copy.offsetHeight };
    }

    /** Tells whether a block there looks the same, so that it can take over without a trace. */
    isLike({ left, top, right, bottom }: Box): boolean {
        const { offsetWidth, offsetHeight } = this.copy;

        return Math.abs(offsetWidth - right + left) < 2 && Math.abs(offsetHeight - bottom + top) < 2;
    }

    /** Flies to a place at the speed it was let go with, and fades on the way where nothing takes over from it. */
    async land({ left, top }: Pick<Box, "left" | "top">, speed: Point, isFading: boolean): Promise<void> {
        const { element, box } = this;
        const way = { x: box.left - left, y: box.top - top };
        const far = Math.hypot(way.x, way.y);
        const push = far && (speed.x * way.x + speed.y * way.y) / far;
        const end = { translate: `${left}px ${top}px`, scale: "1", ...(isFading && { opacity: 0 }) };
        const duration = glideTime();

        element.classList.add("landing");

        const flight = element.animate([{}, end], {
            duration,
            easing: springFrom(far, push, duration),
            fill: "forwards",
        });

        // Ends early as well when it is taken away.
        await flight.finished.catch(() => undefined);
    }

    remove(): void {
        this.element.remove();
    }
}
