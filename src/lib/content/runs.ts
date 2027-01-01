import type { Run } from "./types.ts";

export const plain = (runs: Run[]): string => runs.map((run) => run.text).join("");

/** Returns the words of a text without how they look. */
export const plainText = (runs: Run[]): string => plain(runs).replace(/\s+/g, " ").trim();
