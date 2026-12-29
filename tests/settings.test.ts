// Edits the settings of the site and the parts of its pages, which the code of the site only draws.
import { Database as Sqlite } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal, publishedIn, type LocalDatabase, type Seed } from "../scripts/content/local-database.ts";
import { settingsOf } from "../scripts/content/published.ts";
import { sampleLessons, samplePictures, sampleSettings } from "../scripts/content/sample.ts";
import { flat } from "../src/lib/content/figures.ts";
import { SETTING_NAMES, type SiteContent } from "../src/lib/content/settings.ts";
import type { WidgetKind, Widgets } from "../src/lib/content/widgets.ts";
import { totalsOf, withValues } from "../src/lib/content/values.ts";
import type { Page, Run } from "../src/lib/content/types.ts";
import { answersIn, trainerCasesOf } from "../src/lib/content/trainer.ts";
import type { Lesson, LessonBlock, LessonLink, SaveResult, Setting, SettingLink } from "../src/studio/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import { pageIn } from "../src/lib/content/translations.ts";
import type { Locale } from "../src/lib/types.ts";
import { bundleOf, headingOf } from "../src/studio/shared/pages.ts";
import { SETTINGS, WIDGETS, changesIn, pagesIn, tidiedAll } from "../src/studio/settings.ts";

const OWNER = "owner@example.com";
const WRITER = "writer@example.com";
const seed = (): Seed => ({ lessons: sampleLessons, settings: sampleSettings, pictures: samplePictures });

let folder = "";
let db: LocalDatabase;

beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "roux-"));
    db = openLocal(join(folder, "lessons.sqlite"), OWNER, seed);
    db.sqlite.query("INSERT INTO people (email, role) VALUES (?, 'publisher')").run(WRITER);
});

afterEach(() => {
    db.sqlite.close();
    rmSync(folder, { recursive: true, force: true });
});

async function ask<T>(email: string, path: string, body?: unknown): Promise<T> {
    const init = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
    const request = new Request(`http://studio.test/api/${path}`, body === undefined ? {} : init);

    return (await (await answer(request, { db, email, site: "/", rebuild: async () => undefined })).json()) as T;
}

type Site = Setting & { content: SiteContent };

const open = () => ask<Site>(OWNER, "setting?path=site");

const save = (setting: Setting, email = OWNER) =>
    ask<SaveResult<SiteContent> & { failure?: string; detail?: string }>(email, "setting", {
        setting,
        isForced: false,
    });

const publish = (version: string, email = OWNER) =>
    ask<SettingLink[] | { failure: string; detail: string }>(email, "settings", { path: "site", version });

const openPage = (path: string) => ask<Lesson>(OWNER, `lesson?path=${path}`);

const saveHome = (lesson: Lesson) => ask<SaveResult & { failure?: string }>(OWNER, "save", { lesson, isForced: false });

/** Returns the first part of its kind on a page, also from inside columns. */
const partOf = <Kind extends WidgetKind>({ blocks }: Pick<Lesson, "blocks">, kind: Kind): Widgets[Kind] => {
    const [found] = flat(blocks).flatMap((block) => (block.type === "widget" && block.kind === kind ? [block] : []));

    return found!.data as Widgets[Kind];
};

const samplePage = (path: string) => sampleLessons.find((each) => each.path === path)!.content;

const line = (run: Partial<Run>): LessonBlock => ({
    type: "paragraph",
    look: null,
    vi: [{ text: "Chữ", ...run }],
    en: null,
});

describe("saving", () => {
    test("shows a change on the site only once it is published", async () => {
        const site = await open();
        const shown = () => settingsOf(publishedIn(db).settings).site.menu[0]!.label.vi;
        const before = shown();

        site.content.menu[0]!.label.vi = "Tên mới";
        const { version } = await save(site);

        expect(shown()).toBe(before);
        await publish(version);
        expect(shown()).toBe("Tên mới");
    });

    test("joins what two people changed at different places", async () => {
        const [mine, theirs] = [await open(), await open()];

        mine.content.menu[0]!.label.vi = "Của tôi";
        theirs.content.links[0]!.label.vi = "Của bạn";
        await save(theirs, WRITER);
        await save(mine);

        const { content } = await open();

        expect(content.menu[0]!.label.vi).toBe("Của tôi");
        expect(content.links[0]!.label.vi).toBe("Của bạn");
    });

    test("asks when both changed the same text", async () => {
        const [mine, theirs] = [await open(), await open()];

        mine.content.menu[0]!.label.vi = "Một";
        theirs.content.menu[0]!.label.vi = "Hai";
        await save(theirs, WRITER);

        expect(await save(mine)).toMatchObject({ failure: "changed" });
    });

    test("only a publisher sees and changes it", async () => {
        const site = await open();

        db.sqlite.query("UPDATE people SET role = 'editor' WHERE email = ?").run(WRITER);

        expect(await publish(site.version, WRITER)).toMatchObject({ failure: "forbidden" });
        expect(await save(site, WRITER)).toMatchObject({ failure: "forbidden" });
        expect(await ask<object>(WRITER, "setting?path=site")).toMatchObject({ failure: "forbidden" });
        expect(await ask<object>(WRITER, "settings")).toEqual([]);
    });
});

describe("what is refused", () => {
    test.each<[string, (site: SiteContent) => void]>([
        ["site: menu.0.label", (site) => (site.menu[0]!.label.vi = " ")],
        ["site: links.0.href", (site) => (site.links[0]!.href = "javascript:alert(1)")],
    ])("%s", async (detail, spoil) => {
        const site = await open();

        spoil(site.content);

        expect(await save(site)).toEqual({ failure: "invalid", detail } as never);
    });

    test.each<[string, (home: Lesson) => void]>([
        ["a link that runs code", (home) => home.blocks.push(line({ href: "javascript:alert(1)" }))],
        ["a value that the site does not know", (home) => home.blocks.push(line({ value: "secret" as never }))],
        [
            "a part of an unknown kind",
            (home) => home.blocks.push({ type: "widget", kind: "script", data: {} } as never),
        ],
        [
            "columns in columns",
            (home) => {
                const columns = home.blocks.find((block) => block.type === "columns")!;

                columns.columns[0]!.blocks.push(structuredClone(columns));
            },
        ],
        [
            "a width for a column that is not there",
            (home) => home.blocks.find((block) => block.type === "columns")!.widths.push(1),
        ],
        ["an unknown layout", (home) => (home.layout = { width: "huge" } as never)],
    ])("%s in a page", async (_, spoil) => {
        const home = await openPage("home");

        spoil(home);

        expect(await saveHome(home)).toMatchObject({ failure: "invalid" });
    });

    test("drops what a form has no place for", async () => {
        const [site, practice] = [await open(), await openPage("practice/cmll")];

        Object.assign(site.content, { script: "alert(1)" });
        Object.assign(partOf(practice, "practice"), { script: "alert(1)" });
        await save(site);
        await saveHome(practice);

        expect((await open()).content).not.toHaveProperty("script");
        expect(partOf(await openPage("practice/cmll"), "practice")).not.toHaveProperty("script");
    });

    test("a link to a lesson that is not on the site", async () => {
        const site = await open();

        site.content.links[0]!.href = "/khong-co";
        const { version } = await save(site);

        expect(await publish(version)).toEqual({ failure: "linking", detail: "khong-co" });
    });
});

test("keeps the home page and the pages that the whole site links to", async () => {
    const menu = await ask<LessonLink[]>(OWNER, "menu");

    const linked = pagesIn(SETTINGS.site, settingsOf(sampleSettings).site);

    const fixed = menu.filter(({ isFixed }) => isFixed).map(({ path }) => path);

    expect(["home", ...linked].filter((path) => !fixed.includes(path))).toEqual([]);
    expect(menu.find(({ path }) => path === "fb")?.isFixed).toBe(false);
});

test("finds the pages a form leads to", () => {
    expect(pagesIn(WIDGETS.practice, partOf(samplePage("practice/cmll"), "practice"))).toEqual(["cmll/all-cmll"]);
});

test("counts a cube that was added in Studio among the cases to practise", () => {
    const { path, content } = sampleLessons.find((each) => each.path === "cmll/all-cmll")!;
    const { page } = bundleOf(path, content);

    expect(trainerCasesOf(page, [{ name: "T" }, { name: "S" }]).map(({ group }) => group)).toEqual(["T", "S"]);
    expect(trainerCasesOf(page, [{ name: "S" }])).toHaveLength(1);
    // What can be ticked in Studio always has a cube to ask about.
    const { headings, names } = answersIn(page);

    expect(headings).toContain("T");
    expect([...headings, ...names].every((name) => trainerCasesOf(page, [{ name }]).length > 0)).toBe(true);
});

describe("answers to practise", () => {
    const cube = (name: string) => ({ type: "figure", title: [{ text: name }] });

    const lesson = (...parts: [heading: string, ...cubes: string[]][]) =>
        ({
            blocks: parts.flatMap(([text, ...cubes]) => [{ type: "heading", runs: [{ text }] }, ...cubes.map(cube)]),
        }) as unknown as Page;

    test("are what tells a heading from the others", () => {
        const page = lesson(["CMLL O", ""], ["CMLL As - AntiSune", ""], ["CMLL S - Sune", ""]);

        expect(answersIn(page)).toEqual({ headings: ["O", "As", "S"], names: [] });
    });

    test("are the names of cubes under one heading", () => {
        const page = lesson(["Các trường hợp EO", "4/0", "3/1", "4/0"]);

        expect(answersIn(page)).toEqual({ headings: [], names: ["4/0", "3/1"] });
        expect(trainerCasesOf(page, [{ name: "4/0" }])).toHaveLength(2);
    });

    test("leave out headings that are sentences", () => {
        const page = lesson(["Nhận biết", "4/0"], ["Các trường hợp EO", "3/1"]);

        expect(answersIn(page)).toEqual({ headings: [], names: ["4/0", "3/1"] });
    });

    test("are none where only one could be chosen", () => {
        expect(answersIn(lesson(["CMLL OH - Pi", "Columns"]))).toEqual({ headings: [], names: [] });
    });
});

test("writes what the site knows into the texts that ask for it", () => {
    const bundles = sampleLessons.map(({ path, content }) => bundleOf(path, content));
    const totals = totalsOf(bundles.map(({ page }) => page));

    const textIn = (path: string, locale: Locale) => {
        const found = withValues(
            bundles.find(({ page }) => page.path === path)!,
            totals,
            "2026-12-24",
        );

        return JSON.stringify(pageIn(locale, found));
    };

    expect(totals.cases).toBe(2);
    expect(textIn("home", "vi")).toContain(`"text":"${totals.cubes}"`);
    expect(textIn("contact", "vi")).toContain("24 tháng 12, 2026");
    expect(textIn("contact", "en")).toContain("December 24, 2026");
    expect(textIn("contact", "vi")).not.toContain('"value"');
});

test("lists every text that changed, in each language", () => {
    const { site } = settingsOf(sampleSettings);
    const next = structuredClone(site);
    const { label, href } = site.links.at(-1)!;

    next.menu[0]!.label.en = "Another";
    next.links.pop();

    expect(changesIn(SETTINGS.site, site, next)).toEqual([
        { locale: "en", before: site.menu[0]!.label.en, after: "Another" },
        { locale: "vi", before: label.vi, after: "" },
        { locale: "en", before: label.en, after: "" },
        { locale: undefined, before: href, after: "" },
    ]);
});

test("the forms have a place for all that is kept of the sample pages", () => {
    const parts = sampleLessons.flatMap(({ content }) =>
        flat(content.blocks).filter((block) => block.type === "widget"),
    );

    expect(parts.length).toBeGreaterThan(0);

    for (const { kind, data } of parts) {
        expect(tidiedAll(WIDGETS[kind], data)).toEqual({ ...data });
    }
});

test.each(SETTING_NAMES)("the form of %s has a place for all that is kept", (name) => {
    const content = settingsOf(sampleSettings)[name];

    expect(tidiedAll(SETTINGS[name], content)).toEqual({ ...content });
});

test("adds the pages to a database from before they were kept", () => {
    const file = join(folder, "old.sqlite");
    const old = new Sqlite(file, { create: true });

    old.run(readFileSync(new URL("../migrations/0001_lessons.sql", import.meta.url), "utf8"));
    old.close();

    // The second time finds the pages there, and must not add them again.
    const counts = [1, 2].map(() => {
        const opened = openLocal(file, OWNER, seed);
        const { length } = publishedIn(opened).settings;

        opened.sqlite.close();

        return length;
    });

    expect(counts).toEqual([SETTING_NAMES.length, SETTING_NAMES.length]);
});

test("lets everybody go on who has written in a database from before there was a list", () => {
    const file = join(folder, "earlier.sqlite");
    const old = new Sqlite(file, { create: true });

    for (const name of ["0001_lessons", "0002_settings", "0003_people"]) {
        old.run(readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), "utf8"));
    }

    old.run("PRAGMA user_version = 3");
    old.run("INSERT INTO people (email, role, name) VALUES (?, 'publisher', 'Lan')", [OWNER.toUpperCase()]);

    for (const author of ["content", WRITER, OWNER, WRITER]) {
        old.run(
            "INSERT INTO revisions (path, author, created, content) VALUES ('fb', ?, '2026-12-01 08:00:00', '{}')",
            [author],
        );
    }

    old.close();

    const opened = openLocal(file, OWNER, seed);
    const people = opened.sqlite.query("SELECT email, role, name, is_off, seen, preferences FROM people").all();

    opened.sqlite.close();

    const same = { is_off: 0, seen: Date.parse("2026-12-01T08:00:00Z"), preferences: "{}" };

    expect(people).toEqual([
        { email: OWNER, role: "publisher", name: "Lan", ...same },
        { email: WRITER, role: "editor", name: "", ...same },
    ]);
});

describe("the large heading of a page", () => {
    const title = { vi: "Yêu thích", en: "Favourites" };

    test("starts as the name of the page, so it is never only a hint", () => {
        expect(headingOf({ title, banner: { vi: "", en: "" } })).toEqual(title);
    });

    test("shows its own words in English until they are translated", () => {
        expect(headingOf({ title: { vi: "CMLL", en: "CMLL" }, banner: { vi: "Công thức", en: "" } })).toEqual({
            vi: "Công thức",
            en: "Công thức",
        });
    });

    test("keeps what is written in both languages", () => {
        const banner = { vi: "Công thức đã lưu", en: "Saved algorithms" };

        expect(headingOf({ title, banner })).toEqual(banner);
    });
});
