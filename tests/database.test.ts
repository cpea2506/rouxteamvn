// Lets two people work on the lessons at once, and tries what each of them may do.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { publishedIn, type LocalDatabase } from "../scripts/content/local-database.ts";
import { totalsIn } from "../scripts/content/published.ts";
import { sampleLessons } from "../scripts/content/sample.ts";
import type { Lesson, LessonBlock, LessonLink, Me, Member, SaveResult } from "../src/studio/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import { Lessons } from "../src/studio/server/database.ts";
import { People } from "../src/studio/server/people.ts";
import { checked } from "../src/studio/server/rules.ts";
import { merged, mergedLesson } from "../src/studio/shared/merge.ts";
import { openSample } from "./sample-database.ts";

const OWNER = "owner@example.com";
const WRITER = "writer@example.com";
const PATH = "fb/ghep-canh";

let db: LocalDatabase;
let rebuilds = 0;

beforeEach(() => {
    db = openSample(OWNER);
    db.sqlite.query("INSERT INTO people (email, role) VALUES (?, 'editor')").run(WRITER);
    rebuilds = 0;
});

afterEach(() => db.sqlite.close());

const ask = async <T>(email: string, path: string, body?: unknown): Promise<T> => {
    const request = new Request(`http://studio.test/api/${path}`, {
        ...(body === undefined
            ? {}
            : {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify(body),
              }),
    });

    const rebuild = async () => void (rebuilds += 1);
    const response = await answer(request, { db, email, site: "/", rebuild });

    return (await response.json()) as T;
};

const open = (email = OWNER, path = PATH) => ask<Lesson>(email, `lesson?path=${encodeURIComponent(path)}`);

const save = (email: string, lesson: Lesson, isForced = false) =>
    ask<SaveResult & { failure?: string }>(email, "save", { lesson, isForced });

const paragraphs = ({ blocks }: Pick<Lesson, "blocks">) => blocks.filter((block) => block.type === "paragraph");
const text = (value: string) => [{ text: value }];

describe("working at the same time", () => {
    test("keeps a Vietnamese and an English change of the same paragraph", async () => {
        const [mine, theirs] = [await open(), await open(WRITER)];

        paragraphs(mine)[0]!.vi = text("Câu mới");
        paragraphs(theirs)[0]!.en = text("A new sentence");

        expect(await save(WRITER, theirs)).toEqual({ version: expect.any(String) as string });
        const { content } = await save(OWNER, mine);

        expect(paragraphs(content!)[0]).toMatchObject({
            vi: text("Câu mới"),
            en: text("A new sentence"),
        });
        expect(await open()).toMatchObject(JSON.parse(JSON.stringify(content)) as object);
    });

    test("stops when both changed the same text, unless one is told to win", async () => {
        const [mine, theirs] = [await open(), await open(WRITER)];

        paragraphs(mine)[0]!.vi = text("Bản của tôi");
        paragraphs(theirs)[0]!.vi = text("Bản của bạn");
        theirs.banner.en = "Kept";
        await save(WRITER, theirs);

        expect((await save(OWNER, mine)).failure).toBe("changed");
        const { content } = await save(OWNER, mine, true);

        expect(paragraphs(content!)[0]!.vi).toEqual(text("Bản của tôi"));
        expect(content!.banner.en).toBe("Kept");
    });

    test("gives cubes that two people added ids of their own", async () => {
        const [mine, theirs] = [await open(), await open(WRITER)];

        const cube = (alg: string): LessonBlock => ({
            type: "grid",
            cubes: [
                {
                    type: "cube",
                    id: "new-c1",
                    fields: { alg },
                    titles: {},
                },
            ],
        });

        mine.blocks.push(cube("R U R'"));
        theirs.blocks.push(cube("F U F'"));
        await save(WRITER, theirs);
        const { content } = await save(OWNER, mine);

        const added = content!.blocks.slice(-2).flatMap((b) => (b.type === "grid" ? b.cubes : []));

        expect(added.map(({ id, fields }) => [id, fields?.alg])).toEqual([
            ["new-c1", "F U F'"],
            ["new-c1-2", "R U R'"],
        ]);
    });

    test("saves both when the requests cross", async () => {
        const [mine, theirs] = [await open(), await open(WRITER)];

        paragraphs(mine)[0]!.vi = text("Một");
        paragraphs(theirs)[0]!.en = text("One");
        const results = await Promise.all([save(OWNER, mine), save(WRITER, theirs)]);

        expect(results.map(({ failure }) => failure)).toEqual([undefined, undefined]);
        expect(paragraphs(await open())[0]).toMatchObject({ vi: text("Một"), en: text("One") });
    });
});

describe("merging", () => {
    const block = (vi: string, en: string | null = null) => ({
        type: "paragraph",
        vi: text(vi),
        en: en === null ? null : text(en),
    });

    const page = (...blocks: object[]) => ({ blocks });

    test("notices text that was changed by one and deleted by the other", () => {
        const base = page(block("a"), block("b"));
        const changed = page(block("a"), block("b", "bee"));

        expect(merged(base, page(block("a")), changed).clashes).toBe(1);
        expect(merged(base, changed, page(block("a")))).toEqual({ value: changed, clashes: 1 });
    });

    test("keeps one copy of a block that both moved, where I put it", () => {
        const base = page(block("a", "x"), block("b"), block("c"), block("d"));
        const mine = page(block("b"), block("c"), block("d"), block("a", "x"));
        const theirs = page(block("b"), block("a", "x"), block("c"), block("d"));

        expect(merged(base, mine, theirs)).toEqual({ value: mine, clashes: 0 });
    });

    test("changes a block where the other person moved it", () => {
        const base = page(block("a"), block("b"), block("c"));
        const moved = page(block("b"), block("c"), block("a"));
        const translated = page(block("a", "ay"), block("b"), block("c"));
        const both = { value: page(block("b"), block("c"), block("a", "ay")), clashes: 0 };

        expect(merged(base, moved, translated)).toEqual(both);
        expect(merged(base, translated, moved)).toEqual(both);
    });

    test("keeps one copy of a block that one moved and the other put in the place of a deleted one", () => {
        const base = page(block("a"), block("b"), block("c"), block("d"));
        const mine = page(block("b"), block("c"), block("d"), block("a"));
        const theirs = page(block("b"), block("a"), block("d"));

        expect(merged(base, mine, theirs)).toEqual({ value: page(block("b"), block("d"), block("a")), clashes: 0 });
        expect(merged(base, theirs, mine)).toEqual({ value: theirs, clashes: 0 });
    });

    test("notices a text that both split", () => {
        const base = page(block("one two"), block("b"));
        const mine = page(block("one"), block("two"), block("b"));
        const theirs = page(block("one "), block("two!"), block("b"));

        expect(merged(base, mine, theirs)).toEqual({ value: mine, clashes: 1 });
    });

    test("lets one rename a lesson while another translates its name", () => {
        const lesson = (vi: string, en: string) => ({
            title: { vi, en },
            banner: { vi: "", en: "" },
            blocks: [],
        });

        const { value, clashes } = mergedLesson(
            lesson("Bài", "Bài"),
            lesson("Bài mới", "Bài mới"),
            lesson("Bài", "Lesson"),
        );

        expect(clashes).toBe(0);
        expect(value.title).toEqual({ vi: "Bài mới", en: "Lesson" });
    });

    test("joins links that two people add or change around the site", () => {
        const link = (vi: string, href: string) => ({ label: { vi, en: "" }, href });

        for (const name of ["menu", "links"]) {
            const { value, clashes } = merged(
                { [name]: [link("a", "/a"), link("b", "/b")] },
                { [name]: [link("a mới", "/a"), link("b", "/b")] },
                { [name]: [link("a", "/a"), link("b", "/b"), link("c", "/c")] },
            );

            expect(clashes).toBe(0);
            expect(value).toEqual({ [name]: [link("a mới", "/a"), link("b", "/b"), link("c", "/c")] });
        }
    });

    test("keeps a width and a place for each column, whatever two people do to them", async () => {
        const column = (vi: string) => ({ blocks: [{ type: "paragraph", look: null, vi: text(vi), en: null }] });

        const change = (person: string, widths: number[], places: string[] | undefined, ...texts: string[]) => {
            const block = { type: "columns", widths, ...(places && { places }), columns: texts.map(column) };

            return open(person).then((lesson) => ({
                ...lesson,
                blocks: [block as unknown as LessonBlock, ...lesson.blocks.slice(1)],
            }));
        };

        await save(OWNER, await change(OWNER, [1, 1], undefined, "a", "b"));

        // One person adds a column in front while another one moves the last to the middle and widens it.
        const mine = await change(OWNER, [2, 1, 1], undefined, "mới", "a", "b");
        const theirs = await change(WRITER, [1, 3], ["start", "center"], "a", "b");

        await save(WRITER, theirs);
        expect((await save(OWNER, mine)).failure).toBeUndefined();

        const [kept] = (await open()).blocks;

        expect(kept).toMatchObject({
            widths: [2, 1, 3],
            places: ["start", "start", "center"],
            columns: ["mới", "a", "b"].map(column),
        });
    });
});

describe("old drafts", () => {
    const copies = () =>
        db.sqlite
            .query<{ id: number; is_kept: number }, [string]>(
                "SELECT id, is_kept FROM revisions WHERE path = ? ORDER BY id",
            )
            .all(PATH);

    async function write(times: number): Promise<string> {
        let version = "";

        for (let i = 0; i < times; i += 1) {
            const lesson = await open();

            paragraphs(lesson)[0]!.vi = text(`Bản ${i} ${rebuilds}`);
            ({ version } = await save(OWNER, lesson));
        }

        return version;
    }

    const age = () => db.sqlite.run("UPDATE revisions SET created = datetime('now', '-2 days')");

    test("go once there are more than 20, but never what was on the site", async () => {
        const [first] = copies();

        await ask(OWNER, "publish", { versions: { [PATH]: await write(3) } });
        const online = copies().at(-1)!.id;

        await write(24);
        age();
        const last = await write(1);
        const left = copies();

        expect(left.filter(({ is_kept: isKept }) => !isKept)).toHaveLength(20);
        expect(left.filter(({ is_kept: isKept }) => isKept).map(({ id }) => id)).toEqual([first!.id, online]);
        expect(left.at(-1)!.id).toBe(Number(last));
    });

    test("stay for a day, since somebody may still have one open", async () => {
        const before = copies().length;

        await write(24);
        expect(copies()).toHaveLength(before + 24);
    });
});

describe("a part that is not finished", () => {
    const saveWith = async (block: object) => {
        const lesson = await open();

        lesson.blocks.unshift(block as LessonBlock);

        return save(OWNER, lesson);
    };

    test("is named together with its empty fields", async () => {
        const button = { label: { vi: "", en: "" }, href: "", style: "plain", hasArrow: false, align: "center" };

        expect(await saveWith({ type: "widget", kind: "buttons", data: { items: [button] } })).toMatchObject({
            failure: "unfinished",
            detail: "buttons linkText link",
        });
    });

    test("tells which language is empty where another one is filled in", async () => {
        const button = { label: { vi: "", en: "Go" }, href: "/", style: "plain", hasArrow: false, align: "center" };

        expect(await saveWith({ type: "widget", kind: "buttons", data: { items: [button] } })).toMatchObject({
            failure: "unfinished",
            detail: "buttons linkText/vi",
        });
    });

    test("a cube with endless moves is named by its title", async () => {
        const lesson = await open();
        const grid = lesson.blocks.find((block) => block.type === "grid")!;
        const [cube] = grid.cubes;

        cube!.fields = { ...cube!.fields, title: "Dài", alg: "R U ".repeat(251) };

        expect(await save(OWNER, lesson)).toMatchObject({ failure: "longCube", detail: "Dài" });
    });
});

describe("who may do what", () => {
    test("lets an editor delete a lesson only while it is theirs alone and was never on the site", async () => {
        const make = (email: string, vi: string) =>
            ask<{ path: string }>(email, "create", { title: { vi, en: "" }, parent: "" });

        const remove = async (path: string) =>
            ask(WRITER, "remove", { path, version: (await open(OWNER, path)).version });

        const [mine, theirs, shared] = [
            await make(WRITER, "Của tôi"),
            await make(OWNER, "Của bạn"),
            await make(WRITER, "Của cả hai"),
        ];

        const lesson = await open(OWNER, shared.path);

        lesson.title.vi = "Của cả hai người";
        await save(OWNER, lesson);

        const isOwn = new Map((await ask<LessonLink[]>(WRITER, "menu")).map((each) => [each.path, each.isOwn]));

        expect([mine, theirs, shared].map(({ path }) => isOwn.get(path))).toEqual([true, false, false]);
        expect(await remove(theirs.path)).toMatchObject({ failure: "forbidden" });
        expect(await remove(shared.path)).toMatchObject({ failure: "forbidden" });
        expect(await remove(PATH)).toMatchObject({ failure: "forbidden" });
        expect(await remove(mine.path)).toBeArray();
        expect(rebuilds).toBe(0);
    });

    test("lets an editor save, and only a publisher publish", async () => {
        const lesson = await open(WRITER);

        paragraphs(lesson)[0]!.vi = text("Bản nháp");
        const { version } = await save(WRITER, lesson);

        const refused = await ask(WRITER, "publish", { versions: { [PATH]: version } });

        expect(refused).toMatchObject({ failure: "forbidden" });

        for (const path of ["menu", "people"]) {
            expect(await ask(WRITER, path, {})).toMatchObject({ failure: "forbidden" });
        }

        expect(await ask(WRITER, "people")).toMatchObject({ failure: "forbidden" });
        expect(rebuilds).toBe(0);

        const [before] = (await new Lessons(db).menu()).filter(({ path }) => path === PATH);

        expect(before!.published).not.toBe(version);
        expect(before!.author).toBe("writer");

        await ask(OWNER, "publish", { versions: { [PATH]: version } });
        const [after] = (await new Lessons(db).menu()).filter(({ path }) => path === PATH);

        expect(after!.published).toBe(version);
        expect(rebuilds).toBe(1);
    });

    test("publishes only what the publisher has seen", async () => {
        const seen = await open();
        const lesson = await open(WRITER);

        lesson.banner.vi = "Muộn hơn";
        await save(WRITER, lesson);

        const late = await ask(OWNER, "publish", { versions: { [PATH]: seen.version } });

        expect(late).toMatchObject({ failure: "meanwhile" });
    });

    test("changes a role, but keeps one publisher", async () => {
        expect(await ask<Me>(WRITER, "me")).toMatchObject({ role: "editor" });
        await ask<Member[]>(OWNER, "people", { email: ` ${WRITER.toUpperCase()}`, role: "publisher" });
        expect(await ask<Me>(WRITER, "me")).toMatchObject({ role: "publisher" });

        await ask(OWNER, "people", { email: OWNER, role: "editor" });
        const last = await ask(WRITER, "people", { email: WRITER, role: "editor" });

        expect(last).toMatchObject({ failure: "lastPublisher" });
    });

    test("keeps one publisher when two step down at once", async () => {
        await ask(OWNER, "people", { email: WRITER, role: "publisher" });
        await Promise.all([OWNER, WRITER].map((email) => ask(email, "people", { email, role: "editor" })));

        const people = await new People(db).all();

        expect(people.filter(({ role }) => role === "publisher")).toHaveLength(1);
    });

    test("does not publish a link to a lesson that is not on the site", async () => {
        const title = { vi: "Bài nháp", en: "" };
        const { path } = await ask<{ path: string }>(OWNER, "create", { title, parent: "fb" });
        const lesson = await open();

        paragraphs(lesson)[0]!.vi = [{ text: "xem", href: `/${path}` }];
        const { version } = await save(OWNER, lesson);

        const refused = await ask(OWNER, "publish", { versions: { [PATH]: version } });

        expect(refused).toEqual({ failure: "linking", detail: path });
    });

    describe("with several lessons at once", () => {
        /** Makes a lesson under another and leads to it from there, so neither can go online alone. */
        const pair = async (): Promise<Record<string, string>> => {
            const make = async (parent: string) =>
                (await ask<{ path: string }>(OWNER, "create", { title: { vi: "Bài mới", en: "" }, parent })).path;

            const outer = await make("fb");
            const inner = await make(outer);
            const lesson = await open(OWNER, outer);

            lesson.blocks.push({ ...paragraphs(await open())[0]!, vi: [{ text: "xem", href: `/${inner}` }] });

            return {
                [outer]: (await save(OWNER, lesson)).version,
                [inner]: (await open(OWNER, inner)).version,
            };
        };

        const onlineOf = async (versions: Record<string, string>) =>
            (await new Lessons(db).menu())
                .filter(({ path }) => Object.hasOwn(versions, path))
                .map(({ published }) => published);

        test("lets them lead to each other and builds the site once", async () => {
            const versions = await pair();

            await ask(OWNER, "publish", { versions });
            expect((await onlineOf(versions)).toSorted()).toEqual(Object.values(versions).toSorted());
            expect(rebuilds).toBe(1);
        });

        test("publishes none of them when one has changed since", async () => {
            const versions = await pair();
            const lesson = await open(WRITER);

            lesson.banner.vi = "Muộn hơn";
            const seen = { ...versions, [PATH]: lesson.version };

            await save(WRITER, lesson);

            expect(await ask(OWNER, "publish", { versions: seen })).toMatchObject({ failure: "meanwhile" });
            expect(await onlineOf(versions)).toEqual([null, null]);
            expect(rebuilds).toBe(0);
        });
    });

    test("does not publish a link to a lesson that was deleted, in the text or in a button", async () => {
        const lesson = await open();
        const label = { vi: "Xem", en: "" };

        paragraphs(lesson)[0]!.vi = [{ text: "xem", href: "/da-xoa#dau" }];
        lesson.blocks.push({
            type: "widget",
            kind: "buttons",
            data: { items: [{ label, href: "/cung-da-xoa", style: "filled", hasArrow: false, align: "center" }] },
        });

        const { version } = await save(OWNER, lesson);

        expect(await ask(OWNER, "publish", { versions: { [PATH]: version } })).toEqual({
            failure: "linking",
            detail: "da-xoa, cung-da-xoa",
        });
        expect(rebuilds).toBe(0);
    });

    test("publishes links to the home page, to the form for reports, to itself and to other websites", async () => {
        const lesson = await open();

        paragraphs(lesson)[0]!.vi = ["/", "/#report", `/${PATH}#dau`, "https://example.com/none"].map((href) => ({
            text: href,
            href,
        }));

        const { version } = await save(OWNER, lesson);

        expect(await ask(OWNER, "publish", { versions: { [PATH]: version } })).toBeArray();
        expect(rebuilds).toBe(1);
    });

    test("publishes a lesson only after the one it is in", async () => {
        const create = async (vi: string, parent: string) => {
            const { path } = await ask<{ path: string }>(OWNER, "create", { title: { vi, en: "" }, parent });

            return { path, versions: { [path]: (await open(OWNER, path)).version } };
        };

        const upper = await create("Phần mới", "");
        const lower = await create("Bài con", upper.path);

        expect(await ask(OWNER, "publish", lower)).toEqual({ failure: "unpublished", detail: "" });
        expect(await ask(OWNER, "publish", upper)).toBeArray();
        expect(await ask(OWNER, "publish", lower)).toBeArray();
    });

    test("turns away other websites and forms", async () => {
        const from = (headers: Record<string, string>) =>
            answer(new Request("http://studio.test/api/save", { method: "POST", headers, body: "{}" }), {
                db,
                email: OWNER,
                site: "/",
                rebuild: async () => undefined,
            });

        expect((await from({ origin: "http://evil.test" })).status).toBe(403);
        expect((await from({ "content-type": "text/plain" })).status).toBe(400);
    });
});

describe("the menu", () => {
    test("makes a lesson with a name that another one had before, but not one it has now", async () => {
        const create = (vi: string) => ask<{ path: string }>(OWNER, "create", { title: { vi, en: "" }, parent: "" });
        const { path } = await create("Tên cũ");
        const lesson = await open(OWNER, path);

        await ask(OWNER, "save", { lesson: { ...lesson, title: { vi: "Tên khác", en: "" } }, isForced: false });
        expect(await create("Tên khác")).toMatchObject({ failure: "exists" });
        expect(await create("Tên cũ")).toEqual({ path: "ten-cu-2" });
    });

    test("makes a lesson that has nothing from a deleted one of the same name", async () => {
        const body = { title: { vi: "Làm lại", en: "" }, parent: "" };
        const { path } = await ask<{ path: string }>(OWNER, "create", body);

        await ask(OWNER, "remove", { path, version: (await open(OWNER, path)).version });

        const again = await ask<{ path: string }>(WRITER, "create", body);
        const made = (await ask<LessonLink[]>(WRITER, "menu")).find((each) => each.path === again.path);

        expect(again.path).toBe("lam-lai-2");
        expect(made).toMatchObject({ isOwn: true, author: "writer" });
    });

    test("keeps no lesson without a name", async () => {
        const lesson = await open();

        expect(await save(OWNER, { ...lesson, title: { vi: " ", en: "Name" } })).toMatchObject({ failure: "unnamed" });
    });

    test("puts a new lesson last, also after another one was deleted", async () => {
        const create = (vi: string) => ask<{ path: string }>(OWNER, "create", { title: { vi, en: "" }, parent: "" });
        const first = await create("Một thử");

        await create("Hai thử");
        const { version } = await open(OWNER, first.path);

        await ask(OWNER, "remove", { path: first.path, version });
        const { path } = await create("Ba thử");

        expect((await new Lessons(db).menu()).at(-1)!.path).toBe(path);
    });

    test("makes a lesson once when two people ask at the same time", async () => {
        const body = { title: { vi: "Cùng lúc", en: "" }, parent: "" };
        const results = await Promise.all([OWNER, WRITER].map((email) => ask(email, "create", body)));

        expect(results).toContainEqual({ path: "cung-luc" });
        expect(results).toContainEqual({ failure: "exists", detail: "" });

        // Whoever came second leaves nothing behind that would take the lesson from its author.
        const winner = [OWNER, WRITER][results.findIndex((each) => !("failure" in (each as object)))]!;

        expect(db.sqlite.query("SELECT author FROM revisions WHERE path = 'cung-luc'").all()).toEqual([
            { author: winner },
        ]);
        expect(db.sqlite.query("SELECT max(position) - count(*) AS gaps FROM lessons").get()).toEqual({ gaps: -1 });
    });

    test("keeps a lesson that has others under it, until the last of them is gone", async () => {
        const title = { vi: "Phần tạm", en: "" };
        const { path } = await ask<{ path: string }>(OWNER, "create", { title, parent: "" });
        const below = await ask<{ path: string }>(OWNER, "create", { title, parent: path });

        const remove = async (each: string) =>
            ask(OWNER, "remove", { path: each, version: (await open(OWNER, each)).version });

        expect(await remove(path)).toEqual({ failure: "parent", detail: "" });
        expect(await remove(below.path)).toBeArray();
        expect(await remove(path)).toBeArray();
        // Neither was on the site, which stays as it is.
        expect(rebuilds).toBe(0);
    });

    test("keeps a lesson that others link to, or that the site needs", async () => {
        const { version } = await open();

        expect(await ask(OWNER, `removal?path=${PATH}`)).toEqual({ failure: "linked", detail: "fb/khoi-vuong" });
        const linked = await ask(OWNER, "remove", { path: PATH, version });

        expect(linked).toEqual({ failure: "linked", detail: "fb/khoi-vuong" });
        expect(await ask(OWNER, "remove", { path: "home", version })).toMatchObject({ failure: "fixed" });
    });
});

describe("colours", () => {
    test("one person can change a colour while another writes", () => {
        const lesson = (vi: string, color?: string) => ({
            title: { vi, en: "" },
            banner: { vi: "", en: "" },
            ...(color ? { color } : {}),
            blocks: [],
        });

        const { value, clashes } = mergedLesson(lesson("Bài"), lesson("Bài", "pink"), lesson("Bài mới"));

        expect(clashes).toBe(0);
        expect(value).toMatchObject({ color: "pink", title: { vi: "Bài mới" } });
    });
});

test("keeps nothing of a block that has no place for it", async () => {
    const lesson = await open();
    const extra = { extra: "x", mark: "new" };
    const run = { text: "a", bold: true, ...extra };
    const words = { vi: [run], en: null };
    const cube = { type: "cube", id: "own", fields: { alg: "R" }, titles: {}, ...extra };

    lesson.blocks = [
        { type: "heading", level: 2, id: "a", ...words, ...extra },
        { type: "paragraph", look: null, align: "center", ...words, ...extra },
        {
            type: "list",
            ordered: false,
            start: 1,
            items: [{ ...words, ...extra, children: { ordered: true, items: [{ ...words, ...extra }], ...extra } }],
            ...extra,
        },
        { type: "embed", src: "https://example.com/", openUrl: "", ...extra },
        { type: "grid", cubes: [cube], ...extra },
        {
            type: "columns",
            widths: [1],
            columns: [{ blocks: [{ type: "paragraph", look: null, ...words, ...extra }], ...extra }],
            ...extra,
        },
    ] as unknown as LessonBlock[];

    await save(OWNER, lesson);

    const { blocks } = await open();
    const kept = { vi: [{ text: "a", bold: true }], en: null };

    expect(JSON.stringify(blocks)).not.toMatch(/extra|mark/);
    expect(blocks.slice(0, 3)).toEqual([
        { type: "heading", level: 2, id: "a", ...kept },
        { type: "paragraph", look: null, align: "center", ...kept },
        {
            type: "list",
            ordered: false,
            start: 1,
            items: [{ ...kept, children: { ordered: true, items: [kept] } }],
        },
    ]);
    expect(blocks[5]).toMatchObject({ widths: [1], columns: [{ blocks: [{ type: "paragraph", ...kept }] }] });
});

test("the checks leave every lesson as it is", () => {
    for (const { path, content } of sampleLessons) {
        expect(checked(path, content)).toEqual(content);
    }
});

describe("what is refused", () => {
    test.each([
        ["a script as a link", { type: "paragraph", look: null, vi: [{ text: "x", href: "javascript:1" }], en: null }],
        [
            "a link that a browser reads as another website",
            { type: "paragraph", look: null, vi: [{ text: "x", href: "/\\evil.test" }], en: null },
        ],
        [
            "a heading whose id ends its tag",
            { type: "heading", level: 2, id: '"><script>', vi: [{ text: "x" }], en: null },
        ],
        ["a block that no page knows", { type: "html", html: "<b>" }],
        ["an embed that is no address", { type: "embed", src: "javascript:alert(1)", openUrl: "" }],
        ["a colour that ends its style", { type: "paragraph", look: "note", color: "red;}", vi: [], en: null }],
        [
            "a cube that is not made of texts",
            {
                type: "grid",
                cubes: [{ type: "cube", id: "a", fields: { alg: ["R"] } as never, titles: {} }],
            },
        ],
        [
            "a cube with a part of its own",
            { type: "grid", cubes: [{ type: "cube", id: "a", fields: { src: "x" }, titles: {} }] },
        ],
        ["a picture nobody added", { type: "image", file: "nope.png", alt: { vi: "", en: "" }, size: null }],
    ] as [string, object][])("%s", async (_name, block) => {
        const lesson = await open();

        lesson.blocks.push(block as LessonBlock);
        expect((await save(OWNER, lesson)).failure).toBe("invalid");
    });

    test("a picture is kept once and comes back whole", async () => {
        const bytes = crypto.getRandomValues(new Uint8Array(5000));
        const host = { db, email: WRITER, site: "/", rebuild: async () => undefined };

        const send = async () => {
            const request = new Request("http://studio.test/api/picture?name=Ảnh thử.PNG", {
                method: "POST",
                headers: { "content-type": "image/png" },
                body: bytes,
            });

            return (await (await answer(request, host)).json()) as { file: string };
        };

        const { file } = await send();

        expect(await send()).toEqual({ file });
        expect(file).toMatch(/^anh-thu-[0-9a-f]{10}\.png$/);

        const back = await answer(new Request(`http://studio.test/media/${file}`), host);

        expect(new Uint8Array(await back.arrayBuffer())).toEqual(bytes);
    });
});

test("lessons published before cubes had translations can still be read and counted", () => {
    const usual = totalsIn(publishedIn(db));
    const cube = /"titles":\{[^}]*\}/g;
    let changes = 0;

    for (const { id, content } of db.sqlite
        .query<{ id: number; content: string }, []>("SELECT id, content FROM revisions")
        .all()) {
        const former = content.replace(cube, () => ((changes += 1), '"enTitle":"","enAlgs":null'));

        db.sqlite.query("UPDATE revisions SET content = ? WHERE id = ?").run(former, id);
    }

    expect(changes).toBeGreaterThan(0);
    expect(totalsIn(publishedIn(db))).toEqual(usual);
});
