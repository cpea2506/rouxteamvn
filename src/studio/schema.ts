import { Schema, type DOMOutputSpec, type Node } from "prosemirror-model";
import { isCubeFields } from "../lib/content/case.ts";
import { boxStyle, shade } from "../lib/content/palette.ts";
import {
    ALIGNS,
    COLUMN_LOOKS,
    COLUMN_ORDERS,
    COLUMN_WIDTHS,
    IMAGE_SIZES,
    MAX_COLUMNS,
    PLACES,
} from "../lib/content/types.ts";
import { columnsClass, columnsStyle, rowClasses } from "../lib/content/figures.ts";
import { PLACEHOLDER, isSiteValue } from "../lib/content/values.ts";
import { isWidgetKind } from "../lib/content/widgets.ts";
import { isColor, isEmbed, isFields, isId, isLink, isOneOf, isPictureFile, isRun, isWebAddress } from "./safe.ts";
import { MOTION, WIDGETS, hasWrongText } from "./settings.ts";
import { SOURCE, isLocale, localized } from "../lib/types.ts";

/** Runs of the other languages, kept on the block so moving, copying and undo carry them along. */
const other = { default: null };

/** Tells a half of a split block, whose translation stayed whole on the other half. */
const isHalf = { default: false };

const readJson = (element: HTMLElement, name: string): unknown => {
    try {
        return JSON.parse(element.dataset[name] ?? "null");
    } catch {
        return null;
    }
};

const json = (value: unknown): string => JSON.stringify(value);

/** Reads the other languages of a copied block, which any website can write on what is pasted. */
const readOther = (element: HTMLElement): unknown => {
    const other = readJson(element, "other");

    const isSafe =
        isFields(other) &&
        Object.entries(other).every(([locale, runs]) => isLocale(locale) && Array.isArray(runs) && runs.every(isRun));

    return isSafe ? other : null;
};

const readAlign = ({ dataset: { align } }: HTMLElement): string | null => ALIGNS.find((each) => each === align) ?? null;

const isColumnsStyle = ({ widths, order, look, places, motion }: Record<string, unknown>): boolean =>
    Array.isArray(widths) &&
    widths.every((width) => COLUMN_WIDTHS.some((each) => each === width)) &&
    isOneOf(order, COLUMN_ORDERS) &&
    isOneOf(look, COLUMN_LOOKS) &&
    (!places || (Array.isArray(places) && places.every((place) => PLACES.some((each) => each === place)))) &&
    (!motion || !hasWrongText(MOTION, motion));

/** Writes all attributes on the element, so a copied block arrives as it left. */
const whole = (name: string, isSafe: (attrs: Record<string, unknown>) => boolean) => ({
    parseDOM: [
        {
            tag: `div[data-${name}]`,
            getAttrs: (element: HTMLElement) => {
                const attrs = readJson(element, name);

                return isFields(attrs) && isSafe(attrs) && attrs;
            },
        },
    ],
    toDOM: (node: Node): DOMOutputSpec => ["div", { [`data-${name}`]: json(node.attrs) }],
});

export const schema = new Schema({
    nodes: {
        // Names and language are part of the document, so undo covers them like the text.
        doc: {
            content: "(block | columns)+",
            attrs: {
                locale: { default: SOURCE },
                title: { default: localized(() => "") },
                banner: { default: localized(() => "") },
                layout: { default: null },
                credits: { default: null },
                color: { default: "" },
                description: { default: "" },
            },
        },
        paragraph: {
            group: "block",
            content: "inline*",
            attrs: { look: { default: null }, color: { default: null }, align: { default: null }, other, isHalf },
            parseDOM: [
                {
                    tag: "p",
                    getAttrs: (element) => ({
                        look: element.dataset.look || null,
                        color: isColor(element.dataset.tone) ? element.dataset.tone : null,
                        align: readAlign(element),
                        other: readOther(element),
                    }),
                },
            ],
            toDOM: ({ attrs }) => [
                "p",
                {
                    class:
                        [attrs.look && `look-${attrs.look} ${attrs.look}`, attrs.align].filter(Boolean).join(" ") ||
                        null,
                    style: boxStyle(attrs.color),
                    "data-look": attrs.look,
                    "data-tone": attrs.color,
                    "data-align": attrs.align,
                    "data-other": attrs.other && json(attrs.other),
                },
                0,
            ],
        },
        heading: {
            group: "block",
            content: "inline*",
            attrs: { level: { default: 2 }, id: { default: "" }, align: { default: null }, other, isHalf },
            defining: true,
            parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({
                tag: `h${level}`,
                getAttrs: (element: HTMLElement) => ({
                    // Only a title made here stays one, since every other page has its own.
                    level: Math.min(4, Math.max(element.dataset.title === undefined ? 2 : 1, level)),
                    align: readAlign(element),
                    other: readOther(element),
                }),
            })),
            toDOM: ({ attrs }) => [
                `h${attrs.level}`,
                {
                    class: attrs.align,
                    "data-title": attrs.level === 1 ? "" : null,
                    "data-align": attrs.align,
                    "data-other": attrs.other && json(attrs.other),
                },
                0,
            ],
        },
        bullet_list: {
            group: "block list",
            content: "list_item+",
            parseDOM: [{ tag: "ul" }],
            toDOM: () => ["ul", 0],
        },
        ordered_list: {
            group: "block list",
            content: "list_item+",
            attrs: { order: { default: 1 } },
            parseDOM: [{ tag: "ol", getAttrs: (element) => ({ order: (element as HTMLOListElement).start || 1 }) }],
            toDOM: ({ attrs }) => ["ol", { start: attrs.order === 1 ? null : attrs.order }, 0],
        },
        list_item: {
            content: "paragraph list?",
            defining: true,
            parseDOM: [{ tag: "li" }],
            toDOM: () => ["li", 0],
        },
        image: {
            group: "block",
            attrs: {
                file: {},
                alt: { default: localized(() => "") },
                size: { default: null },
                align: { default: null },
            },
            atom: true,
            draggable: true,
            ...whole(
                "picture",
                ({ file, alt, size, align }) =>
                    isPictureFile(file) && isFields(alt) && isOneOf(size, IMAGE_SIZES) && isOneOf(align, ALIGNS),
            ),
        },
        embed: {
            group: "block",
            attrs: { src: {}, openUrl: { default: "" } },
            atom: true,
            draggable: true,
            ...whole("embed", ({ src, openUrl }) => isEmbed(src) && (!openUrl || isWebAddress(openUrl))),
        },
        grid: {
            group: "block",
            // May be empty for a moment, or the library would fill it with a cube of its own.
            content: "cube*",
            parseDOM: [{ tag: "div[data-grid]" }],
            toDOM: () => ["div", { "data-grid": "" }, 0],
        },
        // Outside the group of the other blocks, so it can never be put inside itself.
        columns: {
            content: `column{1,${MAX_COLUMNS}}`,
            attrs: {
                widths: {},
                order: { default: null },
                look: { default: null },
                places: { default: null },
                motion: { default: null },
            },
            isolating: true,
            parseDOM: [
                {
                    tag: "div[data-columns]",
                    getAttrs: (element) => {
                        const attrs = readJson(element, "columns");

                        return isFields(attrs) && isColumnsStyle(attrs) && attrs;
                    },
                },
            ],
            toDOM: ({ attrs }) => [
                "div",
                { class: columnsClass(attrs), "data-columns": json(attrs) },
                [
                    "div",
                    {
                        class: rowClasses(attrs.widths),
                        style: columnsStyle({ widths: attrs.widths, places: attrs.places }),
                    },
                    0,
                ],
            ],
        },
        column: {
            content: "block+",
            isolating: true,
            parseDOM: [{ tag: "div[data-column]" }],
            toDOM: () => ["div", { class: "column", "data-column": "" }, 0],
        },
        widget: {
            group: "block",
            attrs: { kind: {}, data: {} },
            atom: true,
            draggable: true,
            ...whole("widget", ({ kind, data }) => isWidgetKind(kind) && !hasWrongText(WIDGETS[kind], data)),
        },
        cube: {
            attrs: {
                id: {},
                fields: {},
                titles: { default: {} },
            },
            atom: true,
            draggable: true,
            ...whole("cube", ({ id, fields }) => isId(id) && isCubeFields(fields)),
        },
        text: { group: "inline" },
        // Text that the site writes, which can take a colour or a link but no letters of its own.
        value: {
            group: "inline",
            inline: true,
            atom: true,
            attrs: { name: {} },
            leafText: () => PLACEHOLDER,
            parseDOM: [
                {
                    tag: "span[data-value]",
                    getAttrs: ({ dataset: { value } }) => isSiteValue(value) && { name: value },
                },
            ],
            toDOM: ({ attrs }) => ["span", { "data-value": attrs.name }, PLACEHOLDER],
        },
        hard_break: {
            group: "inline",
            inline: true,
            selectable: false,
            parseDOM: [{ tag: "br" }],
            toDOM: () => ["br"],
        },
    },
    marks: {
        link: {
            attrs: { href: {} },
            inclusive: false,
            parseDOM: [
                {
                    tag: "a[href]",
                    getAttrs: (element) => {
                        const href = element.getAttribute("href") ?? "";

                        return isLink(href) && { href };
                    },
                },
            ],
            toDOM: ({ attrs }) => ["a", { href: attrs.href }, 0],
        },
        // Only colours chosen here are read back, so text pasted from elsewhere takes the page's own.
        color: {
            attrs: { color: {} },
            parseDOM: [
                {
                    tag: "span[data-color]",
                    getAttrs: ({ dataset: { color } }) => isColor(color) && { color },
                },
            ],
            toDOM: ({ attrs }) => [
                "span",
                { "data-color": attrs.color, style: `color: ${shade(attrs.color) ?? "inherit"}` },
                0,
            ],
        },
        strong: {
            parseDOM: [
                { tag: "strong" },
                { tag: "b", getAttrs: (element) => element.style.fontWeight !== "normal" && null },
                { style: "font-weight", getAttrs: (value) => /^(bold|[6-9]\d\d)$/.test(value) && null },
            ],
            toDOM: () => ["strong", 0],
        },
        em: {
            parseDOM: [{ tag: "em" }, { tag: "i" }, { style: "font-style=italic" }],
            toDOM: () => ["em", 0],
        },
        // Ends with the name it is on, so names typed after it have their colours.
        plain: {
            inclusive: false,
            parseDOM: [{ tag: "span[data-plain]" }],
            toDOM: () => ["span", { "data-plain": "" }, 0],
        },
    },
});

export const { nodes, marks } = schema;
