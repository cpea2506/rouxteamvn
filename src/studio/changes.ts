// Lists what differs between two copies of a lesson beside what the marked page shows.
import { plain } from "../lib/content/runs.ts";
import { LOCALES, SOURCE, TRANSLATIONS, type Locale, type Localized } from "../lib/types.ts";
import { flat } from "../lib/content/figures.ts";
import type { CubeBlock, LessonBlock, WidgetBlock, Words } from "./shared/lessons.ts";
import { WIDGETS, leavesOf } from "./shared/forms.ts";
import { placesIn, stable } from "./shared/merge.ts";
import { wordsIn as textsIn, type Stored } from "./shared/pages.ts";

interface Change {
    /** Set for words of one language. */
    locale?: Locale;
    before: string;
    after: string;
}

type Columns = Extract<LessonBlock, { type: "columns" }>;
type Grid = Extract<LessonBlock, { type: "grid" }>;

/** Returns what a part of a page says or leads to, where its words come in two languages. */
const partOf = (locale: Locale, { kind, data }: WidgetBlock, isWords: boolean): string =>
    leavesOf(WIDGETS[kind], data)
        .filter(({ field }) => (field.type === "words") === isWords)
        .map(({ value }) =>
            isWords ? (value as Localized<string>)[locale] : typeof value === "string" ? value : stable(value),
        )
        .filter(Boolean)
        .join("\n");

const wordsIn = (locale: Locale, words: Words): string => plain(words[locale] ?? []);

/** Returns what a block holds that its text does not show, such as where its links lead. */
function detailsOf(locale: Locale, block: Exclude<LessonBlock, Columns>): string {
    const linksIn = (words: Words) => (words[locale] ?? []).flatMap(({ href }) => href ?? []);

    switch (block.type) {
        case "heading":
        case "paragraph":
            return linksIn(block).join("\n");
        case "list":
            return block.items
                .flatMap((item) => [item, ...(item.children?.items ?? [])])
                .flatMap(linksIn)
                .join("\n");
        case "grid":
            return block.cubes
                .flatMap(({ fields }) => [fields.scramble ?? "", fields.names ?? ""])
                .filter(Boolean)
                .join("\n");
        case "widget":
            return partOf(locale, block, false);
        case "image":
        case "embed":
            return "";
    }
}

function textOf(locale: Locale, block: Exclude<LessonBlock, Columns>): string {
    switch (block.type) {
        case "heading":
        case "paragraph":
            return wordsIn(locale, block);
        case "list":
            return block.items
                .flatMap((item) => [item, ...(item.children?.items ?? [])])
                .map((item) => wordsIn(locale, item))
                .filter(Boolean)
                .join("\n");
        case "image":
            return [`${block.file} ${block.alt[locale]}`.trim(), block.caption?.[locale]].filter(Boolean).join("\n");
        case "embed":
            return block.caption?.[locale] ?? "";
        case "widget":
            return partOf(locale, block, true);
        case "grid":
            return block.cubes
                .map(({ fields, titles }) => [titles[locale] || fields.title, fields.alg].filter(Boolean).join(": "))
                .join("\n");
    }
}

/** Returns the texts that differ and that the marked page does not show. */
function changesOf(
    shown: Locale,
    before: Exclude<LessonBlock, Columns> | undefined,
    after: Exclude<LessonBlock, Columns>,
): Change[] {
    const isWritten = after.type === "heading" || after.type === "paragraph" || after.type === "list";
    const isMedia = after.type === "image" || after.type === "embed";

    const compare = (read: typeof textOf, locales: readonly Locale[] = LOCALES): Change[] =>
        locales.map((locale) => ({
            ...(isWritten || isMedia || after.type === "widget" ? { locale } : {}),
            before: before ? read(locale, before) : "",
            after: read(locale, after),
        }));

    const isSwapped = isMedia && before !== undefined && !isSameMedia(before, after);
    const others = isWritten ? LOCALES.filter((locale) => locale !== shown) : LOCALES;
    const texts = isSwapped || (!before && !isWritten) ? [] : compare(textOf, others);

    // Cubes and media read the same in both languages.
    return [...texts, ...compare(detailsOf)].filter(
        (each, i, all) => each.before !== each.after && all.findIndex((other) => stable(other) === stable(each)) === i,
    );
}

const isSameMedia = (before: LessonBlock, after: LessonBlock): boolean =>
    (before.type === "image" && after.type === "image" && before.file === after.file) ||
    (before.type === "embed" && after.type === "embed" && before.src === after.src);

/** Compares each cube with itself, since a grid may hold dozens that did not change. */
function cubesOf(shown: Locale, before: LessonBlock | undefined, { cubes }: Grid): Change[] {
    const old = before?.type === "grid" ? before.cubes : [];
    const gridOf = (cube: CubeBlock): Grid => ({ type: "grid", cubes: [cube] });

    return cubes.flatMap((cube) => {
        const was = old.find(({ id }) => id === cube.id);

        // What had no words before shows its new ones on the page.
        return was ? changesOf(shown, gridOf(was), gridOf(cube)).filter((each) => each.before) : [];
    });
}

/** Lists what the page with its marks leaves out, such as names, links and the other language. */
export function changesBetween(shown: Locale, before: Stored, after: Stored): Change[] {
    const names = (["title", "banner"] as const).flatMap((name) =>
        LOCALES.map((locale) => ({ locale, before: before[name][locale], after: after[name][locale] })).filter(
            (each) => each.before !== each.after,
        ),
    );

    // Columns only say where a block stands, which the marked page shows.
    const [old, now] = [flat(before.blocks), flat(after.blocks)];
    const places = placesIn(old, now);

    return [
        ...names,
        ...now.flatMap((block, i) => {
            const was = old[places.indexOf(i)];

            if (was && stable(was) === stable(block)) {
                return [];
            }

            return block.type === "grid" ? cubesOf(shown, was, block) : changesOf(shown, was, block);
        }),
    ];
}

/** Lists translations that stayed as they were while their original was rewritten. */
export function outdatedBetween(before: Stored, after: Stored): Change[] {
    const [old, now] = [textsIn(before.blocks), textsIn(after.blocks)];
    const places = placesIn(old, now);

    return now.flatMap((words, i) => {
        const was = old[places.indexOf(i)];

        if (!was || wordsIn(SOURCE, was) === wordsIn(SOURCE, words)) {
            return [];
        }

        return TRANSLATIONS.flatMap((locale) => {
            const text = wordsIn(locale, words);

            return text && text === wordsIn(locale, was) ? [{ locale, before: text, after: text }] : [];
        });
    });
}
