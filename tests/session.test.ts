// Saves the way Studio does, against a server that answers what each test needs.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import type { Me } from "../src/studio/shared/lessons.ts";
import type { Session } from "../src/studio/session.svelte.ts";
import { startBrowser, stopBrowser } from "./browser.ts";

const linkTo = (name: string) => [{ label: { vi: name, en: "" }, href: "/" }];

/** Two texts at different places of the page. */
const linksOf = (first: string, last = "") => ({ menu: linkTo(first), links: linkTo(last) });

const SETTING = { path: "site", version: "1", content: linksOf("Old") };

let make: () => Session;

const realFetch = globalThis.fetch;

interface Sent {
    isForced: boolean;
    setting: typeof SETTING;
}

const ME = {
    email: "me@example.com",
    name: "",
    role: "publisher",
    site: "/",
    studio: "/",
    canSignOut: true,
    preferences: {},
    isNew: false,
} as Me;

let sent: Sent[] = [];
let answer: () => Response | Promise<Response>;

function answerSetting(address: string, init?: RequestInit): Response | Promise<Response> {
    if (init?.method === "POST") {
        sent.push(JSON.parse(init.body as string) as Sent);

        return answer();
    }

    return Response.json(address.startsWith("/api/setting?") ? SETTING : []);
}

/** Answers a request, which a test can do in its own way. */
let reply = answerSetting;

const saved = (): Response => Response.json({ version: "2" });
const refused = (failure: string): Response => Response.json({ failure }, { status: 409 });

beforeAll(async () => {
    await startBrowser();
    Object.assign(globalThis, {
        fetch: (address: string, init?: RequestInit) => Promise.resolve(reply(address, init)),
    });

    const module = await import("../src/studio/session.svelte.ts");

    make = () => new module.Session({ me: ME, settings: [], lessons: [] });
});

afterAll(() => {
    stopBrowser();
    globalThis.fetch = realFetch;
});

beforeEach(() => {
    sent = [];
    answer = saved;
});

async function opened(): Promise<Session> {
    const session = make();

    await session.run(() => session.load("site"));

    return session;
}

const rename = ({ form }: Session, name: string): void =>
    form.change({ ...form.content, menu: linkTo(name) }, "menu.0.label.vi");

test("keeps the change when the server fails, and says so", async () => {
    const session = await opened();

    rename(session, "New");
    answer = () => refused("server");
    await session.save();
    expect([session.isDirty, session.alert?.key, session.isBusy]).toEqual([true, "failedServer", false]);
});

test("asks before it writes over the change of somebody else", async () => {
    const session = await opened();

    rename(session, "New");
    answer = () => refused("changed");
    await session.save();
    expect([session.isStale, session.isDirty]).toEqual([true, true]);

    answer = saved;
    await session.save();
    expect(sent).toHaveLength(1);

    await session.save(true);
    expect([sent.at(-1)?.isForced, session.isStale, session.isDirty]).toEqual([true, false, false]);
});

test("counts what is typed while saving as not saved", async () => {
    const session = await opened();

    rename(session, "New");

    answer = () => {
        rename(session, "Newer");

        return saved();
    };

    await session.save();
    expect(session.isDirty).toBe(true);
});

describe("a save of somebody else", () => {
    const theirs = (name: string, description = "") => ({
        path: "site",
        version: "2",
        content: linksOf(name, description),
    });

    test("comes in beside what is being written here", async () => {
        const session = await opened();

        rename(session, "Mine");
        expect(session.form.receive(theirs("Old", "Theirs") as never)).toBe(true);
        expect(session.form.content).toEqual(linksOf("Mine", "Theirs"));
        expect([session.isDirty, session.form.version]).toEqual([true, "2"]);
    });

    test("is not taken back by undo", async () => {
        const session = await opened();

        rename(session, "Mine");
        session.form.receive(theirs("Old", "Theirs") as never);

        session.form.step(false);
        expect(session.form.content).toEqual(linksOf("Old", "Theirs"));
        expect(session.isDirty).toBe(false);

        session.form.step(true);
        expect(session.form.content).toEqual(linksOf("Mine", "Theirs"));
    });

    test("leaves the page alone where both changed the same text", async () => {
        const session = await opened();

        rename(session, "Mine");
        expect(session.form.receive(theirs("Theirs") as never)).toBe(false);
        expect(session.form.content).toEqual(linksOf("Mine"));
        expect(session.form.version).toBe("1");
    });
});

test("a removed link comes back without a keyboard", async () => {
    const session = await opened();

    expect(session.form.canUndo).toBe(false);
    session.form.change(linksOf(""), "menu");
    expect(session.form.canUndo).toBe(true);
    session.form.step(false);
    expect(session.form.content).toEqual(SETTING.content);
    expect(session.form.canUndo).toBe(false);
    session.form.step(true);
    expect(session.form.content).toEqual(linksOf(""));
});

describe("a draft that saves itself", () => {
    test("stays quiet about something that is not finished, which a press on save tells", async () => {
        const session = make();

        await session.run(() => session.load("site"));
        session.form.change(linksOf(""), "menu.0.label.vi");
        answer = () => refused("invalid");
        await session.autosave();

        expect(session.alert).toBeUndefined();
        expect(session.isDirty).toBe(true);

        await session.save();

        expect(session.alert?.key).toBe("failedInvalid");
    });

    test("tells what is in its way, until it is saved", async () => {
        const session = await opened();

        rename(session, "New");
        answer = () => refused("unnamed");
        await session.autosave();
        expect(session.obstacle?.key).toBe("failedUnnamed");

        answer = saved;
        await session.autosave();
        expect(session.obstacle).toBeUndefined();
        expect(session.isDirty).toBe(false);
    });

    test("goes on behind a message, which stays when it is about something else", async () => {
        const session = await opened();

        session.alert = { key: "failedBackup" };
        rename(session, "New");
        await session.autosave();
        expect(session.isDirty).toBe(false);
        expect(session.alert?.key).toBe("failedBackup");
    });

    test("tries again once the server answers, and takes its message away", async () => {
        const session = await opened();

        rename(session, "New");
        answer = () => refused("offline");
        await session.autosave();
        expect(session.alert?.key).toBe("failedOffline");

        answer = saved;
        reply = (address, init) =>
            address === "/api/presence"
                ? Response.json({ others: [], page: { draft: "1", published: "1" }, reports: 0, tasks: 0 })
                : answerSetting(address, init);

        const leave = session.start();

        await Bun.sleep(20);
        leave();
        reply = answerSetting;
        expect(session.isDirty).toBe(false);
        expect(session.alert).toBeUndefined();
    });

    test("waits while a question is open about the changes of somebody else", async () => {
        const session = make();

        await session.run(() => session.load("site"));
        session.form.change(linksOf("New"), "menu.0.label.vi");
        answer = () => refused("changed");
        await session.save();
        expect(session.isStale).toBe(true);

        sent = [];
        await session.autosave();
        expect(sent).toHaveLength(0);
    });
});

describe("work that is asked for while other work is under way", () => {
    const PATHS = ["a", "b", "c", "d"];

    const linkOf = (path: string) => ({
        path,
        title: { vi: `Bài ${path}`, en: `Lesson ${path}` },
        isFixed: false,
        draft: "1",
        published: "1",
        author: "",
    });

    interface Asked {
        address: string;
        body: { paths?: string[]; path?: string };
    }

    /** What was sent, in its order. */
    let asked: Asked[] = [];
    let kept: string[] = [];
    let respond: (asked: Asked) => Response | undefined;

    /** Answers as the server does, after a moment. */
    async function serve(address: string, init?: RequestInit): Promise<Response> {
        await Bun.sleep(1);

        if (init?.method !== "POST") {
            const path = new URLSearchParams(address.split("?")[1]).get("path") ?? "";

            return Response.json(
                address.startsWith("/api/lesson?")
                    ? { ...linkOf(path), version: "1", banner: { vi: "", en: "" }, blocks: [] }
                    : address === "/api/menu"
                      ? kept.map(linkOf)
                      : [],
            );
        }

        const now: Asked = { address, body: JSON.parse(init.body as string) as Asked["body"] };

        asked.push(now);

        const other = respond(now);

        if (other) {
            return other;
        }

        kept = now.body.paths ?? kept.filter((path) => path !== now.body.path);

        return Response.json(kept.map(linkOf));
    }

    const orderIn = ({ lessons }: Session): string[] => lessons.map(({ path }) => path);

    beforeEach(() => {
        asked = [];
        kept = PATHS;
        respond = () => undefined;
        reply = serve;
    });

    afterEach(() => {
        reply = answerSetting;
    });

    async function openedLesson(path = "b"): Promise<Session> {
        const session = make();

        await session.run(() => session.load(path));

        return session;
    }

    const failing = (failure: string, detail = "") => Response.json({ failure, detail }, { status: 409 });

    test("waits its turn, one after the other", async () => {
        const session = make();
        const done: number[] = [];

        const work = (id: number, ms: number) =>
            session.run(async () => {
                await Bun.sleep(ms);
                done.push(id);

                return id;
            });

        const all = Promise.all([work(1, 5), work(2, 0), work(3, 1)]);

        expect(session.isBusy).toBe(true);
        expect(await all).toEqual([1, 2, 3]);
        expect([done, session.isBusy]).toEqual([[1, 2, 3], false]);
    });

    test("goes on after work that failed, whose message stays", async () => {
        const session = await openedLesson();

        respond = () => failing("forbidden");

        const failed = session.publish("b", "1");
        const next = session.run(async () => "done");

        await failed;
        expect(await next).toBe("done");
        expect(session.alert?.key).toBe("failedForbidden");
    });

    test("moves a lesson as often as it was pressed, and sends only the first and the last order", async () => {
        const session = await openedLesson("d");

        const moves = [1, 2, 3].map(() => {
            const paths = orderIn(session);
            const at = paths.indexOf("d");

            return session.reorder(paths.with(at, paths[at - 1]!).with(at - 1, "d"));
        });

        expect(orderIn(session)).toEqual(["d", "a", "b", "c"]);
        await Promise.all(moves);
        expect([orderIn(session), kept]).toEqual([
            ["d", "a", "b", "c"],
            ["d", "a", "b", "c"],
        ]);
        expect(asked).toHaveLength(1);

        // An order that comes while one is on its way is sent after it.
        const first = session.reorder(["a", "d", "b", "c"]);

        await Bun.sleep(0);
        const second = session.reorder(["a", "b", "d", "c"]);
        const third = session.reorder(PATHS);

        await Promise.all([first, second, third]);
        expect(asked.slice(1).map(({ body }) => body.paths)).toEqual([["a", "d", "b", "c"], PATHS]);
        expect(orderIn(session)).toEqual(PATHS);
    });

    test("puts the lessons back when the server does not keep their order", async () => {
        const session = await openedLesson();

        respond = () => failing("forbidden");
        await session.reorder(PATHS.toReversed());
        expect([orderIn(session), session.alert?.key]).toEqual([PATHS, "failedForbidden"]);
    });

    test("makes a lesson once when the button was pressed twice", async () => {
        const session = await openedLesson();

        respond = () => Response.json({ path: "a" });

        const create = () => session.create({ vi: "A", en: "" }, "", (path) => session.load(path));

        expect(await Promise.all([create(), create()])).toEqual([true, false]);
        expect(asked).toHaveLength(1);
    });

    test("opens another lesson after one was deleted, also when the site could not be built", async () => {
        const session = await openedLesson();

        respond = ({ address }) => {
            if (address === "/api/remove") {
                kept = ["a", "c", "d"];

                return failing("build", "Cloudflare 500");
            }

            return address === "/api/build" ? Response.json(null) : undefined;
        };

        await session.remove((path) => session.load(path));
        expect([session.path, session.alert?.key, session.canRetry]).toEqual(["a", "failedBuild", true]);

        await session.build();
        expect(asked.at(-1)?.address).toBe("/api/build");
        expect([session.alert, session.canRetry]).toEqual([undefined, false]);
    });

    test("tells that a lesson is gone, whatever is tried in it", async () => {
        const session = await openedLesson();

        kept = ["a", "c", "d"];
        respond = () => failing("outdated");
        await session.publish("b", "1");
        expect(session.alert).toEqual({ key: "failedGone" });

        // One that is still there may only have changed.
        const other = await openedLesson("a");

        await other.publish("a", "1");
        expect(other.alert?.key).toBe("failedOutdated");
    });

    test("names lessons in a message by their titles, and a deleted one by its address", async () => {
        const session = await openedLesson();

        respond = () => failing("linking", "a, da-xoa");
        await session.publish("b", "1");
        expect(session.alert).toMatchObject({ key: "failedLinking", detail: "“Bài a”, “/da-xoa”" });
    });

    test.each<[string, () => Response | Promise<Response>, string]>([
        ["a page that is no JSON", () => new Response("<h1>Error 1101</h1>", { status: 500 }), "failedServer"],
        ["JSON that names nothing", () => Response.json(null, { status: 502 }), "failedServer"],
        ["no answer at all", () => Promise.reject(new TypeError("fetch failed")), "failedOffline"],
    ])("reports %s as what it is", async (_, respondWith, key) => {
        const session = await openedLesson();

        reply = async () => respondWith();
        await session.publish("b", "1");
        expect(session.alert?.key as string).toBe(key);
    });
});
