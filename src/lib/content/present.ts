import { shade } from "./palette.ts";
import type { Align, ColumnsStyle, DisplayBlock, HeadingLevel, Look, Mark, Page, Run, SubList } from "./types.ts";

interface OutlineItem {
    runs: Run[];
    children: SubList;
}

/** What the page draws, which is the stored blocks with neighbours of one look joined. */
export type Shown =
    | Exclude<DisplayBlock, { type: "columns" }>
    | ({ type: "columns"; columns: { blocks: Shown[] }[]; mark?: Mark } & ColumnsStyle)
    | { type: "outline"; ordered: boolean; start?: number; items: (OutlineItem | { runs: Run[] })[] }
    | { type: "note"; lines: Run[][]; color?: string }
    | { type: "line"; look: Exclude<Look, "moves" | "note" | "result">; runs: Run[]; align?: Align }
    | { type: "result"; runs: Run[]; color?: string }
    | { type: "moves"; lines: Run[][]; color?: string };

/** A number typed at the start of a line, such as `1.` or `a)`. */
export const MARKER = /^\s*((?:\d+[a-z]?|[a-z])[.)])\s+/;

/** Removes a leading pattern from the first run, dropping the run when nothing is left. */
export function withoutPrefix(runs: Run[], pattern: RegExp): Run[] {
    const [first, ...rest] = runs;

    if (!first) {
        return runs;
    }

    const text = first.text.replace(pattern, "");

    return text ? [{ ...first, text }, ...rest] : rest;
}

/** Returns what gives each heading in turn its level on the page, where the outline never skips a step. */
export function headingLevels(hasTitle: boolean): (level: number) => HeadingLevel {
    /** The headings that the next one may stand under, from the outermost to the last. */
    let above: { level: number; shown: number }[] = [];
    // A page has one title, so another line that looks like it counts as a heading.
    let isTitled = hasTitle;

    return (level) => {
        above = above.filter((each) => each.level < level);

        const shown = Math.min(Math.max(level, isTitled ? 2 : 1), (above.at(-1)?.shown ?? 1) + 1) as HeadingLevel;

        above.push({ level, shown });
        isTitled ||= shown === 1;

        return shown;
    };
}

function steadyHeadings(all: Shown[], hasTitle: boolean): Shown[] {
    const levelOf = headingLevels(hasTitle);

    const steady = (block: Shown): Shown => {
        if (block.type === "columns") {
            return { ...block, columns: block.columns.map(({ blocks }) => ({ blocks: blocks.map(steady) })) };
        }

        if (block.type !== "heading") {
            return block;
        }

        const level = levelOf(block.level);

        return level === block.level ? block : { ...block, level };
    };

    return all.map(steady);
}

/** Joins neighbouring paragraphs that make one shape, such as the lines of a note. */
function shape(blocks: DisplayBlock[]): Shown[] {
    const shown: Shown[] = [];

    for (const block of blocks) {
        const last = shown.at(-1);

        if (block.type === "columns") {
            shown.push({ ...block, columns: block.columns.map(({ blocks: inner }) => ({ blocks: shape(inner) })) });
        } else if (block.type === "list" && block.children) {
            const { ordered, start, items, children } = block;

            shown.push({
                type: "outline",
                ordered,
                ...(start === undefined ? {} : { start }),
                items: items.map((runs, i) => ({
                    runs,
                    ...(children[i] ? { children: children[i] } : {}),
                })),
            });
        } else if (block.type !== "paragraph" || !block.look) {
            shown.push(block);
        } else {
            const { look, runs, color, align } = block;
            const own = color ? { color } : {};

            switch (look) {
                case "moves":
                case "note":
                    if (last?.type === look && last.color === color) {
                        last.lines.push(runs);
                    } else {
                        shown.push({ type: look, lines: [runs], ...own });
                    }

                    break;
                case "result":
                    shown.push({ type: look, runs, ...own });
                    break;
                default:
                    shown.push({ type: "line", look, runs, ...(align ? { align } : {}) });
            }
        }
    }

    return shown;
}

const shown = new WeakMap<DisplayBlock[], Shown[]>();

/** Shapes a page once because the page and its outline both read the same blocks. */
export const present = ({ blocks, layout }: Pick<Page, "blocks" | "layout">): Shown[] => {
    let result = shown.get(blocks);

    if (!result) {
        result = steadyHeadings(shape(blocks), !layout?.hides?.includes("title"));
        shown.set(blocks, result);
    }

    return result;
};

/** Lays every run of cubes out as a grid, so one alone looks like the cards of a catalogue. */
export function inGrids(blocks: Shown[]): Shown[] {
    const grouped: Shown[] = [];

    for (const block of blocks) {
        const last = grouped.at(-1);

        if (block.type === "columns") {
            grouped.push({ ...block, columns: block.columns.map((column) => ({ blocks: inGrids(column.blocks) })) });
        } else if (block.type !== "figure") {
            grouped.push(block);
        } else if (last?.type === "gallery" && !block.newGrid) {
            grouped[grouped.length - 1] = { ...last, figures: [...last.figures, block] };
        } else {
            grouped.push({ type: "gallery", id: `${block.id}-grid`, figures: [block] });
        }
    }

    return grouped;
}

/** Returns the colour of a title, which the number of its step takes too. */
export const toneOf = (title: Run[] | undefined): string | undefined => shade(title?.find(({ color }) => color)?.color);

/** Tells a heading that is one link as a whole, which looks like a title and not like a link in a text. */
export const isLinked = (runs: Run[]): boolean => runs.length > 0 && runs.every(({ href }) => href);
