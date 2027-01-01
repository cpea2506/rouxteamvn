// Knows who has Studio open, so people see each other while they work.
import { isSettingName } from "../../lib/content/settings.ts";
import { calledBy } from "../../lib/text.ts";
import { ACTIVITIES, StudioError, type Beat, type Company } from "../shared/lessons.ts";
import type { Database } from "./database.ts";

/** How long a tab counts as open after it was last heard from. One in the background is throttled by its browser. */
const PATIENCE = { active: 25_000, idle: 100_000 };

/** Whether a tab still counts as open, for a statement whose first value is the time. */
export const IS_THERE = `seen >= ?1 - CASE activity WHEN 'idle' THEN ${PATIENCE.idle} ELSE ${PATIENCE.active} END`;
/** How exactly it is kept when somebody was last here, since each beat would otherwise write it. */
const SEEN_STEP = 60_000;
const MAX_PATH = 300;
/** Most reports and tasks that are counted, since every beat asks and each one would be read. */
const MAX_COUNT = 100;

const isBeat = ({ client, path, place, activity }: Beat): boolean =>
    [client, path, place].every((each) => typeof each === "string") &&
    /^[\w-]{8,64}$/.test(client) &&
    path.length <= MAX_PATH &&
    /^\w{0,20}(\.\d{1,4}){0,4}$/.test(place) &&
    ACTIVITIES.includes(activity);

/**
 * Notes where a person is, or that the tab was closed, and tells who else is there. Somebody with
 * several tabs is one person, at the one used last.
 */
export async function heard(db: Database, email: string, beat: Beat, now = Date.now()): Promise<Company> {
    if (!isBeat(beat)) {
        throw new StudioError("invalid", "presence");
    }

    const { client, path, place, activity, isLeaving } = beat;

    const outdated = db.prepare(`DELETE FROM presence WHERE NOT (${IS_THERE})`).bind(now);

    if (isLeaving) {
        await db.batch([
            outdated,
            db.prepare("DELETE FROM presence WHERE client = ? AND email = ?").bind(client, email),
        ]);

        return { others: [], page: null, reports: 0, tasks: 0 };
    }

    const table = isSettingName(path) ? "settings" : "lessons";

    const [, , others, pages, reports, tasks] = await db.batch<Record<string, string | number | null>>([
        outdated,
        db
            .prepare(
                `INSERT INTO presence (client, email, path, place, activity, seen) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (client) DO UPDATE SET path = excluded.path, place = excluded.place,
         activity = excluded.activity, seen = excluded.seen WHERE email = excluded.email`,
            )
            .bind(client, email, path, place, activity, now),
        db
            .prepare(
                `SELECT client, email, path, place, activity, name FROM (
         SELECT p.*, coalesce(n.name, '') AS name,
           row_number() OVER (PARTITION BY p.email ORDER BY p.activity = 'idle', p.seen DESC, p.client) AS nth
         FROM presence p LEFT JOIN people n ON n.email = p.email WHERE p.client <> ?
       ) WHERE nth = 1 ORDER BY email`,
            )
            .bind(client),
        db.prepare(`SELECT draft, published FROM ${table} WHERE path = ?`).bind(path),
        db.prepare("SELECT count(*) AS count FROM (SELECT 1 FROM reports WHERE is_done = 0 LIMIT ?)").bind(MAX_COUNT),
        db.prepare("SELECT count(*) AS count FROM (SELECT 1 FROM tasks WHERE is_done = 0 LIMIT ?)").bind(MAX_COUNT),
        db
            .prepare("UPDATE people SET seen = ?2 WHERE email = ?1 AND coalesce(seen, 0) < ?3")
            .bind(email, now, now - SEEN_STEP),
    ]);

    const [page] = pages?.results ?? [];

    return {
        others: (others?.results ?? []).map(({ email: address, name, ...rest }) => ({
            ...(rest as unknown as Omit<Company["others"][number], "name" | "isMe">),
            // The whole address is only for those who decide who may publish.
            name: calledBy(name as string | null, String(address)),
            isMe: address === email,
        })),
        page: page
            ? { draft: String(page.draft), published: page.published === null ? null : String(page.published) }
            : null,
        reports: Number(reports?.results[0]?.count ?? 0),
        tasks: Number(tasks?.results[0]?.count ?? 0),
    };
}
