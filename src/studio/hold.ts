// Tells a drag from a click, and follows the pointer for whatever was picked up.
export interface Point {
    x: number;
    y: number;
}

export interface Span {
    top: number;
    bottom: number;
}

/** Pixels a mouse moves before a press lifts something, so a click stays a click. */
const MOUSE_SLOP = 4;
/** Pixels a finger may tremble before it counts as moving. */
const TOUCH_SLOP = 8;
/** Milliseconds a finger rests on something before it lifts, since a shorter touch scrolls or presses. */
const HOLD = 300;
/** Milliseconds without a move after which something is let go at rest. */
const PAUSE = 60;
/** Height of the zone at the end of what scrolls in which it scrolls on. */
const EDGE = 48;
/** Fastest scrolling, in pixels per millisecond. */
const MAX_SCROLL = 1;

export const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

/** Returns how fast something scrolls on, which grows as the pointer nears an end of what is in sight. */
export function scrollSpeed(pointer: number, { top, bottom }: Span, zone = EDGE): number {
    const edge = Math.min(zone, (bottom - top) / 4);
    const past = Math.min(pointer - top - edge, 0) + Math.max(pointer - bottom + edge, 0);

    return clamp(past / edge, -1, 1) * MAX_SCROLL;
}

/** Returns what scrolls when something is longer than its place. */
function scrollerOf(element: HTMLElement): Element {
    for (let each = element.parentElement; each; each = each.parentElement) {
        if (each.scrollHeight > each.clientHeight && /auto|scroll/.test(getComputedStyle(each).overflowY)) {
            return each;
        }
    }

    return document.scrollingElement ?? document.documentElement;
}

/** Scrolls on while something is held near an end of what is in sight. */
export class Scroller {
    private readonly element: Element;
    /** Part of a pixel that is left to scroll. */
    private rest = 0;

    constructor(
        inside: HTMLElement,
        private readonly pressed: number,
        private readonly zone = EDGE,
    ) {
        this.element = scrollerOf(inside);
    }

    /** Scrolls for one frame, unless the thing cannot go further that way. */
    step(y: number, elapsed: number, canGo: (speed: number) => boolean = () => true): void {
        const { top, bottom } = this.element.getBoundingClientRect();
        const speed = scrollSpeed(y, { top: Math.max(top, 0), bottom: Math.min(bottom, innerHeight) }, this.zone);

        // What is picked up near an end stays there until it is moved towards it.
        if (speed * (y - this.pressed) > 0 && canGo(speed)) {
            const way = this.rest + speed * elapsed;

            this.rest = way - Math.trunc(way);
            this.element.scrollTop += Math.trunc(way);
        }
    }
}

/** Something that was picked up. */
export interface Held {
    /** Draws it at the pointer, once in every frame and also while only the page below it moves. */
    follow: (to: Point, elapsed: number) => void;
    /** Lets it settle where it is meant for, from the speed it has in pixels per millisecond. */
    drop: (speed: Point) => void;
    /** Lets it settle where it came from. */
    putBack: () => void;
}

/** A pointer that is down on something, whether or not it has lifted it. */
interface Press {
    lift: (from: Point) => Held | undefined;
    pointer: number;
    /** Set for a finger on something that it can scroll as well, which has to rest there first. */
    isPatient: boolean;
    slop: number;
    start: Point;
    at: Point;
    time: number;
    speed: Point;
    hasLifted: boolean;
}

/** Follows one pointer at a time over an element. */
export class Hold {
    private press: Press | undefined;
    private held: Held | undefined;
    private listening = new AbortController();
    private timer = 0;
    private frame = 0;
    private readonly life = new AbortController();

    constructor(private readonly host: HTMLElement) {
        // Heard from the start, since a touch that began without them can no longer be kept from scrolling.
        for (const type of ["touchmove", "touchend"]) {
            host.addEventListener(type, this.mute, { signal: this.life.signal, capture: true, passive: false });
        }
    }

    destroy(): void {
        this.finish();
        this.life.abort();
    }

    /** Waits for a press to become a drag. A grip serves nothing else, so a finger need not rest on it. */
    start(event: PointerEvent, lift: Press["lift"], isGrip = false): void {
        const { clientX: x, clientY: y, pointerId: pointer, pointerType, timeStamp: time } = event;
        const isTouch = pointerType !== "mouse";

        if (!event.isPrimary || event.button || event.ctrlKey || event.metaKey || event.shiftKey) {
            return;
        }

        this.finish();

        const { signal } = (this.listening = new AbortController());
        // Heard before the page, which has its own use for swipes and for Escape.
        const heard = { signal, capture: true };

        this.press = {
            lift,
            pointer,
            isPatient: isTouch && !isGrip,
            slop: isTouch ? TOUCH_SLOP : MOUSE_SLOP,
            start: { x, y },
            at: { x, y },
            time,
            speed: { x: 0, y: 0 },
            hasLifted: false,
        };
        addEventListener("pointermove", this.move, heard);
        addEventListener("pointerup", this.end, heard);
        addEventListener("pointercancel", this.end, heard);
        addEventListener("lostpointercapture", (event) => event.target === this.host && this.letGo(), heard);

        // The editor would mark the text that the mouse passes, and choose what it is let go over.
        for (const type of ["mousemove", "mouseup", "click", "contextmenu"]) {
            addEventListener(type, this.mute, heard);
        }

        addEventListener("blur", () => this.letGo(), { signal });
        addEventListener("keydown", this.escape, heard);

        if (this.press.isPatient) {
            this.timer = window.setTimeout(() => this.lift(), HOLD);
        }
    }

    /** Puts back what is held. */
    letGo(): void {
        this.release()?.putBack();
    }

    /** Keeps what ends a drag from counting as a press, which would open something. */
    private readonly mute = (event: Event): void => {
        if (this.press?.hasLifted && event.cancelable) {
            event.preventDefault();
            event.stopPropagation();
        }
    };

    private readonly move = (event: PointerEvent): void => {
        const { press } = this;
        const { clientX: x, clientY: y, timeStamp } = event;

        if (!press || event.pointerId !== press.pointer) {
            return;
        }

        if (!press.hasLifted) {
            const hasMoved = Math.hypot(x - press.start.x, y - press.start.y) >= press.slop;

            if (press.isPatient && hasMoved) {
                return this.finish();
            }

            if (press.isPatient || !hasMoved) {
                return;
            }

            this.lift();
        }

        event.stopPropagation();

        const elapsed = Math.max(timeStamp - press.time, 1);
        const smooth = (way: number, before: number) => (0.6 * way) / elapsed + 0.4 * before;

        press.speed = { x: smooth(x - press.at.x, press.speed.x), y: smooth(y - press.at.y, press.speed.y) };
        press.at = { x, y };
        press.time = timeStamp;
    };

    private readonly end = (event: PointerEvent): void => {
        const { press, held } = this;

        if (!press || event.pointerId !== press.pointer) {
            return;
        }

        if (!press.hasLifted) {
            return this.finish();
        }

        if (event.type === "pointerup") {
            held?.follow(press.at, 0);
            this.release()?.drop(event.timeStamp - press.time > PAUSE ? { x: 0, y: 0 } : press.speed);
        } else {
            this.letGo();
        }

        // The click that belongs to this comes right after it.
        this.timer = window.setTimeout(() => this.finish());
    };

    private readonly escape = (event: KeyboardEvent): void => {
        if (event.key === "Escape" && this.held) {
            event.preventDefault();
            event.stopImmediatePropagation();
            this.letGo();
        }
    };

    private lift(): void {
        const { press, host } = this;

        if (!press) {
            return;
        }

        press.hasLifted = true;
        press.time = performance.now();
        this.held = press.lift(press.start);

        if (this.held) {
            host.setPointerCapture(press.pointer);
            this.frame = requestAnimationFrame((time) => this.follow(time, time));
        }
    }

    private follow(time: number, last: number): void {
        const { press, held } = this;

        if (press && held) {
            this.frame = requestAnimationFrame((next) => this.follow(next, time));
            held.follow(press.at, Math.min(time - last, 50));
        }
    }

    private release(): Held | undefined {
        const { held } = this;

        this.held = undefined;
        cancelAnimationFrame(this.frame);

        return held;
    }

    private finish(): void {
        this.letGo();
        clearTimeout(this.timer);
        this.listening.abort();
        this.press = undefined;
    }
}
