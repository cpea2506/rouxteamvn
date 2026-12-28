import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { appDataOf } from "../scripts/content/app-data.ts";
import { removeOthers, writeFiles } from "../scripts/content/files.ts";
import type { Settings } from "../src/lib/content/settings.ts";
import type { Page, Site } from "../src/lib/content/types.ts";

const place = mkdtempSync(`${tmpdir()}/roux files-`);
const folder = pathToFileURL(`${place}/`);

afterAll(() => rmSync(place, { recursive: true, force: true }));

test("a file that stays the same is not touched, and what is no longer named goes last", async () => {
    writeFiles(folder, { "a.json": "1", "pages/tổng quan.json": "2", "pages/cũ.json": "3" });

    const before = statSync(new URL("a.json", folder)).mtimeMs;

    await Bun.sleep(20);

    const next = { "a.json": "1", "pages/tổng quan.json": "22", "media/a.webp": new Uint8Array([1, 2]) };

    writeFiles(folder, next);

    expect(statSync(new URL("a.json", folder)).mtimeMs).toBe(before);
    expect(existsSync(new URL("pages/cũ.json", folder))).toBe(true);

    removeOthers(folder, Object.keys(next));

    expect(existsSync(new URL("pages/cũ.json", folder))).toBe(false);
    expect(readFileSync(new URL("pages/tổng quan.json", folder), "utf8")).toBe("22");
    expect([...readFileSync(new URL("media/a.webp", folder))]).toEqual([1, 2]);
});

test("no list names a page before the page itself is written", () => {
    const pages = Object.fromEntries(["a", "b/c"].map((path) => [path, { path, title: path, blocks: [] }]));
    const site = { pages, nav: [], order: ["a", "b/c"], search: [] } as unknown as Site;

    const names = Object.keys(
        appDataOf(
            site,
            Object.values(pages).map((page) => ({ page: page as unknown as Page, translations: {} })),
            {} as Settings,
        ),
    );

    expect(names.findLastIndex((name) => name.startsWith("pages/"))).toBeLessThan(names.indexOf("index.json"));
    expect(names.at(-1)).toBe("pages.ts");
});
