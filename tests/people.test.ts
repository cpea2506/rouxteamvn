// Lets people see who else is there and who made a page, without showing more of them than a name.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal, publishedIn, type LocalDatabase } from "../scripts/content/local-database.ts";
import { sampleLessons, samplePictures, sampleSettings } from "../scripts/content/sample.ts";
import type { Beat, Company, Lesson, LessonLink, Me, Member, PersonChange, SaveResult } from "../src/studio/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import { heard } from "../src/studio/server/presence.ts";
import { creditsOf } from "../src/studio/shared/pages.ts";

const OWNER = "owner@example.com";
const WRITER = "writer@example.com";
const PATH = "fb/ghep-canh";
/** What a browser sends for a password. */
const PROOF = "p".repeat(43);

let folder = "";
let db: LocalDatabase;

beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), "roux-"));
    db = openLocal(join(folder, "lessons.sqlite"), OWNER, () => ({
        lessons: sampleLessons,
        settings: sampleSettings,
        pictures: samplePictures,
    }));
    await ask(OWNER, "people/add", { email: WRITER, role: "editor", proof: PROOF });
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

const beat = (client: string, changes: Partial<Beat> = {}): Beat => ({
    client,
    path: PATH,
    place: "",
    activity: "viewing",
    ...changes,
});

const names = ({ others }: Company): string[] => others.map(({ name }) => name);
const open = (email = OWNER, path = PATH) => ask<Lesson>(email, `lesson?path=${encodeURIComponent(path)}`);

/** Saves a change of a person, so the page has a revision of theirs. */
async function write(email: string, vi: string, path = PATH): Promise<void> {
    const lesson = await open(email, path);

    lesson.blocks.unshift({ type: "paragraph", look: null, vi: [{ text: vi }], en: null });
    await ask<SaveResult>(email, "save", { lesson, isForced: false });
}

describe("who is there", () => {
    test("each person sees the others, where they are and what they do", async () => {
        await ask(OWNER, "presence", beat("tab-owner"));
        const company = await ask<Company>(WRITER, "presence", beat("tab-writer", { place: "2", activity: "editing" }));

        expect(company.others).toEqual([
            { client: "tab-owner", path: PATH, place: "", activity: "viewing", name: "owner", isMe: false },
        ]);
        expect(await ask<Company>(OWNER, "presence", beat("tab-owner"))).toMatchObject({
            others: [{ name: "writer", place: "2", activity: "editing" }],
        });
    });

    test("nobody gets the address of another person", async () => {
        await ask(OWNER, "name", { name: "Lan" });
        await ask(OWNER, "presence", beat("tab-owner"));

        const company = await ask<Company>(WRITER, "presence", beat("tab-writer"));

        expect(names(company)).toEqual(["Lan"]);
        expect(JSON.stringify(company)).not.toContain("@");
    });

    test("a second tab of the same person is known as theirs", async () => {
        await ask(OWNER, "presence", beat("tab-one-1"));

        expect((await ask<Company>(OWNER, "presence", beat("tab-two-2"))).others[0]?.isMe).toBe(true);
    });

    test("somebody with several tabs is one person, at the one used last", async () => {
        const start = 1_000_000;

        await heard(db, WRITER, beat("tab-writer-1", { path: "sb" }), start);
        await heard(db, WRITER, beat("tab-writer-2", { path: "lse" }), start + 1_000);
        await heard(db, WRITER, beat("tab-writer-3", { path: "fb", activity: "idle" }), start + 2_000);

        const { others } = await heard(db, OWNER, beat("tab-owner"), start + 3_000);

        expect(others.map(({ name, path }) => [name, path])).toEqual([["writer", "lse"]]);
    });

    test("somebody who closes the tab is gone at once", async () => {
        await ask(WRITER, "presence", beat("tab-writer"));
        await ask(WRITER, "presence", beat("tab-writer", { isLeaving: true }));

        expect((await ask<Company>(OWNER, "presence", beat("tab-owner"))).others).toEqual([]);
    });

    test("somebody who lost the connection is gone soon, and a tab in the background later", async () => {
        const start = 1_000_000;
        const seenAt = async (now: number) => names(await heard(db, OWNER, beat("tab-owner"), now));

        await heard(db, WRITER, beat("tab-writer", { activity: "editing" }), start);
        await heard(db, "idle@example.com", beat("tab-idle", { activity: "idle" }), start);

        expect(await seenAt(start + 20_000)).toEqual(["idle", "writer"]);
        expect(await seenAt(start + 30_000)).toEqual(["idle"]);
        expect(await seenAt(start + 110_000)).toEqual([]);
    });

    test("nobody can take over or close the tab of another person", async () => {
        await ask(OWNER, "presence", beat("tab-owner", { path: "sb" }));
        await ask(WRITER, "presence", beat("tab-owner", { path: "lse" }));
        await ask(WRITER, "presence", beat("tab-owner", { isLeaving: true }));

        const { others } = await ask<Company>(WRITER, "presence", beat("tab-writer"));

        expect(others.map(({ path }) => path)).toEqual(["sb"]);
    });

    test("a save of another person shows as a newer copy", async () => {
        const before = await ask<Company>(OWNER, "presence", beat("tab-owner"));

        await write(WRITER, "Câu mới");
        const after = await ask<Company>(OWNER, "presence", beat("tab-owner"));

        expect(after.page?.draft).not.toBe(before.page?.draft);
        expect(after.page?.published).toBe(before.page?.published);
        expect((await ask<Company>(OWNER, "presence", beat("tab-owner", { path: "fb/none" }))).page).toBeNull();
    });

    test.each([
        { client: "short" },
        { client: "has spaces in it" },
        { place: "<b>" },
        { activity: "typing" },
        { path: "x".repeat(301) },
    ])("refuses %j", async (wrong) => {
        expect(await ask(OWNER, "presence", { ...beat("tab-owner"), ...wrong })).toMatchObject({ failure: "invalid" });
    });
});

describe("names", () => {
    test("can be changed by the person, and by those who decide who may publish", async () => {
        expect(await ask<Me>(WRITER, "name", { name: "  Minh   Anh " })).toMatchObject({ name: "Minh Anh" });
        expect(await ask<Me>(WRITER, "me")).toMatchObject({ name: "Minh Anh", role: "editor" });

        const people = await ask<Member[]>(OWNER, "people", { email: WRITER, name: "Minh" });

        expect(people.find(({ email }) => email === WRITER)).toMatchObject({ name: "Minh", role: "editor" });
        expect(await ask(WRITER, "people", { email: OWNER, name: "Khác" })).toMatchObject({ failure: "forbidden" });
    });

    test("do not change what a person may do", async () => {
        await ask(OWNER, "people", { email: WRITER, role: "publisher" });
        await ask(WRITER, "name", { name: "Minh" });

        expect(await ask<Me>(WRITER, "me")).toMatchObject({ role: "publisher" });
    });

    test.each(["writer@example.com", "x".repeat(61)])("cannot be %s", async (name) => {
        expect(await ask(WRITER, "name", { name })).toMatchObject({ failure: "personName" });
    });

    test("an invited person has a role and a name before they first open Studio", async () => {
        const people = await ask<Member[]>(OWNER, "people/add", {
            email: " New@Example.com ",
            role: "editor",
            name: "Hà",
            proof: PROOF,
        });

        expect(people).toContainEqual({
            email: "new@example.com",
            role: "editor",
            name: "Hà",
            hasPassword: true,
            isOff: false,
            isHere: false,
            seen: null,
        });
        expect(await ask<Me>("new@example.com", "me")).toMatchObject({ role: "editor", name: "Hà" });
    });
});

describe("who may come in", () => {
    const STRANGER = "stranger@example.com";
    const REQUESTS = ["me", "menu", "settings", "people", `lesson?path=${PATH}`];

    const status = async (email: string, path: string, body?: unknown): Promise<number> => {
        const init = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
        const request = new Request(`http://studio.test/${path}`, body === undefined ? {} : init);

        return (await answer(request, { db, email, site: "/", rebuild: async () => undefined })).status;
    };

    const change = (changes: Omit<PersonChange, "email"> & { proof?: string }, email = WRITER, by = OWNER) =>
        ask<Member[] & { failure?: string }>(by, "people", { email, ...changes });

    const memberOf = async (email: string) =>
        (await ask<Member[]>(OWNER, "people")).find((each) => each.email === email);

    test("somebody who was never added gets nothing and leaves nothing", async () => {
        for (const path of REQUESTS) {
            expect(await status(STRANGER, `api/${path}`)).toBe(403);
            expect(await ask(STRANGER, path)).toEqual({ failure: "unlisted", detail: "" });
        }

        const lesson = await open();
        const before = db.sqlite.query("SELECT count(*) AS n FROM revisions").get();

        expect(await ask(STRANGER, "save", { lesson, isForced: true })).toMatchObject({ failure: "unlisted" });
        expect(await ask(STRANGER, "presence", beat("tab-stranger"))).toMatchObject({ failure: "unlisted" });
        expect(await ask(STRANGER, "name", { name: "Ai đó" })).toMatchObject({ failure: "unlisted" });
        expect(await status(STRANGER, `media/${samplePictures[0]!.file}`)).toBe(403);
        expect(await status(OWNER, `media/${samplePictures[0]!.file}`)).toBe(200);
        expect(db.sqlite.query("SELECT count(*) AS n FROM revisions").get()).toEqual(before);
        expect(await ask<Member[]>(OWNER, "people")).toHaveLength(2);
    });

    test("somebody switched off is refused at once, with the same words as somebody unknown", async () => {
        await ask(WRITER, "presence", beat("tab-writer"));
        await ask(WRITER, "name", { name: "Minh" });
        await write(WRITER, "Câu mới");
        await change({ isOff: true });

        for (const path of REQUESTS) {
            expect(await ask(WRITER, path)).toEqual({ failure: "unlisted", detail: "" });
        }

        expect(await ask(WRITER, "save", { lesson: await open(), isForced: true })).toMatchObject({
            failure: "unlisted",
        });
        expect((await ask<Company>(OWNER, "presence", beat("tab-owner"))).others).toEqual([]);
        // The name stays under what they wrote, and everything is as before once they are back.
        expect((await open()).history).toMatchObject({ maintainer: "Minh" });

        await change({ isOff: false });
        expect(await ask<Me>(WRITER, "me")).toMatchObject({ name: "Minh", role: "editor" });
    });

    test("an administrator who is switched off manages nobody any more", async () => {
        await change({ role: "publisher" });
        await change({ isOff: true });

        expect(await change({ isOff: false }, WRITER, WRITER)).toMatchObject({ failure: "unlisted" });
        expect(await change({ role: "editor" }, OWNER)).toMatchObject({ failure: "lastPublisher" });
    });

    test("the last administrator cannot be switched off, deleted or made an editor", async () => {
        for (const [path, body] of [
            ["people", { isOff: true }],
            ["people", { role: "editor" }],
            ["people/remove", {}],
        ] as const) {
            expect(await ask(OWNER, path, { email: OWNER, ...body })).toMatchObject({ failure: "lastPublisher" });
        }

        await change({ role: "publisher" });
        await Promise.all([
            ask(OWNER, "people/remove", { email: WRITER }),
            ask(WRITER, "people/remove", { email: OWNER }),
        ]);

        expect(db.sqlite.query("SELECT count(*) AS n FROM people WHERE role = 'publisher'").get()).toEqual({ n: 1 });
    });

    test("deleting somebody takes name and address away everywhere, and leaves the lessons", async () => {
        await ask(WRITER, "name", { name: "Minh" });
        await write(WRITER, "Câu mới");
        const lesson = await open();
        const people = await ask<Member[]>(OWNER, "people/remove", { email: WRITER });

        expect(people.map(({ email }) => email)).toEqual([OWNER]);
        expect(await ask(WRITER, "me")).toMatchObject({ failure: "unlisted" });
        expect((await open()).blocks).toEqual(lesson.blocks);
        expect((await open()).history).toMatchObject({ maintainer: "" });
        expect((await ask<LessonLink[]>(OWNER, "menu")).find(({ path }) => path === PATH)?.author).toBe("");

        for (const table of ["people", "revisions", "pictures", "presence"]) {
            expect(JSON.stringify(db.sqlite.query(`SELECT * FROM ${table}`).all())).not.toContain(WRITER);
        }
    });

    test("a new address keeps the lessons, the name and the choices with the person", async () => {
        await ask(WRITER, "name", { name: "Minh" });
        await ask(WRITER, "preferences", { autosaves: false });
        await write(WRITER, "Câu mới");
        await change({ address: " Minh@New.example ", proof: PROOF });

        expect(await ask(WRITER, "me")).toMatchObject({ failure: "unlisted" });
        expect(await ask<Me>("minh@new.example", "me")).toMatchObject({
            name: "Minh",
            preferences: { autosaves: false },
        });
        expect((await open()).history).toMatchObject({ maintainer: "Minh" });
    });

    test("an address is only on the list once, and nobody changes the own one", async () => {
        expect(await ask(OWNER, "people/add", { email: WRITER, role: "publisher", proof: PROOF })).toMatchObject({
            failure: "personExists",
        });
        expect(await memberOf(WRITER)).toMatchObject({ role: "editor" });
        expect(await change({ address: OWNER, proof: PROOF })).toMatchObject({ failure: "personExists" });
        expect(await change({ address: "me@new.example", proof: PROOF }, OWNER)).toMatchObject({ failure: "invalid" });
        expect(await change({ name: "Ai" }, STRANGER)).toMatchObject({ failure: "personGone" });
        expect(await ask(OWNER, "people/remove", { email: STRANGER })).toMatchObject({ failure: "personGone" });
    });

    test.each(["people/add", "people", "people/remove"])("an editor cannot use %s", async (path) => {
        const body = { email: WRITER, role: "publisher" };

        expect(await ask(WRITER, path, body)).toMatchObject({ failure: "forbidden" });
        expect(await memberOf(WRITER)).toMatchObject({ role: "editor" });
    });

    test.each([{ email: "nobody" }, { email: "a b@c.d" }, { role: "boss" }, { role: null }, {}])(
        "cannot add %j",
        async (wrong) => {
            const person = {
                ...(Object.keys(wrong).length && { email: "new@example.com", role: "editor" }),
                proof: PROOF,
                ...wrong,
            };

            expect(await ask(OWNER, "people/add", person)).toMatchObject({ failure: "invalid" });
        },
    );

    test("the list tells who is here, who was, and who never came", async () => {
        expect(await memberOf(WRITER)).toMatchObject({ isHere: false, seen: null });

        await ask(WRITER, "presence", beat("tab-writer"));
        const here = await memberOf(WRITER);

        expect(here).toMatchObject({ isHere: true });
        expect(Date.now() - here!.seen!).toBeLessThan(10_000);

        await ask(WRITER, "presence", beat("tab-writer", { isLeaving: true }));
        expect(await memberOf(WRITER)).toMatchObject({ isHere: false, seen: here!.seen });
    });
});

describe("what somebody chose", () => {
    test("is found again on another computer, one choice at a time", async () => {
        await ask(WRITER, "preferences", { faceF: "#00c778", autosaves: false });
        await ask(WRITER, "preferences", { selects: "page" });
        expect((await ask<Me>(WRITER, "me")).preferences).toEqual({
            faceF: "#00c778",
            autosaves: false,
            selects: "page",
        });

        await ask(WRITER, "preferences", { faceF: null });
        expect((await ask<Me>(WRITER, "me")).preferences).toEqual({ autosaves: false, selects: "page" });
        expect((await ask<Me>(OWNER, "me")).preferences).toEqual({});
    });

    test("holds nothing but choices that follow a person", async () => {
        await ask(WRITER, "preferences", { theme: "dark", volume: 5, faceF: "red", role: "publisher", snaps: false });

        expect((await ask<Me>(WRITER, "me")).preferences).toEqual({ snaps: false });
        expect(await ask<Me>(WRITER, "me")).toMatchObject({ role: "editor" });
    });
});

describe("who made a page", () => {
    test("is the first and the last person who saved it", async () => {
        await ask(OWNER, "name", { name: "Lan" });
        await ask(WRITER, "name", { name: "Minh" });
        const { path } = await ask<{ path: string }>(OWNER, "create", { title: { vi: "Bài mới", en: "" }, parent: "" });

        await write(WRITER, "Câu mới", path);
        const { history } = await open(OWNER, path);

        expect(history).toMatchObject({ creator: "Lan", maintainer: "Minh" });
        expect(history?.updated).toMatch(/^\d{4}-\d\d-\d\d$/);
    });

    test("is never told by an address", async () => {
        await write(WRITER, "Câu mới");
        await ask(OWNER, "publish", { path: PATH, version: (await open()).version });

        expect((await open()).history).toMatchObject({ creator: "", maintainer: "" });
        expect(JSON.stringify(publishedIn(db))).not.toContain("@example.com");
    });

    test("can be somebody who never used Studio", () => {
        const history = { creator: "Lan", maintainer: "Minh", updated: "2026-12-27" };

        expect(creditsOf({ credits: { isShown: true, creator: "Gilles", maintainer: "" }, history })).toEqual({
            ...history,
            creator: "Gilles",
        });
        expect(creditsOf({ credits: { isShown: false, creator: "Gilles", maintainer: "" }, history })).toBeUndefined();
    });
});
