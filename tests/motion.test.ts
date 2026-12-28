import { describe, expect, test } from "bun:test";
import { MOTION_KINDS, MOTION_PACES, MOTION_SIDES, STILL, arrivalOf, type Motion } from "../src/lib/content/motion.ts";
import { MOTION, tidiedAll } from "../src/studio/settings.ts";

const move: Motion = { ...STILL, kind: "move" };

describe("a block that arrives", () => {
    test("is simply there without a kind", () => {
        expect(arrivalOf(STILL, 0, false, false)).toBeUndefined();
    });

    test("ends exactly where it belongs, however it came", () => {
        for (const kind of MOTION_KINDS.filter((each) => each !== "none")) {
            for (const side of MOTION_SIDES) {
                for (const pace of MOTION_PACES) {
                    const last = arrivalOf({ ...STILL, kind, side, pace }, 3, false, false)?.frames.at(-1);

                    expect(last?.opacity).toBe(1);
                    expect(last?.transform ?? "none").toBe("none");
                }
            }
        }
    });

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

    test("comes from the side that was chosen", () => {
        const from = (side: Motion["side"]) => arrivalOf({ ...move, side }, 0, false, false)?.frames[0]?.transform;

        expect(new Set(MOTION_SIDES.map(from)).size).toBe(MOTION_SIDES.length);
    });
});

test("the form takes every number back into its bounds", () => {
    expect(tidiedAll(MOTION, { kind: "spin", duration: 99999, delay: -5, gap: "fast" })).toEqual({
        ...STILL,
        duration: 2000,
    });
    expect(tidiedAll(MOTION, undefined)).toEqual({ ...STILL });
});
