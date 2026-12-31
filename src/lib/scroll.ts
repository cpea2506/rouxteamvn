import { tick } from "svelte";

/** How far down the page that opens was left, which is 0 for one opened anew. */
let place = 0;

/** Notes where the page that opens was left, before it is there. */
export const comeBackTo = (at: number): void => void (place = at);

/** Returns where the bars at the top end, of which a page has one or two by its width. */
export const barsEnd = (): number =>
    Math.max(0, ...[...document.querySelectorAll("[data-bar]")].map((bar) => bar.getBoundingClientRect().bottom));

/** Tells whether the bars cover an element, or leave less room above it than is asked for. */
export const isBehindBars = (element?: Element | null, room = 0): boolean =>
    Boolean(element && element.getBoundingClientRect().top < barsEnd() + room);

/** Longest time a page takes to reach its height, after its cubes and letters are drawn. */
const SETTLING = 1000;
const MOVES = ["wheel", "touchstart", "pointerdown", "keydown", "popstate"];

/** Keeps a place in view while the page settles, unless the reader moves first. */
function hold(at: number): void {
    const go = () => scrollTo(0, at);
    const observer = new ResizeObserver(go);

    const stop = () => {
        observer.disconnect();

        for (const move of MOVES) {
            removeEventListener(move, stop);
        }
    };

    go();
    observer.observe(document.body);

    for (const move of MOVES) {
        addEventListener(move, stop, { passive: true });
    }

    setTimeout(stop, SETTLING);
}

/** Keeps the block being read where it is while all of them are drawn anew, which a browser can take for a move. */
export async function keepInPlace(parent: Element, draw: () => void): Promise<void> {
    const index = [...parent.children].findIndex((each) => each.getBoundingClientRect().bottom > innerHeight / 3);
    const topNow = (): number => parent.children[index]?.getBoundingClientRect().top ?? 0;
    const top = topNow();

    draw();
    // Cubes have their full height only after this, and still before anything is shown.
    await tick();

    // The top of a page stays the top, however high its title is.
    if (index >= 0 && scrollY) {
        scrollBy({ top: topNow() - top, behavior: "instant" });
    }
}

/** Tells whether somebody comes back to a place further down. */
export const hasPlace = (): boolean => place > 0;

/** Scrolls to where the page was left, or to its top. */
export function showPlace(): void {
    if (place) {
        hold(place);
    } else {
        scrollTo(0, 0);
    }
}
