import { MAX_BESIDE, type ColumnsStyle, type DisplayBlock, type FigureData, type Place } from "./types.ts";

/** Lists the blocks of a page in reading order, with those inside columns in place of the columns. */
export const flat = <T extends { type: string }>(blocks: readonly T[]): Exclude<T, { type: "columns" }>[] =>
    blocks.flatMap((block) =>
        block.type === "columns"
            ? (block as unknown as { columns: { blocks: T[] }[] }).columns.flatMap((column) => flat(column.blocks))
            : [block as Exclude<T, { type: "columns" }>],
    );

/** Writes the widths and places of columns for the style sheet, the same way on the site and in Studio. */
export const columnsStyle = ({ widths, places }: { widths: number[]; places?: Place[] | null }): string =>
    [
        `--widths: ${widths.map((width) => (width ? `minmax(var(--least, 0px), ${width}fr)` : "fit-content(100%)")).join(" ")}`,
        ...(places ?? []).map((place, i) => `--place-${i + 1}: ${place}`),
    ].join("; ");

/** Names how columns stand, where the ground only shows around those beside each other. */
export const columnsClass = ({ order, look }: Pick<ColumnsStyle, "order" | "look"> | Record<string, unknown>): string =>
    ["columns", order || look].filter(Boolean).join(" ");

/** Names what the style sheet cannot see, which is many columns or only ones as wide as their content. */
export const rowClasses = (widths: number[]): string =>
    [
        "row",
        widths.length > 3 && "many",
        widths.length > MAX_BESIDE && "wrapped",
        widths.every((width) => !width) && "fitted",
    ]
        .filter(Boolean)
        .join(" ");

export const figuresIn = (blocks: DisplayBlock[]): FigureData[] =>
    flat(blocks).flatMap((block) =>
        block.type === "figure" ? [block] : block.type === "gallery" ? block.figures : [],
    );
