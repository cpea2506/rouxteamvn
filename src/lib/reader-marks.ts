/** Reads the saved marks, where an old or broken value counts as none. */
export function readMarks(saved: string | null): Set<string> {
    try {
        const stored: unknown = JSON.parse(saved ?? "[]");

        return new Set(Array.isArray(stored) ? stored.filter((each): each is string => typeof each === "string") : []);
    } catch {
        return new Set();
    }
}

/** Marks a case, or takes its mark away, and returns what to save. */
export const toggledMark = (marks: ReadonlySet<string>, id: string): string =>
    JSON.stringify(marks.has(id) ? [...marks].filter((each) => each !== id) : [...marks, id]);

/** The marks of a reader, by the ids of the cubes. */
export interface Marks {
    favourites: readonly string[];
    learned: readonly string[];
}

/** Writes both lists as the last part of an address, which the browser sends to nobody. */
export const anchorOf = ({ favourites, learned }: Marks): string =>
    `marks=${[favourites, ...(learned.length ? [learned] : [])].map((ids) => ids.join(",")).join(";")}`;

/** Reads them back from an address, where anything else is no list. */
export function marksIn(anchor: string): Marks | undefined {
    const [, favourites, learned = ""] = /^marks=([\w,-]*)(?:;([\w,-]*))?$/.exec(anchor) ?? [];
    const listed = (ids: string): string[] => ids.split(",").filter(Boolean);

    return favourites === undefined ? undefined : { favourites: listed(favourites), learned: listed(learned) };
}
