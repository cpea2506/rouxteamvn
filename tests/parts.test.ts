import { expect, test } from "bun:test";
import { Glob } from "bun";
import { nextEnd, outlineOf } from "../src/lib/content/parts.ts";
import { headingLevels, inGrids, present, type Shown } from "../src/lib/content/present.ts";
import type { PageBundle } from "../src/lib/content/translations.ts";
import type { DisplayBlock } from "../src/lib/content/types.ts";

const PAGES = "./src/content/app/pages/";

test("a cube alone is laid out like the cards of a grid", () => {
    const figure = { type: "figure", id: "a-1", title: [], algs: [], cube: {} } as unknown as Shown;

    expect(inGrids([figure])).toEqual([{ type: "gallery", id: "a-1-grid", figures: [figure] }] as Shown[]);
});

test("every lesson is shown whole after a number of steps", async () => {
    const files = [...new Glob("*.json").scanSync(PAGES)];

    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
        const { page } = (await Bun.file(PAGES + file).json()) as PageBundle;
        const blocks = inGrids(present(page));
        let end = nextEnd(blocks);

        while (end < blocks.length) {
            const next = nextEnd(blocks, end);

            expect(next).toBeGreaterThan(end);
            end = next;
        }

        expect(end).toBe(blocks.length);
    }
});

test("headings that stand beside each other keep the same level", () => {
    const shownAs = (...levels: number[]) => levels.map(headingLevels(true));

    expect(shownAs(3, 3, 3)).toEqual([2, 2, 2]);
    expect(shownAs(2, 4, 4, 3, 2)).toEqual([2, 3, 3, 3, 2]);
    expect([1, 1, 3].map(headingLevels(false))).toEqual([1, 2, 3]);
});

test("lines that part a list of cubes can be jumped to", () => {
    const label = (text: string) => ({ type: "paragraph", look: "label", runs: [{ text }] });

    const cubes = (name: string, count: number) =>
        Array.from({ length: count }, (_, i) => ({
            type: "figure",
            id: `${name}-${i}`,
            title: [],
            algs: [],
            cube: {},
        }));

    const blocks = [
        { type: "heading", level: 2, id: "back", runs: [{ text: "Back pairs" }] },
        label("Only words"),
        { type: "paragraph", runs: [{ text: "Text" }] },
        label("1/ Corner"),
        label("a/ White on top:"),
        ...cubes("a", 12),
        label("b/ White below:"),
        ...cubes("b", 12),
        label("Example:"),
        ...cubes("c", 1),
        label("2/ Edge"),
        label("a/ Any:"),
        ...cubes("d", 12),
    ] as unknown as DisplayBlock[];

    expect(outlineOf({ blocks }).map(({ id, title, level }) => [id, title, level])).toEqual([
        ["back", "Back pairs", 2],
        ["a-0-group-group", "1/ Corner", 3],
        ["a-0-group", "a/ White on top", 4],
        ["b-0-group", "b/ White below", 4],
        ["d-0-group-group", "2/ Edge", 3],
        ["d-0-group", "a/ Any", 4],
    ]);
});
