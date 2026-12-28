// Writes what the site knows about itself into the texts that ask for it.
import { SOURCE, type Locale } from "../types.ts";
import type { PageBundle } from "./translations.ts";
import { figuresIn, flat } from "./figures.ts";
import { plain } from "./runs.ts";
import { trainerCasesOf } from "./trainer.ts";
import { SITE_VALUES, type Page, type Run, type SiteValue } from "./types.ts";

export type Totals = Record<Exclude<SiteValue, "updated">, number>;

/** Stands in a text until the site writes the value, so the text is never empty. */
export const PLACEHOLDER = "0";

export const isSiteValue = (value: unknown): value is SiteValue => SITE_VALUES.some((each) => each === value);

export function totalsOf(pages: Page[]): Totals {
    const sets = pages
        .flatMap(({ blocks }) => flat(blocks))
        .flatMap((block) => (block.type === "widget" && block.kind === "practice" ? block.data.sets : []));

    return {
        pages: pages.filter(({ layout }) => !layout?.hides?.includes("menu")).length,
        cubes: pages.reduce((total, { blocks }) => total + figuresIn(blocks).length, 0),
        cases: sets.reduce((total, { source, groups }) => {
            const page = pages.find(({ path }) => path === source);

            return total + (page ? trainerCasesOf(page, groups).length : 0);
        }, 0),
    };
}

/** Returns how a day like `2026-12-24` reads in one language. */
export const dayIn = (locale: Locale, day: string): string =>
    new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(day));

/** Returns how a value reads in one language, where the day is one like `2026-12-24`. */
export function valueIn(locale: Locale, name: SiteValue, totals: Totals, updated: string): string {
    return name === "updated" ? dayIn(locale, updated) : new Intl.NumberFormat(locale).format(totals[name]);
}

/** Reads a whole number that stands alone, such as `34` or `1.234`, and nothing else. */
export function countIn(runs: Run[]): number | undefined {
    const text = plain(runs).trim();

    return /^(\d{1,6}|\d{1,3}([.,]\d{3})+)$/.test(text) ? Number(text.replace(/\D/g, "")) : undefined;
}

/** Replaces every text that asks for a value, however deep it is. */
function written(content: unknown, textOf: (name: SiteValue) => string): unknown {
    if (Array.isArray(content)) {
        return content.map((each) => written(each, textOf));
    }

    if (typeof content !== "object" || content === null) {
        return content;
    }

    const { value, ...rest } = content as Record<string, unknown>;

    if (isSiteValue(value)) {
        return { ...rest, text: textOf(value) };
    }

    return Object.fromEntries(Object.entries(content).map(([key, each]) => [key, written(each, textOf)]));
}

/** Returns a page with all its values written, each in the language of its text. */
export function withValues({ page, translations }: PageBundle, totals: Totals, updated: string): PageBundle {
    const writtenIn = <T>(locale: Locale, content: T): T =>
        written(content, (name) => valueIn(locale, name, totals, updated)) as T;

    return {
        page: writtenIn(SOURCE, page),
        translations: Object.fromEntries(
            Object.entries(translations).map(([locale, words]) => [locale, writtenIn(locale as Locale, words)]),
        ),
    };
}
