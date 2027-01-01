// Opens pages as they were kept before their parts could be chosen, which readers must not notice.
import { describe, expect, test } from "bun:test";
import { STILL } from "../src/lib/content/motion.ts";
import type { Run } from "../src/lib/content/types.ts";
import type { LessonBlock } from "../src/studio/shared/lessons.ts";
import { bundleOf, type Stored } from "../src/studio/shared/pages.ts";
import { upgraded } from "../src/studio/shared/upgrade.ts";

const page = (...blocks: unknown[]): Stored =>
    ({ title: { vi: "A", en: "" }, banner: { vi: "", en: "" }, blocks }) as unknown as Stored;

const buttons = (vi: Run[], en: Run[] | null = null, rest = {}) => ({
    type: "paragraph",
    look: "buttons",
    vi,
    en,
    ...rest,
});

const [learn, moves] = [
    { text: "Học", bold: true, href: "/a" },
    { text: "Công thức", href: "https://example.com/" },
];

const first = (...blocks: unknown[]): LessonBlock => upgraded(page(...blocks)).blocks[0]!;

describe("a line of buttons", () => {
    test("becomes real ones that look and lead as before", () => {
        const english = [{ text: "Learn", bold: true, href: "/a" }, { text: " " }, { ...moves, text: "Moves" }];

        expect(first(buttons([learn, { text: " " }, moves], english, { align: "center" }))).toEqual({
            type: "widget",
            kind: "buttons",
            data: {
                items: [
                    { label: { vi: "Học", en: "Learn" }, href: "/a", style: "filled", hasArrow: true, align: "center" },
                    {
                        label: { vi: "Công thức", en: "Moves" },
                        href: "https://example.com/",
                        style: "outlined",
                        hasArrow: false,
                        align: "center",
                    },
                ],
            },
        });
    });

    test("keeps one button whose text changes its look on the way", () => {
        const split = buttons([
            { ...learn, text: "Học " },
            { text: "ngay", href: "/a" },
        ]);

        expect(first(split)).toMatchObject({ data: { items: [{ label: { vi: "Học ngay" } }] } });
    });

    test("never loses words that lead nowhere", () => {
        const mixed = buttons([learn, { text: " hoặc " }, moves]);

        expect(first(mixed)).toEqual({ ...mixed, look: null } as unknown as LessonBlock);
    });

    test("is found inside columns as well", () => {
        const inside = first({ type: "columns", widths: [1], columns: [{ blocks: [buttons([learn])] }] });

        expect(inside).toMatchObject({ columns: [{ blocks: [{ type: "widget", kind: "buttons" }] }] });
    });
});

describe("columns", () => {
    const columns = (rest: Record<string, unknown>, ...blocks: unknown[]) => ({
        type: "columns",
        widths: [1],
        columns: [{ blocks }],
        ...rest,
    });

    test.each(["rows", "steps"])("that stood as %s keep their order and have no ground", (order) => {
        expect(first(columns({ look: order }))).toEqual({
            ...columns({}),
            order,
            motion: STILL,
        } as unknown as LessonBlock);
    });

    test("of a cover move as they did, and only those", () => {
        expect(first(columns({ look: "stage" }))).toMatchObject({ look: "stage", motion: { kind: "move" } });
        expect(first(columns({ look: "card" }))).toMatchObject({ look: "card", motion: { kind: "none" } });
    });

    test("count large numbers, and not large words", () => {
        const big = (text: string) => ({ type: "paragraph", look: "big", vi: [{ text }], en: null });

        expect(first(columns({}, big("917")))).toMatchObject({ motion: { counts: true } });
        expect(first(columns({}, big("Roux 2")))).toMatchObject({ motion: { counts: false } });
    });
});

test("only a lesson names who wrote it, until somebody chooses", () => {
    const alone = { ...page(), layout: { hides: ["report" as const] } };
    const credits = { isShown: true, creator: "An", maintainer: "" };

    expect(upgraded(page()).credits?.isShown).toBe(true);
    expect(upgraded(alone).credits?.isShown).toBe(false);
    expect(upgraded({ ...alone, credits }).credits).toEqual(credits);
});

test("a page that is new already stays as it is", () => {
    const once = upgraded(
        page(
            buttons([learn]),
            { type: "columns", look: "steps", widths: [1], columns: [{ blocks: [] }] },
            { type: "widget", kind: "practice", data: { sets: [{ source: "a", groups: ["T", "S"] }] } },
        ),
    );

    expect(upgraded(once)).toEqual(once);
    expect(once.blocks[2]).toMatchObject({
        data: { sets: [{ groups: [{ name: "T" }, { name: "S" }] }], showsScore: true },
    });
});

test("a cube keeps its English name, which had a field of its own, and no lines for its algorithms", () => {
    const former = { type: "cube", id: "c1", fields: { alg: "R U" }, enTitle: "Case", enAlgs: ["R U"] };

    expect(
        first({
            type: "grid",
            cubes: [former, { type: "cube", id: "c2", fields: {}, titles: {}, algTexts: { en: ["R"] } }],
        }),
    ).toEqual({
        type: "grid",
        cubes: [
            { type: "cube", id: "c1", fields: { alg: "R U" }, titles: { en: "Case" } },
            { type: "cube", id: "c2", fields: {}, titles: {} },
        ],
    });
});

test("a caption from before a language was added shows the original there", () => {
    const video = { type: "embed", src: "https://example.com/", openUrl: "" };
    const lesson = upgraded(page({ ...video, caption: { vi: "Cách xoay" } }, video));
    const { page: original, translations } = bundleOf("a", lesson);

    expect(original.blocks[0]).toMatchObject({ caption: "Cách xoay" });
    expect(translations.en?.blocks[0]).toMatchObject({ caption: "Cách xoay" });
    expect(lesson.blocks[1]).toEqual(video as LessonBlock);
});
