// Takes what readers report from the site and from nowhere else, and shows it to those who are signed in.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal, type LocalDatabase } from "../scripts/content/local-database.ts";
import { sampleLessons, samplePictures, sampleSettings } from "../scripts/content/sample.ts";
import { MAX_REPORT, REPORT_LINK } from "../src/lib/report.ts";
import type { Company, Report } from "../src/studio/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import { Reports } from "../src/studio/server/reports.ts";
import { upgraded } from "../src/studio/shared/upgrade.ts";

const OWNER = "owner@example.com";
const WRITER = "writer@example.com";
const SITE = "https://site.test";
const STUDIO = "https://studio.test";
const PATH = sampleLessons.find(({ path }) => path !== "home")!.path;

let folder = "";
let db: LocalDatabase;

beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), "roux-"));
    db = openLocal(join(folder, "studio.sqlite"), OWNER, () => ({
        lessons: sampleLessons,
        settings: sampleSettings,
        pictures: samplePictures,
    }));
    await work(OWNER, "people/add", { email: WRITER, role: "editor", name: "Minh", proof: "a".repeat(43) });
});

afterEach(() => {
    db.sqlite.close();
    rmSync(folder, { recursive: true, force: true });
});

const host = () => ({ db, site: `${SITE}/`, rebuild: async () => undefined });

const REPORT = { path: PATH, anchor: "", locale: "vi", text: "Công thức thứ hai thiếu một nước." };

/** Sends a report as the page of a website does, from somebody who is not signed in. */
const send = (report: object = {}, headers: Record<string, string> = {}, method = "POST"): Promise<Response> =>
    answer(
        new Request(`${STUDIO}/api/report`, {
            method,
            headers: { origin: SITE, "content-type": "application/json", "cf-connecting-ip": "192.0.2.1", ...headers },
            ...(method === "POST" && { body: JSON.stringify({ ...REPORT, ...report }) }),
        }),
        host(),
    );

/** Asks as somebody who is signed in. */
async function work<T>(email: string, path: string, body?: unknown): Promise<T> {
    const init = body && {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    };

    return (await (await answer(new Request(`${STUDIO}/api/${path}`, init || {}), { ...host(), email })).json()) as T;
}

const all = (): Promise<Report[]> => work(WRITER, "reports");

describe("sending a report", () => {
    test("works from the site without a sign-in, and keeps nothing about the reader", async () => {
        const response = await send({ anchor: "cube-2", text: `  ${REPORT.text}\n` });

        expect(response.status).toBe(204);
        expect(response.headers.get("access-control-allow-origin")).toBe(SITE);
        expect(await all()).toEqual([
            { ...REPORT, locale: "vi", anchor: "cube-2", id: 1, created: expect.any(Number) as number, isDone: false },
        ]);
        expect(JSON.stringify(db.sqlite.query("SELECT * FROM reports").all())).not.toContain("192.0.2.1");
        expect(JSON.stringify(db.sqlite.query("SELECT * FROM tries").all())).not.toContain("192.0.2.1");
    });

    test("works from the site that a local Studio serves itself", async () => {
        expect((await send({}, { origin: STUDIO })).status).toBe(204);
    });

    test("lets the browser ask first", async () => {
        const response = await send({}, {}, "OPTIONS");

        expect(response.status).toBe(204);
        expect(response.headers.get("access-control-allow-headers")).toBe("content-type");
        expect(await all()).toEqual([]);
    });

    test.each([{ origin: "https://other.test" }, { origin: "null" }, { origin: "" }])(
        "is refused from %j",
        async (headers) => {
            const response = await send({}, headers);

            expect(response.status).toBe(403);
            expect(response.headers.get("access-control-allow-origin")).toBeNull();
            expect(await all()).toEqual([]);
        },
    );

    test.each<[string, object]>([
        ["no text", { text: " \n " }],
        ["text that is no text", { text: { a: 1 } }],
        ["too much text", { text: "a".repeat(MAX_REPORT + 1) }],
        ["a page that is not there", { path: "nowhere" }],
        ["a page that is no text", { path: null }],
        ["a place that is too long", { anchor: "a".repeat(201) }],
        ["another language", { locale: "fr" }],
    ])("is refused with %s", async (_, wrong) => {
        const response = await send(wrong);

        expect(response.status).toBe(400);
        // The site could not read the answer without it.
        expect(response.headers.get("access-control-allow-origin")).toBe(SITE);
        expect(await all()).toEqual([]);
    });

    test("is refused as a form of another kind, or when it is far too big", async () => {
        expect((await send({}, { "content-type": "text/plain" })).status).toBe(400);
        expect((await send({ anchor: "a".repeat(20_000) })).status).toBe(400);
        expect(await all()).toEqual([]);
    });

    test("is about the home page when it names no other", async () => {
        await send({ path: "" });

        expect((await all())[0]?.path).toBe("home");
    });

    test("stops after ten from one network, while others can still send", async () => {
        const statuses = [];

        for (let i = 0; i < 11; i += 1) {
            statuses.push((await send()).status);
        }

        expect(statuses).toEqual([...Array<number>(10).fill(204), 429]);
        expect((await send({}, { "cf-connecting-ip": "192.0.2.2" })).status).toBe(204);

        // The same network may send again later.
        const later = new Reports(db, Date.now() + 16 * 60_000);

        await later.add({ ...REPORT, locale: "vi" }, "192.0.2.1");
        expect(await all()).toHaveLength(12);
    });

    test("stops once very many wait, until somebody deals with them", async () => {
        db.sqlite.run(
            `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 500)
       INSERT INTO reports (path, anchor, locale, text, created) SELECT ?, '', 'vi', 'a', i FROM n`,
            [PATH],
        );

        expect((await send()).status).toBe(400);
        await work(WRITER, "reports", { id: 1, isDone: true });
        expect((await send()).status).toBe(204);
    });
});

describe("dealing with a report", () => {
    test("needs a sign-in", async () => {
        await send();

        for (const path of ["reports", "reports/remove"]) {
            const init = { method: "POST", headers: { "content-type": "application/json" }, body: '{"id":1}' };

            expect((await answer(new Request(`${STUDIO}/api/${path}`, init), host())).status).toBe(401);
        }

        expect((await answer(new Request(`${STUDIO}/api/reports`), host())).status).toBe(401);
        expect(await all()).toHaveLength(1);
    });

    test("puts it away and back, for every editor", async () => {
        await send({ text: "Một" });
        await send({ text: "Hai" });

        const texts = (reports: Report[]) => reports.map(({ text, isDone }) => `${text} ${isDone}`);

        expect(texts(await all())).toEqual(["Hai false", "Một false"]);
        expect(texts(await work(WRITER, "reports", { id: 2, isDone: true }))).toEqual(["Một false", "Hai true"]);
        expect(texts(await work(OWNER, "reports", { id: 2, isDone: false }))).toEqual(["Hai false", "Một false"]);
    });

    test("deletes it only for an administrator", async () => {
        await send();

        expect(await work<object>(WRITER, "reports/remove", { id: 1 })).toMatchObject({ failure: "forbidden" });
        expect(await all()).toHaveLength(1);
        expect(await work<Report[]>(OWNER, "reports/remove", { id: 1 })).toEqual([]);
    });

    test("everybody hears how many wait", async () => {
        const beat = { client: "tab-writer", path: PATH, place: "", activity: "viewing" };

        await send();
        await send();
        await work(OWNER, "reports", { id: 1, isDone: true });

        expect((await work<Company>(WRITER, "presence", beat)).reports).toBe(1);
    });
});

test("a button that led to the old form leads to the new one", () => {
    const link = { text: "Báo lỗi", href: "https://github.com/someone/something/issues/new" };

    const page = {
        title: { vi: "Liên hệ", en: "Contact" },
        banner: { vi: "", en: "" },
        blocks: [
            { type: "paragraph", look: "buttons", vi: [link], en: null },
            {
                type: "widget",
                kind: "buttons",
                data: { items: [{ label: { vi: "Báo lỗi", en: "" }, href: link.href, style: "filled" }] },
            },
        ],
    };

    const { blocks } = upgraded(page as never);

    for (const block of blocks) {
        expect(block).toMatchObject({ kind: "buttons", data: { items: [{ href: REPORT_LINK }] } });
    }
});
