interface Piece {
    text: string;
    /** Colour that the reader gave to the stickers this word means. */
    sticker?: string;
}

/** Splits a text at the colours it names, where `own` holds the reader's colour for each word. */
export function withStickers(text: string, own: ReadonlyMap<string, string>): Piece[] {
    if (!own.size) {
        return [{ text }];
    }

    const names = new RegExp(`(?<!\\p{L})(${[...own.keys()].join("|")})(?!\\p{L})`, "giu");

    return text
        .split(names)
        .map((part, i) => (i % 2 ? { text: part, sticker: own.get(part.toLowerCase()) } : { text: part }))
        .filter((piece) => piece.text);
}
