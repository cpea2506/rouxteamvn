// Asks the server of Studio, and only ever from a browser.
import type { Totals } from "../lib/content/values.ts";
import type { Localized } from "../lib/types.ts";
import {
    StudioError,
    type Beat,
    type Company,
    type Lesson,
    type LessonLink,
    type LessonStats,
    type Me,
    type Member,
    type Person,
    type PersonChange,
    type Readers,
    type Report,
    type SaveResult,
    type Setting,
    type SettingLink,
    type Span,
    type Task,
} from "./shared/lessons.ts";
import { proofOf } from "./shared/password.ts";

async function request<T>(
    url: string,
    init?: RequestInit & { headers: Record<string, string> },
    ask: typeof fetch = fetch,
): Promise<T> {
    let response: Response;
    let text: string;
    let body;
    // A connection that hangs would otherwise keep Studio waiting for ever. Publishing builds the site first.
    const signal = AbortSignal.timeout(init?.method === "POST" ? 150_000 : 30_000);

    try {
        response = await ask(url, { signal, ...init });
        text = await response.text();
    } catch {
        throw new StudioError("offline");
    }

    if (response.status === 401) {
        throw new StudioError("expired");
    }

    try {
        body = JSON.parse(text);
    } catch {
        // Something did answer, such as the page that Cloudflare shows while a server is down.
        throw new StudioError("server", response.ok ? "" : String(response.status));
    }

    if (!response.ok) {
        throw new StudioError(body?.failure ?? "server", body?.detail);
    }

    return body as T;
}

const send = <T>(url: string, body: unknown): Promise<T> =>
    request(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    });

export const store = {
    me: () => request<Me>("/api/me"),
    signIn: async (email: string, password: string, isKept: boolean) =>
        send<null>("/api/sign-in", { email, proof: await proofOf(email, password), isKept }),
    signOut: () => send<null>("/api/sign-out", {}),
    changePassword: async (email: string, old: string, next: string) =>
        send<null>("/api/password", { old: await proofOf(email, old), next: await proofOf(email, next) }),
    menu: () => request<LessonLink[]>("/api/menu"),
    /** Counts of what the site has, which every build of it works out. */
    totals: (site: string) => request<Totals>(`${site}totals.json`),
    open: (path: string, version = "") =>
        request<Lesson>(`/api/lesson?${new URLSearchParams({ path, ...(version && { version }) })}`),
    /** Keeps a lesson. A forced one wins where somebody else changed the same place. */
    save: (lesson: Lesson, isForced = false) => send<SaveResult>("/api/save", { lesson, isForced }),
    /** Puts saved copies on the site, by the paths of their lessons. */
    publish: (versions: Record<string, string>) => send<LessonLink[]>("/api/publish", { versions }),
    /** Builds the site again from what is published, after a build that failed. */
    build: () => send<null>("/api/build", {}),
    /** Returns where a website is, if it lets a lesson show it. */
    findWebsite: async (address: string) => (await send<{ address: string }>("/api/embed", { address })).address,
    settings: () => request<SettingLink[]>("/api/settings"),
    openSetting: (path: string, version = "") =>
        request<Setting>(`/api/setting?${new URLSearchParams({ path, ...(version && { version }) })}`),
    saveSetting: (setting: Setting, isForced = false) =>
        send<SaveResult<Setting["content"]>>("/api/setting", { setting, isForced }),
    publishSetting: (path: string, version: string) => send<SettingLink[]>("/api/settings", { path, version }),
    people: () => request<Member[]>("/api/people"),
    addPerson: async (person: Person, password: string) =>
        send<Member[]>("/api/people/add", { ...person, proof: await proofOf(person.email, password) }),
    /** Changes a person, who needs a new password together with a new address. */
    changePerson: async (change: PersonChange, password?: string) =>
        send<Member[]>("/api/people", {
            ...change,
            ...(password && { proof: await proofOf(change.address ?? change.email, password) }),
        }),
    removePerson: (email: string) => send<Member[]>("/api/people/remove", { email }),
    /** Sets what others call the person who is signed in. */
    setName: (name: string) => send<Me>("/api/name", { name }),
    /** Keeps what the person chose, where null goes back to the usual choice. */
    choose: (choices: object) => send<null>("/api/preferences", choices),
    beat: (beat: Beat) => send<Company>("/api/presence", beat),
    stats: () => request<LessonStats[]>("/api/stats"),
    /** Tells who read the site, or nothing where readers are not counted. */
    readers: (span: Span) => request<Readers | null>(`/api/readers?${new URLSearchParams({ span: String(span) })}`),
    reports: () => request<Report[]>("/api/reports"),
    /** Puts a report away once it is dealt with, or takes it back. */
    settleReport: (id: number, isDone: boolean) => send<Report[]>("/api/reports", { id, isDone }),
    removeReport: (id: number) => send<Report[]>("/api/reports/remove", { id }),
    tasks: () => request<Task[]>("/api/tasks"),
    addTask: (text: string, path: string) => send<Task[]>("/api/tasks/add", { text, path }),
    /** Ticks a task off, or takes it back. */
    settleTask: (id: number, isDone: boolean) => send<Task[]>("/api/tasks", { id, isDone }),
    removeTask: (id: number) => send<Task[]>("/api/tasks/remove", { id }),
    /** Tells that a tab is closing, which the browser still sends after the page is gone. */
    leave: (beat: Beat): void =>
        void fetch("/api/presence", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ ...beat, isLeaving: true }),
            keepalive: true,
        }).catch(() => undefined),
    reorder: (paths: string[]) => send<LessonLink[]>("/api/menu", { paths }),
    create: (title: Localized<string>, parent: string) => send<{ path: string }>("/api/create", { title, parent }),
    /** Fails with what speaks against removing a lesson, such as links to it. */
    checkRemoval: (path: string) => request<null>(`/api/removal?${new URLSearchParams({ path })}`),
    remove: (path: string, version: string) => send<LessonLink[]>("/api/remove", { path, version }),
    addPicture: (picture: File) =>
        request<{ file: string }>(`/api/picture?name=${encodeURIComponent(picture.name)}`, {
            method: "POST",
            headers: { "content-type": picture.type },
            body: picture,
        }),
    pictureUrl: (file: string) => `/media/${encodeURIComponent(file)}`,
};

/** Fetches what Studio needs before it can show anything. */
export async function begin(ask?: typeof fetch) {
    const [me, settings, lessons] = await Promise.all([
        request<Me>("/api/me", undefined, ask),
        request<SettingLink[]>("/api/settings", undefined, ask),
        request<LessonLink[]>("/api/menu", undefined, ask),
    ]);

    return { me, settings, lessons };
}

export type Beginning = Awaited<ReturnType<typeof begin>>;
