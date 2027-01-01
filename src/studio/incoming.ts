// Brings what the server kept into the text that is being edited.
import type { Node } from "prosemirror-model";
import { NodeSelection, TextSelection, type Transaction } from "prosemirror-state";
import { flat } from "../lib/content/figures.ts";
import { blocksOf, documentOf, isGone, runsOf } from "./document.ts";
import { SOURCE } from "../lib/types.ts";
import type { LessonBlock } from "./shared/lessons.ts";
import { nodes } from "./schema.ts";
import { joinedText, placesIn, stable } from "./shared/merge.ts";
import type { Stored } from "./shared/pages.ts";

/** Writes the blocks as people typed them, without the ids headings get when they are kept. */
export const writtenIn = ({ blocks }: Stored): string => stable(blocks.map(joinedText).map(withoutId));

function withoutId(block: LessonBlock): LessonBlock {
    if (block.type === "columns") {
        return { ...block, columns: block.columns.map(({ blocks }) => ({ blocks: blocks.map(withoutId) })) };
    }

    return block.type === "heading" ? { ...block, id: "" } : block;
}

/** Gives the headings the ids they got when they were kept. */
export function nameHeadings(tr: Transaction, blocks: LessonBlock[]): void {
    const { locale } = tr.doc.attrs;
    const ids = flat(blocks).flatMap((block) => (block.type === "heading" ? [block.id] : []));

    tr.doc.descendants((node, pos) => {
        const isKept = node.type === nodes.heading && !isGone(locale, node);

        if (isKept) {
            tr.setNodeAttribute(pos, "id", ids.shift() ?? "");
        }

        return !node.isTextblock;
    });
}

/**
 * Counts new text of a translation as the original as well once it was saved, as it does after a reload. What is typed
 * from then on is only a translation, also where typing went on since it was sent.
 */
export function keepOriginals(tr: Transaction, sent: Node): void {
    const { locale } = sent.attrs;

    if (locale === SOURCE || tr.doc.attrs.locale !== locale) {
        return;
    }

    const start = sent.content.findDiffStart(tr.doc.content) ?? Infinity;
    const end = sent.content.findDiffEnd(tr.doc.content);
    const moved = end ? end.b - end.a : 0;
    const fresh: { node: Node; pos: number }[] = [];

    sent.descendants((node, pos) => {
        if (node.isTextblock && "other" in node.attrs && !node.attrs.other && !isGone(locale, node)) {
            fresh.push({ node, pos });
        }

        return !node.isTextblock;
    });

    /** Places that are taken already, since a deleted block leaves its own to the next one. */
    const taken = new Set<number>();

    const keep = (at: number, node: Node): void => {
        if (!taken.has(at)) {
            taken.add(at);
            tr.setNodeAttribute(at, "other", { [SOURCE]: runsOf(node) }).setNodeAttribute(at, "isHalf", false);
        }
    };

    const isBehind = (pos: number): boolean => Boolean(end && pos >= end.a);

    // Whatever stands behind the change is still the same, and a block it begins in comes after those.
    fresh.filter(({ pos }) => isBehind(pos)).forEach(({ node, pos }) => keep(pos + moved, node));
    fresh.filter(({ pos }) => !isBehind(pos) && pos < start).forEach(({ node, pos }) => keep(pos, node));
}

/** Replaces only the run of blocks that differ, so the others keep their cubes and their steps of undo. */
function replaceChanged(tr: Transaction, next: readonly Node[]): void {
    const old = tr.doc.children;
    const most = Math.min(old.length, next.length);
    let head = 0;
    let tail = 0;

    while (head < most && old[head]?.eq(next[head]!)) {
        head += 1;
    }

    while (tail < most - head && old.at(-1 - tail)?.eq(next.at(-1 - tail)!)) {
        tail += 1;
    }

    const sizeOf = (nodes: readonly Node[]): number => nodes.reduce((sum, node) => sum + node.nodeSize, 0);

    tr.replaceWith(
        sizeOf(old.slice(0, head)),
        sizeOf(old.slice(0, old.length - tail)),
        next.slice(head, next.length - tail),
    );
}

/** Puts back the blocks nobody else changed, since a kept one has lost the lines that are still empty. */
function keepOwn(next: Node[], doc: Node, mine: LessonBlock[], blocks: LessonBlock[], places: number[]): void {
    const written = (block: LessonBlock): string => stable(withoutId(joinedText(block)));
    let i = 0;

    for (const node of doc.children) {
        const own = mine[i];

        if (!own || !blocksOf(doc.attrs.locale, doc.type.create(doc.attrs, node)).length) {
            continue;
        }

        const at = places[i] ?? -1;
        const kept = blocks[at];

        if (kept && written(kept) === written(own)) {
            next[at] = node;
        }

        i += 1;
    }
}

/** Shows other blocks, with the cursor in the same text and the empty line it may be in. */
export function showBlocks(tr: Transaction, mine: LessonBlock[], blocks: LessonBlock[]): void {
    const { doc, selection } = tr;
    const { locale } = doc.attrs;
    const { $from, from } = selection;
    const index = Math.min($from.index(0), doc.childCount - 1);
    const start = $from.posAtIndex(index, 0);
    const block = doc.child(index);

    const next = [...documentOf(locale, blocks).children];
    const above = blocksOf(locale, doc.cut(0, start)).length;
    const places = placesIn(mine, blocks);

    keepOwn(next, doc, mine, blocks, places);

    const isEmpty = !blocksOf(locale, doc.cut(start, start + block.nodeSize)).length;
    const at = isEmpty ? Math.max(-1, ...places.slice(0, above)) + 1 : (places[above] ?? -1);

    if (isEmpty) {
        next.splice(at, 0, block);
    }

    replaceChanged(tr, next);
    nameHeadings(tr, blocks);

    if (at < 0) {
        return;
    }

    const pos = tr.doc.resolve(0).posAtIndex(at) + from - start;
    const node = pos < tr.doc.content.size ? tr.doc.nodeAt(pos) : null;
    const isSame = selection instanceof NodeSelection && node?.type === selection.node.type;

    tr.setSelection(
        isSame
            ? NodeSelection.create(tr.doc, pos)
            : TextSelection.near(tr.doc.resolve(Math.min(pos, tr.doc.content.size))),
    );
}
