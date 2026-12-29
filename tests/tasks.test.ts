// Keeps what the team wants to get done, for everybody who is signed in and nobody else.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal, type LocalDatabase } from "../scripts/content/local-database.ts";
import { sampleLessons, samplePictures, sampleSettings } from "../scripts/content/sample.ts";
import { MAX_TASK, type Company, type Task } from "../src/studio/lessons.ts";
import { answer } from "../src/studio/server/api.ts";

const OWNER = "owner@example.com";
const WRITER = "writer@example.com";
const STUDIO = "https://studio.test";
const PATH = sampleLessons.find(({ path }) => path !== "home")!.path;

let folder = "";
let db: LocalDatabase;

async function ask<T>(email: string, path: string, body?: object): Promise<T> {
    const init = body && {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    };

    const host = { db, site: "/", rebuild: async () => undefined, ...(email && { email }) };

    return (await (await answer(new Request(`${STUDIO}/api/${path}`, init ?? {}), host)).json()) as T;
}

const add = (email: string, text: string, path = "") => ask<Task[]>(email, "tasks/add", { text, path });

beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), "roux-"));
    db = openLocal(join(folder, "studio.sqlite"), OWNER, () => ({
        lessons: sampleLessons,
        settings: sampleSettings,
        pictures: samplePictures,
    }));
    await ask(OWNER, "people/add", { email: WRITER, role: "editor", name: "Minh", proof: "a".repeat(43) });
});

afterEach(() => {
    db.sqlite.close();
    rmSync(folder, { recursive: true, force: true });
});

test("everybody sees a task with who wrote it, but not the address", async () => {
    await add(WRITER, "  Quay lại video  ", PATH);

    const [task] = await ask<Task[]>(OWNER, "tasks");

    expect(task).toEqual({
        id: 1,
        path: PATH,
        text: "Quay lại video",
        author: "Minh",
        isMine: false,
        isDone: false,
        created: expect.any(Number) as number,
    });
    expect((await ask<Task[]>(WRITER, "tasks"))[0]?.isMine).toBe(true);
});

test("needs a sign-in", async () => {
    await add(WRITER, "Một");

    expect(await ask<object>("", "tasks")).toMatchObject({ failure: "expired" });
    expect(await ask<object>("", "tasks/add", { text: "Hai", path: "" })).toMatchObject({ failure: "expired" });
});

test("takes no empty task and no endless one, and forgets a lesson that is gone", async () => {
    expect(await add(WRITER, "   ")).toMatchObject({ failure: "invalid" });
    expect(await add(WRITER, "a".repeat(MAX_TASK + 1))).toMatchObject({ failure: "invalid" });
    expect((await add(WRITER, "a".repeat(MAX_TASK), "gone"))[0]?.path).toBe("");
});

test("anybody ticks a task off and takes it back, and everybody hears how many are left", async () => {
    await add(WRITER, "Một");
    await add(OWNER, "Hai");

    const states = (tasks: Task[]) => tasks.map(({ text, isDone }) => `${text} ${isDone}`);

    expect(states(await ask(OWNER, "tasks", { id: 1, isDone: true }))).toEqual(["Hai false", "Một true"]);

    const beat = { client: "tab-writer", path: PATH, place: "", activity: "viewing" };

    expect((await ask<Company>(WRITER, "presence", beat)).tasks).toBe(1);
    expect(states(await ask(WRITER, "tasks", { id: 1, isDone: false }))).toEqual(["Hai false", "Một false"]);
});

test("is deleted by its writer or by an administrator", async () => {
    await add(OWNER, "Của quản trị");
    await add(WRITER, "Của Minh");
    await add(WRITER, "Của Minh nữa");

    expect(await ask<object>(WRITER, "tasks/remove", { id: 1 })).toMatchObject({ failure: "forbidden" });
    expect(await ask<Task[]>(WRITER, "tasks/remove", { id: 2 })).toHaveLength(2);
    expect(await ask<Task[]>(OWNER, "tasks/remove", { id: 3 })).toHaveLength(1);
});
