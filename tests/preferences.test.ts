// Checks what people set for their own Studio.
import { describe, expect, test } from "bun:test";
import { STICKER_COLORS } from "../src/lib/cube/renderer.ts";
import { PREFERENCES as SHARED, changedFrom, colorsOf, preferencesIn } from "../src/lib/preferences.ts";
import { CORNERS, cornerNear } from "../src/studio/draft.ts";
import { filled } from "../src/studio/filled.ts";
import {
    PREFERENCES,
    USUAL,
    changedIn,
    choicesBetween,
    followedIn,
    joinedChoices,
    preferencesFrom,
    withChoices,
} from "../src/studio/shared/preferences.ts";
import { ACTIONS, SHORTCUTS, clashOf, comboOf, shortcutsFrom } from "../src/studio/shortcuts.ts";

const press = (key: string, held: Partial<KeyboardEvent> = {}, code = "") => ({
    key,
    code,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...held,
});

describe("the settings", () => {
    test("only what was changed is kept, so a better usual choice still reaches the others", () => {
        expect(changedIn(USUAL)).toEqual({});
        expect(changedIn({ ...USUAL, density: "compact", volume: 40 })).toEqual({ density: "compact", volume: 40 });
        expect(preferencesFrom(changedIn({ ...USUAL, snaps: false }))).toEqual({ ...USUAL, snaps: false });
    });

    test("whatever is in the storage, something valid comes out", () => {
        for (const saved of [
            null,
            undefined,
            5,
            "text",
            [],
            { theme: "pink", volume: 9000, autosaves: "yes", faceU: "red", faceD: "#FFF", odd: 1 },
        ]) {
            const read = preferencesFrom(saved);

            expect(Object.keys(read).sort()).toEqual(Object.keys(PREFERENCES).sort());
            expect(["auto", "light", "dark"]).toContain(read.theme);
            expect(read.volume).toBeLessThanOrEqual(100);
            expect(typeof read.autosaves).toBe("boolean");
            expect(colorsOf(read)).toEqual(STICKER_COLORS);
        }
    });
});

describe("the settings of a reader", () => {
    const usual = preferencesIn(SHARED, {});

    test("keep only what was changed, whatever is in the storage", () => {
        expect(
            changedFrom(usual, preferencesIn(SHARED, { textSize: "large", contrast: "pink", snaps: false })),
        ).toEqual({
            textSize: "large",
        });
        expect(preferencesIn(SHARED, null)).toEqual(usual);
        expect(preferencesIn(SHARED, "text")).toEqual(usual);
    });
});

describe("settings that follow a person", () => {
    const green = "#00c778";
    const pink = "#ff66aa";

    test("take over what this browser had, the first time it meets the account", () => {
        expect(joinedChoices(undefined, { faceF: green, snaps: false }, {})).toEqual({ faceF: green, snaps: false });
        expect(joinedChoices(undefined, { faceF: green }, { faceF: pink, snaps: false })).toEqual({
            faceF: pink,
            snaps: false,
        });
    });

    test("join choices of two computers, each setting by itself", () => {
        const old = { faceF: green, autosaves: true } as const;

        // Here autosave went off without a connection, while the other computer chose the colours of two faces.
        expect(joinedChoices(old, { faceF: green }, { faceF: pink, faceB: green, autosaves: true })).toEqual({
            faceF: pink,
            faceB: green,
        });
    });

    test("go back to the usual choice on the other computer too", () => {
        const old = { faceF: green, autosaves: true } as const;

        expect(joinedChoices(old, old, {})).toEqual({});
        expect(withChoices({ ...USUAL, faceF: green, density: "compact" }, {})).toEqual({
            ...USUAL,
            density: "compact",
        });
        expect(choicesBetween(old, { snaps: false })).toEqual({ faceF: null, snaps: false, autosaves: null });
    });

    test("are read with care, since a browser can send anything", () => {
        expect(followedIn({ faceF: green, faceU: "url(x)", autosaves: null, theme: "dark", odd: 1 })).toEqual({
            faceF: green,
            autosaves: null,
        });
        expect(followedIn([])).toEqual({});
        expect(followedIn("text" as unknown as object)).toEqual({});
    });
});

describe("a cube turned by hand", () => {
    test("stops at the corner it almost shows", () => {
        for (const { yaw, pitch } of CORNERS) {
            expect(cornerNear({ yaw: yaw + 4, pitch: pitch - 4 })).toEqual({ yaw, pitch });
            expect(cornerNear({ yaw: yaw - 5, pitch: pitch + 5 })).toEqual({ yaw, pitch });
        }

        expect(cornerNear({ yaw: 46.5, pitch: 33.5 })).toEqual({ yaw: 45, pitch: 33.5 });
    });

    test("stays where it is further away, or right at a corner", () => {
        expect(cornerNear({ yaw: 52, pitch: 33.5 })).toBeUndefined();
        expect(cornerNear({ yaw: 45, pitch: 20 })).toBeUndefined();
        expect(cornerNear({ yaw: 45, pitch: 33.5 })).toBeUndefined();
        expect(cornerNear({ yaw: -315, pitch: 33.5 })).toBeUndefined();
    });
});

describe("shortcuts", () => {
    test("are named by what is pressed, on every layout", () => {
        expect(comboOf(press("b", { ctrlKey: true }))).toBe("Mod-b");
        expect(comboOf(press("B", { ctrlKey: true, shiftKey: true }))).toBe("Mod-Shift-b");
        expect(comboOf(press("&", { ctrlKey: true, altKey: true }, "Digit1"))).toBe("Mod-Alt-1");
        expect(comboOf(press("ы", { ctrlKey: true }, "KeyS"))).toBe("Mod-s");
        expect(comboOf(press("ArrowUp", { altKey: true }))).toBe("Alt-ArrowUp");
        expect(comboOf(press("b", { metaKey: true }), true)).toBe("Mod-b");
    });

    test("need Ctrl or Alt, so typing is never one", () => {
        expect(comboOf(press("b"))).toBeUndefined();
        expect(comboOf(press("B", { shiftKey: true }))).toBeUndefined();
        expect(comboOf(press("Control", { ctrlKey: true }))).toBeUndefined();
        expect(comboOf(press("b", { metaKey: true }))).toBeUndefined();
    });

    test("start without two actions on the same keys, and without keys of the browser", () => {
        expect(ACTIONS.filter((action) => clashOf(SHORTCUTS[action], action, SHORTCUTS))).toEqual([]);
    });

    test("cannot be given to two actions, or taken from the browser", () => {
        expect(clashOf("Mod-b", "italic", SHORTCUTS)).toBe("bold");
        expect(clashOf("Mod-b", "bold", SHORTCUTS)).toBeUndefined();
        expect(clashOf("Mod-c", "bold", SHORTCUTS)).toBe("taken");
        expect(clashOf("Mod-Alt-9", "bold", SHORTCUTS)).toBeUndefined();
    });

    test("survive whatever is in the storage", () => {
        expect(shortcutsFrom(null)).toEqual(SHORTCUTS);
        expect(shortcutsFrom({ bold: 5, italic: "x", save: "Mod-c", odd: "Mod-e" })).toEqual(SHORTCUTS);
        expect(shortcutsFrom({ bold: "Mod-e" }).bold).toBe("Mod-e");
        expect(shortcutsFrom({ bold: "Mod-i" }).bold).toBe("Mod-b");
    });
});

test("a text keeps what a writer has to type, and follows the names of controls", () => {
    const names: Record<string, string> = { display: "Hiển thị" };
    const fill = (text: string, values = {}) => filled(text, values, (name) => names[name]);

    expect(fill("Viết {answer} ở đây.")).toBe("Viết {answer} ở đây.");
    expect(fill("Mở {@display}, {n} lần.", { n: 0 })).toBe("Mở Hiển thị, 0 lần.");
    expect(fill("{@gone}")).toBe("{@gone}");
});
