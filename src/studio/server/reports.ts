// Keeps what readers report about a page until somebody in Studio has dealt with it.
import { MAX_REPORT, type NewReport } from "../../lib/report.ts";
import { LOCALES } from "../../lib/types.ts";
import { HOME, StudioError, type Report } from "../shared/lessons.ts";
import type { Database } from "./database.ts";
import { countTry } from "./tries.ts";

/** How many one network may send within a quarter of an hour. */
const MAX_SENT = 10;
/** How many may wait at once, so nobody can fill up the database. */
const MAX_OPEN = 500;
/** How many are listed, the newest first. */
const MAX_LISTED = 200;
const MAX_ANCHOR = 200;

const isText = (value: unknown, most: number): value is string => typeof value === "string" && value.length <= most;

export class Reports {
    constructor(
        private readonly db: Database,
        private readonly now = Date.now(),
    ) {}

    /** Takes a report from anybody, which is why it is counted and checked before it is kept. */
    async add({ path, anchor, locale, text }: NewReport, network: string): Promise<void> {
        const written = isText(text, MAX_REPORT) ? text.trim() : "";

        if (!written || !isText(path, 300) || !isText(anchor, MAX_ANCHOR) || !LOCALES.includes(locale)) {
            throw new StudioError("invalid", "report");
        }

        await countTry(this.db, { [`report ${network}`]: MAX_SENT }, this.now);

        const kept = await this.db
            .prepare(
                `INSERT INTO reports (path, anchor, locale, text, created)
       SELECT path, ?2, ?3, ?4, ?5 FROM lessons WHERE path = ?1 AND published IS NOT NULL
         AND (SELECT count(*) FROM reports WHERE is_done = 0) < ${MAX_OPEN} RETURNING id`,
            )
            .bind(path || HOME, anchor, locale, written, this.now)
            .first<{ id: number }>();

        if (!kept) {
            throw new StudioError("invalid", "report");
        }
    }

    async all(): Promise<Report[]> {
        const { results } = await this.db
            .prepare(
                `SELECT id, path, anchor, locale, text, created, is_done AS isDone FROM reports
       ORDER BY is_done, id DESC LIMIT ${MAX_LISTED}`,
            )
            .all<Omit<Report, "isDone"> & { isDone: number }>();

        return results.map((report) => ({ ...report, isDone: Boolean(report.isDone) }));
    }

    /** Puts a report away, or takes it back. */
    async settle(id: number, isDone: boolean): Promise<void> {
        await this.db.prepare("UPDATE reports SET is_done = ? WHERE id = ?").bind(Number(isDone), Number(id)).all();
    }

    async remove(id: number): Promise<void> {
        await this.db.prepare("DELETE FROM reports WHERE id = ?").bind(Number(id)).all();
    }
}
