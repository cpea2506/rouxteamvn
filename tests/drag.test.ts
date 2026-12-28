import { describe, expect, test } from "bun:test";
import { moved, placeFor, reachOf, resisted, shiftFor, springFrom } from "../src/studio/drag.ts";
import { scrollSpeed, type Span } from "../src/studio/hold.ts";

/** Three rows with a gap of 10, where the second one is as tall as a lesson that holds others. */
const ROWS: Span[] = [
    { top: 0, bottom: 40 },
    { top: 50, bottom: 150 },
    { top: 160, bottom: 200 },
];

const placesOf = (curve: string): number[] => curve.slice("linear(".length, -1).split(", ").map(Number);

describe("which place a row is meant for", () => {
    test("stays its own until an edge is past the middle of a neighbour", () => {
        expect(placeFor(ROWS, 0, 0)).toBe(0);
        expect(placeFor(ROWS, 0, 60)).toBe(0);
        expect(placeFor(ROWS, 0, 61)).toBe(1);
        expect(placeFor(ROWS, 2, -60)).toBe(2);
        expect(placeFor(ROWS, 2, -61)).toBe(1);
    });

    test("can be any place at once, also for a tall row", () => {
        expect(placeFor(ROWS, 0, 160)).toBe(2);
        expect(placeFor(ROWS, 2, -160)).toBe(0);
        expect(placeFor(ROWS, 1, 31)).toBe(2);
        expect(placeFor(ROWS, 1, -31)).toBe(0);
    });

    test("is an end of the list for a pointer far beyond it", () => {
        expect(placeFor(ROWS, 1, 9999)).toBe(2);
        expect(placeFor(ROWS, 1, -9999)).toBe(0);
    });
});

describe("making room", () => {
    test("moves only the rows in between, by the height of the lifted one and a gap", () => {
        const shifts = (from: number, to: number) =>
            ROWS.map((_, at) => (at === from ? 0 : shiftFor(ROWS, at, from, to)));

        expect(shifts(0, 2)).toEqual([0, -50, -50]);
        expect(shifts(0, 1)).toEqual([0, -50, 0]);
        expect(shifts(1, 0)).toEqual([110, 0, 0]);
        expect(shifts(2, 0)).toEqual([50, 50, 0]);
        expect(shifts(1, 1)).toEqual([0, 0, 0]);
    });

    test("puts an entry into its new place and keeps the list it came from", () => {
        const entries = ["a", "b", "c", "d"];

        expect(moved(entries, 0, 2)).toEqual(["b", "c", "a", "d"]);
        expect(moved(entries, 3, 0)).toEqual(["d", "a", "b", "c"]);
        expect(entries).toEqual(["a", "b", "c", "d"]);
    });
});

test("a row follows the pointer inside its list and gives way less and less past the ends", () => {
    expect(reachOf(ROWS, 1)).toEqual([-50, 50]);
    expect(resisted(ROWS, 1, 33)).toBe(33);

    const past = [60, 100, 1000].map((offset) => resisted(ROWS, 1, offset) - 50);

    expect(past[0]).toBeGreaterThan(0);
    expect(past[0]).toBeLessThan(10);
    expect(past[1]).toBeGreaterThan(past[0]!);
    expect(past[2]).toBeLessThan(60);
    expect(resisted(ROWS, 1, -60)).toBeCloseTo(-resisted(ROWS, 1, 60));
});

test("a list scrolls on only near its ends, and faster the nearer the pointer is", () => {
    const seen = { top: 100, bottom: 500 };

    expect(scrollSpeed(300, seen)).toBe(0);
    expect(scrollSpeed(480, seen)).toBeGreaterThan(0);
    expect(scrollSpeed(495, seen)).toBeGreaterThan(scrollSpeed(480, seen));
    expect(scrollSpeed(900, seen)).toBe(scrollSpeed(500, seen));
    expect(scrollSpeed(120, seen)).toBeCloseTo(-scrollSpeed(480, seen));
});

describe("the spring that takes a row over", () => {
    test("starts where the row is and ends at its place", () => {
        for (const speed of [-5, -1, 0, 1, 5]) {
            const places = placesOf(springFrom(40, speed, 400));

            expect(places[0]).toBe(0);
            expect(places.at(-1)).toBe(1);
            expect(places.every(Number.isFinite)).toBe(true);
        }
    });

    test("never swings for a row let go at rest", () => {
        const places = placesOf(springFrom(40, 0, 400));

        expect(places).toEqual([...places].sort((a, b) => a - b));
        expect(springFrom(0, 2, 400)).toBe(springFrom(40, 0, 400));
    });

    test("goes on with the speed of the pointer, towards the place or away from it", () => {
        const [away = 0, still = 0, towards = 0] = [1, 0, -1].map((speed) => placesOf(springFrom(40, speed, 400))[1]);

        expect(away).toBeLessThan(0);
        expect(towards).toBeGreaterThan(still);
        expect(Math.max(...placesOf(springFrom(40, -2, 400)))).toBeGreaterThan(1);
    });
});
