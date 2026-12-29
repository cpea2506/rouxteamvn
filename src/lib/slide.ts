import type { Attachment } from "svelte/attachments";
import { isCalm } from "./calm.ts";
import { curveOf, glideTime } from "./motion.ts";

/** Pixels a pointer moves before a press counts as a slide, so a click stays a click. */
const SLOP = 4;
/** Milliseconds in which the thumb makes up most of its way to a pointer that pressed elsewhere. */
const CATCH_UP = 60;

interface Point {
    clientX: number;
    clientY: number;
}

const distanceTo = ({ clientX, clientY }: Point, { left, right, top, bottom }: DOMRect): number =>
    Math.hypot(Math.max(left - clientX, clientX - right, 0), Math.max(top - clientY, clientY - bottom, 0));

/** Returns the button at a pointer, or the nearest one while the pointer is beside the row. */
function nearest(buttons: HTMLElement[], point: Point): HTMLElement | undefined {
    const distances = buttons.map((button) => distanceTo(point, button.getBoundingClientRect()));

    return buttons[distances.indexOf(Math.min(...distances))];
}

const centreOf = (button: HTMLElement): number => button.offsetLeft + button.offsetWidth / 2;

/** Name of the animations that bring a thumb to its new place. */
const GLIDE = "glide";
/** Share of its time after which a thumb is nearly there and starts to come to rest. */
const LANDING = 0.5;

const glidesOf = (control: HTMLElement): Animation[] => control.getAnimations().filter(({ id }) => id === GLIDE);

/**
 * Lets a thumb start where it was, on top of any way it still has to go. Code does so because Firefox
 * never animates what an anchor places.
 */
function glide(control: HTMLElement, start: Keyframe, end: Keyframe): void {
    if (!isCalm()) {
        control.animate([start, end], {
            id: GLIDE,
            composite: "add",
            duration: glideTime(),
            easing: curveOf("--ease"),
        });
    }
}

/** Keeps a thumb lifted until it has nearly arrived, because a click is over long before that. */
async function liftUntilThere(control: HTMLElement): Promise<void> {
    const landing = glideTime() * LANDING;

    control.setAttribute("data-moving", "");

    // What was clicked shows by the next frame, which is what starts the way there. Another click sends
    // the thumb on from where it is, and keeps it lifted for that as well.
    do {
        await new Promise(requestAnimationFrame);
    } while (glidesOf(control).some(({ currentTime }) => Number(currentTime) < landing));

    control.removeAttribute("data-moving");
}

/** Brings the handle of a slider from where it was, as a share of the track, to where it belongs now. */
export function glideFrom(slider: HTMLElement, by: number): void {
    glide(slider, { "--share": by }, { "--share": 0 });
    void liftUntilThere(slider);
}

/** Pixels from the edges of a row to those of its thumb. */
interface Place {
    left: number;
    right: number;
}

const placeOf = (button: HTMLElement, row: HTMLElement): Place => ({
    left: button.offsetLeft,
    right: row.clientWidth - button.offsetLeft - button.offsetWidth,
});

interface Options {
    /** Chooses everything the pointer passes at once, instead of what it is on when it lets go. Has no thumb. */
    isLive?: boolean;
}

/**
 * Lets a pointer press on one button of a row and slide to another. The thumb of a joined switch
 * follows it and glides to what is chosen, drawn by the `segments` mixin from the lengths that are set here.
 */
export const slidable =
    ({ isLive = false }: Options = {}): Attachment<HTMLElement> =>
    (row) => {
        let start: PointerEvent | undefined;
        let isSliding = false;
        let over: HTMLElement | undefined;
        /** Distance from the pointer to the middle of the thumb, which stays where it was grabbed. */
        let grab = 0;
        /** What the thumb still lags behind, and since when. */
        let lag = { pixels: 0, since: 0 };
        let frame = 0;

        const chosen = (): HTMLElement | null => row.querySelector<HTMLElement>(".active");
        /** What the thumb was last on, or where a pointer let go of it. */
        let origin: HTMLElement | Place | null = chosen();

        const buttons = (): HTMLElement[] => [...row.querySelectorAll<HTMLElement>("button:not(:disabled)")];

        function follow(x: number): void {
            const all = buttons();
            const [first, last] = [all[0], all.at(-1)];

            if (!first || !last || !over) {
                return;
            }

            const behind = lag.pixels * Math.exp((lag.since - performance.now()) / CATCH_UP);
            const middle = x - row.getBoundingClientRect().left + grab + behind;
            const width = over.offsetWidth;

            const left = Math.min(
                Math.max(middle - width / 2, first.offsetLeft),
                last.offsetLeft + last.offsetWidth - width,
            );

            origin = { left, right: row.clientWidth - left - width };
            row.style.setProperty("--left", `${origin.left}px`);
            row.style.setProperty("--right", `${origin.right}px`);
            cancelAnimationFrame(frame);

            if (Math.abs(behind) > 0.5) {
                frame = requestAnimationFrame(() => follow(x));
            }
        }

        /** Sends the thumb to what is chosen now, from wherever it was. */
        function settle(): void {
            const next = chosen();

            if (isSliding || next === origin) {
                return;
            }

            const from = origin instanceof HTMLElement ? row.contains(origin) && placeOf(origin, row) : origin;

            origin = next;

            if (next) {
                const to = placeOf(next, row);
                // Without a place to come from it appears where it belongs, and still comes to rest there.
                const { left, right } = from || to;

                glide(
                    row,
                    { "--off-left": `${left - to.left}px`, "--off-right": `${right - to.right}px` },
                    { "--off-left": "0px", "--off-right": "0px" },
                );
            }
        }

        function reach(event: PointerEvent): void {
            const next = nearest(buttons(), event);

            if (next !== over) {
                over?.removeAttribute("data-over");
                next?.setAttribute("data-over", "");
                over = next;

                if (isLive) {
                    next?.click();
                }
            }

            follow(event.clientX);
        }

        function onDown(event: PointerEvent): void {
            const isOnButton = event.target instanceof Element && event.target.closest("button:not(:disabled)");

            start = event.isPrimary && !event.button && isOnButton ? event : undefined;
        }

        function onMove(event: PointerEvent): void {
            if (event.pointerId !== start?.pointerId) {
                return;
            }

            if (!isSliding) {
                if (Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < SLOP) {
                    return;
                }

                const pressed = nearest(buttons(), start);
                const current = chosen();

                isSliding = true;
                glidesOf(row).forEach((each) => each.cancel());
                row.setPointerCapture(event.pointerId);
                row.setAttribute("data-sliding", "");
                grab = pressed ? centreOf(pressed) - (start.clientX - row.getBoundingClientRect().left) : 0;
                lag = {
                    pixels: current && pressed && !isCalm() ? centreOf(current) - centreOf(pressed) : 0,
                    since: performance.now(),
                };
            }

            reach(event);
        }

        function end(isChosen: boolean): void {
            const target = over;

            start = undefined;
            over = undefined;

            if (!isSliding) {
                return;
            }

            isSliding = false;
            cancelAnimationFrame(frame);

            if (isChosen && !isLive) {
                target?.click();
            }

            // The row that had the focus keeps it, on what was chosen.
            if (row.contains(document.activeElement)) {
                target?.focus({ preventScroll: true });
            }

            target?.removeAttribute("data-over");
            row.removeAttribute("data-sliding");

            // Back to what was chosen before. A new choice that follows only adds its own way to this one.
            if (!isLive) {
                settle();
            }
        }

        const onUp = (event: PointerEvent): void => {
            if (event.pointerId === start?.pointerId) {
                end(true);
            }
        };

        // A finger is held by the button it pressed first, which loses it to the row.
        const onCancel = ({ type, target }: PointerEvent): void => {
            if (type === "pointercancel" || target === row) {
                end(false);
            }
        };

        const onClick = (): void => void liftUntilThere(row);
        const observer = new MutationObserver(settle);

        if (!isLive) {
            observer.observe(row, { subtree: true, childList: true, attributeFilter: ["class"] });
        }

        // Up and down still scrolls the page.
        row.style.touchAction = "pan-y";
        row.addEventListener("click", onClick);
        row.addEventListener("pointerdown", onDown);
        row.addEventListener("pointermove", onMove);
        row.addEventListener("pointerup", onUp);
        row.addEventListener("pointercancel", onCancel);
        row.addEventListener("lostpointercapture", onCancel);

        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
            row.removeEventListener("click", onClick);
            row.removeEventListener("pointerdown", onDown);
            row.removeEventListener("pointermove", onMove);
            row.removeEventListener("pointerup", onUp);
            row.removeEventListener("pointercancel", onCancel);
            row.removeEventListener("lostpointercapture", onCancel);
        };
    };
