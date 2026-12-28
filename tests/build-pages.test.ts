import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { descriptionOf, fill, restOf, withRest } from "../scripts/build-pages.ts";
import type { Page } from "../src/lib/content/types.ts";
import { TRANSLATIONS } from "../src/lib/types.ts";

const EVIL = `<img src=x onerror="alert(1)"> & Rouxer`;
const TEMPLATE = `<html><head><title></title><meta name="description" content=""></head><body><div id="app"></div></body></html>`;

test("text of a lesson stays text at the end of a page", () => {
    const html = restOf([{ type: "paragraph", runs: [{ text: EVIL }] }]);

    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
});

test("a title and a description cannot leave their place in the head", () => {
    const html = fill(TEMPLATE, { path: "a b", title: `</title>${EVIL}`, description: `">${EVIL}` });

    expect(html).not.toContain("</title><img");
    expect(html).not.toContain('content="">');
    expect(html).toContain("/a%20b/");
});

test("the first lines of the page know every translation, so none shows the original before it", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

    expect(/\^\(([a-z|]+)\)/.exec(html)?.[1]?.split("|")).toEqual([...TRANSLATIONS]);
});

test("a long description ends at a word", () => {
    const page = { blocks: [{ type: "paragraph", runs: [{ text: "Roux ".repeat(60) }] }] } as unknown as Page;
    const description = descriptionOf(page) ?? "";

    expect(description.length).toBeLessThanOrEqual(160);
    expect(description).toEndWith("Roux…");
});

test("the end of a page comes before the next lesson, and no handler inside a tag is left", () => {
    const body = `<article><!--[--><img src="a.webp" onload="this.__e=event" onerror="this.__e=event"><nav class="pager"></nav></article>`;

    expect(withRest(body, "<p>End</p>")).toBe(
        `<article><img src="a.webp"><p>End</p><nav class="pager"></nav></article>`,
    );
});

test("a page with no next lesson keeps its end inside the article", () => {
    expect(withRest("<article><h1>A</h1></article>", "<p>End</p>")).toBe("<article><h1>A</h1><p>End</p></article>");
});
