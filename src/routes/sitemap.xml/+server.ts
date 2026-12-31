import { addressIn, loadBundle, pagePaths, shownAt } from "#lib/site.ts";
import { LOCALES, SOURCE } from "#lib/types.ts";
import type { RequestHandler } from "./$types";

export const prerender = true;

export const GET: RequestHandler = async ({ url }) => {
    const shown = pagePaths.filter((path) => shownAt(path) === path);
    const bundles = await Promise.all(shown.map(loadBundle));

    const locations = shown.flatMap((path, i) =>
        LOCALES.filter((locale) => locale === SOURCE || bundles[i]?.translations[locale]).map(
            (locale) => `  <url><loc>${new URL(addressIn(locale, path), url.origin)}</loc></url>`,
        ),
    );

    return new Response(
        `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${locations.join("\n")}
</urlset>
`,
        { headers: { "content-type": "application/xml" } },
    );
};
