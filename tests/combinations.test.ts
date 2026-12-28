// Takes controls that are used together from the editor to the page of a reader, where each could undo another.
import { describe, expect, test } from "bun:test";
import { MOTION_KINDS, STILL } from "../src/lib/content/motion.ts";
import { COLUMN_LOOKS, COLUMN_ORDERS, type ColumnsStyle } from "../src/lib/content/types.ts";
import { blocksOf, documentOf } from "../src/studio/document.ts";
import type { LessonBlock } from "../src/studio/lessons.ts";
import { checked } from "../src/studio/server/rules.ts";
import { bundleOf, type Stored } from "../src/studio/shared/pages.ts";

const paragraph = (vi: string, look: string | null = null): LessonBlock =>
    ({ type: "paragraph", look, vi: [{ text: vi }], en: [{ text: `${vi} en` }] }) as LessonBlock;

const cube = (id: string, fields: Record<string, string>): LessonBlock => ({
    type: "grid",
    cubes: [{ type: "cube", id, fields, titles: {} }],
});

const words = (vi: string) => ({ vi, en: `${vi} en` });

/** What a column can hold, each with settings of its own. */
const CONTENTS: ((id: string) => LessonBlock[])[] = [
    (id) => [paragraph("Mở đầu", "lead"), cube(id, { alg: "R U R' U'", arrows: "@-90,-80>UBL:purple:bend=25" })],
    () => [
        {
            type: "widget",
            kind: "buttons",
            data: {
                items: [{ label: words("Học"), href: "/fb", style: "outlined", hasArrow: true, align: "end" }],
            },
        },
    ],
    () => [paragraph("42", "big"), paragraph("trường hợp", "caption")],
    () => [
        {
            type: "widget",
            kind: "practice",
            data: {
                sets: [
                    {
                        source: "cmll",
                        name: words(""),
                        question: words("Hình nào?"),
                        groups: [{ name: "Sune", label: words("Cá"), hint: words("Một góc đúng") }],
                    },
                ],
                right: words("Đúng"),
                wrong: words("Là {answer}"),
                next: words("Tiếp"),
                showsScore: false,
            },
        },
    ],
];

/** Every arrangement on every ground, where the animation and what is inside take turns. */
const COMBINATIONS = [undefined, ...COLUMN_ORDERS].flatMap((order, i) =>
    [undefined, ...COLUMN_LOOKS].flatMap((look, j) =>
        [2, 5].map((count, k) => {
            const at = i * 8 + j * 2 + k;
            const kind = MOTION_KINDS[at % MOTION_KINDS.length]!;

            const style: Partial<ColumnsStyle> = {
                ...(order && { order }),
                ...(look && { look }),
                ...(kind !== "none" && { motion: { ...STILL, kind, side: "left", duration: 800, repeats: k > 0 } }),
            };

            return {
                name: [order ?? "beside", look ?? "no ground", kind, `${count} columns`].join(", "),
                style,
                count,
            };
        }),
    ),
);

test("there are enough of them", () => {
    expect(COMBINATIONS.length).toBeGreaterThanOrEqual(20);
});

describe("controls used together", () => {
    test.each(COMBINATIONS)("$name", ({ style, count }) => {
        const block = {
            type: "columns",
            widths: Array.from({ length: count }, (_, i) => (i ? 1 : 2)),
            ...style,
            columns: Array.from({ length: count }, (_, i) => ({ blocks: CONTENTS[i % CONTENTS.length]!(`a-${i}`) })),
        } as LessonBlock;

        const opened = blocksOf("vi", documentOf("vi", [paragraph("Trên"), block]));
        const content = { title: words("A"), banner: words(""), blocks: opened } as Stored;
        const saved = checked("a", content);

        // Opened again in the other language, which must not change what the first one says.
        const again = blocksOf("en", documentOf("en", saved.blocks));

        expect(again).toEqual(saved.blocks);

        const shown = bundleOf("a", saved).page.blocks.find(({ type }) => type === "columns");

        expect(shown).toMatchObject({ ...style, widths: block.type === "columns" ? block.widths : [] });
        expect(shown?.type === "columns" && shown.columns.length).toBe(count);
        expect(JSON.stringify(shown)).toContain("bend");
        expect(JSON.stringify(shown)).toContain("Học");
    });
});
