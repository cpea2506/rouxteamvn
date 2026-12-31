import { error, redirect } from "@sveltejs/kit";
import { pageAt } from "#lib/addresses.ts";
import { descriptionOf } from "#lib/content/description.ts";
import { pageIn } from "#lib/content/translations.ts";
import { addressIn, addresses, loadBundle, shownAt } from "#lib/site.ts";
import { LOCALES, SOURCE } from "#lib/types.ts";
import type { EntryGenerator, PageServerLoad } from "./$types";

export const entries: EntryGenerator = () =>
    LOCALES.flatMap((locale) => Object.values(addresses[locale]).map((address) => ({ address })));

export const load: PageServerLoad = async ({ params }) => {
    const { path, locale } = pageAt(addresses, params.address, SOURCE) ?? error(404);
    const shown = shownAt(path);

    if (shown !== path) {
        redirect(308, addressIn(locale, shown));
    }

    const bundle = (await loadBundle(path)) ?? error(404);
    const written = LOCALES.filter((each) => each === SOURCE || bundle.translations[each]);
    // Until somebody translates a page, the original is the one to be found.
    const own = written.includes(locale) ? locale : SOURCE;
    const lesson = pageIn(locale, bundle);

    return {
        lesson,
        head: {
            // The description a writer gave is in the original language only.
            description: path
                ? descriptionOf(own === SOURCE ? lesson : { ...lesson, description: undefined })
                : undefined,
            locale: own,
            address: addressIn(own, path),
            others: written.length > 1 ? written.map((each) => ({ locale: each, address: addressIn(each, path) })) : [],
        },
    };
};
