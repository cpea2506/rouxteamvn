// Uses the controls of the editor in every combination a writer could reach, in an order that is always the same.
import { describe, expect, test } from "bun:test";
import { redo, redoDepth, undo, undoDepth } from "prosemirror-history";
import { EditorState, TextSelection, type Command } from "prosemirror-state";
import { buildFigure, cubeSpec, isCubeFields } from "../src/lib/content/case.ts";
import { COLUMN_LOOKS, COLUMN_WIDTHS, CUBE_FRAMES, PLACES, type CubeFields } from "../src/lib/content/types.ts";
import { duplicate, insertAfter, isFrame, move, remove } from "../src/studio/blocks.ts";
import {
    addColumn,
    dissolveColumns,
    duplicateColumn,
    moveColumn,
    newColumns,
    removeColumn,
} from "../src/studio/columns.ts";
import {
    BOXES,
    clearFormat,
    setAlign,
    setColor,
    setLink,
    setStyle,
    STYLES,
    toggleBold,
    toggleBox,
    startLink,
    waitingText,
} from "../src/studio/commands.ts";
import { blocksOf, documentOf } from "../src/studio/document.ts";
import { draftOf, fieldsOf, problemOf, resized, SCOPES, toggled, type CubeDraft } from "../src/studio/draft.ts";
import type { LessonBlock } from "../src/studio/shared/lessons.ts";
import { indent, outdent, toggleList } from "../src/studio/lists.ts";
import { pluginsOf, writeAtEnd } from "../src/studio/plugins.ts";
import { checked } from "../src/studio/server/rules.ts";

/** Returns numbers below a limit that look random and are the same on every run. */
function chance(seed: number) {
    let state = seed;

    return (limit: number): number => {
        state = (state * 1664525 + 1013904223) >>> 0;

        return Math.floor((state / 2 ** 32) * limit);
    };
}

const paragraph = (text: string): LessonBlock => ({
    type: "paragraph",
    look: null,
    vi: [{ text }],
    en: [{ text: `${text} in English` }],
});

const cube = (id: string): LessonBlock => ({
    type: "grid",
    cubes: [{ type: "cube", id, fields: { title: "A", alg: "R U R'" }, titles: {} }],
});

const PAGE: LessonBlock[] = [
    { type: "heading", level: 2, id: "start", vi: [{ text: "Start" }], en: null },
    paragraph("one"),
    cube("t-1"),
    {
        type: "columns",
        widths: [1, 0],
        places: ["start", "end"],
        columns: [{ blocks: [paragraph("two"), cube("t-2")] }, { blocks: [paragraph("three")] }],
    },
    { type: "image", file: "a.png", alt: { vi: "a", en: "" }, size: "small", align: "end" },
    paragraph("four"),
];

const COMMANDS: Command[] = [
    ...STYLES.map(setStyle),
    ...BOXES.map(toggleBox),
    ...PLACES.map(setAlign),
    addColumn,
    ...[0, 1, 2].map(removeColumn),
    ...[0, 1].map(duplicateColumn),
    moveColumn(0, 1),
    moveColumn(1, 0),
    toggleBold,
    clearFormat,
    setColor({ color: "red" }),
    (state, dispatch) => startLink(state, (tr) => setLink(waitingText(state.apply(tr))!, "/cmll")(state, dispatch)),
    toggleList("bullet_list"),
    toggleList("ordered_list"),
    indent,
    outdent,
    move(-1),
    move(1),
    writeAtEnd,
    insertAfter(newColumns(2)),
    insertAfter(newColumns(3, "steps")),
    dissolveColumns,
];

/** Returns where every block starts, which is what the handle beside it acts on. */
function blocksIn({ doc }: EditorState): number[] {
    const found: number[] = [];

    doc.descendants((node, pos, parent) => {
        if (parent && isFrame(parent)) {
            found.push(pos);
        }

        return !node.isTextblock;
    });

    return found;
}

describe("any order of controls", () => {
    test.each(["vi", "en"] as const)("leaves a page in %s that can be saved, opened and undone", (locale) => {
        for (let seed = 1; seed <= 60; seed += 1) {
            const below = chance(seed);
            const doc = documentOf(locale, PAGE);
            let state = EditorState.create({ doc, plugins: pluginsOf("t", doc) });

            const run = (command: Command) => command(state, (tr) => (state = state.apply(tr)));

            for (let step = 0; step < 15; step += 1) {
                const size = state.doc.content.size + 1;
                const [from, to] = [state.doc.resolve(below(size)), state.doc.resolve(below(size))];

                state = state.apply(state.tr.setSelection(TextSelection.between(from, to)));

                const blocks = blocksIn(state);
                const at = blocks[below(blocks.length)]!;
                const commands = [...COMMANDS, duplicate(at), remove(at), move(-1, at), move(1, at)];

                run(commands[below(commands.length)]!);
                state.doc.check();

                const saved = blocksOf(locale, state.doc);

                expect(() =>
                    checked("test", { title: { vi: "a", en: "a" }, banner: { vi: "", en: "" }, blocks: saved }),
                ).not.toThrow();
                expect(blocksOf(locale, documentOf(locale, saved))).toEqual(saved);
            }

            const last = state.doc;

            while (undoDepth(state)) {
                run(undo);
            }

            expect(state.doc.eq(doc)).toBe(true);

            while (redoDepth(state)) {
                run(redo);
            }

            expect(state.doc.eq(last)).toBe(true);
        }
    });

    test("every arrangement of columns can be saved and opened", () => {
        for (const look of [undefined, ...COLUMN_LOOKS]) {
            for (const width of COLUMN_WIDTHS) {
                for (const place of PLACES) {
                    const block: LessonBlock = {
                        type: "columns",
                        widths: [width, 1],
                        places: [place, "start"],
                        ...(look && { look }),
                        columns: [{ blocks: [paragraph("a")] }, { blocks: [paragraph("b")] }],
                    };

                    const [again] = blocksOf("vi", documentOf("vi", [block]));

                    expect(again).toMatchObject({ widths: [width, 1], ...(look && { look }) });
                }
            }
        }
    });
});

test("any choice for a cube is kept, and the site can show it", () => {
    const starts: CubeFields[] = [
        { alg: "" },
        { alg: "R U R' U'" },
        { alg: "*R U R' | U2 R", steps: "true", names: "A | B" },
    ];

    const scrambles: CubeFields[] = [
        {},
        { start: "solved" },
        { scramble: "R U2 F'" },
        { scramble: "R U2 F'", hidesScramble: "true" },
    ];

    for (const size of [3, 4] as const) {
        for (const start of starts) {
            for (const scramble of scrambles) {
                for (const tool of ["grey", "fade"] as const) {
                    for (const scope of SCOPES) {
                        for (const frame of [null, ...CUBE_FRAMES]) {
                            for (const still of [null, "back", "see-through"] as const) {
                                const whole = {
                                    ...draftOf({ title: "A", ...start, ...scramble }),
                                    frame,
                                    still,
                                    plays: true,
                                };

                                const sized: CubeDraft = { ...whole, ...resized(whole, size) };
                                const draft = { ...sized, ...toggled(sized, tool, scope, 7, 0) };
                                const fields = fieldsOf(draft);

                                expect(isCubeFields(fields)).toBe(true);
                                expect(fieldsOf(draftOf(fields))).toEqual(fields);
                                expect(problemOf(draft)).toBeUndefined();
                                expect(() => buildFigure("t", cubeSpec(fields))).not.toThrow();
                            }
                        }
                    }
                }
            }
        }
    }
});
