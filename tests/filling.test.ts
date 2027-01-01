import { afterEach, expect, test } from "bun:test";
import { drawRest, drawSoon, fill } from "../src/studio/filling.ts";

let drawn: number[] = [];

/** Opens a lesson with this many cards, and returns how to take each one back. */
function open(cards: number): (() => void)[] {
    let all: (() => void)[] = [];

    drawn = [];
    fill(() => {
        all = Array.from({ length: cards }, (_, i) => drawSoon(() => void drawn.push(i)));
    });

    return all;
}

afterEach(drawRest);

test("a card that is gone is never drawn, and one added later is drawn at once", () => {
    const [last] = open(20).slice(-1);

    last?.();
    drawSoon(() => void drawn.push(100));
    expect(drawn.at(-1)).toBe(100);

    drawRest();
    expect(drawn).not.toContain(19);
    expect(drawn).toHaveLength(20);
});
