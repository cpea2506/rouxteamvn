// Checks where a lesson shows the colours that a reader chose, beside the words for the usual ones.
import { expect, test } from "bun:test";
import { withStickers } from "../src/lib/color-words.ts";
import { looksMasked, STICKER_COLORS } from "../src/lib/cube/renderer.ts";

const own = new Map([
    ["đỏ", "#ff66aa"],
    ["lam", "#111111"],
]);

test("a sticker follows only a whole word for a colour that was changed", () => {
    expect(withStickers("Cạnh trắng Đỏ, làm lam.", own)).toEqual([
        { text: "Cạnh trắng " },
        { text: "Đỏ", sticker: "#ff66aa" },
        { text: ", làm " },
        { text: "lam", sticker: "#111111" },
        { text: "." },
    ]);
    expect(withStickers("cầm camera, làm lần lượt", own)).toEqual([{ text: "cầm camera, làm lần lượt" }]);
});

test("a text stays whole while every colour is the usual one", () => {
    expect(withStickers("Cạnh đỏ", new Map())).toEqual([{ text: "Cạnh đỏ" }]);
});

test("only a very dark sticker looks like a masked one", () => {
    expect(["#000000", "#3a3a3a", "#3b2010"].every(looksMasked)).toBe(true);
    expect([...Object.values(STICKER_COLORS), "#0000ff", "#5b7083"].some(looksMasked)).toBe(false);
});
