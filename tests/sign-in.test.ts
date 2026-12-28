// Lets in who knows the password and nobody else, and keeps them in until they leave or somebody ends it.
import { Database } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { accountsIn, changesOf, newerThan, sqlFor, type Known } from "../scripts/content/accounts.ts";
import { openLocal, type LocalDatabase } from "../scripts/content/local-database.ts";
import { sampleLessons, samplePictures, sampleSettings } from "../scripts/content/sample.ts";
import type { Me, Member } from "../src/studio/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import type { Database as Racing } from "../src/studio/server/drafts.ts";
import { SignIn, cookieOf } from "../src/studio/server/sign-in.ts";
import worker from "../src/studio/server/worker.ts";
import { isWeak, MIN_PASSWORD, newPassword, proofOf } from "../src/studio/shared/password.ts";

const OWNER = "owner@example.com";
const WRITER = "writer@example.com";
const DAY = 86_400_000;
/** What the browser sends for a password, which only has to look like one here. */
const proof = (letter: string): string => letter.repeat(43);

let folder = "";
let db: LocalDatabase;

const openAt = (name: string): LocalDatabase =>
    openLocal(join(folder, name), OWNER, () => ({
        lessons: sampleLessons,
        settings: sampleSettings,
        pictures: samplePictures,
    }));

beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), "roux-"));
    db = openAt("web.sqlite");
    await asOwner("people/add", { email: WRITER, role: "editor", name: "Minh", proof: proof("a") });
});

afterEach(() => {
    db.sqlite.close();
    rmSync(folder, { recursive: true, force: true });
});

const init = (body: unknown, headers: Record<string, string> = {}): RequestInit =>
    body === undefined
        ? { headers }
        : {
              method: "POST",
              headers: { "content-type": "application/json", ...headers },
              body: JSON.stringify(body),
          };

const host = () => ({ db, site: "/", rebuild: async () => undefined });

/** Asks as the administrator, without a sign-in as on the own computer. */
async function asOwner<T>(path: string, body?: unknown): Promise<T> {
    const response = await answer(new Request(`https://studio.test/api/${path}`, init(body)), {
        ...host(),
        email: OWNER,
    });

    return (await response.json()) as T;
}

/** Asks as a browser that has this cookie. */
const ask = (path: string, body?: unknown, cookie = ""): Promise<Response> =>
    answer(new Request(`https://studio.test/${path}`, init(body, cookie ? { cookie } : {})), host());

const enter = (email: string, letter: string, isKept?: unknown): Promise<Response> =>
    ask("api/sign-in", { email, proof: proof(letter), isKept });

const cookieIn = (response: Response): string => (response.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
const isIn = async (cookie: string): Promise<boolean> => (await ask("api/me", undefined, cookie)).status === 200;

describe("signing in", () => {
    test("works with the right password, and the cookie is safe from scripts and other websites", async () => {
        const response = await enter(" Writer@Example.com ", "a");
        const cookie = response.headers.get("set-cookie") ?? "";

        expect(response.status).toBe(200);
        expect(cookie).toContain("HttpOnly");
        expect(cookie).toContain("SameSite=Strict");
        expect(cookie).toContain("Secure");
        expect((await (await ask("api/me", undefined, cookieIn(response))).json()) as Me).toMatchObject({
            email: WRITER,
            name: "Minh",
            canSignOut: true,
            studio: "https://studio.test/studio/",
        });
    });

    test("keeps the cookie to this one host, except on the own computer without https", async () => {
        expect(cookieOf("key", new Request("https://studio.test/"))).toMatch(/^__Host-studio-session=key; Path=\/;/);
        expect(cookieOf("key", new Request("http://localhost:3100/"))).toMatch(/^studio-session=key; (?!.*Secure)/);

        // Another page under the same domain could have set a cookie without the prefix.
        const cookie = cookieIn(await enter(WRITER, "a"));

        expect(await isIn(cookie)).toBe(true);
        expect(await isIn(cookie.replace("__Host-", ""))).toBe(false);
    });

    test("tells the same for a wrong password, an unknown address and an account without a password", async () => {
        const answers = await Promise.all(
            [enter(WRITER, "b"), enter("nobody@example.com", "a"), enter(OWNER, "a")].map(async (response) => {
                const { status, headers } = await response;

                return { status, cookie: headers.get("set-cookie"), body: (await (await response).json()) as object };
            }),
        );

        expect(answers[0]).toEqual({ status: 409, cookie: null, body: { failure: "wrongSignIn", detail: "" } });
        expect(new Set(answers.map((each) => JSON.stringify(each))).size).toBe(1);
    });

    test.each(["", "' OR 1=1 --"])("refuses %p as a proof", async (wrong) => {
        expect(await (await ask("api/sign-in", { email: OWNER, proof: wrong })).json()).toMatchObject({
            failure: "wrongSignIn",
        });
    });

    test.each([undefined, null, 5, {}])("does not even look at %p as a proof", async (wrong) => {
        expect(await (await ask("api/sign-in", { email: OWNER, proof: wrong })).json()).toMatchObject({
            failure: "invalid",
        });
    });

    test("stops after too many tries, also for the right password, until some time has passed", async () => {
        const now = Date.now();
        const tryAt = (time: number, letter: string) => new SignIn(db, time).enter(WRITER, proof(letter), "1.2.3.4");

        for (let count = 0; count < 10; count += 1) {
            await expect(tryAt(now, "b")).rejects.toMatchObject({ failure: "wrongSignIn" });
        }

        await expect(tryAt(now, "a")).rejects.toMatchObject({ failure: "tooManyTries" });

        for (let count = 0; count < 20; count += 1) {
            await expect(new SignIn(db, now).enter(`${count}@example.com`, "", "1.2.3.4")).rejects.toMatchObject({
                failure: "wrongSignIn",
            });
        }

        // The network has had its share by now, whatever the address.
        await expect(new SignIn(db, now).enter(OWNER, proof("a"), "1.2.3.4")).rejects.toMatchObject({
            failure: "tooManyTries",
        });
        expect(await tryAt(now + 16 * 60_000, "a")).toBeString();
    });

    test("cannot be started by another website", async () => {
        const request = new Request(
            "https://studio.test/api/sign-in",
            init({ email: WRITER, proof: proof("a") }, { origin: "https://evil.example" }),
        );

        expect((await answer(request, host())).status).toBe(403);
    });

    test("keeps no password, no proof and no key that could be used again", async () => {
        const cookie = cookieIn(await enter(WRITER, "a"));
        const kept = ["people", "sessions", "tries"].map((table) => db.sqlite.query(`SELECT * FROM ${table}`).all());

        expect(JSON.stringify(kept)).not.toContain(proof("a"));
        expect(JSON.stringify(kept)).not.toContain(cookie.split("=")[1]);
    });
});

describe("staying signed in", () => {
    const emailAt = (cookie: string, time: number) =>
        new SignIn(db, time).emailOf(new Request("https://studio.test/", { headers: { cookie } }));

    test("nobody gets data without a sign-in, whatever the cookie says", async () => {
        for (const cookie of ["", "__Host-studio-session=", "__Host-studio-session=made-up", "studio-session=x"]) {
            for (const path of ["api/me", "api/menu", "api/people", `media/${samplePictures[0]!.file}`]) {
                const response = await ask(path, undefined, cookie);

                expect(response.status).toBe(401);
                expect(await response.json()).toEqual({ failure: "expired", detail: "" });
            }
        }
    });

    test("lasts 90 days without use in a remembered browser, and longer while it is used", async () => {
        const response = await enter(WRITER, "a", true);
        const cookie = cookieIn(response);
        const start = Date.now();

        expect(response.headers.get("set-cookie")).toMatch(/Max-Age=[1-9]/);
        expect(await emailAt(cookie, start + 80 * DAY)).toBe(WRITER);
        expect(await emailAt(cookie, start + 160 * DAY)).toBe(WRITER);
        expect(await emailAt(cookie, start + 260 * DAY)).toBeUndefined();
    });

    test.each([undefined, false, "true"])(
        "lasts one visit and a day at most when remembering is %p",
        async (isKept) => {
            const response = await enter(WRITER, "a", isKept);
            const cookie = cookieIn(response);
            const start = Date.now();

            expect(response.headers.get("set-cookie")).not.toContain("Max-Age");
            expect(await emailAt(cookie, start + 0.9 * DAY)).toBe(WRITER);
            expect(await emailAt(cookie, start + 1.1 * DAY)).toBeUndefined();
        },
    );

    test.each([true, false])("is remembered as before after another password (%p)", async (isKept) => {
        const cookie = cookieIn(await enter(WRITER, "a", isKept));
        const changed = await ask("api/password", { old: proof("a"), next: proof("b") }, cookie);

        expect((changed.headers.get("set-cookie") ?? "").includes("Max-Age")).toBe(isKept);
        expect(await emailAt(cookieIn(changed), Date.now() + 30 * DAY)).toBe(isKept ? WRITER : undefined);
    });

    test("ends with signing out, and only in that browser", async () => {
        const [one, two] = [cookieIn(await enter(WRITER, "a")), cookieIn(await enter(WRITER, "a"))];
        const response = await ask("api/sign-out", {}, one);

        expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
        expect(await isIn(one)).toBe(false);
        expect(await isIn(two)).toBe(true);
    });

    test("ends for everybody who is switched off or deleted", async () => {
        const cookie = cookieIn(await enter(WRITER, "a"));

        await asOwner("people", { email: WRITER, isOff: true });
        expect(await isIn(cookie)).toBe(false);
        expect(await (await enter(WRITER, "a")).json()).toMatchObject({ failure: "unlisted" });

        await asOwner("people", { email: WRITER, isOff: false });
        expect(await isIn(cookie)).toBe(false);

        const next = cookieIn(await enter(WRITER, "a"));

        await asOwner("people/remove", { email: WRITER });
        expect(await isIn(next)).toBe(false);
        expect(await (await enter(WRITER, "a")).json()).toMatchObject({ failure: "wrongSignIn" });
    });

    test("tells a browser that the account was suspended or deleted, and keeps no address for that", async () => {
        const failureAt = async (cookie: string) => {
            const response = await ask("api/me", undefined, cookie);

            return [response.status, ((await response.json()) as { failure: string }).failure];
        };

        const cookies = [cookieIn(await enter(WRITER, "a")), cookieIn(await enter(WRITER, "a"))] as const;

        await asOwner("people", { email: WRITER, isOff: true });
        expect(await failureAt(cookies[0])).toEqual([403, "unlisted"]);

        await asOwner("people/remove", { email: WRITER });
        expect(await failureAt(cookies[1])).toEqual([403, "unlisted"]);
        expect(JSON.stringify(db.sqlite.query("SELECT * FROM sessions").all())).not.toContain(WRITER);
    });

    test("only runs out for somebody whose address changed, who is still welcome", async () => {
        const cookie = cookieIn(await enter(WRITER, "a"));

        await asOwner("people", { email: WRITER, address: "minh@example.com", proof: proof("d") });
        expect((await ask("api/me", undefined, cookie)).status).toBe(401);
        expect(db.sqlite.query("SELECT * FROM sessions").all()).toEqual([]);
    });
});

describe("passwords", () => {
    test("can be changed by who knows the old one, which ends every other sign-in", async () => {
        const [one, two] = [cookieIn(await enter(WRITER, "a")), cookieIn(await enter(WRITER, "a"))];

        await Bun.sleep(2);

        const wrong = await ask("api/password", { old: proof("x"), next: proof("b") }, one);

        expect(await wrong.json()).toMatchObject({ failure: "wrongPassword" });

        const right = await ask("api/password", { old: proof("a"), next: proof("b") }, one);

        expect(right.status).toBe(200);
        expect(await isIn(cookieIn(right))).toBe(true);
        expect(await isIn(two)).toBe(false);
        expect((await enter(WRITER, "a")).status).toBe(409);
        expect((await enter(WRITER, "b")).status).toBe(200);
    });

    test("that an administrator resets in the same moment stay as the administrator set them", async () => {
        const racing: Racing = {
            batch: db.batch,
            prepare(sql) {
                if (sql.startsWith("UPDATE people SET password")) {
                    db.sqlite.run("UPDATE people SET password = 'reset' WHERE email = ?", [WRITER]);
                }

                return db.prepare(sql);
            },
        };

        const change = new SignIn(racing).change(WRITER, proof("a"), proof("b"), "");

        await expect(change).rejects.toMatchObject({ failure: "wrongPassword" });
        expect(db.sqlite.query("SELECT password FROM people WHERE email = ?").get(WRITER)).toEqual({
            password: "reset",
        });
    });

    test("can be reset by an administrator only", async () => {
        const cookie = cookieIn(await enter(WRITER, "a"));
        const own = await ask("api/people", { email: OWNER, proof: proof("b") }, cookie);

        expect(await own.json()).toMatchObject({ failure: "forbidden" });
        await Bun.sleep(2);
        await asOwner("people", { email: WRITER, proof: proof("c") });
        expect(await isIn(cookie)).toBe(false);
        expect((await enter(WRITER, "c")).status).toBe(200);
    });

    test("go with a new address and with a new person", async () => {
        expect(await asOwner("people", { email: WRITER, address: "minh@example.com" })).toMatchObject({
            failure: "invalid",
        });
        expect(await asOwner("people/add", { email: "ha@example.com", role: "editor" })).toMatchObject({
            failure: "invalid",
        });
        expect(await asOwner<Member[]>("people")).toHaveLength(2);

        await asOwner("people", { email: WRITER, address: "minh@example.com", proof: proof("d") });
        expect((await enter("minh@example.com", "d")).status).toBe(200);
        expect((await enter(WRITER, "a")).status).toBe(409);
    });

    test("are made at random, long enough and easy to read", () => {
        const all = Array.from({ length: 200 }, newPassword);

        expect(new Set(all).size).toBe(200);
        expect(all.every((each) => /^[a-km-z2-9]{4}(-[a-km-z2-9]{4}){3}$/.test(each))).toBe(true);
        expect(all[0]!.length).toBeGreaterThan(MIN_PASSWORD);
    });

    test("always give the same proof for the same address, or everybody would be locked out", async () => {
        const [one, same, other] = await Promise.all([
            proofOf("Minh@Example.com ", "cánh"),
            // The same letters, typed on a computer that takes accents apart.
            proofOf("minh@example.com", "cánh".normalize("NFD")),
            proofOf("ha@example.com", "cánh"),
        ]);

        expect(one).toBe(same);
        expect(one).not.toBe(other);
        expect(one).toMatch(/^[\w-]{43}$/);
        expect(one.slice(0, 8)).toBe("6uQwMJy_");
    });
});

test.each([
    ["1234567890", true],
    ["Password123!", true],
    ["Mật khẩu 2026", true],
    ["minh-2026-2026", true],
    ["aaaaaaaaaaaa", true],
    ["abcd1234", true],
    ["abcdefgh", true],
    ["qwertyui", true],
    ["rubik-7x", false],
    ["con mèo xoay rubik", false],
    [newPassword(), false],
])("%s is easy to guess: %p", (password, isEasy) => {
    expect(isWeak("minh@example.com", password)).toBe(isEasy);
});

describe("copying accounts to the web", () => {
    /** Runs what the command would send, on a second database that stands for the one on the web. */
    const push = (from: Database, to: Database): string[] => {
        const there = new Map(
            to
                .query<Known & { email: string }, []>(
                    'SELECT email, role, password_set AS "set", is_off AS isOff FROM people',
                )
                .all()
                .map((known) => [known.email, known]),
        );

        const news = newerThan(accountsIn(from), there);

        if (news.length) {
            to.run(sqlFor(news));
        }

        return news.map(({ email }) => email);
    };

    test("adds who has a password, once, and leaves out the account of the own computer", async () => {
        const own = openAt("own.sqlite");

        db.sqlite.run("DELETE FROM people WHERE email = ?", [WRITER]);
        expect(push(own.sqlite, db.sqlite)).toEqual([]);
        own.sqlite.close();
    });

    test("lets the new person sign in, also with a quote in the name", async () => {
        const own = openAt("own.sqlite");
        const request = init({ email: "ha@example.com", role: "publisher", name: "Hà O'Hara", proof: proof("h") });

        await answer(new Request("https://studio.test/api/people/add", request), { ...host(), db: own, email: OWNER });

        expect(push(own.sqlite, db.sqlite)).toEqual(["ha@example.com"]);
        expect(push(own.sqlite, db.sqlite)).toEqual([]);

        const cookie = cookieIn(await enter("ha@example.com", "h"));

        expect(await (await ask("api/me", undefined, cookie)).json()).toMatchObject({
            name: "Hà O'Hara",
            role: "publisher",
        });
        own.sqlite.close();
    });

    test("tells what else changes there, before anybody agrees", () => {
        const account = { email: "ha@example.com", role: "publisher", name: "", password: "", set: 2 } as const;

        expect(changesOf(account, undefined)).toBe("new account as administrator");
        expect(changesOf(account, { role: "publisher", set: 1, isOff: false })).toBe("new password");
        expect(changesOf(account, { role: "editor", set: 1, isOff: true })).toBe(
            "new password, editor becomes administrator, the suspension ends",
        );
    });

    test("never replaces a password that was set later on the web", async () => {
        const own = openAt("own.sqlite");
        const add = { email: WRITER, role: "editor", name: "", proof: proof("o") };

        await answer(new Request("https://studio.test/api/people/add", init(add)), {
            ...host(),
            db: own,
            email: OWNER,
        });
        await Bun.sleep(2);
        await asOwner("people", { email: WRITER, proof: proof("w") });

        expect(push(own.sqlite, db.sqlite)).toEqual([]);
        db.sqlite.run(sqlFor(accountsIn(own.sqlite)));
        expect((await enter(WRITER, "w")).status).toBe(200);
        expect((await enter(WRITER, "o")).status).toBe(409);
        own.sqlite.close();
    });
});

test("on the web the page is open, and its data is not", async () => {
    const env = {
        DB: db,
        ASSETS: { fetch: async () => new Response("page") },
        SITE: "https://site.test/",
        POLICY: "default-src 'self'",
    } as unknown as Parameters<typeof worker.fetch>[1];

    const at = (path: string) => worker.fetch(new Request(`https://studio.test${path}`), env);

    expect(await (await at("/studio/")).text()).toBe("page");
    expect((await at("/studio/")).headers.get("X-Frame-Options")).toBe("DENY");
    expect((await at("/api/menu")).status).toBe(401);
    expect((await at("/")).status).toBe(302);
});
