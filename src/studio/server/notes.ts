// Remembers what Studio does by itself, so somebody hears about it once that stops.
import type { Backup } from "../shared/lessons.ts";
import type { Database } from "./database.ts";

/** Days after which the weekly backup counts as missing. */
const PATIENCE = 8;

const daysSince = (day: string, now: number): number => (now - Date.parse(day)) / 86_400_000;

/** Notes the day of a backup, like `2026-12-28`. */
export async function noteBackup(db: Database, day: string): Promise<void> {
    await db
        .prepare(
            "INSERT INTO notes (name, value) VALUES ('backup', ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value",
        )
        .bind(day)
        .all();
}

/** Tells when the last backup was, and whether the next one should have come by now. */
export async function lastBackup(db: Database, now = Date.now()): Promise<Backup> {
    const { results } = await db
        .prepare("SELECT name, value FROM notes WHERE name IN ('backup', 'watched')")
        .all<{ name: string; value: string }>();

    const { backup, watched } = Object.fromEntries(results.map(({ name, value }) => [name, value]));
    const since = backup ?? watched;

    return { day: backup ?? null, isLate: Boolean(since) && daysSince(since ?? "", now) > PATIENCE };
}
