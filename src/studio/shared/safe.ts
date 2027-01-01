// What a lesson may hold, asked of text that is pasted here and again of all that is kept.
import { isPlayer } from "../../lib/content/embeds.ts";
import { HUES } from "../../lib/content/palette.ts";
import { ALIGNS, COLUMN_LOOKS, COLUMN_ORDERS, COLUMN_WIDTHS, IMAGE_SIZES, PLACES } from "../../lib/content/types.ts";
import { isSiteValue } from "../../lib/content/values.ts";
import { LOCALES } from "../../lib/types.ts";

const matches =
    (pattern: RegExp) =>
    (value: unknown): value is string =>
        typeof value === "string" && pattern.test(value);

const isWebAddress = matches(/^https:\/\/[^\s/]/);

/** Names inside a network, also with the dot at the end that hides what they are. */
const PRIVATE = /^(localhost|[\d.]+|\[.*\]|[^.]+|.*\.(local|internal|localhost)?)$/;

/** Accepts a video or a website, where a name before the host would only mislead. */
export function isEmbed(value: unknown): value is string {
    if (!isWebAddress(value) || !URL.canParse(value)) {
        return false;
    }

    const { username, hostname } = new URL(value);

    return isPlayer(value) || (!username && !PRIVATE.test(hostname));
}

/** Another website or a page of this one. A browser reads `//` and `/\` as another website. */
export const isLink = matches(/^(https?:\/\/[^\s/]|\/(?![/\\]))/);
const isPictureFile = matches(/^[\w-][\w.-]*$/);
const isHex = matches(/^#[0-9a-f]{3,8}$/i);

export const isColor = (value: unknown): value is string =>
    isHex(value) || (typeof value === "string" && Object.hasOwn(HUES, value));
/** Empty for a heading that gets its id when it is kept. */
export const isId = matches(/^[\p{L}\p{N}_-]*$/u);

/** Tells whether a choice is one of those offered, or was left as it is. */
export const isOneOf = (value: unknown, known: readonly unknown[]): boolean =>
    value === null || value === undefined || known.includes(value);

export const isFields = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

export const isRun = (value: unknown): boolean =>
    isFields(value) &&
    typeof value.text === "string" &&
    (!value.href || isLink(value.href)) &&
    (!value.color || isColor(value.color)) &&
    (!value.value || isSiteValue(value.value));

/** What is asked about a block, which anybody can have made up. */
type Unknown<Name extends string> = Partial<Record<Name, unknown>>;

const isCaption = (value: unknown): boolean =>
    value === undefined || (isFields(value) && LOCALES.every((locale) => typeof value[locale] === "string"));

export const isPictureBlock = ({
    file,
    size,
    align,
    caption,
}: Unknown<"file" | "size" | "align" | "caption">): boolean =>
    isPictureFile(file) && isOneOf(size, IMAGE_SIZES) && isOneOf(align, ALIGNS) && isCaption(caption);

export const isEmbedBlock = ({ src, openUrl, caption }: Unknown<"src" | "openUrl" | "caption">): boolean =>
    isEmbed(src) && (!openUrl || isWebAddress(openUrl)) && isCaption(caption);

const areOf = (values: unknown, known: readonly unknown[]): boolean =>
    Array.isArray(values) && values.every((value) => known.includes(value));

/** Tells whether columns stand in a way that can be chosen, without how their blocks arrive. */
export const isColumnsStyle = ({
    widths,
    order,
    look,
    places,
}: Unknown<"widths" | "order" | "look" | "places">): boolean =>
    areOf(widths, COLUMN_WIDTHS) &&
    isOneOf(order, COLUMN_ORDERS) &&
    isOneOf(look, COLUMN_LOOKS) &&
    (!places || areOf(places, PLACES));
