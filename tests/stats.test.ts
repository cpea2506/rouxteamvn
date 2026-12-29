// Counts what the lessons lack, and shows it to those who are signed in.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLocal, type LocalDatabase } from "../scripts/content/local-database.ts";
import { sampleReaders } from "../scripts/content/sample-readers.ts";
import { sampleLessons, samplePictures, sampleSettings } from "../scripts/content/sample.ts";
import { SPANS, type LessonBlock, type LessonStats } from "../src/studio/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import { lessonStats } from "../src/studio/server/stats.ts";
import type { VisitLog } from "../src/studio/server/visits.ts";

const OWNER = "owner@example.com";
const [first] = sampleLessons;
const PATH = first!.path;

let folder = "";
let db: LocalDatabase;

beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "roux-"));
    db = openLocal(join(folder, "studio.sqlite"), OWNER, () => ({
        lessons: sampleLessons,
        settings: sampleSettings,
        pictures: samplePictures,
    }));
});

afterEach(() => {
    db.sqlite.close();
    rmSync(folder, { recursive: true, force: true });
});

const paragraph = (vi: string, en: string | null): LessonBlock => ({
    type: "paragraph",
    look: null,
    vi: [{ text: vi }],
    en: en === null ? null : [{ text: en }],
});

/** Makes the first lesson consist of these blocks alone. */
async function counted(blocks: LessonBlock[], description = ""): Promise<LessonStats> {
    const content = JSON.stringify({ ...first!.content, blocks, description });

    db.sqlite
        .query("UPDATE revisions SET content = ? WHERE id = (SELECT draft FROM lessons WHERE path = ?)")
        .run(content, PATH);

    return (await lessonStats(db)).find(({ path }) => path === PATH)!;
}

const ask = (path: string, visits?: Parameters<typeof answer>[1]["visits"]) =>
    answer(new Request(`https://studio.test/api/${path}`), {
        db,
        site: "https://site.test/",
        rebuild: async () => undefined,
        email: OWNER,
        ...(visits && { visits }),
    });

test("lists every lesson in the order of the menu", async () => {
    expect((await lessonStats(db)).map(({ path }) => path)).toEqual(sampleLessons.map(({ path }) => path));
});

test("counts only Vietnamese that nobody has translated", async () => {
    const blocks = [
        paragraph("Khối đầu tiên", null),
        paragraph("Khối thứ hai", "The second block"),
        paragraph("R U R' U'", null),
    ];

    expect(await counted(blocks)).toMatchObject({ untranslated: 1, isEmpty: false, isDescribed: false });
});

test("tells an empty page and one with a description", async () => {
    expect(await counted([], "Cách giải khối đầu")).toMatchObject({ cubes: 0, isEmpty: true, isDescribed: true });
});

test("counts only the reports that wait", async () => {
    const add = db.sqlite.query(
        "INSERT INTO reports (path, anchor, locale, text, created, is_done) VALUES (?, '', 'vi', 'Sai', 0, ?)",
    );

    add.run(PATH, 0);
    add.run(PATH, 1);

    expect((await lessonStats(db)).find(({ path }) => path === PATH)?.reports).toBe(1);
});

test("shows numbers only to those who are signed in", async () => {
    for (const path of ["stats", "readers?span=7"]) {
        const request = new Request(`https://studio.test/api/${path}`);
        const { status } = await answer(request, { db, site: "https://site.test/", rebuild: async () => undefined });

        expect(status).toBe(401);
    }
});

test("tells who read the site only where readers are counted, and for known days", async () => {
    const visits: VisitLog = { add: async () => undefined, over: async (span) => sampleReaders([PATH], span) };

    expect(await (await ask("readers?span=7")).json()).toBeNull();
    expect((await ask("readers?span=8", visits)).status).toBe(400);
    expect(await (await ask("readers?span=7", visits)).json()).toMatchObject({ isSample: true });
});

test("made-up readers cover each day and add up", () => {
    for (const span of SPANS) {
        const { days, readers, opens, isSample } = sampleReaders([PATH], span);

        expect(isSample).toBe(true);
        expect(days.length).toBe(span);
        expect(days.reduce((total, day) => total + day.readers, 0)).toBe(readers);
        expect(days.reduce((total, day) => total + day.opens, 0)).toBe(opens);
    }
});
