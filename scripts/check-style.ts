// Points at text that stands out from the other lessons, which only Studio can change.
import { plain } from "../src/lib/content/runs.ts";
import type { Run } from "../src/lib/content/types.ts";
import { pages } from "./site-pages.ts";

/** Finds a word in capitals that is no cube term, since those are short and have no accents. */
const SHOUTED = /(?<![\p{L}\d])\p{Lu}{6,}(?![\p{L}\d])|(?<!\p{L})(?=\p{Lu}*[^\P{Lu}A-Z])\p{Lu}{2,}(?!\p{L})/u;

const isBold = (runs: Run[]): boolean => runs.length > 0 && runs.every(({ text, bold }) => bold || !text.trim());

const warnings: string[] = [];

for (const { path, title, banner, blocks } of Object.values(pages)) {
    if (SHOUTED.test(`${title} ${banner}`)) {
        warnings.push(`${path}: title "${banner || title}" is in capitals`);
    }

    for (const [i, block] of blocks.entries()) {
        const isBeforeCube = blocks[i + 1]?.type === "figure" || blocks[i + 1]?.type === "gallery";

        if (block.type === "paragraph" && isBeforeCube && !block.look && isBold(block.runs)) {
            warnings.push(
                `${path}: "${plain(block.runs).trim()}" names cubes and is no heading, so no list leads to it`,
            );
        }

        if (block.type === "heading") {
            const text = plain(block.runs).trim();

            if (text.endsWith(":")) {
                warnings.push(`${path}: heading "${text}" ends with a colon`);
            }

            if (SHOUTED.test(text)) {
                warnings.push(`${path}: heading "${text}" is in capitals`);
            }
        } else if (block.type === "figure" && block.title.some((run) => run.bold || run.italic)) {
            warnings.push(`${path} ${block.id}: the name of the card is bold or italic`);
        }
    }
}

for (const line of warnings) {
    console.log("  WARN", line);
}

console.log(`style ok (${warnings.length} warnings)`);
