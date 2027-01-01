// Turns a lesson into the document of one language and back. The other languages ride along.
import type { Attrs, Mark, Node } from "prosemirror-model";
import type { Place, Run } from "../lib/content/types.ts";
import { hasVietnamese } from "../lib/text.ts";
import { STILL } from "../lib/content/motion.ts";
import { PLACEHOLDER } from "../lib/content/values.ts";
import { LOCALES, SOURCE, localized, type Locale, type Localized } from "../lib/types.ts";
import {
    captionOf,
    type CubeBlock,
    type Lesson,
    type LessonBlock,
    type LessonItem,
    type WidgetBlock,
    type Words,
} from "./shared/lessons.ts";
import { marks, nodes, schema } from "./schema.ts";
import { WIDGETS, lacksWords } from "./shared/forms.ts";
import { textIn } from "./shared/pages.ts";

/** The text of a block in the languages that are not shown, as far as somebody wrote it. */
export type Other = Partial<Localized<Run[]>>;

/** Returns nothing rather than an empty object, so that one look tells whether there is other text. */
export const otherFrom = (textOf: (locale: Locale) => Run[] | null | undefined): Other | null => {
    const texts = LOCALES.flatMap((locale) => {
        const runs = textOf(locale);

        return runs ? [[locale, runs]] : [];
    });

    return texts.length ? Object.fromEntries(texts) : null;
};

const otherThan = (shown: Locale, words: Words): Other | null =>
    otherFrom((locale) => (locale === shown ? null : words[locale]));

/** Changes the text of a block in each of its other languages. */
export const mapOther = (other: Other | null, change: (runs: Run[], locale: Locale) => Run[]): Other | null =>
    other && otherFrom((locale) => other[locale] && change(other[locale], locale));

function marksOf({ bold, italic, color, href }: Run): Mark[] {
    return [
        ...(href ? [marks.link.create({ href })] : []),
        ...(color ? [marks.color.create({ color })] : []),
        ...(bold ? [marks.strong.create()] : []),
        ...(italic ? [marks.em.create()] : []),
    ];
}

const inline = (runs: Run[]): Node[] =>
    runs.flatMap((run) =>
        run.value
            ? [nodes.value.create({ name: run.value }, null, marksOf(run))]
            : run.text
                  .split(/(\n)/)
                  .filter(Boolean)
                  .map((text) => (text === "\n" ? nodes.hard_break.create() : schema.text(text, marksOf(run)))),
    );

const contentIn = (locale: Locale, words: Words): Node[] => inline(textIn(locale, words));

const paragraph = (locale: Locale, words: Words, attrs: Attrs = {}): Node =>
    nodes.paragraph.create({ ...attrs, other: otherThan(locale, words) }, contentIn(locale, words));

function listOf(locale: Locale, ordered: boolean, order: number, items: LessonItem[]): Node {
    const content = items.map((item) =>
        nodes.list_item.create(null, [
            paragraph(locale, item),
            ...(item.children ? [listOf(locale, item.children.ordered, 1, item.children.items)] : []),
        ]),
    );

    return ordered ? nodes.ordered_list.create({ order }, content) : nodes.bullet_list.create(null, content);
}

function nodeOf(locale: Locale, block: LessonBlock): Node {
    switch (block.type) {
        case "heading":
            return nodes.heading.create(
                { level: block.level, id: block.id, align: block.align, other: otherThan(locale, block) },
                contentIn(locale, block),
            );
        case "paragraph":
            return paragraph(locale, block, { look: block.look, color: block.color, align: block.align });
        case "list":
            return listOf(locale, block.ordered, block.start, block.items);
        case "image":
        case "embed":
            return nodes[block.type].create({ ...block });
        case "grid":
            return nodes.grid.create(
                null,
                block.cubes.map((cube) => nodes.cube.create({ ...cube })),
            );
        case "widget":
            return nodes.widget.create({ kind: block.kind, data: block.data });
        case "columns": {
            const { widths, order, look, places, motion } = block;

            return nodes.columns.create(
                { widths, order, look, places, motion },
                block.columns.map(({ blocks }) => nodes.column.create(null, nodesOf(locale, blocks))),
            );
        }
    }
}

/** Turns blocks into nodes, or into an empty line to write in when there are none. */
const nodesOf = (locale: Locale, blocks: LessonBlock[]): Node[] =>
    blocks.length ? blocks.map((block) => nodeOf(locale, block)) : [nodes.paragraph.create()];

export const documentOf = (
    locale: Locale,
    blocks: LessonBlock[],
    names: Partial<Pick<Lesson, "title" | "banner" | "description" | "color" | "layout" | "credits">> = {},
): Node => nodes.doc.create({ ...names, locale }, nodesOf(locale, blocks));

/** Lists the fields in one order, because runs are compared as text. */
function runOf({ text, bold, italic, color, href, value }: Run): Run {
    return {
        text,
        ...(bold ? { bold } : {}),
        ...(italic ? { italic } : {}),
        ...(color ? { color } : {}),
        ...(href ? { href } : {}),
        ...(value ? { value } : {}),
    };
}

export function runsOf(node: Node): Run[] {
    const runs: Run[] = [];

    node.forEach((child) => {
        if (child.type === nodes.hard_break) {
            return void runs.push({ text: "\n" });
        }

        const find = (name: string) => child.marks.find((mark) => mark.type.name === name);

        runs.push(
            runOf({
                text: child.type === nodes.value ? PLACEHOLDER : (child.text ?? ""),
                bold: Boolean(find("strong")),
                italic: Boolean(find("em")),
                color: find("color")?.attrs.color,
                href: find("link")?.attrs.href,
                value: child.attrs.name,
            }),
        );
    });

    return runs;
}

/** Writes runs as the document holds them, with each break apart and equal neighbours joined. */
const comparable = (runs: Run[]): string => JSON.stringify(runsOf(schema.node("paragraph", null, inline(runs))));

const isBlank = (node: Node): boolean => !node.textContent.trim();

/** Emptying a translation leaves the original, while an empty original is deleted with all of its translations. */
export const isGone = (locale: Locale, node: Node): boolean =>
    isBlank(node) && (locale === SOURCE || !node.attrs.other);

function wordsOf(shown: Locale, node: Node): Words {
    const own = isBlank(node) ? null : runsOf(node);
    const words: Other = { ...(node.attrs.other as Other | null), ...(own ? { [shown]: own } : {}) };
    const original = words[SOURCE] ?? own;
    const same = original && comparable(original);

    // Text nobody has translated is stored once, so that every translation follows its changes.
    return localized((locale) => {
        const runs = words[locale];

        return locale === SOURCE ? original : runs && comparable(runs) !== same ? runs : null;
    });
}

function itemsOf(locale: Locale, list: Node): LessonItem[] {
    return children(list).flatMap((item): LessonItem[] => {
        const [text, inner] = children(item);

        if (!text) {
            return [];
        }

        const deeper = inner ? itemsOf(locale, inner) : [];

        if (isGone(locale, text)) {
            return deeper;
        }

        return [
            {
                ...wordsOf(locale, text),
                ...(deeper.length
                    ? {
                          children: {
                              ordered: inner?.type === nodes.ordered_list,
                              // The lesson format holds two levels, so a deeper pasted one joins the second.
                              items: deeper.flatMap(({ children: rest, ...words }) => [words, ...(rest?.items ?? [])]),
                          },
                      }
                    : {}),
            },
        ];
    });
}

export const children = (node: Node): Node[] => Array.from({ length: node.childCount }, (_, i) => node.child(i));

export const widgetOf = ({ attrs: { kind, data } }: Node) => ({ type: "widget", kind, data }) as WidgetBlock;

/** Lists every cube of a lesson that is being edited. */
export function cubesIn(doc: Node): CubeBlock[] {
    const cubes: CubeBlock[] = [];

    doc.descendants((node) => {
        if (node.type === nodes.cube) {
            cubes.push(cubeOf(node));
        }
    });

    return cubes;
}

export const cubeOf = (node: Node): CubeBlock => ({ type: "cube", ...node.attrs }) as CubeBlock;

const alignOf = ({ align }: Attrs) => (align ? { align } : {});

/** Reads the document or a column back into blocks, leaving out those with nothing in them. */
export function blocksOf(locale: Locale, frame: Node): LessonBlock[] {
    return children(frame).flatMap((node): LessonBlock[] => {
        const { attrs } = node;

        switch (node.type) {
            case nodes.heading:
                if (isGone(locale, node)) {
                    return [];
                }

                return [
                    { type: "heading", level: attrs.level, id: attrs.id, ...alignOf(attrs), ...wordsOf(locale, node) },
                ];
            case nodes.paragraph:
                if (isGone(locale, node)) {
                    return [];
                }

                return [
                    {
                        type: "paragraph",
                        look: attrs.look,
                        ...(attrs.color ? { color: attrs.color } : {}),
                        ...alignOf(attrs),
                        ...wordsOf(locale, node),
                    },
                ];
            case nodes.bullet_list:
            case nodes.ordered_list: {
                const items = itemsOf(locale, node);
                const ordered = node.type === nodes.ordered_list;

                return items.length ? [{ type: "list", ordered, start: attrs.order ?? 1, items }] : [];
            }
            case nodes.image:
                return [
                    {
                        type: "image",
                        file: attrs.file,
                        alt: attrs.alt,
                        size: attrs.size,
                        ...alignOf(attrs),
                        ...captionOf(attrs),
                    },
                ];
            case nodes.embed:
                return [{ type: "embed", src: attrs.src, openUrl: attrs.openUrl, ...captionOf(attrs) }];
            case nodes.widget:
                return [widgetOf(node)];
            case nodes.columns:
                return [
                    {
                        type: "columns",
                        widths: attrs.widths,
                        ...(attrs.order ? { order: attrs.order } : {}),
                        ...(attrs.look ? { look: attrs.look } : {}),
                        ...(attrs.places?.some((place: Place) => place !== "start") ? { places: attrs.places } : {}),
                        // Always written, since columns without it are from before it could be chosen.
                        motion: attrs.motion ?? STILL,
                        columns: children(node).map((column) => ({ blocks: blocksOf(locale, column) })),
                    },
                ];
            default:
                return [{ type: "grid", cubes: children(node).map(cubeOf) }];
        }
    });
}

/** Tells whether readers of a translation see the original here. */
export function lacksTranslation(locale: Locale, node: Node): boolean {
    if (node.type === nodes.cube) {
        const { fields, titles } = cubeOf(node);

        return !titles[locale] && hasVietnamese(fields.title ?? "");
    }

    if (node.type === nodes.widget) {
        const { kind, data } = widgetOf(node);

        return lacksWords(locale, WIDGETS[kind], data);
    }

    if (node.type === nodes.image || node.type === nodes.embed) {
        const { caption } = node.attrs;

        return !caption[locale].trim() && hasVietnamese(caption[SOURCE]);
    }

    if (!("other" in node.attrs) || !hasVietnamese(node.textContent)) {
        return false;
    }

    const original = (node.attrs.other as Other | null)?.[SOURCE];

    return !original || comparable(runsOf(node)) === comparable(original);
}
