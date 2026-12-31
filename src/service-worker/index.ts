// Keeps what a reader has opened, so algorithms still work at a competition with bad reception.
import { immutable } from "$app/manifest";
import { self } from "$app/service-worker";

/** Ending of the file with the text of a page, which the site asks for when a link is followed. */
const DATA = "__data.json";
/** Start of every file that changes its name with its content. */
const LASTING = "/_app/immutable/";
/** One name for every build, so a new one leaves the pages that a reader has opened. */
const KEPT = "pages";
/** A page without text, which the scripts fill for any address. */
const SHELL = "/404.html";

const keep = () => caches.open(KEPT);

const pathOf = ({ url }: Request): string => new URL(url).pathname;

/** Returns the files of the site that a page names. */
const filesIn = (page: string): string[] => [...page.matchAll(/"(\/[^"]+)"/g)].map(([, path = ""]) => path);

/** Keeps the empty page and its files, for an address that nobody has opened before the internet is gone. */
async function keepShell(): Promise<void> {
    const kept = await keep();
    const response = await fetch(SHELL);

    if (!response.ok) {
        return;
    }

    const page = await response.text();

    // Made anew, since Cloudflare forwards this address and a browser opens no forwarded copy.
    await kept.put(SHELL, new Response(page, { headers: response.headers }));
    await kept.addAll(filesIn(page).filter((path) => path.startsWith(LASTING)));
}

/** Frees what neither this build nor a page kept from an older one needs. */
async function dropOldFiles(): Promise<void> {
    const names = await caches.keys();

    await Promise.all(names.filter((name) => name !== KEPT).map((name) => caches.delete(name)));

    const kept = await keep();
    const files = await kept.keys();
    const needed = new Set(immutable.map(({ path }) => `/${path}`));

    for (const file of files.filter((each) => pathOf(each).endsWith("/") || pathOf(each) === SHELL)) {
        filesIn((await (await kept.match(file))?.text()) ?? "").forEach((path) => needed.add(path));
    }

    const old = files.map(pathOf).filter((path) => path.startsWith(LASTING) && !needed.has(path));

    await Promise.all(old.map((path) => kept.delete(path)));
}

/** Leaves out what Kit adds about the page before, which changes nothing in a file. */
const keyOf = ({ url }: Request): string => url.replace(/\?.*/, "");

async function fetchAndKeep(event: FetchEvent, kept: Cache): Promise<Response> {
    const { request } = event;
    const response = await fetch(request);

    if (response.ok) {
        // A full storage must not cost the reader a file that has arrived.
        event.waitUntil(kept.put(keyOf(request), response.clone()).catch(() => undefined));
    }

    return response;
}

/** Answers from the internet and keeps a copy, which is only shown when there is none. */
async function openFresh(event: FetchEvent): Promise<Response> {
    const kept = await keep();

    try {
        return await fetchAndKeep(event, kept);
    } catch (error) {
        const key = keyOf(event.request);
        const isPage = event.request.mode === "navigate";

        // A page is kept under its address with a slash, which somebody may leave out.
        const copy =
            (await kept.match(key)) ?? (isPage && ((await kept.match(`${key}/`)) ?? (await kept.match(SHELL))));

        if (!copy) {
            throw error;
        }

        return copy;
    }
}

/** Answers with the copy first, because a file changes its name with its content. */
async function openLasting(event: FetchEvent): Promise<Response> {
    const kept = await keep();

    return (await kept.match(keyOf(event.request))) ?? fetchAndKeep(event, kept);
}

/** Returns the other half of a page, which is its text for the page and the page for its text. */
function otherOf(key: string): string | undefined {
    if (key.endsWith(DATA)) {
        return key.slice(0, -DATA.length);
    }

    return key.endsWith("/") ? key + DATA : undefined;
}

/** Keeps a file for whoever comes back without internet, and by another way than the first time. */
async function keepToo(file: string): Promise<void> {
    const kept = await keep();

    await kept.add(file).catch(() => undefined);
}

self.addEventListener("install", (event) => {
    // The pages somebody opens are kept all the same.
    event.waitUntil(keepShell().catch(() => undefined));
});

self.addEventListener("activate", (event) => {
    event.waitUntil(dropOldFiles().then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
    const { request } = event;
    const { origin, pathname } = new URL(request.url);

    if (request.method !== "GET" || origin !== location.origin) {
        return;
    }

    const other = otherOf(keyOf(request));

    if (other) {
        event.waitUntil(keepToo(other));
    }

    event.respondWith(pathname.startsWith(LASTING) ? openLasting(event) : openFresh(event));
});
