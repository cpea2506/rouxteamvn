import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { Glob } from "bun";

const ROOT = new URL("../", import.meta.url);
const read = (file: string): string => readFileSync(new URL(file, ROOT), "utf8");

/** Every line of style in the project, with the file it stands in. */
const lines = [...new Glob("src/**/*.{svelte,scss}").scanSync(ROOT.pathname.replace(/^\/(?=\w:)/, ""))]
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => !file.startsWith("src/content/"))
    .flatMap((file) => {
        const text = read(file);
        const css = file.endsWith(".svelte") ? (/<style[^>]*>([\s\S]*?)<\/style>/.exec(text)?.[1] ?? "") : text;

        return css.split("\n").map((line) => ({ file, line: line.trim() }));
    });

const valuesOf = (property: string): { file: string; value: string }[] =>
    lines.flatMap(({ file, line }) => {
        const value = new RegExp(`^(?:${property}):\\s*(.+?);$`).exec(line)?.[1];

        return value ? [{ file, value }] : [];
    });

test("line heights, corners and times come from the scale", () => {
    const heights = valuesOf("line-height").filter(({ value }) => !/^(0|1|inherit|var\(.+\))$/.test(value));

    // Half a circle, and what is too small to have a corner anybody sees. A slider's bar is 18px high.
    const corners = valuesOf("border(?:-\\w+)*-radius").filter(
        ({ value }) => !value.split(" ").every((each) => /^(0|50%|inherit|[1-4]px|9px|var\(.+\))$/.test(each)),
    );

    const times = lines.filter(
        ({ file, line }) =>
            !file.endsWith("app.scss") &&
            /(?<![\w.-])(?!0s)\d*\.?\d+m?s\b/.test(line) &&
            !/\b(turn|breathe)\b/.test(line),
    );

    expect(heights).toEqual([]);
    expect(corners).toEqual([]);
    expect(times).toEqual([]);
});

test("spaces that are not on the scale do not become more", () => {
    const scale = new Set([0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40]);

    const others = valuesOf("(?:row-|column-)?gap|(?:padding|margin)[\\w-]*")
        .flatMap(({ value }) => [...value.matchAll(/(?<![\w-])-?(\d+)px/g)].map(([, size]) => Number(size)))
        .filter((size) => !scale.has(size));

    // Lower this after a clean-up. A new space takes the nearest one of the scale.
    expect(others.length).toBeLessThanOrEqual(142);
});

test("the bar of the browser has the colour of the page", () => {
    const grounds = [...read("src/styles/_tokens.scss").matchAll(/"?\bbg"?: (#\w+)/g)].map(([, color]) => color);
    const bars = [...read("src/app.html").matchAll(/name="theme-color" content="(#\w+)"/g)].map(([, color]) => color);

    expect(bars).toHaveLength(2);
    expect(bars.map((color) => color?.replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3"))).toEqual(
        grounds.slice(0, 2).map((color) => color?.replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3")),
    );
});
