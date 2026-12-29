// Checks what people set for their own Studio, and the first lesson it leads them through.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { STICKER_COLORS } from "../src/lib/cube/renderer.ts";
import { shared } from "../src/lib/messages.ts";
import { PREFERENCES as SHARED, changedFrom, colorsOf, preferencesIn } from "../src/lib/preferences.ts";
import { CORNERS, cornerNear, draftOf, fieldsOf, newCube, unsolvedAlgs } from "../src/studio/draft.ts";
import { filled } from "../src/studio/filled.ts";
import { EXAMPLE, STEPS, type Trial } from "../src/studio/first.ts";
import type { CubeBlock, Lesson, LessonBlock } from "../src/studio/lessons.ts";
import {
    CATEGORIES,
    PREFERENCES,
    USUAL,
    changedIn,
    choicesBetween,
    followedIn,
    followingOf,
    joinedChoices,
    preferencesFrom,
    withChoices,
} from "../src/studio/preferences.ts";
import {
    ACTIONS,
    SHORTCUTS,
    actionOf,
    bindShortcuts,
    clashOf,
    comboOf,
    keysIn,
    shortcutsFrom,
} from "../src/studio/shortcuts.ts";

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
    test("each stands in one group, so none is lost and none is shown twice", () => {
        const shown = Object.values(CATEGORIES).flat() as string[];

        expect([...shown].sort()).toEqual(Object.keys(PREFERENCES).sort());
    });

    test("a look that is about its stickers shows them as the only choice", () => {
        const { only } = PREFERENCES.cubeFinish;

        expect(only?.({ cubeStyle: "frame", cubeFinish: "stickerless" })).toBe("stickers");
        expect(only?.({ cubeStyle: "round", cubeFinish: "stickerless" })).toBeUndefined();
    });

    test("the volume stays in sight without sound, where it changes nothing", () => {
        const { isIdle, when } = PREFERENCES.volume;

        expect(when).toBeUndefined();
        expect(isIdle?.({ sound: false })).toBe(true);
        expect(isIdle?.({ sound: true })).toBe(false);
    });

    test("a cube starts with its back faces until somebody chooses another view", () => {
        expect(USUAL.cubeView).toBe("back");
        expect(preferencesFrom({ cubeView: "see-through" }).cubeView).toBe("see-through");
        expect(preferencesFrom({ cubeView: "inside" }).cubeView).toBe("back");
        expect(followingOf({ ...USUAL, cubeView: "cube" })).toEqual({ cubeView: "cube" });
    });

    test("only one whose name and example cannot tell enough says more", () => {
        const explained = Object.entries(PREFERENCES).flatMap(([name, { help }]) => (help ? [name] : []));

        expect(explained).toEqual(["motion", "sound", "autosaves", "snaps", "selects"]);
    });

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

    test("nothing sounds or is saved by itself until somebody asks for it", () => {
        expect(USUAL).toMatchObject({ sound: false, autosaves: true });
    });

    test("each face has a colour of its own, which starts as on the site", () => {
        expect(colorsOf(USUAL)).toEqual(STICKER_COLORS);
        expect(colorsOf({ ...USUAL, faceF: "#00c778" })).toEqual({ ...STICKER_COLORS, F: "#00c778" });
    });
});

describe("the settings of a reader", () => {
    const usual = preferencesIn(SHARED, {});

    test("start as those of Studio do", () => {
        expect(USUAL).toMatchObject(usual);
    });

    test("keep only what was changed, whatever is in the storage", () => {
        expect(
            changedFrom(usual, preferencesIn(SHARED, { textSize: "large", contrast: "pink", snaps: false })),
        ).toEqual({
            textSize: "large",
        });
        expect(preferencesIn(SHARED, null)).toEqual(usual);
        expect(preferencesIn(SHARED, "text")).toEqual(usual);
    });

    test("are called the same in Studio, which writes none of these names again", () => {
        const own = readFileSync(new URL("../src/studio/messages.ts", import.meta.url), "utf8");

        const site = readFileSync(new URL("../src/lib/messages.ts", import.meta.url), "utf8").split(
            "\nconst vi = {",
        )[1];

        for (const name of Object.keys(shared.vi)) {
            expect(new RegExp(`^ {4}"?${name}"?:`, "m").test(`${own}\n${site}`) && name).toBe(false);
        }
    });
});

describe("settings that follow a person", () => {
    const green = "#00c778";
    const pink = "#ff66aa";

    test("are only those that do not depend on the computer", () => {
        const all = { ...USUAL, theme: "dark", volume: 20, textSize: "large", faceF: green, snaps: false } as const;

        expect(followingOf(all)).toEqual({ faceF: green, snaps: false });
    });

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

    test("do what they were changed to, and no longer what they did before", () => {
        bindShortcuts({ ...SHORTCUTS, bold: "Mod-e" }, false);

        expect(actionOf(press("e", { ctrlKey: true }))).toBe("bold");
        expect(actionOf(press("b", { ctrlKey: true }))).toBeUndefined();

        bindShortcuts(SHORTCUTS, false);

        expect(actionOf(press("b", { ctrlKey: true }))).toBe("bold");
    });

    test("are shown as they are printed on the keyboard", () => {
        expect(keysIn("Mod-Alt-7")).toEqual(["Ctrl", "Alt", "7"]);
        expect(keysIn("Mod-Alt-7", true)).toEqual(["⌘", "⌥", "7"]);
        expect(keysIn("Alt-ArrowUp")).toEqual(["Alt", "↑"]);
        expect(keysIn("Mod-b")).toEqual(["Ctrl", "B"]);
    });
});

test("a text keeps what a writer has to type, and follows the names of controls", () => {
    const names: Record<string, string> = { display: "Hiển thị" };
    const fill = (text: string, values = {}) => filled(text, values, (name) => names[name]);

    expect(fill("Viết {answer} ở đây.")).toBe("Viết {answer} ở đây.");
    expect(fill("Mở {@display}, {n} lần.", { n: 0 })).toBe("Mở Hiển thị, 0 lần.");
    expect(fill("{@gone}")).toBe("{@gone}");
});

describe("the first lesson", () => {
    const cube = (changes: Parameters<typeof fieldsOf>[0]): CubeBlock => ({
        ...newCube("first-c1"),
        type: "cube",
        fields: fieldsOf(changes),
    });

    const usual = draftOf(newCube("first-c1").fields);
    const alg = { text: EXAMPLE.alg, alg: EXAMPLE.alg, recommended: false, name: "" };
    const words: LessonBlock = { type: "paragraph", look: null, vi: [{ text: "Ba góc chưa đúng hướng." }], en: [] };

    const lesson = (...blocks: LessonBlock[]): Lesson => ({
        path: "first",
        version: "",
        title: { vi: EXAMPLE.name, en: "" },
        banner: { vi: "", en: "" },
        blocks,
    });

    const grid = (changes: Partial<typeof usual>): LessonBlock => ({
        type: "grid",
        cubes: [cube({ ...usual, ...changes })],
    });

    const doneIn = (trial: Partial<Trial>): boolean[] =>
        STEPS.map((step) => step.isDone({ lesson: undefined, hasPlayed: false, hasRead: false, ...trial }));

    test("ticks a step only once the lesson holds what it asks for", () => {
        const { scramble } = EXAMPLE;

        const rows: [Partial<Trial>, number][] = [
            [{}, 0],
            [{ lesson: lesson() }, 1],
            [{ lesson: lesson(grid({})) }, 2],
            [{ lesson: lesson(grid({ scramble })) }, 3],
            [{ lesson: lesson(grid({ scramble, algs: [alg] })) }, 3],
            [{ lesson: lesson(grid({ scramble, algs: [alg] })), hasPlayed: true }, 4],
            [{ lesson: lesson(grid({ scramble, algs: [alg], plays: true })), hasPlayed: true }, 5],
            [{ lesson: lesson(grid({ scramble, algs: [alg], plays: true }), words), hasPlayed: true }, 5],
            [
                { lesson: lesson(grid({ scramble, algs: [alg], plays: true }), words), hasPlayed: true, hasRead: true },
                6,
            ],
        ];

        for (const [trial, count] of rows) {
            expect(doneIn(trial)).toEqual(STEPS.map((_, i) => i < count));
        }
    });

    test("teaches an algorithm that really solves its case", () => {
        expect(unsolvedAlgs({ ...usual, scramble: EXAMPLE.scramble, algs: [alg] })).toEqual([]);
    });
});
