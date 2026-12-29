// Runs Studio as Cloudflare does, with everything it would ask on the web answered here.
import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal, type LocalDatabase } from "../scripts/content/local-database.ts";
import { sampleLessons, samplePictures, sampleSettings } from "../scripts/content/sample.ts";
import { SignIn, sealed } from "../src/studio/server/sign-in.ts";
import { lastBackup } from "../src/studio/server/notes.ts";
import worker from "../src/studio/server/worker.ts";

const OWNER = "owner@example.com";
const STUDIO = "https://studio.test";
const HOOK = "https://hooks.test/build";
const DUMP = "https://files.test/dump";
const PROOF = "p".repeat(43);
const PATH = "fb/ghep-canh";
const DAY = 86_400_000;

type Env = Parameters<typeof worker.fetch>[1];

let folder = "";
let db: LocalDatabase;
let cookie = "";
let calls: string[] = [];
let answerHook: () => Response;
let asked: ReturnType<typeof spyOn<typeof globalThis, "fetch">>;

beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), "roux-"));
    db = openLocal(join(folder, "web.sqlite"), OWNER, () => ({
        lessons: sampleLessons,
        settings: sampleSettings,
        pictures: samplePictures,
    }));
    db.sqlite.run("UPDATE people SET password = ?", [await sealed(PROOF)]);
    cookie = `__Host-studio-session=${await new SignIn(db).enter(OWNER, PROOF, "")}`;
    calls = [];
    answerHook = () => new Response("{}");

    const respond = async (input: string | URL | Request, init?: RequestInit) => {
        const address = input instanceof Request ? input.url : String(input);

        calls.push(`${init?.method ?? "GET"} ${address}`);

        if (address === HOOK) {
            return answerHook();
        }

        return address === DUMP
            ? new Response("CREATE TABLE lessons;")
            : Response.json({ result: { result: { signed_url: DUMP } } });
    };

    asked = spyOn(globalThis, "fetch").mockImplementation(Object.assign(respond, { preconnect: () => undefined }));
});

afterEach(() => {
    asked.mockRestore();
    db.sqlite.close();
    rmSync(folder, { recursive: true, force: true });
});

const envOf = (own: Partial<Env> = {}): Env => ({
    DB: db,
    ASSETS: { fetch: async () => new Response("page") },
    SITE: "https://site.test/",
    POLICY: "default-src 'self'",
    DEPLOY_HOOK: HOOK,
    BACKUPS: { put: async () => undefined },
    ACCOUNT: "account",
    DATABASE: "database",
    BACKUP_TOKEN: "token",
    VISITS: { writeDataPoint: () => undefined },
    ANALYTICS: { query: async () => ({ data: [] }) },
    PACE: { limit: async () => ({ success: true }) },
    ...own,
});

const post = (path: string, body: object, env = envOf()): Promise<Response> =>
    worker.fetch(
        new Request(`${STUDIO}/api/${path}`, {
            method: "POST",
            headers: { "content-type": "application/json", origin: STUDIO, cookie },
            body: JSON.stringify(body),
        }),
        env,
    );

const draftOf = (path: string) =>
    String((db.sqlite.query("SELECT draft FROM lessons WHERE path = ?").get(path) as { draft: number }).draft);

describe("publishing", () => {
    test("starts a build of the site", async () => {
        const response = await post("publish", { path: PATH, version: draftOf(PATH) });

        expect(response.status).toBe(200);
        expect(calls).toEqual([`POST ${HOOK}`]);
    });

    test.each<[string, () => Partial<Env>, string]>([
        ["Cloudflare refuses", () => ({}), "Cloudflare 503"],
        ["nobody has set its address", () => ({ DEPLOY_HOOK: undefined }), "DEPLOY_HOOK"],
    ])("tells when %s, and can start it again", async (_, own, detail) => {
        answerHook = () => new Response("", { status: 503 });

        const response = await post("publish", { path: PATH, version: draftOf(PATH) }, envOf(own()));

        expect([response.status, await response.json()]).toEqual([409, { failure: "build", detail }]);

        answerHook = () => new Response("{}");
        calls = [];
        expect((await post("build", {})).status).toBe(200);
        expect(calls).toEqual([`POST ${HOOK}`]);
    });

    test("starts no build for a lesson that was not published", async () => {
        const response = await post("publish", { path: PATH, version: "0" });

        expect(response.status).toBe(409);
        expect(calls).toEqual([]);
    });
});

describe("the weekly run", () => {
    const scheduledTime = Date.UTC(2026, 11, 27, 18);

    test("stores a copy of the database under its day", async () => {
        const stored = new Map<string, string>();

        const put = async (name: string, body: ReadableStream | null) =>
            stored.set(name, await new Response(body).text());

        await worker.scheduled({ scheduledTime }, envOf({ BACKUPS: { put } }));

        expect([...stored]).toEqual([["2026-12-27.sql", "CREATE TABLE lessons;"]]);
        expect(calls[0]).toEndWith("/accounts/account/d1/database/database/export");
        expect(await lastBackup(db, scheduledTime + 7 * DAY)).toEqual({ day: "2026-12-27", isLate: false });
        expect(await lastBackup(db, scheduledTime + 9 * DAY)).toEqual({ day: "2026-12-27", isLate: true });
    });

    test("is missed even if there never was one", async () => {
        expect(await lastBackup(db)).toEqual({ day: null, isLate: false });
        expect(await lastBackup(db, Date.now() + 9 * DAY)).toEqual({ day: null, isLate: true });
    });

    test("fails loudly without a token, where Cloudflare lists it", async () => {
        const run = worker.scheduled({ scheduledTime }, envOf({ BACKUP_TOKEN: undefined }));

        expect(await run.then(() => "", String)).toContain("BACKUP_TOKEN");
    });
});

test("an address without encryption leads to the one with it", async () => {
    const response = await worker.fetch(new Request(`${STUDIO.replace("https", "http")}/fb/?a=1`), envOf());

    expect([response.status, response.headers.get("location")]).toEqual([308, `${STUDIO}/fb/?a=1`]);
});
