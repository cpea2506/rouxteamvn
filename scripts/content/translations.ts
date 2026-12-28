import { pageIn, type PageBundle, type TranslatedSite } from "../../src/lib/content/translations.ts";
import type { Locale } from "../../src/lib/types.ts";
import { searchEntries } from "./site-index.ts";

/** Collects the pages that are translated into a language, with their search entries. */
export function translatedSite(locale: Locale, bundles: PageBundle[]): TranslatedSite {
    const site: TranslatedSite = { pages: {}, search: [], algTitles: {} };

    for (const bundle of bundles) {
        const { path } = bundle.page;
        const words = bundle.translations[locale];

        if (!words) {
            continue;
        }

        site.pages[path] = words;

        if (!path) {
            continue;
        }

        const { title, blocks } = pageIn(locale, bundle);

        for (const found of searchEntries(path, title, blocks)) {
            if (found.kind === "alg") {
                site.algTitles[found.id] = found.title;
            } else {
                site.search.push(found);
            }
        }
    }

    return site;
}
