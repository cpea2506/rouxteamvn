// Writes one HTML file per page, with its text and what search engines and link previews read.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BuildMetafile } from "bun";
import { flat } from "../src/lib/content/figures.ts";
import type { Shown } from "../src/lib/content/present.ts";
import { plain } from "../src/lib/content/runs.ts";
import { MAX_DESCRIPTION, type DisplayBlock, type FigureData, type Page } from "../src/lib/content/types.ts";
import { SITE, tabTitle } from "../src/lib/identity.ts";
import { LOCALES, SOURCE, type Locale, type Localized } from "../src/lib/types.ts";
import { WIDGETS, leavesOf } from "../src/studio/settings.ts";
import { stemOf } from "./content/app-data.ts";
import { addressOf, readPublished, revisionsOf, totalsIn } from "./content/published.ts";
import { policyOf } from "./policy.ts";
import { SITE_URL, STUDIO_URL } from "./studio-settings.ts";
import { sveltePlugin } from "./svelte-plugin.ts";

const DIST = "./dist";
const SHARE_PICTURE = "share.png";
/** Drawn from the icon of the tab, for phones that do not take one of lines. */
const ICONS = ["icon-180.png", "icon-512.png"] as const;
const MANIFEST = "site.webmanifest";

type Server = typeof import("../src/server.ts");

/** Loads the site for drawing outside a browser, which some modules ask questions on loading. */
async function loadServer(): Promise<Server> {
    const folder = mkdtempSync(join(tmpdir(), "rouxteamvn-"));
    const nothing = () => undefined;

    Object.assign(globalThis, {
        window: { addEventListener: nothing },
        document: { baseURI: SITE_URL, documentElement: { dataset: {} } },
        location: new URL(SITE_URL),
        matchMedia: () => ({ matches: false }),
    });
    Object.defineProperty(globalThis, "navigator", { value: { language: "vi", userAgent: "" } });

    try {
        await Bun.build({
            entrypoints: ["./src/server.ts"],
            outdir: folder,
            target: "bun",
            plugins: [sveltePlugin()],
        });

        return (await import(join(folder, "server.js"))) as Server;
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
}

const textOf = (block: DisplayBlock): string => {
    if (block.type === "paragraph") {
        return plain(block.runs);
    }

    return block.type === "list" ? block.items.map(plain).join(" ") : "";
};

const figureLines = ({ title, algs }: FigureData): string[] => [plain(title), ...algs.map(({ text }) => text)];

function linesOf(block: Shown, locale: Locale): string[] {
    switch (block.type) {
        case "gallery":
            return block.figures.flatMap(figureLines);
        case "figure":
            return figureLines(block);
        case "list":
            return block.items.flatMap((item, i) => [plain(item), ...(block.children?.[i]?.items ?? []).map(plain)]);
        case "outline":
            return block.items.flatMap((item) => [
                plain(item.runs),
                ...("children" in item ? item.children.items.map(plain) : []),
            ]);
        case "moves":
        case "note":
            return block.lines.map(plain);
        case "columns":
            return block.columns.flatMap(({ blocks }) => blocks.flatMap((each) => linesOf(each, locale)));
        case "widget":
            return leavesOf(WIDGETS[block.kind], block.data).flatMap(({ field, value }) =>
                field.type === "words"
                    ? [(value as Localized<string>)[locale] || (value as Localized<string>)[SOURCE]]
                    : [],
            );
        default:
            return "runs" in block ? [plain(block.runs)] : [];
    }
}

/** Writes the end of a long page as text alone, which the scripts replace with the cubes. */
export function restOf(blocks: Shown[], locale: Locale = SOURCE): string {
    const parts = blocks.flatMap((block) => {
        const id = "id" in block && block.id ? ` id="${Bun.escapeHTML(block.id)}"` : "";

        const lines = linesOf(block, locale)
            .filter((line) => line.trim())
            .map(Bun.escapeHTML);

        if (block.type === "heading") {
            return [`<h${block.level}${id}>${lines[0]}</h${block.level}>`];
        }

        return lines.length ? [`<p${id}>${lines.join("<br>")}</p>`] : [];
    });

    return parts.length ? `<div class="rest">${parts.join("")}</div>` : "";
}

/** Adds the end of the page and drops what only a page that is taken over needs, such as comments. */
export function withRest(body: string, rest: string): string {
    let isPlaced = false;

    return (
        new HTMLRewriter()
            .on("nav.pager", {
                element(element) {
                    if (!isPlaced) {
                        element.before(rest, { html: true });
                        isPlaced = true;
                    }
                },
            })
            .on("article", {
                element(element) {
                    element.onEndTag((end) => {
                        if (!isPlaced) {
                            end.before(rest, { html: true });
                        }
                    });
                },
            })
            // Svelte remembers here that a picture has loaded, which the policy of the site blocks with an error.
            .on("[onload], [onerror]", {
                element(element) {
                    element.removeAttribute("onload");
                    element.removeAttribute("onerror");
                },
            })
            .transform(body.replace(/<!--[\s\S]*?-->/g, ""))
    );
}

export function descriptionOf(page: Page): string | undefined {
    if (page.description) {
        return page.description;
    }

    const text = flat(page.blocks).map(textOf).join(" ").replace(/\s+/g, " ").trim();

    if (text.length <= MAX_DESCRIPTION) {
        return text || undefined;
    }

    return `${text.slice(0, MAX_DESCRIPTION - 1).replace(/\s+\S*$/, "")}…`;
}

/** Returns the scripts a page needs at once, so the browser fetches them side by side. */
function scriptsOf({ outputs }: BuildMetafile, path: string): string[] {
    const input = `src/content/app/pages/${stemOf(path)}.json`;
    const found = Object.entries(outputs).find(([, { inputs }]) => input in inputs)?.[0];
    const entry = Object.entries(outputs).find(([, { entryPoint }]) => entryPoint)?.[0];
    const isStatic = (kind: string) => kind === "import-statement";

    const scripts = [found, entry].flatMap((file) =>
        file
            ? [file, ...(outputs[file]?.imports ?? []).filter(({ kind }) => isStatic(kind)).map((each) => each.path)]
            : [],
    );

    return [...new Set(scripts)].filter((file) => file.endsWith(".js"));
}

interface PageFile {
    /** Address of the page. Missing for the page for errors, which has none of its own. */
    path?: string;
    locale?: Locale;
    /** The same page in every language, where it has a translation. */
    others?: Partial<Localized<string>>;
    title?: string;
    description?: string;
    body?: string;
    scripts?: string[];
}

const urlOf = (path: string) => SITE_URL + (path ? `${encodeURI(path)}/` : "");

/** How link previews name a language. */
const REGIONS: Localized<string> = { vi: "vi_VN", en: "en_US" };

export function fill(
    template: string,
    { path, locale = SOURCE, others = {}, title, description, body, scripts }: PageFile,
) {
    const fullTitle = tabTitle(title);

    const set = (value: string) => ({
        element: (element: HTMLRewriterTypes.Element) => void element.setAttribute("content", value),
    });

    const head = [
        ...(path === undefined
            ? []
            : [
                  `<link rel="canonical" href="${urlOf(path)}" />`,
                  `<meta property="og:url" content="${urlOf(path)}" />`,
              ]),
        ...Object.entries(others).map(
            ([language, address]) => `<link rel="alternate" hreflang="${language}" href="${urlOf(address)}" />`,
        ),
        `<meta property="og:image" content="${SITE_URL}${SHARE_PICTURE}" />`,
        `<meta name="reports" content="${new URL("/api/report", STUDIO_URL)}" />`,
        `<meta name="visits" content="${new URL("/api/visits", STUDIO_URL)}" data-site="${new URL(SITE_URL).origin}" />`,
        '<meta property="og:image:width" content="1200" />',
        '<meta property="og:image:height" content="630" />',
        `<link rel="manifest" href="/${MANIFEST}" />`,
        `<link rel="apple-touch-icon" href="/${ICONS[0]}" />`,
        ...(scripts ?? []).map((file) => `<link rel="modulepreload" crossorigin href="${file}" />`),
    ];

    return new HTMLRewriter()
        .on("html", { element: (element) => void element.setAttribute("lang", locale) })
        .on('meta[property="og:locale"]', set(REGIONS[locale]))
        .on("title", { element: (element) => void element.setInnerContent(fullTitle) })
        .on('meta[property="og:site_name"]', set(SITE.name))
        .on('meta[property="og:title"]', set(fullTitle))
        .on('meta[name="description"], meta[property="og:description"]', set(description ?? SITE.description[locale]))
        .on("head", { element: (element) => void element.append(head.join("\n"), { html: true }) })
        .on("#app", {
            element: (element) => void element.setInnerContent(body ?? "", { html: true }),
        })
        .transform(template);
}

/** Tells a phone how the site looks on its home screen, where the icon has room for any shape around it. */
const manifest = () => ({
    name: SITE.name,
    short_name: SITE.name,
    description: SITE.description[SOURCE],
    lang: "vi",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    icons: ["any", "maskable"].map((purpose) => ({
        src: `/${ICONS[1]}`,
        sizes: "512x512",
        type: "image/png",
        purpose,
    })),
});

export async function writePages(metafile: BuildMetafile): Promise<number> {
    const template = await Bun.file(`${DIST}/index.html`).text();
    const published = readPublished();
    const { addresses, draw, pagePaths, shownAt } = await loadServer();
    const pages: (PageFile & { folder: string })[] = [];
    const listed: string[] = [];
    const missing = published.lessons.filter(({ path }) => !pagePaths.includes(addressOf(path)));

    if (missing.length) {
        throw new Error(`No page for ${missing.map(({ path }) => path).join(", ")}`);
    }

    for (const each of pagePaths) {
        const path = shownAt(each);
        const drawn: (Awaited<ReturnType<Server["draw"]>> & { locale: Locale })[] = [];

        // The language is one for the whole module, so the pages are drawn one after the other.
        for (const locale of LOCALES) {
            drawn.push({ ...(await draw(path, locale)), locale });
        }

        const written = drawn.filter(({ isTranslated }) => isTranslated).map(({ locale }) => locale);

        const others = Object.fromEntries(written.map((locale) => [locale, addresses[locale][path] ?? ""]));

        for (const { page, body, rest, isTranslated, locale } of drawn) {
            const own = isTranslated ? locale : SOURCE;
            // The description a writer gave is in the original language only.
            const described = page && own !== SOURCE ? { ...page, description: undefined } : page;

            pages.push({
                folder: addresses[locale][each] ?? "",
                // Until somebody translates a page, the original is the one to be found.
                path: addresses[own][path] ?? "",
                locale: own,
                others: written.length > 1 ? others : {},
                // The home page goes by the name of the site and is described by it.
                title: path ? page?.banner : undefined,
                description: path && described ? descriptionOf(described) : undefined,
                body: withRest(body, restOf(rest, locale)),
                scripts: scriptsOf(metafile, path),
            });
        }

        if (each === path) {
            listed.push(...Object.values(others));
        }
    }

    const locations = listed.map((address) => `  <url><loc>${urlOf(address)}</loc></url>`);

    // Only stands in for a page that cannot be opened without internet.
    pages.push({ folder: "offline", path: "offline" });

    for (const page of pages) {
        mkdirSync(`${DIST}/${page.folder}`, { recursive: true });
        await Bun.write(`${DIST}/${page.folder}/index.html`, fill(template, page));
    }

    // Cloudflare shows this file for an address that does not exist, however deep it is.
    await Bun.write(`${DIST}/404.html`, fill(template, {}));

    // Studio asks for these files from its own address, to tell when a page is online and what the site has.
    await Bun.write(`${DIST}/release.json`, JSON.stringify(revisionsOf(published)));
    await Bun.write(`${DIST}/totals.json`, JSON.stringify(totalsIn(published)));
    await Bun.write(`${DIST}/addresses.json`, JSON.stringify(addresses));

    // A chunk or a picture changes its name with its content, so a browser may keep it for good.
    await Bun.write(
        `${DIST}/_headers`,
        `/*
  Content-Security-Policy: ${policyOf(template, { connect: [new URL(STUDIO_URL).origin], isFramed: true })}
  Referrer-Policy: strict-origin-when-cross-origin
  X-Content-Type-Options: nosniff
  Permissions-Policy: camera=(), microphone=(), geolocation=()
/chunk-*
  Cache-Control: public, max-age=31536000, immutable
/*.webp
  Cache-Control: public, max-age=31536000, immutable
/release.json
  Access-Control-Allow-Origin: *
  Cache-Control: no-store
/totals.json
  Access-Control-Allow-Origin: *
  Cache-Control: no-cache
/addresses.json
  Access-Control-Allow-Origin: *
  Cache-Control: no-cache
`,
    );

    await Bun.write(
        `${DIST}/sitemap.xml`,
        `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${locations.join("\n")}
</urlset>
`,
    );
    await Bun.write(`${DIST}/${MANIFEST}`, JSON.stringify(manifest()));

    for (const picture of [SHARE_PICTURE, ...ICONS]) {
        await Bun.write(`${DIST}/${picture}`, Bun.file(`./src/${picture}`));
    }

    return pages.length;
}
