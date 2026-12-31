// Draws the cards of a long lesson in steps, since all of them at once freeze the page.
import { hasPlace } from "../lib/scroll.ts";

/** Cards that fill more than the first screen, as many as the site draws at first. */
const FIRST = 14;
/** Milliseconds after which a step lets the browser answer a key or a scroll. */
const STEP = 8;

const waiting = new Set<() => void>();
let room = Infinity;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Draws a card now, or later where its lesson is opening with too many. Returns how to take it back. */
export function drawSoon(draw: () => void): () => void {
    if (room > 0) {
        room -= 1;
        draw();
    } else {
        waiting.add(draw);
    }

    return () => waiting.delete(draw);
}

function goOnLater(): void {
    clearTimeout(timer);
    timer = setTimeout(() => drawFor(STEP));
}

function drawFor(time: number): void {
    const end = performance.now() + time;

    for (const draw of waiting) {
        waiting.delete(draw);
        draw();

        if (performance.now() > end) {
            break;
        }
    }

    if (waiting.size) {
        goOnLater();
    }
}

/** Draws every card that still waits, since a place on the page only stays once all above it is there. */
export const drawRest = (): void => drawFor(Infinity);

/** Opens a lesson with its first cards and adds the others in steps, unless somebody comes back to a place in it. */
export function fill(open: () => void): void {
    room = hasPlace() ? Infinity : FIRST;
    open();
    room = Infinity;
    goOnLater();
}
