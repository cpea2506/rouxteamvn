// Holds the guide to everything Studio can do, so a new control cannot be left out of it.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { shared } from "../src/lib/messages.ts";
import { flat } from "../src/lib/content/figures.ts";
import {
    ARROW_HEADS,
    ARROW_TIPS,
    ARROW_WIDTHS,
    COLUMN_LOOKS,
    COLUMN_ORDERS,
    LOOKS,
    MAX_COLUMNS,
    SITE_VALUES,
} from "../src/lib/content/types.ts";
import { WIDGET_KINDS } from "../src/lib/content/widgets.ts";
import { CUBE_SIZES } from "../src/lib/cube/model.ts";
import { slug } from "../src/lib/text.ts";
import { draftOf } from "../src/studio/draft.ts";
import { STEPS } from "../src/studio/first.ts";
import { OWN_PAGES, SETTING_PAGES, addressOf, pathAt } from "../src/studio/addresses.ts";
import { CHAPTERS, ENTRIES, FIRST, guideAt, propertiesOf, slugOf } from "../src/studio/guide.ts";
import { CASES } from "../src/studio/guide-cases.ts";
import { checked } from "../src/studio/server/rules.ts";
import { ARROW, CREDITS, MOTION, WIDGETS, type Fields } from "../src/studio/settings.ts";

const samples = ENTRIES.flatMap((entry) => entry.samples.map((sample) => ({ ...sample, of: entry.id })));

const columns = samples.flatMap((sample) =>
    sample.blocks.flatMap((block) => (block.type === "columns" ? [block] : [])),
);

const blocks = samples.flatMap((sample) => flat(sample.blocks));

const arrows = blocks.flatMap((block) =>
    block.type === "grid" ? block.cubes.flatMap(({ fields }) => draftOf(fields).arrows) : [],
);

const missing = <T>(all: readonly T[], shown: Iterable<T>): T[] => all.filter((each) => !new Set(shown).has(each));

test("every kind of block has a page with something to try", () => {
    const kinds = blocks.flatMap((block) => (block.type === "widget" ? [block.kind] : []));

    // A line between two parts has nothing to explain.
    expect(missing(WIDGET_KINDS, kinds)).toEqual(["divider"]);

    // A picture has to be one that is there, so the guide looks for one. The others are about Studio itself.
    expect(ENTRIES.filter((entry) => !entry.samples.length).map(({ id }) => id)).toEqual([
        "picture",
        "blocks",
        "languages",
        "lessons",
        "publish",
        "reports",
        "stats",
        "tasks",
        "people",
        "account",
        "site",
    ]);
});

test("every page has a name of its own, and says what it is for and how to use it", () => {
    expect(new Set(ENTRIES.map(({ id }) => id)).size).toBe(ENTRIES.length);
    expect(ENTRIES.filter(({ name, purpose }) => !name.vi || !name.en || !purpose.vi || !purpose.en)).toEqual([]);
    expect(ENTRIES.filter(({ steps }) => !steps.length || steps.some(({ vi, en }) => !vi || !en))).toEqual([]);
});

test("every page stands in one chapter, and each one tells what is special", () => {
    const listed = CHAPTERS.flatMap(({ topics }) => topics);

    expect([...listed].sort()).toEqual(ENTRIES.map(({ id }) => id).sort());
    expect(Object.values(CASES).filter((cases) => !cases.length)).toEqual([]);
});

test("every tool says when to use it and what happens then", () => {
    expect(
        ENTRIES.filter(({ when, result }) => [when, result].some(({ vi, en }) => !vi || !en)).map(({ id }) => id),
    ).toEqual([]);
});

test("names only sizes of cubes that there are", () => {
    const [entry] = ENTRIES.filter(({ id }) => id === "cube");
    const told = JSON.stringify(entry?.properties.find(({ label }) => label === "cubeSize")?.values);
    const sizes = new Set([...told.matchAll(/\dx\d/g)].map(([size]) => size));

    expect([...sizes].sort()).toEqual(CUBE_SIZES.map((size) => `${size}x${size}`));
});

test("instructions name controls that exist, in both languages", () => {
    const words = readFileSync(new URL("../src/studio/messages.ts", import.meta.url), "utf8");
    const told = JSON.stringify([ENTRIES, CASES, STEPS]) + words.replace(/^\/\*\*.*$/gm, "");
    const names = new Set([...told.matchAll(/\{@([\w-]+)\}/g)].map(([, name = ""]) => name));
    const [vi = "", en = ""] = words.split("\nconst en");

    expect(names.size).toBeGreaterThan(10);

    for (const each of [vi, en]) {
        const isKnown = (name: string) => name in shared.vi || new RegExp(`^ {4}"?${name}"?:`, "m").test(each);

        expect([...names].filter((name) => !isKnown(name))).toEqual([]);
    }
});

test("no control of the page, the panel and the list is left out", () => {
    const folder = new URL("../src/studio/", import.meta.url);
    const told = new Set(JSON.stringify([ENTRIES, CASES]).match(/[\w-]+/g));

    // What only reports a state, or a press that needs no explanation.
    const plain =
        `column addColumn allColumns addRow algorithmOf stepName removeAlgorithm addAlgorithm arrowFrom arrowTo cancel
        choose colorOf columns create cube draftShort draftsInside embed guide indent insert layout lessonsIn levels moveEarlier moveLater
        motionHelp newLesson numbers bullets openPage outdent parts preview problemGrey reportsWaiting tasksLeft sameCase stepsUnsolved stickerByName
        dissolve topLevel unfold unknownMove unsolved wideHelp noFields`.split(/\s+/);

    const controls = `Algorithm Angle BlockHandle ColorMenu ColumnsPanel CubePanel Header LayoutFields LessonTree Levels
        LinkForm Marks NewLesson Playback Toolbar`.split(/\s+/);

    const said = controls.flatMap((name) =>
        [...readFileSync(new URL(`${name}.svelte`, folder), "utf8").matchAll(/say\(\s*"([\w-]+)"/g)].map(
            ([, key = ""]) => key,
        ),
    );

    expect(said.length).toBeGreaterThan(50);
    expect(missing([...new Set(said)], [...told, ...plain])).toEqual([]);
});

test("every way to arrange columns can be tried", () => {
    expect(
        missing(
            [null, ...COLUMN_ORDERS],
            columns.map(({ order }) => order ?? null),
        ),
    ).toEqual([]);
    expect(
        missing(
            [null, ...COLUMN_LOOKS],
            columns.map(({ look }) => look ?? null),
        ),
    ).toEqual([]);
    expect(columns.some(({ motion }) => motion && motion.kind !== "none")).toBe(true);
});

test("every style of text and every value of the site can be seen", () => {
    const looks = blocks.flatMap((block) => (block.type === "paragraph" ? [block.look] : []));
    const runs = blocks.flatMap((block) => (block.type === "paragraph" ? (block.vi ?? []) : []));

    expect(
        missing(
            LOOKS,
            looks.flatMap((look) => look ?? []),
        ),
    ).toEqual([]);
    expect(
        missing(
            SITE_VALUES,
            runs.flatMap(({ value }) => value ?? []),
        ),
    ).toEqual([]);
});

test("every kind of arrow is drawn", () => {
    expect(
        missing(
            ARROW_HEADS,
            arrows.map(({ heads }) => heads),
        ),
    ).toEqual([]);
    expect(
        missing(
            ARROW_TIPS,
            arrows.map(({ tip }) => tip),
        ),
    ).toEqual([]);
    expect(
        missing(
            ARROW_WIDTHS,
            arrows.map(({ width }) => width),
        ),
    ).toEqual([]);
    expect(arrows.some(({ bend }) => bend > 0) && arrows.some(({ bend }) => bend < 0)).toBe(true);
    expect(arrows.some(({ from }) => typeof from === "object")).toBe(true);
});

test("every sample could be saved, except the one that shows what is still missing", () => {
    const content = {
        title: { vi: "Bài", en: "" },
        banner: { vi: "", en: "" },
        color: null,
        layout: {},
        credits: null,
    };

    const refused = samples.filter((sample) => {
        try {
            checked("guide", { ...content, blocks: sample.blocks } as never);

            return false;
        } catch {
            return true;
        }
    });

    expect(refused.map(({ of, name }) => `${of}: ${name.en}`)).toEqual(["practice: No lesson chosen"]);
});

test("an editor finds something under every topic, and nothing that only an administrator can do", () => {
    const told = ENTRIES.filter((entry) => !entry.isForAdmins).map(({ id, steps }) => ({
        id,
        all: [...steps, ...CASES[id]].filter(({ isForAdmins }) => !isForAdmins),
    }));

    expect(ENTRIES.filter(({ isForAdmins }) => isForAdmins).map(({ id }) => id)).toEqual(["site"]);
    expect(told.filter(({ id, all }) => all.length <= Number(!CASES[id].length)).map(({ id }) => id)).toEqual([]);
    expect(JSON.stringify(told)).not.toMatch(/@(switchOff|people)\}/);
});

test("lists every choice of a form, except those the form keeps behind a button", () => {
    for (const fields of [ARROW, MOTION, CREDITS, ...Object.values<Fields>(WIDGETS)]) {
        const shown = Object.values(fields).filter(({ isAdvanced }) => !isAdvanced);

        expect(propertiesOf(fields).map(({ label }) => label)).toEqual(shown.map(({ label }) => label));
    }
});

test("the page has room for as many columns as Studio lets you add", () => {
    const styles = readFileSync(new URL("../src/styles/_page.scss", import.meta.url), "utf8");

    expect(Number(/\$most-columns: (\d+);/.exec(styles)?.[1])).toBe(MAX_COLUMNS);
});

test("addresses follow the Vietnamese names, in plain letters", () => {
    const words = readFileSync(new URL("../src/studio/messages.ts", import.meta.url), "utf8");
    const nameOf = (key: string): string => words.match(new RegExp(`^ {4}"?${key}"?: "(.+)",$`, "m"))?.[1] ?? "";
    const own = Object.entries({ ...OWN_PAGES, "page-site": SETTING_PAGES.site });
    const topics = ENTRIES.map(slugOf);

    expect(own.map(([, address]) => address)).toEqual(own.map(([key]) => `~${slug(nameOf(key))}`));
    expect(FIRST).toBe(slug(nameOf("firstLesson")));
    expect(new Set([...topics, FIRST]).size).toBe(ENTRIES.length + 1);
    expect(guideAt("columns")).toBe("~cach-dung/cot");
    expect(pathAt(addressOf("site"))).toBe("site");
});
