import type { Locale, Localized } from "../types.ts";
import { flat } from "./figures.ts";
import type { DisplayBlock, Page, Run, SearchEntry } from "./types.ts";

type Cube = Extract<DisplayBlock, { type: "figure" | "gallery" }>;
type Columns = Extract<DisplayBlock, { type: "columns" }>;

/** A block that points at a cube of the original page, so the cube data is stored once. */
export type TranslatedBlock =
    | Exclude<DisplayBlock, Cube | Columns>
    | { type: "ref"; id: string }
    | (Omit<Columns, "columns"> & { columns: { blocks: TranslatedBlock[] }[] });

export interface TranslatedPage {
    title: string;
    banner: string;
    blocks: TranslatedBlock[];
    /** Card titles and algorithm labels by figure id, for the cubes that carry words. */
    figures?: Record<string, { title?: Run[] }>;
}

/** All that is translated into one language. */
export interface TranslatedSite {
    pages: Record<string, TranslatedPage>;
    /** Page and section entries of those pages. */
    search: SearchEntry[];
    /** Titles of the algorithm entries, which otherwise reuse the original ones. */
    algTitles: Record<string, string>;
}

/** A page with its translations, which load as one file because they are read together. */
export interface PageBundle {
    page: Page;
    translations: Partial<Localized<TranslatedPage>>;
}

function withTexts<T extends { id: string; title: Run[]; algs: { text: string }[] }>(
    figure: T,
    texts: TranslatedPage["figures"],
): T {
    const text = texts?.[figure.id];

    if (!text) {
        return figure;
    }

    return {
        ...figure,
        ...(text.title ? { title: text.title } : {}),
    };
}

/** Returns a page in one language, or the original while nobody has translated it. */
export function pageIn(locale: Locale, { page, translations }: PageBundle): Page {
    const words = translations[locale];

    return words ? translatedPage(page, words) : page;
}

/** Puts the translated words on the original page, whose cubes are reused as they are. */
function translatedPage(original: Page, words: TranslatedPage): Page {
    const cubes = new Map<string, Cube>();

    for (const block of flat(original.blocks)) {
        if (block.type === "figure" || block.type === "gallery") {
            cubes.set(block.id, block);
        }
    }

    const localize = (block: TranslatedBlock): DisplayBlock[] => {
        if (block.type === "columns") {
            const columns = block.columns.map(({ blocks }) => ({ blocks: blocks.flatMap(localize) }));

            return [{ ...block, columns }];
        }

        if (block.type !== "ref") {
            return [block];
        }

        const cube = cubes.get(block.id);

        if (!cube) {
            return [];
        }

        if (cube.type === "figure") {
            return [withTexts(cube, words.figures)];
        }

        return [{ ...cube, figures: cube.figures.map((figure) => withTexts(figure, words.figures)) }];
    };

    return {
        ...original,
        title: words.title,
        banner: words.banner,
        blocks: words.blocks.flatMap(localize),
    };
}
