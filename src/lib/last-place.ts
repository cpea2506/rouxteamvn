import { readSaved, save } from "./storage.ts";

/** Where somebody stopped reading, by the lesson and the heading in it, which is empty at the top. */
export interface Place {
    path: string;
    part: string;
}

const KEY = "last-place";

export const keepPlace = ({ path, part }: Place): void => save(KEY, `${path}#${part}`);

export function lastPlace(): Place | undefined {
    const [path, part = ""] = (readSaved(KEY) ?? "").split("#");

    return path ? { path, part } : undefined;
}
