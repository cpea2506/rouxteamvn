// Keeps what the team wants to get done, for everybody who is signed in and nobody else.
import { afterEach, beforeEach, expect, test } from "bun:test";
import type { LocalDatabase } from "../scripts/content/local-database.ts";
import { sampleLessons } from "../scripts/content/sample.ts";
import { MAX_TASK, type Task } from "../src/studio/shared/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import { openSample } from "./sample-database.ts";

const OWNER = "owner@example.com";
const WRITER = "writer@example.com";
const STUDIO = "https://studio.test";
const PATH = sampleLessons.find(({ path }) => path !== "home")!.path;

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
    db = openSample(OWNER);
    await ask(OWNER, "people/add", { email: WRITER, role: "editor", name: "Minh", proof: "a".repeat(43) });
});

afterEach(() => db.sqlite.close());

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

test("is deleted by its writer or by an administrator", async () => {
    await add(OWNER, "Của quản trị");
    await add(WRITER, "Của Minh");
    await add(WRITER, "Của Minh nữa");

    expect(await ask<object>(WRITER, "tasks/remove", { id: 1 })).toMatchObject({ failure: "forbidden" });
    expect(await ask<Task[]>(WRITER, "tasks/remove", { id: 2 })).toHaveLength(2);
    expect(await ask<Task[]>(OWNER, "tasks/remove", { id: 3 })).toHaveLength(1);
});
