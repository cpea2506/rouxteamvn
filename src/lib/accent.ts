import { shade } from "./content/palette.ts";

/** Returns how the colour chosen for a lesson in Studio is drawn, or the colour of the text. */
export const lessonColor = (chosen: string | undefined): string => shade(chosen) ?? "var(--ink)";

/** Returns the colour of a lesson, where one without its own takes that of the lesson it is in. */
export function accentIn(path: string, chosenFor: (path: string) => string | undefined): string {
    const chosen = chosenFor(path);
    const end = path.lastIndexOf("/");

    return chosen || end < 0 ? lessonColor(chosen) : accentIn(path.slice(0, end), chosenFor);
}
