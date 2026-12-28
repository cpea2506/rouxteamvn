// Lists how the pieces of real cubes look. Only the shape differs, since everybody sets their own colours.
export interface CubeStyle {
    /** Share of its piece that a sticker covers, from the middle to its side. */
    cover: number;
    /** How far the corners at the rim of a face are taken off, as a share of a sticker's width. */
    rim: number;
    /** The same where four pieces meet, which differs by the kind of piece on most cubes. */
    inner: Readonly<Record<PieceKind, number>>;
    /** Takes the corners off in a straight line instead of a round one. */
    isCut?: boolean;
    /** Shape of the coloured plastic around it, on a cube without stickers. Black shows where it ends. */
    body?: CubeStyle;
    /** Tears the stickers and sets their centres askew, as on a cube that was used for years. */
    isWorn?: boolean;
    /** Set for a look that is about its stickers, so it never comes without them. */
    needsStickers?: boolean;
}

export type PieceKind = "corner" | "edge" | "centre";

const everywhere = (inner: number) => ({ corner: inner, edge: inner, centre: inner });
/** Square corners around a centre that is nearly a circle. */
const AROUND_CENTRE = { corner: 0.07, edge: 0.36, centre: 0.48 };

export const CUBE_STYLES = {
    classic: { cover: 0.43, rim: 0, inner: everywhere(0) },
    centre: { cover: 0.445, rim: 0.04, inner: AROUND_CENTRE },
    round: { cover: 0.455, rim: 0.14, inner: everywhere(0.42) },
    frame: { cover: 0.41, rim: 0.05, inner: everywhere(0.26), needsStickers: true },
    cut: { cover: 0.45, rim: 0.05, inner: everywhere(0.27), isCut: true },
    worn: { cover: 0.43, rim: 0, inner: everywhere(0), isWorn: true, needsStickers: true },
} as const satisfies Record<string, CubeStyle>;

export type CubeStyleName = keyof typeof CUBE_STYLES;

export const CUBE_STYLE_NAMES = Object.keys(CUBE_STYLES) as CubeStyleName[];

/** Whether the colours are stuck on, or are the plastic itself. */
export const CUBE_FINISHES = ["stickers", "stickerless"] as const;
export type CubeFinish = (typeof CUBE_FINISHES)[number];

/** Widest share that still leaves a gap between two pieces. */
const WIDEST = 0.475;

/** The same shapes without stickers, whose colours reach closer to the gaps. */
const STICKERLESS = Object.fromEntries(
    Object.entries<CubeStyle>(CUBE_STYLES).map(([name, style]) => [
        name,
        { ...style, cover: Math.min(style.cover + 0.03, WIDEST), body: { ...style, cover: 0.5, rim: 0 } },
    ]),
) as Record<CubeStyleName, CubeStyle>;

/** Tells whether a style comes with and without stickers. */
export const hasFinish = (name: CubeStyleName): boolean => !(CUBE_STYLES[name] as CubeStyle).needsStickers;

export const styleOf = (name: CubeStyleName, finish: CubeFinish): CubeStyle =>
    (finish === "stickerless" && hasFinish(name) ? STICKERLESS : CUBE_STYLES)[name];
