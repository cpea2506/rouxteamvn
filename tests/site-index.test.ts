// Puts the lessons in their menu and in the search, in both languages.
import { expect, test } from "bun:test";
import { appDataOf } from "../scripts/content/app-data.ts";
import { settingsOf, staleIn } from "../scripts/content/published.ts";
import { sampleSettings } from "../scripts/content/sample.ts";
import { SiteBuilder, buildNav, leadsOf } from "../scripts/content/site-index.ts";
import type { PageBundle } from "../src/lib/content/translations.ts";
import type { NavNode, SearchEntry, SiteIndex } from "../src/lib/content/types.ts";
import type { CubeBlock, LessonBlock } from "../src/studio/lessons.ts";
import { bundleOf } from "../src/studio/shared/pages.ts";

const cube = (id: string, title: string, enTitle: string, alg = "R U"): CubeBlock => ({
    type: "cube",
    id,
    fields: { title, ...(alg && { alg }) },
    titles: { en: enTitle },
});

const heading = (vi: string, en: string | null, id: string): LessonBlock => ({
    type: "heading",
    level: 2,
    id,
    vi: [{ text: vi }],
    en: en === null ? null : [{ text: en }],
});

const bundle = (path: string, vi: string, en: string, ...blocks: LessonBlock[]) =>
    bundleOf(path, { title: { vi, en }, banner: { vi: "", en: "" }, blocks });

const BUNDLES = [
    bundle("", "Trang chủ", "Home"),
    bundle("mot/con/chau", "Cháu", "Grandchild"),
    bundle(
        "mot",
        "Một",
        "One",
        heading("Các trường hợp", "Cases", "cac-truong-hop"),
        { type: "grid", cubes: [cube("c1", "Góc sai", "Wrong corner"), cube("c2", "Chỉ xem", "Only to see", "")] },
        {
            type: "columns",
            widths: [1],
            columns: [{ blocks: [{ type: "grid", cubes: [cube("c3", "Trong cột", "")] }] }],
        },
    ),
    bundle("hai", "Hai", "Two"),
    bundle("mot/con", "Con", "Child"),
];

const builder = new SiteBuilder();

for (const { page } of BUNDLES) {
    builder.add(page);
}

/** Writes a menu as names with those under them, such as `mot(con)`. */
const shapeOf = (nodes: NavNode[]): string =>
    nodes.map(({ path, children }) => `${path}${children.length ? `(${shapeOf(children)})` : ""}`).join(" ");

test("a lesson is under the one its address starts with, whatever the order they come in", () => {
    const { nav, order } = buildNav(builder.pages, ["mot/con/chau", "mot", "hai", "mot/con"]);

    expect(shapeOf(nav)).toBe("mot(mot/con(mot/con/chau)) hai");
    expect(order).toEqual(["mot", "mot/con", "mot/con/chau", "hai"]);
    expect(nav[0]?.title).toBe("Một");
});

test("a lesson whose parent is not in the menu stands at the top, and one without a page is an error", () => {
    expect(shapeOf(buildNav(builder.pages, ["mot/con", "hai"]).nav)).toBe("mot/con hai");
    expect(() => buildNav(builder.pages, ["mot", "none"])).toThrow("none");
});

const site = { ...buildNav(builder.pages, ["mot", "hai"]), pages: builder.pages, search: builder.search };
const files = appDataOf(site, BUNDLES, settingsOf(sampleSettings));
const read = <T>(name: string) => JSON.parse(files[name]!) as T;

const cubesIn = (name: string) =>
    read<SearchEntry[]>(name)
        .filter(({ kind }) => kind === "alg")
        .map(({ path, anchor, title }) => [path, anchor, title]);

test("the search finds cubes that have moves, also inside columns, and leads to each", () => {
    expect(cubesIn("search-vi.json")).toEqual([
        ["mot", "c1", "Các trường hợp · Góc sai"],
        ["mot", "c3", "Các trường hợp · Trong cột"],
    ]);
    expect(builder.search.some(({ path }) => !path)).toBe(false);
});

test("English pages show the English names of cubes, in the search as well", () => {
    expect(cubesIn("search-en.json")).toEqual([
        ["mot", "c1", "Cases · Wrong corner"],
        ["mot", "c3", "Cases · Trong cột"],
    ]);
    expect(read<SiteIndex>("index.json").titles.en.mot).toBe("One");
    expect(read<PageBundle>("pages/mot.json").translations.en?.figures).toEqual({
        c1: { title: [{ text: "Wrong corner" }] },
        c2: { title: [{ text: "Only to see" }] },
    });
});

test("an exercise is in the menu and not on the way through the lessons, and favourites are found", () => {
    const layout = { hides: ["pager" as const] };
    const favourites: LessonBlock = { type: "widget", kind: "favourites", data: {} };

    const pages = Object.fromEntries(
        [
            bundle("bai", "Bài", "Lesson", heading("Có chữ", null, "co-chu")),
            bundle("luyen", "Luyện", "Practice", heading("Có chữ", null, "co-chu-2")),
            bundle("dau-sao", "Yêu thích", "Favourites", favourites),
        ].map(({ page }) => [page.path, page.path === "bai" ? page : { ...page, layout }]),
    );

    const own = { ...buildNav(pages, ["bai", "luyen"]), pages, search: [] };
    const index = JSON.parse(appDataOf(own, [], settingsOf(sampleSettings))["index.json"]!) as SiteIndex;

    expect(shapeOf(index.nav)).toBe("bai luyen");
    expect(index.order).toEqual(["bai"]);
    expect(index.favourites).toBe("dau-sao");
});

test("a page without content leads to the first lesson under it that has some", () => {
    const blank: LessonBlock = { type: "paragraph", look: null, vi: [{ text: " " }], en: null };
    const filled = heading("Có chữ", null, "co-chu");

    const pages = Object.fromEntries(
        [
            bundle("nhom", "Nhóm", "Group", blank),
            bundle("nhom/trong", "Trống", "Blank"),
            bundle("nhom/tiep", "Tiếp", "Next"),
            bundle("nhom/tiep/bai", "Bài", "Lesson", filled),
            bundle("nhom/sau", "Sau", "Later", filled),
            bundle("day", "Đầy", "Full", filled),
            bundle("day/bai", "Bài", "Lesson", filled),
        ].map(({ page }) => [page.path, page]),
    );

    expect(leadsOf(buildNav(pages, Object.keys(pages)).nav, pages)).toEqual({
        nhom: "nhom/tiep/bai",
        "nhom/tiep": "nhom/tiep/bai",
    });
});

test("a build with old or missing pages is noticed before it goes online", () => {
    expect(staleIn({ fb: 3, sb: 4 }, { fb: 3, sb: 4 })).toEqual([]);
    expect(staleIn({ fb: 3, sb: 4, old: 1 }, { fb: 5, sb: 4, new: 9 })).toEqual(["fb", "old", "new"]);
});
