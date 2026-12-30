// Checks where a lesson names the colours that a reader chose in place of the usual ones.
import { describe, expect, test } from "bun:test";
import { nearestWord, withStickers, type OwnColors } from "../src/lib/color-words.ts";
import { HUES } from "../src/lib/content/palette.ts";
import { looksMasked, STICKER_COLORS } from "../src/lib/cube/renderer.ts";

const own: OwnColors = Object.fromEntries([
    ["đỏ", { word: "hồng", sticker: "#ff66aa" }],
    ["lục", { word: "tím", sticker: "#7030c0" }],
    ["lam", { word: "đen", sticker: "#111111" }],
]);

const read = (text: string, colors: OwnColors = own): string =>
    withStickers(text, colors)
        .map((piece) => piece.text)
        .join("");

describe("the words of a lesson", () => {
    test("follow only a whole word for a colour that was changed", () => {
        expect(withStickers("Cạnh trắng Đỏ, làm lam.", own)).toEqual([
            { text: "Cạnh trắng " },
            { text: "Hồng", sticker: "#ff66aa" },
            { text: ", làm " },
            { text: "đen", sticker: "#111111" },
            { text: "." },
        ]);
        expect(withStickers("cầm camera, làm lần lượt", own)).toEqual([{ text: "cầm camera, làm lần lượt" }]);
    });

    test("stay whole while every colour is the usual one", () => {
        expect(withStickers("Cạnh đỏ", {})).toEqual([{ text: "Cạnh đỏ" }]);
    });

    test("leave a record and a continent alone", () => {
        expect(read("Kỷ lục châu lục, tâm lục")).toBe("Kỷ lục châu lục, tâm tím");
    });

    test("keep their capitals", () => {
        expect(read("GÓC MÀU ĐỎ. Đỏ và đỏ")).toBe("GÓC MÀU HỒNG. Hồng và hồng");
    });

    test("swap two colours without mixing them up", () => {
        const swapped = Object.fromEntries([
            ["trắng", { word: "vàng", sticker: STICKER_COLORS.U }],
            ["vàng", { word: "trắng", sticker: STICKER_COLORS.D }],
        ]);

        expect(read("Trắng ở dưới, vàng ở trên", swapped)).toBe("Vàng ở dưới, trắng ở trên");
    });

    test("fit the English article", () => {
        const changed = Object.fromEntries([
            ["white", { word: "orange", sticker: "#ff8a1c" }],
            ["orange", { word: "pink", sticker: "#ff66aa" }],
        ]);

        expect(read("A white edge, an orange one and a U turn", changed)).toBe(
            "An orange edge, a pink one and a U turn",
        );
    });
});

test("a colour goes by the word most people would use", () => {
    const words = [
        ...Object.entries(STICKER_COLORS).map(([face, color]) => [color, face] as const),
        ["#000000", "black"] as const,
        ...(["purple", "pink", "brown", "grey", "teal", "sky"] as const).map((hue) => [HUES[hue], hue] as const),
    ];

    const named = {
        "#111111": "black",
        "#ff66aa": "pink",
        "#7030c0": "purple",
        "#800080": "purple",
        "#cc0000": "L",
        "#8b0000": "L",
        "#0000ff": "B",
        "#003399": "B",
        "#008000": "F",
        "#00ff00": "F",
        "#ffff00": "U",
        "#eeeeee": "D",
        "#ff6600": "R",
        "#6b4226": "brown",
        "#888888": "grey",
        "#ffc0cb": "pink",
        "#add8e6": "sky",
        "#ffd700": "U",
        "#40e0d0": "teal",
        "#87ceeb": "sky",
    };

    expect(Object.fromEntries(Object.keys(named).map((color) => [color, nearestWord(color, words)]))).toEqual(named);
});

test("only a very dark sticker looks like a masked one", () => {
    expect(["#000000", "#3a3a3a", "#3b2010"].every(looksMasked)).toBe(true);
    expect([...Object.values(STICKER_COLORS), "#0000ff", "#5b7083"].some(looksMasked)).toBe(false);
});
