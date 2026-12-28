import type { Node } from "prosemirror-model";
import type { WidgetKind } from "../lib/content/widgets.ts";
import { i18n } from "../lib/i18n.svelte.ts";
import { children } from "./document.ts";
import { say } from "./messages.ts";
import { nodes } from "./schema.ts";

/** Names a block by its words, or by what it is when it has none. */
export function nameOfBlock(node: Node): string {
    switch (node.type) {
        case nodes.grid:
            return node.firstChild ? nameOfBlock(node.firstChild) : "";
        case nodes.cube:
            return node.attrs.titles[i18n.locale] || node.attrs.fields.title || say("cube");
        case nodes.image:
            return say("picture");
        case nodes.embed:
            return say("embedShort");
        case nodes.widget:
            return say(`widget-${node.attrs.kind as WidgetKind}`);
        default:
            return node.textContent.trim();
    }
}

/** Names a column by the first words in it, or by what it holds when there are none. */
export function nameOf(column: Node): string {
    const parts = children(column);
    const written = parts.find((node) => !node.isAtom && node.type !== nodes.grid && node.textContent.trim());

    return written ? nameOfBlock(written) : (parts.map(nameOfBlock).find(Boolean) ?? "");
}
