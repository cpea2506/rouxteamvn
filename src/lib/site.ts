import indexData from "../content/app/index.json";
import { PAGES, SEARCH } from "../content/app/pages.ts";
import { pageIn, type PageBundle } from "./content/translations.ts";
import { trainerCasesOf, type TrainerCase } from "./content/trainer.ts";
import type { PracticeSet } from "./content/widgets.ts";
import type { NavNode, Page, SearchEntry, SiteIndex } from "./content/types.ts";
import { present } from "./content/present.ts";
import { i18n } from "./i18n.svelte.ts";
import type { OutlineItem } from "./Outline.svelte";
import { nameAddresses } from "./router.svelte.ts";
import { figuresIn, flat } from "./content/figures.ts";
import type { SavedCubes } from "./widgets/site.ts";
import { sectionColor, sectionOf } from "./sections.ts";
import { isListed, plainText } from "./text.ts";
import { SOURCE, localized, type Locale, type Localized } from "./types.ts";

const index = indexData as unknown as SiteIndex;

export const { addresses } = index;
nameAddresses(addresses, true);

const titleIn = (locale: Locale, path: string): string | undefined =>
    index.titles[locale][path] ?? index.titles[SOURCE][path];

const titled = (locale: Locale, nodes: NavNode[]): NavNode[] =>
    nodes.map((node) => ({
        ...node,
        title: titleIn(locale, node.path) ?? node.title,
        children: titled(locale, node.children),
    }));

const NAVS = localized((locale) => titled(locale, index.nav));

export const { settings, favourites: favouritesPath } = index;
export const nav = (): NavNode[] => NAVS[i18n.locale];
/** Paths of all pages, where the home page has none and the ones outside the menu come last. */
export const pagePaths: readonly string[] = [...new Set([...index.order, ...Object.keys(index.titles[SOURCE])])];
export const hasPage = (path: string): boolean => Object.hasOwn(PAGES, path);
/** Returns the page that an address shows, which for one without content is the first lesson under it. */
export const shownAt = (path: string): string => (hasPage(path) ? (index.leads[path] ?? path) : path);
/** Returns the name of a lesson in the language of the reader. */
export const titleOf = (path: string): string => titleIn(i18n.locale, path) ?? path;

/** Lists the lessons in the order they are read, without exercises and what only holds other lessons. */
export const lessonPaths: readonly string[] = index.order;

export const learnableIdsOf = (path: string): readonly string[] => index.learnable[path] ?? [];

// The search lists are the largest data, so each loads when it is first searched. The language is
// read before the await, so an effect calling this reruns when the language changes.
export async function loadSearchIndex(): Promise<SearchEntry[]> {
    const list = await SEARCH[i18n.locale]!();

    return list.default as SearchEntry[];
}

const bundles = new Map<string, Promise<PageBundle>>();

/** Loads a page with its translations once and reuses it, or returns nothing for an unknown path. */
export function loadBundle(path: string): Promise<PageBundle | undefined> {
    if (!hasPage(path)) {
        return Promise.resolve(undefined);
    }

    let bundle = bundles.get(path);

    if (!bundle) {
        bundle = PAGES[path]!().then((module) => module.default as PageBundle);
        // A failed download must not stay cached, or the page could never load again.
        bundle.catch(() => bundles.delete(path));
        bundles.set(path, bundle);
    }

    return bundle;
}

const localizedPages = new WeakMap<PageBundle, Partial<Localized<Page>>>();

/** Returns a page in the language of the reader, which stays the same object as long as both do. */
export function pageOf(bundle: PageBundle): Page {
    const { locale } = i18n;
    const pages = localizedPages.get(bundle) ?? {};

    localizedPages.set(bundle, pages);

    return (pages[locale] ??= pageIn(locale, bundle));
}

interface PageLink {
    path: string;
    title: string;
}

export function neighbours(path: string): { previous?: PageLink; next?: PageLink } {
    const position = index.order.indexOf(path);

    const link = (target: string | undefined): PageLink | undefined =>
        target ? { path: target, title: titleOf(target) } : undefined;

    return {
        previous: position > 0 ? link(index.order[position - 1]) : undefined,
        next: position >= 0 ? link(index.order[position + 1]) : undefined,
    };
}

function findNode(nodes: NavNode[], path: string): NavNode | undefined {
    for (const node of nodes) {
        const found = node.path === path ? node : findNode(node.children, path);

        if (found) {
            return found;
        }
    }

    return undefined;
}

/** Returns the lessons right under a page. */
export const lessonsUnder = (path: string): NavNode[] => findNode(nav(), path)?.children ?? [];

export function ancestors(path: string): NavNode[] {
    const result: NavNode[] = [];
    const parts = path.split("/");

    for (let i = 1; i < parts.length; i += 1) {
        const node = findNode(nav(), parts.slice(0, i).join("/"));

        if (node) {
            result.push(node);
        }
    }

    return result;
}

/** Returns the headings of a page that readers can jump to. */
export const outlineOf = (page: Page): OutlineItem[] =>
    flat(present(page)).flatMap((block): OutlineItem[] => {
        if (block.type !== "heading" || block.level === 1 || !isListed(plainText(block.runs))) {
            return [];
        }

        return [{ id: block.id, title: plainText(block.runs), level: block.level }];
    });

/** Returns the colour of the section a page belongs to. */
export const accentOf = (path: string): string => sectionColor(index.colors[sectionOf(path)]);

/** Loads the cubes with these ids by page. The language is read first, so an effect runs again with it. */
export async function loadCubes(ids: ReadonlySet<string>): Promise<SavedCubes[]> {
    const paths = pagePaths.filter((path) => learnableIdsOf(path).some((id) => ids.has(id)));
    const titles = paths.map(titleOf);
    const loaded = await Promise.all(paths.map(loadBundle));

    return loaded.flatMap((bundle, i) =>
        bundle
            ? [
                  {
                      path: paths[i] ?? "",
                      title: titles[i] ?? "",
                      figures: figuresIn(pageOf(bundle).blocks).filter(({ id }) => ids.has(id)),
                  },
              ]
            : [],
    );
}

export async function loadTrainerCases({ source, groups }: PracticeSet): Promise<TrainerCase[]> {
    const bundle = await loadBundle(source);

    return bundle ? trainerCasesOf(bundle.page, groups) : [];
}
