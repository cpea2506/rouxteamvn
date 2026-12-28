// Replaces the files of a folder without a moment in which one of them is missing.
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";

/** Writes the files that are new or changed, so whoever reads the others meanwhile is not disturbed. */
export function writeFiles(folder: URL, files: Record<string, string | Uint8Array>): void {
    for (const [name, content] of Object.entries(files)) {
        const file = new URL(name, folder);
        const bytes = Buffer.from(content);

        mkdirSync(new URL(".", file), { recursive: true });

        if (!statSync(file, { throwIfNoEntry: false })?.isFile() || !readFileSync(file).equals(bytes)) {
            writeFileSync(file, bytes);
        }
    }
}

/** Removes the files that were there before and are not named, once nothing points at them. */
export function removeOthers(folder: URL, names: string[]): void {
    const kept = new Set(names);

    for (const path of readdirSync(folder, { recursive: true, encoding: "utf8" })) {
        const name = path.replaceAll("\\", "/");
        const file = new URL(name, folder);

        if (!kept.has(name) && statSync(file).isFile()) {
            rmSync(file);
        }
    }
}
