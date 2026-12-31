import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { descriptionOf } from "../src/lib/content/description.ts";
import type { Page } from "../src/lib/content/types.ts";
import { TRANSLATIONS } from "../src/lib/types.ts";

test("the first lines of the page know every translation, so the bare address leads to each", () => {
    const html = readFileSync(new URL("../src/app.html", import.meta.url), "utf8");

    expect(/\^\(([a-z|]+)\)/.exec(html)?.[1]?.split("|")).toEqual([...TRANSLATIONS]);
});

test("a long description ends at a word", () => {
    const page = { blocks: [{ type: "paragraph", runs: [{ text: "Roux ".repeat(60) }] }] } as unknown as Page;
    const description = descriptionOf(page) ?? "";

    expect(description.length).toBeLessThanOrEqual(160);
    expect(description).toEndWith("Roux…");
});
