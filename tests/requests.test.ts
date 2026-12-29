// Sends the server what no page of Studio would, and counts how much a stranger can make it do.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal, type LocalDatabase } from "../scripts/content/local-database.ts";
import { sampleLessons, samplePictures, sampleSettings } from "../scripts/content/sample.ts";
import { StudioError, type Company, type Failure } from "../src/studio/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import { SignIn } from "../src/studio/server/sign-in.ts";
import { countTry, networkOf } from "../src/studio/server/tries.ts";

const OWNER = "owner@example.com";
const WRITER = "writer@example.com";
const STUDIO = "https://studio.test";
const PROOF = "p".repeat(43);

let folder = "";
let db: LocalDatabase;
let rebuild: () => Promise<void>;

beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), "roux-"));
    db = openLocal(join(folder, "studio.sqlite"), OWNER, () => ({
        lessons: sampleLessons,
        settings: sampleSettings,
        pictures: samplePictures,
    }));
    rebuild = async () => undefined;
    await ask("people/add", { email: WRITER, role: "editor", name: "Minh", proof: PROOF });
});

afterEach(() => {
    db.sqlite.close();
    rmSync(folder, { recursive: true, force: true });
});

const ask = (path: string, body: unknown, email: string | undefined = OWNER): Promise<Response> =>
    answer(
        new Request(`${STUDIO}/api/${path}`, {
            method: "POST",
            headers: { "content-type": "application/json", origin: STUDIO },
            body: typeof body === "string" ? body : JSON.stringify(body),
        }),
        { db, site: "/", rebuild: () => rebuild(), ...(email && { email }) },
    );

/** Returns the status of an answer with the failure it names. */
const outcome = async (response: Promise<Response>): Promise<[number, Failure | undefined]> => {
    const answered = await response;

    return [answered.status, ((await answered.json()) as { failure?: Failure } | null)?.failure];
};

const tries = () => db.sqlite.query("SELECT who, count, since FROM tries ORDER BY who").all();

describe("a request that makes no sense", () => {
    const ROUTES = [
        "name",
        "password",
        "preferences",
        "presence",
        "save",
        "setting",
        "create",
        "embed",
        "reports",
        "tasks",
        "tasks/add",
    ];

    const MANAGING = [
        "menu",
        "remove",
        "publish",
        "settings",
        "reports/remove",
        "tasks/remove",
        "people",
        "people/add",
        "people/remove",
    ];

    test.each([...ROUTES, ...MANAGING, "report", "sign-in"])("is refused by %s", async (path) => {
        const email = path === "sign-in" ? "" : OWNER;

        for (const body of ["{", "null", "[]", '"text"', "5"]) {
            expect(await outcome(ask(path, body, email))).toEqual([400, "invalid"]);
        }

        // Every choice may be missing, and all other requests need something.
        if (path !== "preferences") {
            expect(await outcome(ask(path, {}, email))).toEqual([400, "invalid"]);
        }
    });

    test.each<[string, object]>([
        ["save", { lesson: null, isForced: false }],
        ["save", { lesson: {}, isForced: false }],
        ["save", { lesson: { path: "fb", version: 1, blocks: [] }, isForced: false }],
        ["save", { lesson: { path: "fb", version: "1", blocks: [null] }, isForced: false }],
        ["setting", { setting: { path: "site", version: "1" }, isForced: false }],
        ["create", { title: { vi: "Bài" }, parent: "" }],
        ["menu", { paths: [null] }],
        ["publish", { versions: { fb: 1 } }],
        ["publish", { path: "fb", version: "1" }],
        ["presence", { path: "fb", place: "", activity: "idle" }],
        ["presence", { client: "tab-owner", path: "fb", activity: "idle" }],
        ["reports", { id: "1", isDone: true }],
    ])("is refused by %s with %j", async (path, body) => {
        expect(await outcome(ask(path, body))).toEqual([400, "invalid"]);
    });

    test("is told apart from one that somebody may not make, and from one that comes too often", async () => {
        const version = "1";

        expect(await outcome(ask("publish", { versions: { fb: version } }, WRITER))).toEqual([403, "forbidden"]);
        expect(await outcome(ask("publish", { versions: { none: version } }))).toEqual([409, "outdated"]);

        for (let i = 0; i < 10; i += 1) {
            expect(await outcome(ask("sign-in", { email: WRITER, proof: "x" }, ""))).toEqual([409, "wrongSignIn"]);
        }

        expect(await outcome(ask("sign-in", { email: WRITER, proof: "x" }, ""))).toEqual([429, "tooManyTries"]);
    });
});

describe("a request that anybody can send", () => {
    /** Sends a body in pieces, which has no length in its headers, and counts how many were read. */
    async function sendPieces(path: string): Promise<{ status: number; read: number }> {
        let read = 0;

        const body = new ReadableStream({
            pull(controller) {
                read += 1;
                controller.enqueue(new TextEncoder().encode(" ".repeat(1000)));

                if (read === 1000) {
                    controller.close();
                }
            },
        });

        const headers = { "content-type": "application/json", origin: STUDIO };
        const request = new Request(`${STUDIO}/api/${path}`, { method: "POST", headers, body });
        const { status } = await answer(request, { db, site: "/", rebuild });

        return { status, read };
    }

    test.each(["report", "sign-in"])("is not read to its end when it is too long for %s", async (path) => {
        const { status, read } = await sendPieces(path);

        expect(status).toBe(400);
        expect(read).toBeLessThan(40);
    });

    test("keeps letters whole that arrive in two pieces", async () => {
        const bytes = new TextEncoder().encode(
            JSON.stringify({ path: sampleLessons[1]!.path, anchor: "", locale: "vi", text: "ế" }),
        );

        const cut = bytes.findIndex((byte) => byte > 127) + 1;

        const body = new ReadableStream({
            start(controller) {
                controller.enqueue(bytes.slice(0, cut));
                controller.enqueue(bytes.slice(cut));
                controller.close();
            },
        });

        const headers = { "content-type": "application/json", origin: STUDIO };

        await answer(new Request(`${STUDIO}/api/report`, { method: "POST", headers, body }), {
            db,
            site: "/",
            rebuild,
        });
        expect(db.sqlite.query("SELECT text FROM reports").get()).toEqual({ text: "ế" });
    });
});

describe("tries", () => {
    const stopped = (who: Record<string, number>, now: number): Promise<boolean> =>
        countTry(db, who, now).then(
            () => false,
            (error: StudioError) => error.failure === "tooManyTries",
        );

    test("that are stopped write nothing, not even for the other limits", async () => {
        await stopped({ network: 1 }, 1000);
        const before = tries();

        expect(await stopped({ network: 1, pair: 5 }, 2000)).toBe(true);
        expect(tries()).toEqual(before);
        expect(await stopped({ network: 1, pair: 5 }, 1000 + 16 * 60_000)).toBe(false);
        expect(tries()).toHaveLength(2);
    });

    test("are taken away without reading all of them", () => {
        const plan = db.sqlite.query("EXPLAIN QUERY PLAN DELETE FROM tries WHERE since < 5").all();

        expect(JSON.stringify(plan)).toContain("tries_by_since");
    });

    test("from one network do not lock a person out of another one", async () => {
        const now = Date.now();
        const enter = (proof: string, network: string) => new SignIn(db, now).enter(WRITER, proof, network);

        for (let i = 0; i < 10; i += 1) {
            await enter("wrong", "192.0.2.1").catch(() => undefined);
        }

        expect(await enter(PROOF, "192.0.2.1").catch((error: StudioError) => error.failure)).toBe("tooManyTries");
        expect(await enter(PROOF, "192.0.2.2")).toBeString();
    });

    test("for one address stop at last, however many networks they come from", async () => {
        const now = Date.now();

        const enter = (i: number) =>
            new SignIn(db, now).enter(WRITER, "wrong", `198.51.100.${i}`).catch((error: StudioError) => error.failure);

        expect(await enter(1)).toBe("wrongSignIn");
        db.sqlite.run("UPDATE tries SET count = 299");
        expect(await enter(2)).toBe("wrongSignIn");
        expect(await enter(3)).toBe("tooManyTries");
    });

    test.each([
        ["203.0.113.7", "203.0.113.7"],
        ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2"],
        ["2001:DB8:1:2::9", "2001:db8:1:2"],
        ["2001:0db8:0001:0002:ffff::", "2001:db8:1:2"],
        ["2001:db8::1", "2001:db8:0:0"],
        ["::1", "0:0:0:0"],
        ["", ""],
    ])("from %p count for %p", (address, network) => {
        expect(networkOf(address)).toBe(network);
    });
});

test("no more than a hundred reports are counted, since everybody asks again and again", async () => {
    db.sqlite.run(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300)
     INSERT INTO reports (path, anchor, locale, text, created) SELECT 'fb', '', 'vi', 'a', i FROM n`,
    );

    const beat = { client: "tab-owner", path: "fb", place: "", activity: "viewing" };

    expect(((await (await ask("presence", beat)).json()) as Company).reports).toBe(100);
});

describe("building the site again", () => {
    test("is there after a lesson was deleted and the build failed", async () => {
        const { path } = (await (await ask("create", { title: { vi: "Thừa", en: "" }, parent: "" })).json()) as {
            path: string;
        };

        db.sqlite.query("UPDATE lessons SET published = draft WHERE path = ?").run(path);

        const { draft: version } = db.sqlite.query("SELECT draft FROM lessons WHERE path = ?").get(path) as {
            draft: number;
        };

        rebuild = () => Promise.reject(new StudioError("build", "Cloudflare 500"));

        const body = { path, version: String(version) };

        expect(await outcome(ask("remove", body))).toEqual([409, "build"]);
        // The lesson is gone, so asking for the same again cannot work.
        expect(await outcome(ask("remove", body))).toEqual([409, "outdated"]);
        expect(await outcome(ask("build", {}))).toEqual([409, "build"]);

        let builds = 0;

        rebuild = async () => void (builds += 1);
        expect(await outcome(ask("build", {}))).toEqual([200, undefined]);
        expect(builds).toBe(1);
    });

    test("is only for those who may publish", async () => {
        let builds = 0;

        rebuild = async () => void (builds += 1);
        expect(await outcome(ask("build", {}, WRITER))).toEqual([403, "forbidden"]);
        expect(builds).toBe(0);
    });
});
