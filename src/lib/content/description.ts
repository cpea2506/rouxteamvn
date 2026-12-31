import { flat } from "./figures.ts";
import { plain } from "./runs.ts";
import { MAX_DESCRIPTION, type DisplayBlock, type Page } from "./types.ts";

const textOf = (block: DisplayBlock): string => {
    if (block.type === "paragraph") {
        return plain(block.runs);
    }

    return block.type === "list" ? block.items.map(plain).join(" ") : "";
};

/** Returns what search results and link previews tell about a page. */
export function descriptionOf(page: Page): string | undefined {
    if (page.description) {
        return page.description;
    }

    const text = flat(page.blocks).map(textOf).join(" ").replace(/\s+/g, " ").trim();

    if (text.length <= MAX_DESCRIPTION) {
        return text || undefined;
    }

    return `${text.slice(0, MAX_DESCRIPTION - 1).replace(/\s+\S*$/, "")}…`;
}
