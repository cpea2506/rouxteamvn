import type { DisplayBlock, List, NavNode, Page, Run, SearchEntry } from "../../src/lib/content/types.ts";
import { flat } from "../../src/lib/content/figures.ts";
import { plain, plainText } from "../../src/lib/content/runs.ts";
import { normalizeText } from "../../src/lib/text.ts";
import { parentOf } from "../../src/studio/shared/lessons.ts";

const ALG_SEPARATOR = "  |  ";

const itemsOf = ({ items, children }: List): Run[][] =>
    items.flatMap((item, i) => [item, ...(children?.[i]?.items ?? [])]);

export function searchEntries(path: string, title: string, all: DisplayBlock[]): SearchEntry[] {
    const blocks = flat(all);

    const pageText = blocks
        .flatMap((b) => {
            switch (b.type) {
                case "paragraph":
                    return [plainText(b.runs)];
                case "list":
                    return itemsOf(b).map(plainText);
                case "image":
                case "embed":
                    return b.caption ?? [];
                default:
                    return [];
            }
        })
        .join(" ");

    const entries: SearchEntry[] = [
        {
            id: `page:${path}`,
            kind: "page",
            title,
            context: "",
            path,
            anchor: "",
            haystack: normalizeText(`${title} ${pageText}`),
        },
    ];

    const algEntry = (id: string, heading: string, caption: string, figure: FigureLike) => ({
        id: `alg:${id}`,
        kind: "alg" as const,
        title: caption ? `${heading} · ${caption}` : heading,
        context: figure.algs.map((a) => a.text).join(ALG_SEPARATOR),
        path,
        anchor: id,
        haystack: normalizeText([heading, caption, ...figure.algs.map((a) => a.alg)].filter(Boolean).join(" ")),
    });

    let heading = title;

    for (const block of blocks) {
        if (block.type === "heading") {
            heading = plainText(block.runs);

            entries.push({
                id: `section:${path}#${block.id}`,
                kind: "section",
                title: heading,
                context: title,
                path,
                anchor: block.id,
                haystack: normalizeText(heading),
            });
        } else if (block.type === "gallery") {
            for (const figure of block.figures.filter((f) => f.algs.length)) {
                entries.push(algEntry(figure.id, heading, "", figure));
            }
        } else if (block.type === "figure" && block.algs.length) {
            entries.push(algEntry(block.id, heading, plainText(block.title), block));
        }
    }

    return entries;
}

interface FigureLike {
    algs: { text: string; alg: string }[];
}

export class SiteBuilder {
    readonly pages: Record<string, Page> = {};
    readonly search: SearchEntry[] = [];

    add(page: Page): void {
        this.pages[page.path] = page;

        // The home page leads to everything else and explains nothing itself.
        if (page.path) {
            this.search.push(...searchEntries(page.path, page.title, page.blocks));
        }
    }
}

/** Makes the menu. A lesson sits under the one its path starts with. */
export function buildNav(pages: Record<string, Page>, menu: string[]): { nav: NavNode[]; order: string[] } {
    const nodes = new Map<string, NavNode>(
        menu.map((path) => {
            const page = pages[path];

            if (!page) {
                throw new Error(`The menu lists ${path}, which has no page`);
            }

            return [path, { path, title: page.title, children: [] }];
        }),
    );

    const roots: NavNode[] = [];

    for (const [path, node] of nodes) {
        const parent = nodes.get(parentOf(path));

        if (parent) {
            parent.children.push(node);
        } else {
            roots.push(node);
        }
    }

    const order: string[] = [];

    const visit = (node: NavNode) => {
        order.push(node.path);
        node.children.forEach(visit);
    };

    roots.forEach(visit);

    return { nav: roots, order };
}

const isBlank = ({ blocks }: Page): boolean =>
    blocks.every((block) => block.type === "paragraph" && !plain(block.runs).trim());

/** Finds the pages without content, which only hold other lessons, and where each of them leads. */
export function leadsOf(nav: NavNode[], pages: Record<string, Page>): Record<string, string> {
    const filled = ({ path, children }: NavNode): string | undefined =>
        pages[path] && !isBlank(pages[path]) ? path : children.map(filled).find((found) => found !== undefined);

    const found = (nodes: NavNode[]): [string, string][] =>
        nodes.flatMap((node) => {
            const to = filled(node);

            return [...(to && to !== node.path ? [[node.path, to] as [string, string]] : []), ...found(node.children)];
        });

    return Object.fromEntries(found(nav));
}
