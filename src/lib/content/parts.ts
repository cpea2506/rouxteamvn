// Splits a lesson into parts, since drawing hundreds of cubes at once freezes a phone for seconds.
import { isListed } from "../text.ts";
import { plainText } from "./runs.ts";
import { flat } from "./figures.ts";
import { present, type Shown } from "./present.ts";
import type { Page } from "./types.ts";

export interface OutlineItem {
    id: string;
    title: string;
    level: number;
}

/** Cubes and lines of text that fill more than the first screen, and those added in each step. */
const FIRST = 14;
const STEP = 8;

function weightOf(block: Shown): number {
    if (block.type === "columns") {
        return Math.max(1, ...block.columns.map(({ blocks }) => blocks.reduce((sum, each) => sum + weightOf(each), 0)));
    }

    return block.type === "gallery" ? block.figures.length : 1;
}

/** Returns how many blocks to show after the ones that are there already. */
export function nextEnd(blocks: readonly Shown[], from = 0): number {
    let weight = from ? STEP : FIRST;
    let end = from;

    while (end < blocks.length && weight > 0) {
        weight -= weightOf(blocks[end++]!);
    }

    return end;
}

/** Cubes below a line that make it worth a jump, where fewer are an example. */
const MANY = 12;

/** Tells whether a line parts a long list of cubes, itself or through the line right below it. */
function leadsToMany(blocks: readonly Shown[], at: number): boolean {
    const below = blocks.slice(at + 1);
    const isEnd = (block: Shown): boolean => block.type === "heading" || (block.type === "line" && Boolean(block.id));

    if (below[0]?.type === "line") {
        return leadsToMany(blocks, at + 1);
    }

    const end = below.findIndex(isEnd);

    return below.slice(0, end < 0 ? undefined : end).filter(({ type }) => type === "figure").length >= MANY;
}

/** Returns the headings of a page that readers can jump to, and the lines that part a long list of cubes. */
export function outlineOf(page: Pick<Page, "blocks" | "layout">): OutlineItem[] {
    let heading = 1;
    /** Whether a line above holds several groups, such as "1/" over "a/" and "b/". */
    let isInside = false;

    return flat(present(page)).flatMap((block, i, all): OutlineItem[] => {
        const title = "runs" in block ? plainText(block.runs) : "";

        if (block.type === "line" && block.id && leadsToMany(all, i)) {
            const holdsGroups = all[i + 1]?.type === "line";
            const level = heading + (isInside && !holdsGroups ? 2 : 1);

            isInside ||= holdsGroups;

            return [{ id: block.id, title: title.replace(/\s*:$/, ""), level }];
        }

        if (block.type !== "heading" || block.level === 1 || !isListed(title)) {
            return [];
        }

        heading = block.level;
        isInside = false;

        return [{ id: block.id, title, level: block.level }];
    });
}
