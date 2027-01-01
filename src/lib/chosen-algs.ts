import { save, savedIn } from "./storage.ts";

const KEY = "chosen-algs";

function read(): Record<string, string> {
    const saved = savedIn(KEY);

    return saved && typeof saved === "object" ? { ...saved } : {};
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
