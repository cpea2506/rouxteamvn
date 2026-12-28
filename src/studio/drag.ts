// Lets the rows of a list be picked up and put into another place of it, the way a Mac does.
import { flushSync } from "svelte";
import type { Attachment } from "svelte/attachments";
import { glideTime, rubberband } from "../lib/motion.ts";
import { clamp, Hold, Scroller, type Held, type Point, type Span } from "./hold.ts";

/** Most pixels a row gives way past the ends of its list. */
const SLACK = 60;
/** Fastest throw, in pixels per millisecond. */
const MAX_THROW = 2;

/** Decay of the spring in the styles over its whole time, so a row let go at rest settles like everything else. */
const DECAY = 9.2;
const STEPS = 24;

const middleOf = ({ top, bottom }: Span): number => (top + bottom) / 2;

/** Returns a list with one entry in another place. */
export function moved<T>(entries: readonly T[], from: number, to: number): T[] {
    const next = [...entries];

    next.splice(to, 0, ...next.splice(from, 1));

    return next;
}

/**
 * Returns the place among others that something is meant for, which it has once its edge is past the middle of
 * one of them. It starts from the place it has already, or from the end when it comes from elsewhere.
 */
export function placeAmong(others: readonly Span[], { top, bottom }: Span, from = others.length): number {
    const above = others.findIndex((other, i) => i < from && top < middleOf(other));
    const below = others.findLastIndex((other, i) => i >= from && bottom > middleOf(other));

    return above < 0 ? Math.max(below + 1, from) : above;
}

/** Returns the place that a row is meant for once it was moved this far. */
export function placeFor(spans: readonly Span[], from: number, offset: number): number {
    const { top, bottom } = spans[from]!;

    return placeAmong(spans.toSpliced(from, 1), { top: top + offset, bottom: bottom + offset }, from);
}

/** Returns how far a row can go up and down before it leaves its list. */
export function reachOf(spans: readonly Span[], from: number): [up: number, down: number] {
    const { top, bottom } = spans[from]!;

    return [spans[0]!.top - top, spans.at(-1)!.bottom - bottom];
}

/** Returns where a row is drawn that was pulled this far, which gives way a little past the ends. */
export function resisted(spans: readonly Span[], from: number, offset: number): number {
    const inside = clamp(offset, ...reachOf(spans, from));

    return inside + rubberband(offset - inside, SLACK);
}

/** Returns how far another row moves to make room, by the height of the lifted one and the gap between two. */
export function shiftFor(spans: readonly Span[], at: number, from: number, to: number): number {
    const { top, bottom } = spans[from]!;
    const next = spans[from + 1];
    const room = next ? next.top - top : bottom - (spans[from - 1]?.bottom ?? top);

    if (at > from && at <= to) {
        return -room;
    }

    return at < from && at >= to ? room : 0;
}

/** Returns the curve of a spring that takes a thing over at some distance from its place, with the speed it has. */
export function springFrom(distance: number, speed: number, duration: number): string {
    const push = distance ? (clamp(speed, -MAX_THROW, MAX_THROW) * duration) / distance : 0;

    const places = Array.from({ length: STEPS + 1 }, (_, i) => {
        const time = i / STEPS;
        const rest = (1 + (push + DECAY) * time) * Math.exp(-DECAY * time);

        return i < STEPS ? Number((1 - rest).toFixed(3)) : 1;
    });

    return `linear(${places.join(", ")})`;
}

const rowsIn = (list: HTMLElement): HTMLElement[] =>
    [...list.children].filter((row): row is HTMLElement => row instanceof HTMLElement);

/** Returns how far a row is from its place at this moment, also halfway through a transition. */
const shiftOf = (row: HTMLElement): number => Number.parseFloat(getComputedStyle(row).translate.split(" ")[1] ?? "0");

/** Returns where a row is drawn and where it belongs, leaving out how much a lifted one has grown. */
function measured(row: HTMLElement): { drawn: number; place: number } {
    const { top, height } = row.getBoundingClientRect();
    const drawn = top + (height - row.offsetHeight) / 2;

    return { drawn, place: drawn - shiftOf(row) };
}

/** Leads the focus after a row that took another place, which the browser drops on the way. */
function followFocus(focused: Element | null, isQuiet: boolean): void {
    // A button that has nowhere left to move its row hands the focus to the one beside it.
    const next = [focused, focused?.previousElementSibling, focused?.nextElementSibling].find((each) =>
        each === focused ? !each?.matches(":disabled") : each?.matches(".icon-button:enabled"),
    );

    if (next instanceof HTMLElement && next !== document.activeElement) {
        next.focus({ preventScroll: isQuiet });
    }
}

/** A row that was let go, with the speed it had in pixels per millisecond. */
interface Thrown {
    row: HTMLElement;
    speed: number;
}

/** Changes the order of a list, whose rows then glide to their new places from wherever they are. */
export function glide(list: HTMLElement, change: () => void, thrown?: Thrown): void {
    const focused = list.contains(document.activeElement) ? document.activeElement : null;

    const start = list.getBoundingClientRect().top;
    const before = new Map(rowsIn(list).map((row) => [row, measured(row)]));

    change();
    flushSync();
    followFocus(focused, Boolean(thrown));

    // The focus can have scrolled the list, which moves all rows alike.
    const scrolled = list.getBoundingClientRect().top - start;

    const moving = rowsIn(list).flatMap((row) => {
        const old = before.get(row);
        const place = measured(row).place - scrolled;
        // One that is on its way to the same place as before only goes on.
        const isMoved = old && (row === thrown?.row || row.style.translate || Math.abs(old.place - place) > 0.5);

        return isMoved ? [{ row, by: old.drawn - place }] : [];
    });

    for (const { row, by } of moving) {
        row.style.transition = "none";
        row.style.translate = `0 ${by}px`;
    }

    // The browser has to draw them there once, or there is nothing to glide from.
    void list.offsetHeight;

    for (const { row, by } of moving) {
        if (row === thrown?.row) {
            row.style.setProperty("--landing", `var(--slow) ${springFrom(by, thrown.speed, glideTime())}`);
            row.classList.replace("held", "landing");
        }

        row.style.transition = "";
        row.style.translate = "";
    }
}

interface Sortable {
    /** The part of a row that it is held by, as a selector for a child of the row. */
    grip: string;
    isOn: () => boolean;
    /** Puts a row into another place, at once and before the server knows. */
    onmove: (from: number, to: number, list: HTMLElement) => void;
}

interface Drag {
    row: HTMLElement;
    rows: HTMLElement[];
    /** Where the rows belong, as long as nothing was moved. */
    spans: Span[];
    from: number;
    to: number;
    /** The pointer when the row was lifted, less what the row was away from its place then. */
    start: number;
    /** The list when the row was lifted, which moves when something scrolls. */
    listTop: number;
}

/** Moves the row of one list that is under the pointer. */
class Sorter {
    private readonly hold: Hold;
    private drag: Drag | undefined;
    private readonly life = new AbortController();
    /** Somebody else can change the list meanwhile, and then the places of its rows are wrong. */
    private readonly observer = new MutationObserver(() => this.hold.letGo());

    constructor(
        private readonly list: HTMLElement,
        private readonly options: Sortable,
    ) {
        const { signal } = this.life;

        this.hold = new Hold(list);
        list.addEventListener("pointerdown", this.start, { signal });
        list.addEventListener("dragstart", (event) => this.rowAt(event.target) && event.preventDefault(), { signal });
    }

    destroy(): void {
        this.hold.destroy();
        this.life.abort();
    }

    private gripOf(row: HTMLElement): Element | null {
        return row.querySelector(`:scope > ${this.options.grip}`);
    }

    private get rows(): HTMLElement[] {
        return rowsIn(this.list).filter((row) => this.gripOf(row));
    }

    /** Returns the row that something belongs to, unless it is a button beside the name or in a list inside. */
    private rowAt(target: EventTarget | null): HTMLElement | undefined {
        return target instanceof Element && this.options.isOn() && !target.closest(".icon-button")
            ? this.rows.find((row) => this.gripOf(row)?.contains(target))
            : undefined;
    }

    private readonly start = (event: PointerEvent): void => {
        const row = this.rowAt(event.target);

        if (row && this.rows.length > 1) {
            this.hold.start(event, (from) => this.lift(row, from));
        }
    };

    private lift(row: HTMLElement, { y }: Point): Held {
        const { list, rows } = this;
        const from = rows.indexOf(row);
        const away = shiftOf(row);

        const spans = rows.map((each) => {
            const { place: top } = measured(each);

            return { top, bottom: top + each.offsetHeight };
        });

        const listTop = list.getBoundingClientRect().top;
        const drag: Drag = { row, rows, spans, from, to: from, start: y - away, listTop };
        const scroller = new Scroller(list, y);
        const [up, down] = reachOf(spans, from);

        this.drag = drag;
        row.style.translate = `0 ${away}px`;
        row.classList.remove("landing");
        row.classList.add("held");
        this.observer.observe(list, { childList: true });

        return {
            follow: ({ y }, elapsed) => {
                const offset = this.offsetOf(drag, y);

                scroller.step(y, elapsed, (speed) => (speed < 0 ? offset > up : offset < down));
                this.draw(drag, y);
            },
            drop: (speed) => this.land(drag, drag.to, speed.y),
            putBack: () => this.land(drag, from, 0),
        };
    }

    private offsetOf({ start, listTop }: Drag, y: number): number {
        return y - start - (this.list.getBoundingClientRect().top - listTop);
    }

    private draw(drag: Drag, y: number): void {
        const { row, rows, spans, from } = drag;
        const offset = this.offsetOf(drag, y);
        const to = placeFor(spans, from, offset);

        row.style.translate = `0 ${resisted(spans, from, offset)}px`;

        if (to === drag.to) {
            return;
        }

        drag.to = to;

        rows.forEach((each, i) => {
            const shift = shiftFor(spans, i, from, to);

            if (each !== row) {
                each.style.translate = shift ? `0 ${shift}px` : "";
            }
        });
    }

    /** Lets the row settle into a place, and tells about it when it is a new one. */
    private land({ row, from }: Drag, to: number, speed: number): void {
        const { list, options } = this;

        this.drag = undefined;
        this.observer.disconnect();
        glide(list, () => to !== from && options.onmove(from, to, list), { row, speed });

        void Promise.allSettled(row.getAnimations().map(({ finished }) => finished)).then(() => {
            if (this.drag?.row !== row) {
                row.classList.remove("landing");
                row.style.removeProperty("--landing");
            }
        });
    }
}

/** Makes the rows of a list movable with a mouse or a finger. Its styles are in the mixin of the same name. */
export const sortable =
    (options: Sortable): Attachment<HTMLElement> =>
    (list) => {
        const sorter = new Sorter(list, options);

        return () => sorter.destroy();
    };
