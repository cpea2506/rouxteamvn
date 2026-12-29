// Counts opened pages from the site to Studio, with a database that stands in for Analytics Engine.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Database as Sqlite } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal, type LocalDatabase } from "../scripts/content/local-database.ts";
import { sampleLessons, samplePictures, sampleSettings } from "../scripts/content/sample.ts";
import type { Visit } from "../src/lib/visits.ts";
import { OTHER, type Readers } from "../src/studio/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import { Visits, browserOf, deviceOf, sharesOf, type Counter } from "../src/studio/server/visits.ts";

const OWNER = "owner@example.com";
const SITE = "https://site.test";
const STUDIO = "https://studio.test";
const NOW = Date.parse("2026-12-29T12:00:00Z");
const DAY = 86_400_000;
const PATH = sampleLessons.find(({ path }) => path !== "home")!.path;

const PHONE = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/19.0 Safari/605.1.15";

let folder = "";
let db: LocalDatabase;
let points: Sqlite;
let isTooFast = false;

/** Keeps points in a table with the columns of Analytics Engine, whose own words SQLite has to be told. */
function counterAt(time: () => number): Counter {
    return {
        dataset: {
            writeDataPoint: ({ indexes, blobs, doubles }) => {
                const values = [new Date(time()).toISOString(), ...indexes, ...blobs, ...doubles];

                points.query(`INSERT INTO visits VALUES (${values.map(() => "?").join(", ")})`).run(...values);
            },
        },
        sql: {
            query: async ({ query, params }) => {
                const known = query
                    .replace('events.analyticsEngine."visits"', "visits")
                    .replace("formatDateTime(timestamp, '%Y-%m-%d')", "substr(timestamp, 1, 10)");

                return { data: points.query(known).all({ $since: params.since! }) as Record<string, unknown>[] };
            },
        },
        pace: { limit: async () => ({ success: !isTooFast }) },
    };
}

const visitsAt = (time: number): Visits =>
    new Visits(
        db,
        counterAt(() => time),
        time,
    );

const visit = (own: Partial<Visit> = {}): Visit => ({
    path: PATH,
    isMissing: false,
    locale: "vi",
    source: null,
    hasTouch: false,
    isOffline: false,
    ...own,
});

const from = (network: string, agent = PHONE, country = "VN") => ({ network, agent, country });

beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "roux-"));
    isTooFast = false;
    points = new Sqlite(":memory:");
    points.run(
        `CREATE TABLE visits (timestamp, index1, blob1, blob2, blob3, blob4, blob5, blob6, blob7, double1, double2)`,
    );

    db = openLocal(join(folder, "studio.sqlite"), OWNER, () => ({
        lessons: sampleLessons,
        settings: sampleSettings,
        pictures: samplePictures,
    }));
});

afterEach(() => {
    db.sqlite.close();
    points.close();
    rmSync(folder, { recursive: true, force: true });
});

describe("counting", () => {
    test("tells readers, page opens and what they used", async () => {
        const visits = visitsAt(NOW);

        await visits.add([visit({ path: "", source: "www.google.com" })], from("192.0.2.1"));
        await visits.add([visit()], from("192.0.2.1"));
        await visits.add([visit({ locale: "en", source: "", hasTouch: true })], from("192.0.2.2", MAC, "US"));

        const readers = await visits.over(7);

        expect(readers).toMatchObject({ isSample: false, online: 2, readers: 2, opens: 3, offline: 0 });
        expect(readers.days.length).toBe(7);
        expect(readers.days.at(-1)).toEqual({ day: "2026-12-29", readers: 2, opens: 3 });
        expect(readers.pages.map(({ path, readers: count }) => [path, count])).toEqual([
            [PATH, 2],
            ["home", 1],
        ]);
        expect(readers.countries).toEqual([
            { name: "VN", count: 2 },
            { name: "US", count: 1 },
        ]);
        expect(readers.devices).toEqual([
            { name: "phone", count: 2 },
            { name: "tablet", count: 1 },
        ]);
        expect(readers.languages[0]).toEqual({ name: "vi", count: 2 });
    });

    test("names a source only for who came from outside", async () => {
        const visits = visitsAt(NOW);

        await visits.add([visit({ source: "l.facebook.com" })], from("192.0.2.1"));
        await visits.add([visit(), visit()], from("192.0.2.1"));

        expect((await visits.over(7)).sources).toEqual([{ name: "facebook.com", count: 1 }]);
    });

    test("counts who returns on another day again, under a code that has nothing in common", async () => {
        await visitsAt(NOW - DAY).add([visit()], from("192.0.2.1"));
        await visitsAt(NOW).add([visit()], from("192.0.2.1"));

        const codes = points.query("SELECT DISTINCT index1 FROM visits").all();

        expect(codes.length).toBe(2);
        expect(await visitsAt(NOW).over(7)).toMatchObject({ readers: 2, online: 1 });
        expect(db.sqlite.query("SELECT value FROM notes WHERE name = 'readers'").all().length).toBe(1);
    });

    test("keeps neither the address nor the browser as it is", async () => {
        await visitsAt(NOW).add([visit()], from("192.0.2.1"));

        const kept = JSON.stringify(points.query("SELECT * FROM visits").all());

        expect(kept).not.toContain("192.0.2.1");
        expect(kept).not.toContain("Mozilla");
    });

    test("leaves out what is older than the days asked for", async () => {
        await visitsAt(NOW - 7 * DAY).add([visit()], from("192.0.2.1"));

        expect((await visitsAt(NOW).over(7)).opens).toBe(0);
        expect((await visitsAt(NOW).over(30)).opens).toBe(1);
    });

    test("tells offline opens and missing addresses apart", async () => {
        const visits = visitsAt(NOW);

        await visits.add([visit({ isOffline: true }), visit()], from("192.0.2.1"));
        await visits.add([visit({ path: "trang-cu", isMissing: true })], from("192.0.2.1"));

        expect(await visits.over(7)).toMatchObject({
            opens: 2,
            offline: 1,
            missing: [{ name: "trang-cu", count: 1 }],
        });
    });

    test("lists no page that is not online, whatever somebody sends", async () => {
        const visits = visitsAt(NOW);

        await visits.add([visit({ path: "made-up" })], from("192.0.2.1"));
        expect((await visits.over(7)).pages).toEqual([]);
    });

    test("leaves out search engines, and stops who sends too often", async () => {
        const visits = visitsAt(NOW);

        await visits.add([visit()], from("192.0.2.1", "Mozilla/5.0 (compatible; Googlebot/2.1)"));
        isTooFast = true;
        await expect(visits.add([visit()], from("192.0.2.2"))).rejects.toMatchObject({ failure: "tooManyTries" });
        expect((await visits.over(7)).opens).toBe(0);
    });

    test("refuses what is no visit", async () => {
        const wrong = [{}, [], [null], [visit({ path: "x".repeat(201) })], [{ ...visit(), locale: "xx" }]];

        for (const each of [...wrong, Array.from({ length: 51 }, () => visit())]) {
            await expect(visitsAt(NOW).add(each, from("192.0.2.1"))).rejects.toMatchObject({ failure: "invalid" });
        }
    });
});

test("knows browsers that claim to be others", () => {
    expect(browserOf(PHONE)).toBe("Chrome");
    expect(browserOf(MAC)).toBe("Safari");
    expect(browserOf(`${PHONE} EdgA/140.0`)).toBe("Edge");
    expect(browserOf(`${PHONE} [FB_IAB/FB4A]`)).toBe("Facebook");
    expect(browserOf("curl/8")).toBe(OTHER);
});

test("tells phones, tablets and computers apart", () => {
    expect(deviceOf(PHONE, true)).toBe("phone");
    expect(deviceOf(PHONE.replace(" Mobile", ""), true)).toBe("tablet");
    expect([deviceOf(MAC, true), deviceOf(MAC, false)]).toEqual(["tablet", "computer"]);
});

test("puts small and unknown parts together at the end", () => {
    const rows = [{ name: OTHER, count: 50 }, ..."abcdefghij".split("").map((name, i) => ({ name, count: 20 - i }))];
    const shares = sharesOf(rows);

    expect(shares.length).toBe(9);
    expect(shares.at(-1)).toEqual({ name: OTHER, count: 50 + 12 + 11 });
});

describe("a visit sent by the site", () => {
    const send = (origin: string, body: string = JSON.stringify([visit()])) =>
        answer(
            new Request(`${STUDIO}/api/visits`, {
                method: "POST",
                headers: { origin, "cf-connecting-ip": "192.0.2.1", "user-agent": PHONE },
                body,
            }),
            { db, site: `${SITE}/`, rebuild: async () => undefined, visits: visitsAt(NOW) },
        );

    const opens = async (): Promise<Readers["opens"]> => (await visitsAt(NOW).over(7)).opens;

    test("counts without a sign-in, and only from the site", async () => {
        const response = await send(SITE);

        expect([response.status, response.headers.get("access-control-allow-origin")]).toEqual([204, SITE]);
        expect((await send("https://other.test")).status).toBe(403);
        expect(await opens()).toBe(1);
    });

    test("is refused when it is broken or too long", async () => {
        expect((await send(SITE, "{")).status).toBe(400);
        expect((await send(SITE, " ".repeat(50_000))).status).toBe(400);
        expect(await opens()).toBe(0);
    });
});

describe("the site", () => {
    const store = new Map<string, string>();
    let isOnline = true;
    let isReached = true;
    let sent: Visit[][] = [];
    let asked: ReturnType<typeof spyOn<typeof globalThis, "fetch">>;
    let site: typeof import("../src/lib/visits.ts");
    let meta: object | null;
    const own = ["document", "location", "localStorage", "navigator"] as const;
    const before = own.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));

    beforeAll(async () => {
        const stand = {
            document: {
                querySelector: () => meta,
                referrer: "https://www.google.com/",
                documentElement: { dataset: {} },
            },
            location: new URL(SITE),
            localStorage: {
                getItem: (key: string) => store.get(key) ?? null,
                setItem: (key: string, value: string) => void store.set(key, value),
            },
            navigator: {
                maxTouchPoints: 0,
                get onLine() {
                    return isOnline;
                },
            },
        };

        for (const name of own) {
            Object.defineProperty(globalThis, name, { value: stand[name], configurable: true });
        }

        site = await import("../src/lib/visits.ts");
    });

    afterAll(() => {
        own.forEach((name, i) => {
            const known = before[i];

            if (known) {
                Object.defineProperty(globalThis, name, known);
            } else {
                Reflect.deleteProperty(globalThis, name);
            }
        });
    });

    beforeEach(() => {
        store.clear();
        sent = [];
        isOnline = true;
        isReached = true;
        meta = { content: `${STUDIO}/api/visits`, dataset: { site: SITE } };

        const respond = async (_: unknown, init?: RequestInit) => {
            if (!isReached) {
                throw new TypeError("Failed to fetch");
            }

            sent.push(JSON.parse(init?.body as string) as Visit[]);

            return new Response(null, { status: 204 });
        };

        asked = spyOn(globalThis, "fetch").mockImplementation(Object.assign(respond, { preconnect: () => undefined }));
    });

    afterEach(() => asked.mockRestore());

    test("sends where a reader came from once", () => {
        site.countVisit(PATH, false, "vi");
        site.countVisit("", false, "en");
        expect(sent.map(([each]) => [each?.path, each?.source])).toEqual([
            [PATH, "www.google.com"],
            ["", null],
        ]);
    });

    test("sends nothing from a preview or a copy of the site", () => {
        meta = { content: `${STUDIO}/api/visits`, dataset: { site: "https://real.test" } };
        site.countVisit(PATH, false, "vi");
        meta = null;
        site.countVisit(PATH, false, "vi");
        expect(sent).toEqual([]);
    });

    test("keeps what is read without internet until it could be sent", async () => {
        isOnline = false;
        site.countVisit(PATH, false, "vi");
        site.countVisit("", false, "vi");
        expect(sent).toEqual([]);

        isOnline = true;
        isReached = false;
        site.startVisits()();
        await Bun.sleep(0);
        isReached = true;
        site.startVisits()();
        await Bun.sleep(0);
        site.startVisits()();
        expect(sent.map((visits) => visits.map(({ isOffline }) => isOffline))).toEqual([[true, true]]);
    });
});
