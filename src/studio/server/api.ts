// Answers the requests of Studio, wherever it runs.
import type { NewReport } from "../../lib/report.ts";
import { slug } from "../../lib/text.ts";
import { localized } from "../../lib/types.ts";
import {
    MAX_NAME,
    MAX_PICTURE,
    ROLES,
    SPANS,
    StudioError,
    type Beat,
    type Failure,
    type Lesson,
    type Me,
    type PersonChange,
    type Role,
    type Setting,
} from "../lessons.ts";
import { followedIn } from "../preferences.ts";
import { isFields } from "../safe.ts";
import { Lessons } from "./database.ts";
import type { Database } from "./drafts.ts";
import { findWebsite } from "./embeds.ts";
import { lastBackup } from "./notes.ts";
import { People, type Admitted } from "./people.ts";
import { heard } from "./presence.ts";
import { Reports } from "./reports.ts";
import { SettingPages } from "./settings.ts";
import { SignIn, cookieOf, sealed } from "./sign-in.ts";
import { lessonStats } from "./stats.ts";
import { Tasks } from "./tasks.ts";
import { networkOf } from "./tries.ts";
import type { VisitLog } from "./visits.ts";

interface Host {
    db: Database;
    /** Address of the only person who can get here, such as on the own computer. Without it people sign in. */
    email?: string;
    /** Address of the public site. */
    site: string;
    /** Address of Studio on the web, where that is not the address of this server. */
    studio?: string;
    rebuild: () => Promise<void>;
    /** Missing where nobody counts readers. */
    visits?: VisitLog;
}

/** Where the site sends what readers report, and which pages they open. */
const REPORT = "/api/report";
const VISITS = "/api/visits";
/** Most bytes that somebody unknown may send. The letters of a report take up to three each, or more if escaped. */
const MAX_BODY = { report: 20_000, signIn: 2000, visits: 40_000 };

/** Answers that say more than the usual 409, for what no change of the lessons could have caused. */
const STATUS: Partial<Record<Failure, number>> = { invalid: 400, forbidden: 403, tooManyTries: 429 };

/** What the parts of a request can be. */
const KINDS = {
    text: (value: unknown): value is string => typeof value === "string",
    number: (value: unknown): value is number => typeof value === "number",
    flag: (value: unknown): value is boolean => typeof value === "boolean",
    texts: (value: unknown): value is string[] =>
        Array.isArray(value) && value.every((each) => typeof each === "string"),
    fields: isFields,
};

type Fields = Record<string, unknown>;
type Kind = keyof typeof KINDS;
type ValueOf<Name extends Kind> = (typeof KINDS)[Name] extends (value: unknown) => value is infer Value ? Value : never;

/** The copy of a page that somebody means. */
const COPY = { path: "text", version: "text" } as const;

const PICTURES: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/gif": "gif",
    "image/webp": "webp",
};

/** Stores a picture under its own fingerprint, so adding it twice keeps one. */
async function addPicture(request: Request, lessons: Lessons, email: string) {
    const type = request.headers.get("content-type") ?? "";
    const extension = Object.hasOwn(PICTURES, type) && PICTURES[type];
    const bytes = await request.arrayBuffer();

    if (!extension || !bytes.byteLength || bytes.byteLength > MAX_PICTURE) {
        throw new StudioError("picture");
    }

    const name = new URL(request.url).searchParams.get("name") ?? "";
    const print = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).slice(0, 5);
    const mark = [...print].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    const file = `${slug(name.replace(/\.\w+$/, "")) || "picture"}-${mark}.${extension}`;

    await lessons.addPicture(file, type, bytes, email);

    return { file };
}

async function picture(lessons: Lessons, name: string): Promise<Response> {
    let file = "";

    try {
        file = decodeURIComponent(name);
    } catch {
        // An address nobody could have got from Studio, so it is as good as a missing picture.
    }

    const found = file && (await lessons.picture(file));

    if (!found) {
        return new Response("Not found", { status: 404 });
    }

    return new Response(found.bytes, {
        headers: {
            "content-type": found.type,
            "cache-control": "private, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
        },
    });
}

/** Reads the name of a person, which readers may see and so must not be an address. */
function nameIn(value: unknown): string {
    if (typeof value !== "string") {
        throw new StudioError("invalid", "name");
    }

    const name = value.replace(/\s+/g, " ").trim();

    if (name.length > MAX_NAME || name.includes("@")) {
        throw new StudioError("personName");
    }

    return name;
}

/** Reads the address somebody signs in with. */
function addressIn(value: unknown): string {
    const address = String(value).trim().toLowerCase();

    if (!/^[^\s@]{1,100}@[^\s@]{1,100}$/.test(address)) {
        throw new StudioError("invalid", "email");
    }

    return address;
}

function roleIn(value: unknown): Role {
    const role = ROLES.find((each) => each === value);

    if (!role) {
        throw new StudioError("invalid", "role");
    }

    return role;
}

/** Reads a change of a person. Nobody can change the own address, which would shut them out at once. */
function changeIn({ email, role, name, isOff, address }: Fields, own: string): PersonChange {
    const change: PersonChange = { email: addressIn(email) };

    if (address !== undefined && change.email === own) {
        throw new StudioError("invalid", "own address");
    }

    return {
        ...change,
        ...(role !== undefined && { role: roleIn(role) }),
        ...(name !== undefined && { name: nameIn(name) }),
        ...(isOff !== undefined && { isOff: isOff === true }),
        ...(address !== undefined && { address: addressIn(address) }),
    };
}

/** Reads what a request sends, and stops as soon as it is too much, whatever its headers say. */
async function textOf({ body }: Request, most: number): Promise<string> {
    const reader = body?.getReader();
    const decoder = new TextDecoder();
    let text = "";
    let size = 0;

    for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
        size += part.value.byteLength;

        if (size > most) {
            await reader?.cancel();
            throw new StudioError("invalid", "size");
        }

        text += decoder.decode(part.value, { stream: true });
    }

    return text + decoder.decode();
}

async function jsonOf(request: Request, most: number): Promise<unknown> {
    const text = await textOf(request, most);

    try {
        return JSON.parse(text);
    } catch {
        throw new StudioError("invalid", "JSON");
    }
}

/** Reads a change sent as JSON, which a form on another website cannot send. */
async function bodyOf(request: Request, most = Infinity): Promise<Fields> {
    if (request.headers.get("content-type") !== "application/json") {
        throw new StudioError("invalid", "content type");
    }

    const body = await jsonOf(request, most);

    if (!isFields(body)) {
        throw new StudioError("invalid", "body");
    }

    return body;
}

/** Makes sure that all parts a request cannot do without are there, each of its kind. */
function having<Parts extends Record<string, Kind>>(
    fields: Fields,
    parts: Parts,
): { [Name in keyof Parts]: ValueOf<Parts[Name]> } {
    const wrong = Object.entries(parts).find(([name, kind]) => !KINDS[kind](fields[name]));

    if (wrong) {
        throw new StudioError("invalid", wrong[0]);
    }

    return fields as { [Name in keyof Parts]: ValueOf<Parts[Name]> };
}

const networkFrom = (request: Request): string => networkOf(request.headers.get("cf-connecting-ip") ?? "");

const signedIn = (key: string, request: Request, isKept = false): Response =>
    Response.json(null, { headers: { "set-cookie": cookieOf(key, request, isKept) } });

/** Answers what somebody may ask before they are known, or nothing for any other request. */
async function welcome(request: Request, signIn: SignIn): Promise<Response | undefined> {
    switch (`${request.method} ${new URL(request.url).pathname}`) {
        case "POST /api/sign-in": {
            const fields = await bodyOf(request, MAX_BODY.signIn);
            const { email, proof } = having(fields, { email: "text", proof: "text" });
            const isKept = fields.isKept === true;

            return signedIn(await signIn.enter(addressIn(email), proof, networkFrom(request), isKept), request, isKept);
        }
        case "POST /api/sign-out":
            await signIn.leave(request);

            return signedIn("", request);
        default:
            return undefined;
    }
}

/** Tells what went wrong, or that something did, for what only the log should know. */
function refusal(error: unknown, headers: Record<string, string> = {}): Response {
    if (error instanceof StudioError) {
        const { failure, message: detail } = error;

        return Response.json({ failure, detail }, { status: STATUS[failure] ?? 409, headers });
    }

    console.error(error);

    return Response.json({ failure: "server", detail: "" }, { status: 500, headers });
}

async function addReport(request: Request, { db }: Host): Promise<void> {
    const report = await bodyOf(request, MAX_BODY.report);

    await new Reports(db).add(report as unknown as NewReport, networkFrom(request));
}

/** Counts opened pages. They come as plain text, which spares the site a second request for each. */
async function addVisits(request: Request, { visits }: Host): Promise<void> {
    const { cf } = request as Request & { cf?: { country?: string } };

    await visits?.add(await jsonOf(request, MAX_BODY.visits), {
        network: networkFrom(request),
        agent: request.headers.get("user-agent") ?? "",
        country: cf?.country ?? "",
    });
}

/** What comes without a sign-in and from the address of the site. */
const FROM_SITE: Record<string, (request: Request, host: Host) => Promise<void>> = {
    [REPORT]: addReport,
    [VISITS]: addVisits,
};

/** Takes what the site sends for its readers. */
async function fromReader(
    request: Request,
    host: Host,
    take: (request: Request, host: Host) => Promise<void>,
): Promise<Response> {
    const { origin } = new URL(request.url);
    const from = request.headers.get("origin") ?? "";

    if (from !== origin && from !== new URL(host.site, request.url).origin) {
        return new Response("Forbidden", { status: 403 });
    }

    const headers = { "access-control-allow-origin": from, "access-control-allow-headers": "content-type" };

    try {
        if (request.method === "POST") {
            await take(request, host);
        }
    } catch (error) {
        // Without the headers the browser would hide the answer from the site.
        return refusal(error, headers);
    }

    return new Response(null, { status: 204, headers });
}

async function work(request: Request, host: Host, person: Admitted): Promise<unknown> {
    const { pathname, searchParams } = new URL(request.url);
    const site = new URL(host.site, request.url);
    const own = [site.host, new URL(request.url).host];
    const lessons = new Lessons(host.db, own);
    const settings = new SettingPages(host.db);
    const people = new People(host.db);
    const reports = new Reports(host.db);
    const { email } = person;
    const tasks = new Tasks(host.db, email);
    const body = async <Parts extends Record<string, Kind>>(parts: Parts) => having(await bodyOf(request), parts);

    /** An editor may only take back a lesson that nobody else has seen or worked on. */
    const maker = person.role === "publisher" ? undefined : email;

    const publisher = () => {
        if (person.role !== "publisher") {
            throw new StudioError("forbidden");
        }
    };

    const me = async (name = person.name): Promise<Me> => ({
        ...person,
        name,
        // The own computer has its own copies, and only administrators can look after those on the web.
        ...(person.role === "publisher" && !host.email && { backup: await lastBackup(host.db) }),
        site: host.site,
        studio: host.studio ?? new URL("/", request.url).href,
        canSignOut: !host.email,
    });

    switch (`${request.method} ${pathname}`) {
        case "GET /api/me":
            return me();
        case "POST /api/name": {
            const name = nameIn((await body({ name: "text" })).name);

            await people.rename(email, name);

            return me(name);
        }
        case "POST /api/password": {
            const { old, next } = await body({ old: "text", next: "text" });

            const signIn = new SignIn(host.db);
            const isKept = await signIn.isKept(request);

            return signedIn(await signIn.change(email, old, next, networkFrom(request), isKept), request, isKept);
        }
        case "POST /api/preferences":
            return people.choose(email, followedIn(await bodyOf(request)));
        case "POST /api/presence":
            return heard(host.db, email, (await bodyOf(request)) as unknown as Beat);
        case "GET /api/menu":
            return lessons.menu(email);
        case "GET /api/lesson":
            return lessons.open(searchParams.get("path") ?? "", searchParams.get("version") ?? undefined);
        case "POST /api/save": {
            const { lesson, isForced } = await body({ lesson: "fields", isForced: "flag" });

            having(lesson, COPY);

            return lessons.save(lesson as unknown as Lesson, email, isForced);
        }
        // These links stand on every page, so editors do not even see that they can be changed.
        case "GET /api/settings":
            return person.role === "publisher" ? settings.links() : [];
        case "GET /api/setting":
            publisher();

            return settings.open(searchParams.get("path") ?? "", searchParams.get("version") ?? undefined);
        case "POST /api/setting": {
            publisher();
            const { setting, isForced } = await body({ setting: "fields", isForced: "flag" });

            having(setting, { ...COPY, content: "fields" });

            return settings.save(setting as unknown as Setting, email, isForced);
        }
        case "POST /api/create": {
            const { title, parent } = await body({ title: "fields", parent: "text" });

            return {
                path: await lessons.create(
                    having(
                        title,
                        localized(() => "text" as const),
                    ),
                    parent,
                    email,
                ),
            };
        }
        case "POST /api/picture":
            return addPicture(request, lessons, email);
        case "POST /api/embed":
            return { address: await findWebsite((await body({ address: "text" })).address, site, own) };

        case "GET /api/stats":
            return lessonStats(host.db);
        case "GET /api/readers": {
            const span = SPANS.find((each) => String(each) === searchParams.get("span"));

            if (!span) {
                throw new StudioError("invalid", "span");
            }

            return (await host.visits?.over(span)) ?? null;
        }

        case "GET /api/reports":
            return reports.all();
        case "POST /api/reports": {
            const { id, isDone } = await body({ id: "number", isDone: "flag" });

            await reports.settle(id, isDone);

            return reports.all();
        }

        case "GET /api/tasks":
            return tasks.all();
        case "POST /api/tasks": {
            const { id, isDone } = await body({ id: "number", isDone: "flag" });

            await tasks.settle(id, isDone);

            return tasks.all();
        }
        case "POST /api/tasks/add": {
            const { text, path } = await body({ text: "text", path: "text" });

            await tasks.add(text, path);

            return tasks.all();
        }
        case "POST /api/tasks/remove":
            await tasks.remove((await body({ id: "number" })).id, person.role === "publisher");

            return tasks.all();

        case "GET /api/removal":
            await lessons.checkRemoval(searchParams.get("path") ?? "", maker);

            return null;
        case "POST /api/remove": {
            const { path, version } = await body(COPY);
            const wasOnline = await lessons.remove(path, version, maker);

            if (wasOnline) {
                await host.rebuild();
            }

            return lessons.menu(email);
        }

        // From here on the public site changes, or who may change it, or something is lost.
        case "POST /api/menu":
            publisher();
            await lessons.reorder((await body({ paths: "texts" })).paths);
            await host.rebuild();

            return lessons.menu(email);
        case "POST /api/publish": {
            publisher();
            const { versions } = await body({ versions: "fields" });

            having(versions, Object.fromEntries(Object.keys(versions).map((path) => [path, "text" as const])));
            await lessons.publish(versions as Record<string, string>);
            await host.rebuild();

            return lessons.menu(email);
        }
        // What was saved stays when the build fails, so it is only the build that starts again.
        case "POST /api/build":
            publisher();

            return host.rebuild();
        case "POST /api/settings": {
            publisher();
            const { path, version } = await body(COPY);

            await settings.publish(path, version);
            await host.rebuild();

            return settings.links();
        }
        case "POST /api/reports/remove":
            publisher();
            await reports.remove((await body({ id: "number" })).id);

            return reports.all();
        case "GET /api/people":
            publisher();

            return people.all();
        case "POST /api/people/add": {
            publisher();
            const { email: address, role, name = "", proof } = await bodyOf(request);
            const added = { email: addressIn(address), role: roleIn(role), name: nameIn(name) };

            await people.add(added, await sealed(proof));

            return people.all();
        }
        case "POST /api/people": {
            publisher();
            const { proof, ...change } = await bodyOf(request);
            const known = changeIn(change, email);

            // The proof of a password only fits the address it was made for.
            if (known.address && !proof) {
                throw new StudioError("invalid", "password");
            }

            await people.change(known, proof === undefined ? undefined : await sealed(proof));

            return people.all();
        }
        case "POST /api/people/remove":
            publisher();
            await people.remove(addressIn((await body({ email: "text" })).email));

            return people.all();
        default:
            return new Response("Not found", { status: 404 });
    }
}

export async function answer(request: Request, host: Host): Promise<Response> {
    const { origin, pathname } = new URL(request.url);
    const fromSite = Object.hasOwn(FROM_SITE, pathname) ? FROM_SITE[pathname] : undefined;

    // Other websites could otherwise reach this server through the browser of a signed-in person.
    if (!fromSite && (request.headers.get("origin") ?? origin) !== origin) {
        return new Response("Forbidden", { status: 403 });
    }

    try {
        if (fromSite) {
            return await fromReader(request, host, fromSite);
        }

        const signIn = new SignIn(host.db);
        const early = host.email ? undefined : await welcome(request, signIn);

        if (early) {
            return early;
        }

        const email = host.email ?? (await signIn.emailOf(request));

        if (email === undefined) {
            return Response.json({ failure: "expired", detail: "" }, { status: 401 });
        }

        const person = email && (await new People(host.db).admitted(email));

        if (!person) {
            return Response.json({ failure: "unlisted", detail: "" }, { status: 403 });
        }

        if (pathname.startsWith("/media/")) {
            return await picture(new Lessons(host.db), pathname.slice(7));
        }

        const result = await work(request, host, person);

        return result instanceof Response ? result : Response.json(result ?? null);
    } catch (error) {
        return refusal(error);
    }
}
