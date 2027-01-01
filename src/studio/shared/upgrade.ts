// Reads pages the way they are written now, so no copy in the database has to change with the code.
import { flat } from "../../lib/content/figures.ts";
import { STILL, type Motion } from "../../lib/content/motion.ts";
import { plain } from "../../lib/content/runs.ts";
import { REPORT_LINK } from "../../lib/report.ts";
import type { ColumnLook, ColumnOrder, Run } from "../../lib/content/types.ts";
import type { ButtonLink } from "../../lib/content/widgets.ts";
import { SOURCE, localized, type Localized } from "../../lib/types.ts";
import type { Captioned, CubeBlock, LessonBlock, LessonItem, WidgetBlock, Words } from "./lessons.ts";
import { WIDGETS, tidiedAll } from "./forms.ts";
import { textIn, type Stored } from "./pages.ts";

/** Joins the two lists of links from the time when the menu also stood in the top bar. */
export const withMenu = ({ bar, more, ...rest }: Record<string, unknown>): Record<string, unknown> =>
    bar || more ? { ...rest, menu: [bar, more].flatMap((links) => links ?? []) } : rest;

/** What covers did before their motion could be chosen. */
const COVER: Motion = { ...STILL, kind: "move" };

/** Reports went to GitHub before Studio had a place for them. */
const linkOf = (href: string): string => (href.endsWith("/issues/new") ? REPORT_LINK : href);

interface LinkText {
    text: string;
    href: string;
    isBold: boolean;
}

/** Lists the links of a line of buttons, or nothing when other words stand between them. */
function linksIn(runs: Run[] | null): LinkText[] | undefined {
    const links: LinkText[] = [];

    for (const [i, { text, href, bold }] of (runs ?? []).entries()) {
        const last = links.at(-1);

        if (!href) {
            if (text.trim()) {
                return undefined;
            }
        } else if (last && runs?.[i - 1]?.href === href) {
            last.text += text;
            last.isBold ||= Boolean(bold);
        } else {
            links.push({ text, href, isBold: Boolean(bold) });
        }
    }

    return links.length ? links : undefined;
}

/** Turns a paragraph whose links looked like buttons into real ones, unless it holds other words too. */
function buttonsOf(paragraph: Extract<LessonBlock, { type: "paragraph" }>): LessonBlock {
    const own = linksIn(textIn(SOURCE, paragraph));
    const translated = localized((locale) => (paragraph[SOURCE] ? linksIn(paragraph[locale]) : undefined));

    if (!own) {
        return { ...paragraph, look: null };
    }

    const items = own.map(({ text, href, isBold }, i): ButtonLink => ({
        label: {
            ...localized((locale) =>
                translated[locale]?.length === own.length ? (translated[locale][i]?.text.trim() ?? "") : "",
            ),
            [SOURCE]: text.trim(),
        },
        href: linkOf(href),
        style: isBold ? "filled" : "outlined",
        hasArrow: isBold,
        align: "center",
    }));

    return { type: "widget", kind: "buttons", data: { items } };
}

const isNumber = (block: LessonBlock): boolean =>
    block.type === "paragraph" && block.look === "big" && /^[\d.,\s]+$/.test(plain(textIn(SOURCE, block)));

type Columns = Extract<LessonBlock, { type: "columns" }>;

function columnsOf({ look, order, motion, ...columns }: Columns): Columns {
    const blocks = columns.columns.map((column) => ({ blocks: column.blocks.map(blockOf) }));
    // The way columns stand was a look of them, next to the grounds.
    const former = look as ColumnLook | ColumnOrder | undefined;
    const isOrder = former === "rows" || former === "steps";

    const before = {
        ...(look === "stage" ? COVER : STILL),
        counts: flat(blocks.flatMap((each) => each.blocks)).some(isNumber),
    };

    return {
        ...columns,
        ...(isOrder || order ? { order: isOrder ? former : order } : {}),
        ...(look && !isOrder ? { look } : {}),
        motion: motion ?? before,
        columns: blocks,
    };
}

function widgetOf(widget: WidgetBlock): WidgetBlock {
    const tidied = { ...widget, data: tidiedAll(WIDGETS[widget.kind], widget.data) } as WidgetBlock;

    return tidied.kind === "buttons"
        ? {
              ...tidied,
              data: { ...tidied.data, items: tidied.data.items.map((item) => ({ ...item, href: linkOf(item.href) })) },
          }
        : tidied;
}

/** Cubes held the title of one translation, before there could be more, and lines for their algorithms. */
type FormerCube = CubeBlock & { enTitle?: string; enAlgs?: unknown; algTexts?: unknown };

const cubeOf = ({ enTitle, enAlgs: _, algTexts: __, ...cube }: FormerCube): CubeBlock => ({
    ...cube,
    titles: cube.titles ?? (enTitle ? { en: enTitle } : {}),
});

/** Adds the languages that came after a text was kept. */
const named = (text: Localized<string>): Localized<string> => localized((locale) => text[locale] ?? text[SOURCE]);

/** Leaves the languages that came after a text was kept empty, where the original shows instead. */
const filled = (text: Localized<string>): Localized<string> => localized((locale) => text[locale] ?? "");

const captioned = <T extends Captioned>(block: T): T =>
    block.caption ? { ...block, caption: filled(block.caption) } : block;

const worded = <T extends Words>(text: T): T => ({ ...text, ...localized((locale) => text[locale] ?? null) });

const itemOf = (item: LessonItem): LessonItem => ({
    ...worded(item),
    ...(item.children && { children: { ...item.children, items: item.children.items.map(worded) } }),
});

function blockOf(block: LessonBlock): LessonBlock {
    switch (block.type) {
        case "heading":
            return worded(block);
        case "paragraph":
            return (block.look as string | null) === "buttons" ? buttonsOf(block) : worded(block);
        case "list":
            return { ...block, items: block.items.map(itemOf) };
        case "image":
            return { ...captioned(block), alt: filled(block.alt) };
        case "embed":
            return captioned(block);
        case "grid":
            return { ...block, cubes: block.cubes.map(cubeOf) };
        case "columns":
            return columnsOf(block);
        case "widget":
            return Object.hasOwn(WIDGETS, block.kind) ? widgetOf(block) : block;
        default:
            return block;
    }
}

/** Returns a page as it would be kept today, and one that already is as it stands. */
export const upgraded = (page: Stored): Stored => ({
    ...page,
    title: named(page.title),
    banner: named(page.banner),
    // A page without a way to report mistakes is no lesson, such as the home page.
    credits: page.credits ?? { isShown: !page.layout?.hides?.includes("report"), creator: "", maintainer: "" },
    blocks: page.blocks.map(blockOf),
});

/** Reads a copy of a page from the database. */
export const storedFrom = (content: string): Stored => upgraded(JSON.parse(content) as Stored);
