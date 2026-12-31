import { expect, test } from "bun:test";
import { resultOf } from "../src/studio/sum.ts";

test.each([
    ["45", 45],
    ["-33.5", -33.5],
    ["33,5", 33.5],
    ["45 + 90 / 2", 90],
    ["360-45-10", 305],
    ["90 / 2 / 3", 15],
    ["-2 * -10 - 5", 15],
    ["45 - -10", 55],
])("%s makes %d", (text, result) => {
    expect(resultOf(text)).toBe(result);
});

test.each(["", "45 +", "45 90", "(45 + 90) / 2", "2 × 10", "2 ** 3", "45°", "1e3", "alert(1)"])(
    "%s is no sum",
    (text) => {
        expect(resultOf(text)).toBeNaN();
    },
);

test("a division by nothing gives no angle", () => {
    expect(Number.isFinite(resultOf("45 / 0"))).toBe(false);
});
