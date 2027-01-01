import { describe, expect, test } from "bun:test";
import { STILL, arrivalOf, type Motion } from "../src/lib/content/motion.ts";
import { MOTION, tidiedAll } from "../src/studio/shared/forms.ts";

const move: Motion = { ...STILL, kind: "move" };

describe("a block that arrives", () => {
    test("waits for the ones before it, less and less", () => {
        const delays = [0, 1, 2, 3, 4].map((at) => arrivalOf(move, at, false, false)!.timing.delay);
        const gaps = delays.slice(1).map((delay, i) => delay - delays[i]!);

        expect(delays[0]).toBe(0);
        expect(gaps[0]).toBe(move.gap);
        expect(gaps.every((gap, i) => !i || gap < gaps[i - 1]!)).toBe(true);
    });

    test("only fades for readers who want less motion, and quickly", () => {
        const calm = arrivalOf({ ...move, duration: 2000, delay: 2000 }, 5, false, true)!;

        expect(calm.frames.every((frame) => !("transform" in frame))).toBe(true);
        expect(calm.timing.duration + calm.timing.delay).toBeLessThanOrEqual(250);
    });
});

test("the form takes every number back into its bounds", () => {
    expect(tidiedAll(MOTION, { kind: "spin", duration: 99999, delay: -5, gap: "fast" })).toEqual({
        ...STILL,
        duration: 2000,
    });
    expect(tidiedAll(MOTION, undefined)).toEqual({ ...STILL });
});
