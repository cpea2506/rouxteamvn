// Draws pages while the site is built, so readers see the text before any script runs.
import { render } from "svelte/server";
import App from "./App.svelte";
import { nextEnd } from "./lib/content/parts.ts";
import { inGrids, present } from "./lib/content/present.ts";
import { i18n } from "./lib/i18n.svelte.ts";
import { route } from "./lib/router.svelte.ts";
import { addresses, loadBundle, pageOf, pagePaths, shownAt } from "./lib/site.ts";
import { SOURCE, type Locale } from "./lib/types.ts";

export { addresses, pagePaths, shownAt };

export async function draw(path: string, locale: Locale) {
    i18n.locale = locale;
    route.path = path;
    const initial = await loadBundle(path);
    const page = initial && pageOf(initial);
    const blocks = page ? inGrids(present(page)) : [];

    return {
        page,
        /** Whether the page has words of its own in this language, and does not show the original. */
        isTranslated: locale === SOURCE || Boolean(initial?.translations[locale]),
        body: render(App, { props: { initial } }).body,
        /** Blocks the drawn page leaves for later, which its file holds as plain text. */
        rest: blocks.slice(nextEnd(blocks)),
    };
}
