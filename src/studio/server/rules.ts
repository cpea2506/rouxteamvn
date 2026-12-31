// What a lesson has to be before it is kept, since it comes from a browser and every reader sees it.
import { isCubeFields } from "../../lib/content/case.ts";
import { isPlayer } from "../../lib/content/embeds.ts";
import { plain } from "../../lib/content/runs.ts";
import { flat } from "../../lib/content/figures.ts";
import {
    ALIGNS,
    COLUMN_LOOKS,
    COLUMN_ORDERS,
    COLUMN_WIDTHS,
    PLACES,
    IMAGE_SIZES,
    LOOKS,
    MAX_COLUMNS,
    MAX_DESCRIPTION,
    PAGE_PARTS,
    PAGE_WIDTHS,
    type CreditsChoice,
    type PageLayout,
    type Run,
} from "../../lib/content/types.ts";
import type { Motion } from "../../lib/content/motion.ts";
import { isWidgetKind } from "../../lib/content/widgets.ts";
import { LOCALES, SOURCE, localized, type Localized } from "../../lib/types.ts";
import { isReserved } from "../../lib/addresses.ts";
import { targetOf } from "../../lib/links.ts";
import { slug } from "../../lib/text.ts";
import {
    HOME,
    StudioError,
    parentOf,
    type CubeBlock,
    type LessonBlock,
    type LessonItem,
    type LessonLink,
    type Words,
} from "../lessons.ts";
import {
    CREDITS,
    MOTION,
    WIDGETS,
    isWrong,
    leavesOf,
    missingIn,
    pagesIn,
    tidiedAll,
    type Fields,
} from "../settings.ts";
import { isColor, isEmbed, isId, isOneOf, isPictureFile, isRun, isWebAddress } from "../safe.ts";
import { joinedText } from "../shared/merge.ts";
import { bundleOf, headingOf, textIn, type Stored } from "../shared/pages.ts";
import { upgraded } from "../shared/upgrade.ts";

const MAX_DEPTH = 3;
/** Most bytes of a lesson that is kept, well under what one row of the database can hold. */
const MAX_CONTENT = 1_500_000;
/** Most moves of one way or scramble, since a browser draws and counts every one of them. */
const MAX_MOVES = 500;

const wordsIn = (blocks: LessonBlock[]): Words[] =>
    flat(blocks).flatMap((block): Words[] => {
        if (block.type === "list") {
            return block.items.flatMap((item) => [item, ...(item.children?.items ?? [])]);
        }

        return block.type === "heading" || block.type === "paragraph" ? [block] : [];
    });

const runsIn = (blocks: LessonBlock[]): Run[] =>
    wordsIn(blocks).flatMap((words) => LOCALES.flatMap((locale) => words[locale] ?? []));

export const picturesIn = (blocks: LessonBlock[]): string[] => [
    ...new Set(flat(blocks).flatMap((block) => (block.type === "image" ? [block.file] : []))),
];

/** Returns the websites a lesson shows, without the videos. */
export const websitesIn = (blocks: LessonBlock[]): string[] =>
    flat(blocks).flatMap((block) => (block.type === "embed" && !isPlayer(block.src) ? [block.src] : []));

const isWhole = (fields: Fields, content: unknown): boolean =>
    !leavesOf(fields, content).some(({ field, value }) => isWrong(field, value));

const isLayout = ({ width, hides = [] }: PageLayout): boolean =>
    isOneOf(width, PAGE_WIDTHS) && hides.every((part) => PAGE_PARTS.includes(part));

function isSafe(block: LessonBlock): boolean {
    switch (block.type) {
        case "heading":
            return [1, 2, 3, 4].includes(block.level) && isId(block.id) && isOneOf(block.align, ALIGNS);
        case "paragraph":
            return isOneOf(block.look, LOOKS) && (!block.color || isColor(block.color)) && isOneOf(block.align, ALIGNS);
        case "list":
            return true;
        case "image":
            return isPictureFile(block.file) && isOneOf(block.size, IMAGE_SIZES) && isOneOf(block.align, ALIGNS);
        case "embed":
            return isEmbed(block.src) && (!block.openUrl || isWebAddress(block.openUrl));
        case "grid":
            return block.cubes.every(({ id, fields }) => isId(id) && isCubeFields(fields));
        case "widget":
            return isWidgetKind(block.kind) && isWhole(WIDGETS[block.kind], block.data);
        case "columns":
            return (
                block.columns.length > 0 &&
                block.columns.length <= MAX_COLUMNS &&
                block.widths.length === block.columns.length &&
                block.widths.every((width) => COLUMN_WIDTHS.some((each) => each === width)) &&
                isOneOf(block.order, COLUMN_ORDERS) &&
                isOneOf(block.look, COLUMN_LOOKS) &&
                (!block.motion || isWhole(MOTION, block.motion)) &&
                (!block.places ||
                    (block.places.length === block.columns.length &&
                        block.places.every((place) => PLACES.includes(place)))) &&
                block.columns.every(({ blocks }) =>
                    blocks.every((inner) => (inner.type as string) !== "columns" && isSafe(inner)),
                )
            );
        default:
            return false;
    }
}

const isLong = ({ fields }: CubeBlock): boolean =>
    [fields.scramble, ...(fields.alg?.split("|") ?? [])].some(
        (moves) => (moves?.trim().split(/\s+/).length ?? 0) > MAX_MOVES,
    );

/** Turns away what the writer can put right alone, and says where it is. */
function checkFilled(blocks: LessonBlock[]): void {
    for (const block of flat(blocks)) {
        const long = block.type === "grid" && block.cubes.find(isLong);

        if (long) {
            throw new StudioError("longCube", long.fields.title || long.id);
        }

        if (block.type !== "widget" || !isWidgetKind(block.kind)) {
            continue;
        }

        const missing = missingIn(WIDGETS[block.kind], block.data).map(({ field, value }) =>
            // It looks filled in to somebody who wrote the translation alone.
            field.type === "words" && Object.values(value as Localized<string>).some(Boolean)
                ? `${field.label}/${SOURCE}`
                : field.label,
        );

        if (missing.length) {
            throw new StudioError("unfinished", [block.kind, ...new Set(missing)].join(" "));
        }
    }
}

/** Returns what a page must not hold, as a text that tells the writer where it is. */
function unsafePart(blocks: LessonBlock[]): string | undefined {
    const block = blocks.find((each) => !isSafe(each));

    if (block) {
        return JSON.stringify(block).slice(0, 200);
    }

    const run = runsIn(blocks).find((each) => !isRun(each));

    return run && JSON.stringify(run).slice(0, 200);
}

/** Returns the name, or the name with the first number that makes it a new one. */
function unique(name: string, isTaken: (name: string) => boolean): string {
    let result = name;

    for (let n = 2; isTaken(result); n += 1) {
        result = `${name}-${n}`;
    }

    return result;
}

type Block<Type extends LessonBlock["type"]> = Extract<LessonBlock, { type: Type }>;
/** Every part that is kept, so that one which is new cannot be left out by mistake. */
type Parts<T> = Record<Exclude<keyof T, "mark">, true>;

const WORDS: Parts<Words> = localized(() => true as const);
const ITEM: Parts<LessonItem> = { ...WORDS, children: true };
const RUN: Parts<Run> = { text: true, bold: true, italic: true, color: true, href: true, plain: true, value: true };
const CUBE: Parts<CubeBlock> = { type: true, id: true, fields: true, titles: true };
const HEADING: Parts<Block<"heading">> = { ...WORDS, type: true, level: true, id: true, align: true };
const PARAGRAPH: Parts<Block<"paragraph">> = { ...WORDS, type: true, look: true, color: true, align: true };
const IMAGE: Parts<Block<"image">> = { type: true, file: true, alt: true, size: true, align: true };

const COLUMNS: Parts<Block<"columns">> = {
    type: true,
    columns: true,
    widths: true,
    places: true,
    order: true,
    look: true,
    motion: true,
};

/** Leaves out whatever else a browser may have sent. */
const only = <T extends object>(value: T, parts: Parts<T>): T =>
    Object.fromEntries(Object.entries(value).filter(([name]) => Object.hasOwn(parts, name))) as T;

/** Keeps the text of every language, without anything else in it. */
const wordsOf = <T extends Words>(value: T, parts: Parts<T>): T => ({
    ...only(value, parts),
    ...localized((locale) => value[locale]?.map((run) => only(run, RUN)) ?? null),
});

const itemOf = (item: LessonItem): LessonItem => ({
    ...wordsOf(item, ITEM),
    ...(item.children && {
        children: { ordered: item.children.ordered, items: item.children.items.map((each) => wordsOf(each, WORDS)) },
    }),
});

/** Gives headings and cubes ids of their own, which two people adding some at once share. */
function withIds(blocks: LessonBlock[]): LessonBlock[] {
    // Links to the headings that are there already must not end at a new one.
    const taken = new Set(
        flat(blocks).flatMap((block) => {
            if (block.type === "grid") {
                return block.cubes.map(({ id }) => id);
            }

            return block.type === "heading" ? [block.id] : [];
        }),
    );

    const used = new Set<string>();

    const own = (id: string, name = id || "cube"): string => {
        const isFree = id && !used.has(id);
        const result = isFree ? id : unique(name, (each) => taken.has(each) || used.has(each));

        used.add(result);

        return result;
    };

    // Keeps what each kind has a place for, and nothing else a browser may have sent.
    const named = (block: LessonBlock): LessonBlock => {
        switch (block.type) {
            case "heading": {
                const name = slug(plain(textIn(SOURCE, block))) || "section";

                return { ...wordsOf(block, HEADING), id: own(block.id, name) };
            }
            case "paragraph":
                return wordsOf(block, PARAGRAPH);
            case "list": {
                const { type, ordered, start, items } = block;

                return { type, ordered, start, items: items.map(itemOf) };
            }
            case "image":
                return { ...only(block, IMAGE), alt: localized((locale) => block.alt[locale]) };
            case "embed":
                return { type: "embed", src: block.src, openUrl: block.openUrl };
            case "grid":
                return {
                    type: "grid",
                    cubes: block.cubes.map((cube) => ({ ...only(cube, CUBE), id: own(cube.id) })),
                };
            case "widget":
                return {
                    type: "widget",
                    kind: block.kind,
                    data: tidiedAll(WIDGETS[block.kind], block.data),
                } as LessonBlock;
            case "columns":
                return {
                    ...only(block, COLUMNS),
                    motion: tidiedAll(MOTION, block.motion) as unknown as Motion,
                    columns: block.columns.map((column) => ({ blocks: column.blocks.map(named) })),
                };
        }
    };

    return blocks.map(named);
}

/** Returns a lesson that is fit to keep, or throws what is wrong with it. */
export function checked(path: string, content: Stored): Stored {
    try {
        // A browser that opened the page before an update still sends it the old way.
        const { title, banner, description = "", color, layout, credits, blocks } = upgraded(content);
        const about = description.trim().slice(0, MAX_DESCRIPTION);

        checkFilled(blocks);

        if (!title[SOURCE].trim()) {
            throw new StudioError("unnamed");
        }

        const unsafe = unsafePart(blocks);

        if (unsafe) {
            throw new Error(unsafe);
        }

        if (color && !isColor(color)) {
            throw new Error("color");
        }

        if (layout && !isLayout(layout)) {
            throw new Error("layout");
        }

        const lesson: Stored = {
            title: localized((locale) => title[locale].trim()),
            banner: headingOf({ title, banner }),
            ...(about ? { description: about } : {}),
            ...(color ? { color } : {}),
            ...(layout?.width || layout?.hides?.length ? { layout } : {}),
            credits: tidiedAll(CREDITS, credits) as unknown as CreditsChoice,
            blocks: withIds(blocks).map(joinedText),
        };

        // Draws the page as the site will, so a cube that cannot be drawn stops here.
        bundleOf(path, lesson);

        if (new TextEncoder().encode(JSON.stringify(lesson)).length > MAX_CONTENT) {
            throw new Error("size");
        }

        return lesson;
    } catch (error) {
        if (error instanceof StudioError) {
            throw error;
        }

        throw new StudioError("invalid", error instanceof Error ? error.message : String(error));
    }
}

/**
 * Works out the path of a new lesson, which it keeps for good while its address follows its name. Another
 * lesson may have begun with that name, but none beside it can be called the same now.
 */
export function newPath(
    title: Localized<string>,
    parent: string,
    lessons: readonly Pick<LessonLink, "path" | "title">[],
    /** Paths of every page there ever was, whose authors and reports are not those of a new one. */
    used: readonly string[] = [],
): string {
    const name = slug(title[SOURCE]);

    if (!name) {
        throw new StudioError("invalid", "title");
    }

    const menu = lessons.map(({ path }) => path);

    if (parent && !menu.includes(parent)) {
        throw new StudioError("outdated");
    }

    const start = parent ? `${parent}/` : "";

    if (`${start}${name}`.split("/").length > MAX_DEPTH) {
        throw new StudioError("invalid", "depth");
    }

    const isTaken = lessons.some((each) => parentOf(each.path) === parent && slug(each.title[SOURCE]) === name);

    if (isTaken || isReserved(name, parent) || start + name === HOME) {
        throw new StudioError("exists");
    }

    let path = start + name;

    for (let i = 2; menu.includes(path) || used.includes(path); i += 1) {
        path = `${start}${name}-${i}`;
    }

    return path;
}

/** Returns the pages of this site that the text and the parts of a page lead to. */
export const linksIn = (blocks: LessonBlock[]): string[] => [
    ...runsIn(blocks).flatMap(({ href }) => targetOf(href ?? "")?.path ?? []),
    ...flat(blocks).flatMap((block) => (block.type === "widget" ? pagesIn(WIDGETS[block.kind], block.data) : [])),
];
