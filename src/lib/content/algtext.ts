import type { CubeSize } from "../cube/model.ts";
import { parseAlg, straight } from "../cube/notation.ts";

// Trailing note naming the case this one reduces to, which is not part of the moves.
const REDUCTION = /\s*(?:->|→)\s*\S+(?:\s\([FB]\))?\s*$/;
// Spoken remark in parentheses, which unlike a move such as `(U')` has words in it.
const REMARK = /\s*\((?=[^()]*\p{L}{3})[^()]*\)\s*$/u;
// Trailing ellipsis that only says the sequence goes on.
const ELLIPSIS = /\s*(?:\.{3}|…)\s*$/;

/** Returns the moves a cube plays, which are its first way with moves or every step in order. */
export const playedAlg = (algs: readonly { alg: string }[], isStepped = false): string =>
    isStepped ? algs.map(({ alg }) => alg).join(" ") : (algs.find(({ alg }) => alg)?.alg ?? "");

/**
 * Returns the moves in a line as written on the source site, or nothing for prose.
 * A leading `(U')` stays a move because the diagram shows the case before it.
 */
export function parseAlgText(raw: string, size: CubeSize = 3): string | undefined {
    const alg = straight(raw)
        .replace(REMARK, "")
        .replace(ELLIPSIS, "")
        .replace(REDUCTION, "")
        .replace(/(\d)'/g, "$1")
        .replace(/\s+/g, " ")
        .trim();

    if (!alg || alg.length > 160) {
        return undefined;
    }

    try {
        return parseAlg(alg, size).length ? alg : undefined;
    } catch {
        return undefined;
    }
}
