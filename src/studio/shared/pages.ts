import { buildFigure, cubeSpec } from "../../lib/content/case.ts";
import { STILL } from "../../lib/content/motion.ts";
import type { PageBundle, TranslatedBlock, TranslatedPage } from "../../lib/content/translations.ts";
import {
    LOOKS,
    type Align,
    type Credits,
    type DisplayBlock,
    type List,
    type Mark,
    type Run,
} from "../../lib/content/types.ts";
import { flat } from "../../lib/content/figures.ts";
import { LOCALES, SOURCE, TRANSLATIONS, localized, type Locale } from "../../lib/types.ts";
import {
    captionIn,
    extrasOf,
    type Captioned,
    type CubeBlock,
    type Lesson,
    type LessonBlock,
    type Words,
} from "./lessons.ts";

/** What is stored of a lesson. Its address and version are columns of their own. */
export type Stored = Omit<Lesson, "path" | "version">;

type Cube = Extract<DisplayBlock, { type: "figure" }>;
type Columns = Extract<LessonBlock, { type: "columns" }>;
type Grid = Extract<LessonBlock, { type: "grid" }>;

/** Returns what readers of a language see, which is the original while nobody has translated it. */
export const textIn = (locale: Locale, words: Words): Run[] =>
    [locale, SOURCE, ...LOCALES].map((each) => words[each]).find(Boolean) ?? [];

export const cubesIn = (blocks: LessonBlock[]): CubeBlock[] =>
    flat(blocks).flatMap((block) => (block.type === "grid" ? block.cubes : []));

/** Lists every text that is written apart for each language, in the order of the page. */
export const wordsIn = (blocks: LessonBlock[]): Words[] =>
    flat(blocks).flatMap((block): Words[] => {
        switch (block.type) {
            case "heading":
            case "paragraph":
                return [block];
            case "list":
                return block.items.flatMap((item) => [item, ...(item.children?.items ?? [])]);
            default:
                return [];
        }
    });

const markOf = ({ mark }: { mark?: Mark }) => (mark ? { mark } : {});

const cubeOf = ({ id, fields }: CubeBlock): Cube => ({ type: "figure", ...buildFigure(id, cubeSpec(fields)) });

function listOf(locale: Locale, block: Extract<LessonBlock, { type: "list" }>): List {
    const children = block.items.flatMap(({ children: inner }, i): [number, NonNullable<List["children"]>[number]][] =>
        inner ? [[i, { ordered: inner.ordered, items: inner.items.map((each) => textIn(locale, each)) }]] : [],
    );

    return {
        ordered: block.ordered,
        items: block.items.map((item) => textIn(locale, item)),
        ...(block.ordered && block.start !== 1 ? { start: block.start } : {}),
        ...(children.length ? { children: Object.fromEntries(children) } : {}),
    };
}

type Written = Exclude<DisplayBlock, Cube | { type: "gallery" | "columns" }>;

const alignOf = ({ align }: { align?: Align }) => (align ? { align } : {});

function captionOf(locale: Locale, block: Captioned) {
    const caption = captionIn(locale, block);

    return caption ? { caption } : {};
}

function writtenOf(locale: Locale, block: Exclude<LessonBlock, { type: "grid" | "columns" }>): Written {
    switch (block.type) {
        case "heading":
            return {
                type: "heading",
                level: block.level,
                id: block.id,
                runs: textIn(locale, block),
                ...alignOf(block),
            };
        case "paragraph":
            return {
                type: "paragraph",
                runs: textIn(locale, block),
                // Copies from before a look was dropped still name it, and read as plain text.
                ...(LOOKS.some((look) => look === block.look) && block.look ? { look: block.look } : {}),
                ...(block.color ? { color: block.color } : {}),
                ...alignOf(block),
            };
        case "list":
            return { type: "list", ...listOf(locale, block) };
        case "image":
            return {
                type: "image",
                file: block.file,
                ...(block.alt[locale] ? { alt: block.alt[locale] } : {}),
                ...captionOf(locale, block),
                ...(block.size ? { size: block.size } : {}),
                ...alignOf(block),
                ...markOf(block),
            };
        case "embed":
            return {
                type: "embed",
                src: block.src,
                ...(block.openUrl ? { openUrl: block.openUrl } : {}),
                ...captionOf(locale, block),
                ...markOf(block),
            };
        // Holds every language, since its links and cubes are the same in each.
        case "widget":
            return block;
    }
}

const styleOf = ({ widths, order, look, places, motion = STILL, mark }: Columns) => ({
    type: "columns" as const,
    widths,
    ...(order ? { order } : {}),
    ...(look ? { look } : {}),
    ...(places ? { places } : {}),
    ...(motion.kind !== "none" || motion.counts ? { motion } : {}),
    ...markOf({ mark }),
});

/** Gives a page that has no large heading yet its name as one, which is then text like any other. */
export function headingOf({ title, banner }: Pick<Stored, "title" | "banner">): Stored["banner"] {
    const original = title[SOURCE].trim();

    return localized((locale) => {
        const name = title[locale].trim();

        return banner[locale].trim() || (name !== original && name) || banner[SOURCE].trim() || original;
    });
}

/** Returns who a page names, which is nobody while no name is known. A name of its own comes before its history. */
export function creditsOf({ credits: choice, history }: Pick<Stored, "credits" | "history">): Credits | undefined {
    const creator = choice?.creator || history?.creator || "";
    const maintainer = choice?.maintainer || history?.maintainer || "";

    return choice?.isShown && (creator || maintainer)
        ? { creator, maintainer, updated: history?.updated ?? "" }
        : undefined;
}

const figuresOf = (all: LessonBlock[], at: number, { cubes }: Grid): DisplayBlock[] =>
    cubes.map((cube, i) => ({
        ...cubeOf(cube),
        // Rows that follow each other would otherwise read as one.
        ...(!i && all[at - 1]?.type === "grid" ? { newGrid: true } : {}),
        ...markOf(cube),
    }));

const originalOf = (all: LessonBlock[]): DisplayBlock[] =>
    all.flatMap((block, at): DisplayBlock[] => {
        switch (block.type) {
            case "grid":
                return figuresOf(all, at, block);
            case "columns":
                return [
                    { ...styleOf(block), columns: block.columns.map(({ blocks }) => ({ blocks: originalOf(blocks) })) },
                ];
            default:
                return [writtenOf(SOURCE, block)];
        }
    });

const translatedOf = (locale: Locale, all: LessonBlock[]): TranslatedBlock[] =>
    all.flatMap((block): TranslatedBlock[] => {
        switch (block.type) {
            case "grid":
                return block.cubes.map(({ id }) => ({ type: "ref", id }));
            case "columns":
                return [
                    {
                        ...styleOf(block),
                        columns: block.columns.map(({ blocks }) => ({ blocks: translatedOf(locale, blocks) })),
                    },
                ];
            default:
                return [writtenOf(locale, block)];
        }
    });

/** Returns what the cubes of a page say in a translation, by their ids. */
const cubeWordsIn = (locale: Locale, blocks: LessonBlock[]): TranslatedPage["figures"] =>
    Object.fromEntries(
        cubesIn(blocks).flatMap(({ id, titles }) => {
            const title = titles[locale]?.trim();

            return title ? [[id, { title: [{ text: title }] }]] : [];
        }),
    );

/** Turns a stored lesson into the page the site shows, with the words of its translations beside it. */
export function bundleOf(path: string, lesson: Stored): PageBundle {
    const { title, blocks } = lesson;
    const banner = headingOf(lesson);
    const name = title[SOURCE].trim() || path;

    return {
        page: {
            path,
            title: name,
            banner: banner[SOURCE] || name,
            ...extrasOf({ ...lesson, credits: creditsOf(lesson) }),
            blocks: originalOf(blocks),
        },
        translations: Object.fromEntries(
            TRANSLATIONS.map((locale): [Locale, TranslatedPage] => [
                locale,
                {
                    title: title[locale].trim() || name,
                    banner: banner[locale] || name,
                    blocks: translatedOf(locale, blocks),
                    figures: cubeWordsIn(locale, blocks),
                },
            ]),
        ),
    };
}
