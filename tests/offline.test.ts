import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";

/** Path as mere text, since the types of a page do not fit the worker, which has a check of its own. */
const WORKER: string = "../src/service-worker/index.ts";
const SITE = "https://example.test";
const OLD = "/_app/immutable/old.js";
const GONE = "/_app/immutable/gone.js";
const NEW = "/_app/immutable/new.js";

type Listener = (event: object) => void;

const listeners: Record<string, Listener> = {};
let stores: Map<string, Map<string, Response>>;
let isFull = false;

const addressOf = (key: string | Request): string => new URL(typeof key === "string" ? key : key.url, SITE).href;

/** Stands in for one cache of the browser. */
const cacheOf = (store: Map<string, Response>) => ({
    keys: async () => [...store.keys()].map((url) => new Request(url)),
    match: async (key: string | Request) => store.get(addressOf(key))?.clone(),
    delete: async (key: string | Request) => store.delete(addressOf(key)),
    add: async () => undefined,
    addAll: async (keys: string[]) => {
        for (const key of keys) {
            store.set(addressOf(key), await fetch(key));
        }
    },
    put: async (key: string | Request, response: Response) => {
        if (isFull) {
            throw new DOMException("full", "QuotaExceededError");
        }

        store.set(addressOf(key), response);
    },
});

const stubs = {
    location: new URL(SITE),
    caches: {
        keys: async () => [...stores.keys()],
        delete: async (name: string) => stores.delete(name),
        open: async (name: string) => cacheOf(stores.get(name) ?? stores.set(name, new Map()).get(name)!),
    },
};

const usual = { fetch: globalThis.fetch };

/** Hands an event to the worker and waits for all that it does. */
async function send(name: string, event: object = {}): Promise<Response | undefined> {
    const work: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;

    listeners[name]?.({
        ...event,
        waitUntil: (promise: Promise<unknown>) => work.push(promise),
        respondWith: (promise: Promise<Response>) => (answer = promise),
    });

    const response = await answer;

    await Promise.all(work);

    return response;
}

const open = (path: string) => send("fetch", { request: new Request(SITE + path) });

function answerWith(answer: () => Response): void {
    globalThis.fetch = (async () => answer()) as unknown as typeof fetch;
}

const goOffline = () =>
    answerWith(() => {
        throw new TypeError("offline");
    });

beforeAll(async () => {
    const self = {
        addEventListener: (name: string, run: Listener) => (listeners[name] = run),
        clients: { claim: async () => undefined },
    };

    void Bun.plugin({
        name: "worker",
        setup(builder) {
            builder.module("$app/service-worker", () => ({ exports: { self }, loader: "object" }));
            builder.module("$app/manifest", () => ({
                exports: { immutable: [{ path: NEW.slice(1) }] },
                loader: "object",
            }));
        },
    });
    Object.assign(globalThis, stubs);
    await import(WORKER);
});

beforeEach(() => {
    stores = new Map();
    isFull = false;
});

afterAll(() => {
    Object.assign(globalThis, usual);

    for (const name of Object.keys(stubs)) {
        Reflect.deleteProperty(globalThis, name);
    }
});

test("a new build leaves the opened pages and the files they need", async () => {
    answerWith(() => new Response(`<link href="${OLD}">`));
    await open("/fb/");

    for (const file of [OLD, GONE, NEW]) {
        await open(file);
    }

    stores.set("1798700000000", new Map());
    await send("activate");
    goOffline();

    expect([...stores.keys()]).toEqual(["pages"]);
    expect(await (await open("/fb/?from=link"))?.text()).toContain(OLD);
    expect((await open(OLD))?.ok).toBe(true);
    expect((await open(NEW))?.ok).toBe(true);
    await expect(open(GONE)).rejects.toThrow("offline");
});

test("an address nobody has opened shows the empty page, and one without its slash the page it means", async () => {
    answerWith(() => new Response(`<script>import("${NEW}")</script>`));
    await send("install");
    answerWith(() => new Response("lesson"));
    await open("/fb/");
    await send("activate");
    goOffline();

    const visit = async (path: string) => {
        const request = Object.defineProperty(new Request(SITE + path), "mode", { value: "navigate" });

        return (await send("fetch", { request }))?.text();
    };

    expect(await visit("/sb/")).toContain(NEW);
    expect(await visit("/fb")).toBe("lesson");
    expect((await open(NEW))?.ok).toBe(true);
    await expect(open("/sb/__data.json")).rejects.toThrow("offline");
});

test("a full storage still shows the page", async () => {
    isFull = true;
    answerWith(() => new Response("text"));

    expect(await (await open("/fb/"))?.text()).toBe("text");
});
