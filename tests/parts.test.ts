import { expect, test } from "bun:test";
import { Glob } from "bun";
import { nextEnd } from "../src/lib/content/parts.ts";
import { headingLevels, inGrids, present, type Shown } from "../src/lib/content/present.ts";
import type { PageBundle } from "../src/lib/content/translations.ts";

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
