// Lets the rows of a list be picked up and put into another place of it, the way a Mac does.
import { flushSync } from "svelte";
import type { Attachment } from "svelte/attachments";
import { glideTime, rubberband } from "../lib/motion.ts";

/** Pixels a mouse moves before a press on a row lifts it, so a click stays a click. */
const MOUSE_SLOP = 4;
/** Pixels a finger may tremble while it waits for the row to lift. */
const TOUCH_SLOP = 8;
/** Milliseconds a finger rests on a row before it lifts, since a shorter touch scrolls or presses. */
const HOLD = 300;
/** Milliseconds without a move after which a row is let go at rest. */
const PAUSE = 60;
/** Most pixels a row gives way past the ends of its list. */
const SLACK = 60;
/** Height of the zone at the end of a scrolling list in which it scrolls on. */
const EDGE = 48;
/** Fastest scrolling and fastest throw, in pixels per millisecond. */
const MAX_SCROLL = 1;
const MAX_THROW = 2;

/** Decay of the spring in the styles over its whole time, so a row let go at rest settles like everything else. */
const DECAY = 9.2;
const STEPS = 24;

export interface Span {
    top: number;
    bottom: number;
}

const middleOf = ({ top, bottom }: Span): number => (top + bottom) / 2;

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

/** Returns a list with one entry in another place. */
export function moved<T>(entries: readonly T[], from: number, to: number): T[] {
    const next = [...entries];

    next.splice(to, 0, ...next.splice(from, 1));

    return next;
}

/** Returns the place a moved row is meant for, which it has once its edge is past the middle of another row. */
export function placeFor(spans: readonly Span[], from: number, offset: number): number {
    const { top, bottom } = spans[from]!;
    const above = spans.findIndex((span, i) => i < from && top + offset < middleOf(span));
    const below = spans.findLastIndex((span, i) => i > from && bottom + offset > middleOf(span));

    return above < 0 ? Math.max(below, from) : above;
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

/** Returns how fast a list scrolls on, which grows as the pointer nears an end of what is in sight. */
export function scrollSpeed(pointer: number, { top, bottom }: Span): number {
    const edge = Math.min(EDGE, (bottom - top) / 4);
    const past = Math.min(pointer - top - edge, 0) + Math.max(pointer - bottom + edge, 0);

    return clamp(past / edge, -1, 1) * MAX_SCROLL;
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

/** Returns what scrolls when the list is longer than its place. */
function scrollerOf(list: HTMLElement): Element {
    for (let each = list.parentElement; each; each = each.parentElement) {
        if (each.scrollHeight > each.clientHeight && /auto|scroll/.test(getComputedStyle(each).overflowY)) {
            return each;
        }
    }

    return document.scrollingElement ?? document.documentElement;
}

interface Sortable {
    /** The part of a row that it is held by, as a selector for a child of the row. */
    grip: string;
    isOn: () => boolean;
    /** Puts a row into another place, at once and before the server knows. */
    onmove: (from: number, to: number, list: HTMLElement) => void;
}

/** A pointer that is down on a row, whether or not it has lifted the row. */
interface Press {
    row: HTMLElement;
    pointer: number;
    isTouch: boolean;
    x: number;
    y: number;
    hasLifted: boolean;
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
    scroller: Element;
    /** Part of a pixel that is left to scroll. */
    rest: number;
    y: number;
    time: number;
    speed: number;
}

/** Follows a pointer over one list, and moves the row under it. */
class Sorter {
    private press: Press | undefined;
    private drag: Drag | undefined;
    private listening = new AbortController();
    private timer = 0;
    private frame = 0;
    private readonly life = new AbortController();
    /** Somebody else can change the list meanwhile, and then the places of its rows are wrong. */
    private readonly observer = new MutationObserver(() => this.letGo());

    constructor(
        private readonly list: HTMLElement,
        private readonly options: Sortable,
    ) {
        const { signal } = this.life;

        list.addEventListener("pointerdown", this.start, { signal });
        list.addEventListener("dragstart", (event) => this.rowAt(event.target) && event.preventDefault(), { signal });

        // Heard from the start, since a touch that began without them can no longer be kept from scrolling.
        for (const type of ["touchmove", "touchend", "click", "contextmenu"]) {
            list.addEventListener(type, this.mute, { signal, capture: true, passive: false });
        }
    }

    destroy(): void {
        this.finish();
        this.life.abort();
    }

    /** Keeps what ends a drag from counting as a press on the row, which would open it. */
    private readonly mute = (event: Event): void => {
        if (this.press?.hasLifted && event.cancelable) {
            event.preventDefault();
            event.stopPropagation();
        }
    };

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
        const { clientX: x, clientY: y, pointerId: pointer, pointerType } = event;
        const isPlain = event.isPrimary && !event.button && !event.ctrlKey && !event.metaKey && !event.shiftKey;
        const row = isPlain && this.rowAt(event.target);

        if (!row || this.rows.length < 2) {
            return;
        }

        this.finish();

        const isTouch = pointerType !== "mouse";
        const { signal } = (this.listening = new AbortController());
        // Heard before the page, which has its own use for swipes and for Escape.
        const heard = { signal, capture: true };

        this.press = { row, pointer, isTouch, x, y, hasLifted: false };
        addEventListener("pointermove", this.move, heard);
        addEventListener("pointerup", this.end, heard);
        addEventListener("pointercancel", this.end, heard);
        addEventListener("lostpointercapture", (event) => event.target === this.list && this.letGo(), heard);
        addEventListener("blur", () => this.letGo(), { signal });
        addEventListener("keydown", this.escape, heard);

        if (isTouch) {
            this.timer = window.setTimeout(() => this.lift(), HOLD);
        }
    };

    private readonly move = (event: PointerEvent): void => {
        const { press } = this;
        const { clientX: x, clientY: y, timeStamp } = event;

        if (!press || event.pointerId !== press.pointer) {
            return;
        }

        if (!press.hasLifted) {
            const way = Math.hypot(x - press.x, y - press.y);

            if (press.isTouch) {
                return way > TOUCH_SLOP ? this.finish() : undefined;
            }

            if (way < MOUSE_SLOP) {
                return;
            }

            this.lift();
        }

        event.stopPropagation();

        const { drag } = this;

        if (drag) {
            const elapsed = Math.max(timeStamp - drag.time, 1);

            drag.speed = (0.6 * (y - drag.y)) / elapsed + 0.4 * drag.speed;
            drag.y = y;
            drag.time = timeStamp;
        }
    };

    private readonly end = (event: PointerEvent): void => {
        const { press, drag } = this;

        if (!press || event.pointerId !== press.pointer) {
            return;
        }

        if (!press.hasLifted) {
            return this.finish();
        }

        if (drag && event.type === "pointerup") {
            this.draw(drag);
            this.land(drag.to, event.timeStamp - drag.time > PAUSE ? 0 : drag.speed);
        } else {
            this.letGo();
        }

        // The click that belongs to this comes right after it.
        this.timer = window.setTimeout(() => this.finish());
    };

    private readonly escape = (event: KeyboardEvent): void => {
        if (event.key === "Escape" && this.drag) {
            event.preventDefault();
            event.stopImmediatePropagation();
            this.letGo();
        }
    };

    private lift(): void {
        const { press, list, rows } = this;

        if (!press) {
            return;
        }

        const { row, y, pointer } = press;
        const from = rows.indexOf(row);
        const away = shiftOf(row);

        const spans = rows.map((each) => {
            const { place: top } = measured(each);

            return { top, bottom: top + each.offsetHeight };
        });

        press.hasLifted = true;

        this.drag = {
            row,
            rows,
            spans,
            from,
            to: from,
            start: y - away,
            listTop: list.getBoundingClientRect().top,
            scroller: scrollerOf(list),
            rest: 0,
            y,
            time: performance.now(),
            speed: 0,
        };

        row.style.translate = `0 ${away}px`;
        row.classList.remove("landing");
        row.classList.add("held");
        list.setPointerCapture(pointer);
        this.observer.observe(list, { childList: true });
        this.frame = requestAnimationFrame((time) => this.follow(time, time));
    }

    /** Draws the row under the pointer once in every frame, also while only the list below it moves. */
    private follow(time: number, last: number): void {
        const { drag, press } = this;

        if (!drag || !press) {
            return;
        }

        this.scroll(drag, press.y, Math.min(time - last, 50));
        this.draw(drag);
        this.frame = requestAnimationFrame((next) => this.follow(next, time));
    }

    private offsetOf({ y, start, listTop }: Drag): number {
        return y - start - (this.list.getBoundingClientRect().top - listTop);
    }

    private draw(drag: Drag): void {
        const { row, rows, spans, from } = drag;
        const offset = this.offsetOf(drag);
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

    /** Scrolls on near an end, as long as the row can still go that way. */
    private scroll(drag: Drag, pressed: number, elapsed: number): void {
        const { scroller, spans, from, y } = drag;
        const { top, bottom } = scroller.getBoundingClientRect();
        const speed = scrollSpeed(y, { top: Math.max(top, 0), bottom: Math.min(bottom, innerHeight) });
        const [up, down] = reachOf(spans, from);
        const offset = this.offsetOf(drag);

        // A row that is picked up near the end stays there until it is moved towards it.
        if ((speed < 0 && offset > up && y < pressed) || (speed > 0 && offset < down && y > pressed)) {
            const way = drag.rest + speed * elapsed;

            drag.rest = way - Math.trunc(way);
            scroller.scrollTop += Math.trunc(way);
        }
    }

    private letGo(): void {
        if (this.drag) {
            this.land(this.drag.from, 0);
        }
    }

    /** Lets the row settle into a place, and tells about it when it is a new one. */
    private land(to: number, speed: number): void {
        const { drag, list, options } = this;

        if (!drag) {
            return;
        }

        const { row, from } = drag;

        this.drag = undefined;
        this.observer.disconnect();
        cancelAnimationFrame(this.frame);
        glide(list, () => to !== from && options.onmove(from, to, list), { row, speed });

        void Promise.allSettled(row.getAnimations().map(({ finished }) => finished)).then(() => {
            if (this.drag?.row !== row) {
                row.classList.remove("landing");
                row.style.removeProperty("--landing");
            }
        });
    }

    private finish(): void {
        this.letGo();
        clearTimeout(this.timer);
        this.listening.abort();
        this.press = undefined;
    }
}

/** Makes the rows of a list movable with a mouse or a finger. Its styles are in the mixin of the same name. */
export const sortable =
    (options: Sortable): Attachment<HTMLElement> =>
    (list) => {
        const sorter = new Sorter(list, options);

        return () => sorter.destroy();
    };
