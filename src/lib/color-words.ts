/** What a reader made of a colour that the lessons name. */
interface OwnColor {
    word: string;
    sticker: string;
}

/** The reader's own colours, by the word that lessons use for the usual one. */
export type OwnColors = Readonly<Record<string, OwnColor>>;

interface Piece {
    text: string;
    /** Colour that the reader gave to the stickers this word means. */
    sticker?: string;
}

/** Words that end like the name of a colour, for a record and a continent. */
const NO_COLOR = "(?<!(?:kỷ|kỉ|châu)\\s)";

/** Gives a word the capitals of the one it replaces, since some titles are written in capitals. */
function inCaseOf(old: string, word: string): string {
    if (old === old.toUpperCase()) {
        return word.toUpperCase();
    }

    return /^\p{Lu}/u.test(old) ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

/** Fits an English article to the word after it, which can now begin with another sound. */
const withArticle = (text: string, next: string): string =>
    text.replace(/(?<![\p{L}\p{N}])(a)n?(?=\s+$)/iu, /^[aeiou]/i.test(next) ? "$1n" : "$1");

/** Splits a text at the colours it names, with the reader's own in place of each changed one. */
export function withStickers(text: string, own: OwnColors): Piece[] {
    const changed = Object.keys(own);

    if (!changed.length) {
        return [{ text }];
    }

    const names = new RegExp(`(?<!\\p{L})${NO_COLOR}(${changed.join("|")})(?!\\p{L})`, "giu");

    const pieces = text.split(names).map((part, i): Piece => {
        const found = i % 2 ? own[part.toLowerCase()] : undefined;

        return found ? { text: inCaseOf(part, found.word), sticker: found.sticker } : { text: part };
    });

    return pieces
        .map((piece, i) => {
            const next = pieces[i + 1];

            return next?.sticker ? { ...piece, text: withArticle(piece.text, next.text) } : piece;
        })
        .filter((piece) => piece.text);
}

/**
 * Returns lightness, green to red and blue to yellow, where a hint of colour already counts, as it does in a pastel.
 * @see https://bottosson.github.io/posts/oklab/
 */
function looksOf(hex: string): [number, number, number] {
    const [red, green, blue] = [1, 3, 5]
        .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
        .map((each) => (each <= 0.04045 ? each / 12.92 : ((each + 0.055) / 1.055) ** 2.4)) as [number, number, number];

    const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
    const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
    const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);

    const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    const strength = Math.sqrt(Math.hypot(a, b)) || 1;

    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a / strength, b / strength];
}

/** Weight of the lightness, since a dark red is still called red. */
const LIGHTNESS = 0.45;

/** Returns the word of the colour that looks most like this one. */
export function nearestWord(color: string, words: readonly (readonly [color: string, word: string])[]): string {
    const own = looksOf(color);

    const distance = ([other]: readonly [string, string]): number => {
        const [l, a, b] = looksOf(other).map((each, i) => each - own[i]!) as [number, number, number];

        return Math.hypot(l * LIGHTNESS, a, b);
    };

    return words.reduce((best, each) => (distance(each) < distance(best) ? each : best))[1];
}
