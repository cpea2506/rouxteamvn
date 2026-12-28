import { readSaved, save } from "./storage.ts";

const KEY = "chosen-algs";

function read(): Record<string, string> {
    try {
        const saved: unknown = JSON.parse(readSaved(KEY) ?? "{}");

        return saved && typeof saved === "object" ? { ...saved } : {};
    } catch {
        return {};
    }
}

/** Read once, since a page can hold hundreds of cubes. */
let chosen: Record<string, string> | undefined;

/** Returns the algorithm that the reader chose for a cube, by its text since their order can change. */
export const chosenAlg = (cube: string): string | undefined => (chosen ??= read())[cube];

export function chooseAlg(cube: string, text: string): void {
    // Another tab may have saved since.
    chosen = { ...read(), [cube]: text };
    save(KEY, JSON.stringify(chosen));
}
