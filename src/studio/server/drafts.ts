// Saves what several people change at once, for lessons and for the pages beside them.
import { StudioError, type SaveResult } from "../shared/lessons.ts";
import { stable, type Merged } from "../shared/merge.ts";

/** The part of a Cloudflare D1 database that is used here. */
export interface Statement {
    bind(...values: unknown[]): Statement;
    all<T>(): Promise<{ results: T[] }>;
    first<T>(): Promise<T | null>;
}

export interface Database {
    prepare(sql: string): Statement;
    /** Runs all of the statements or none of them. */
    batch<T>(statements: Statement[]): Promise<{ results: T[] }[]>;
}

/** Names who saved a revision `r`, without the address, which is only for those who manage people. */
export const AUTHOR = `coalesce((SELECT nullif(name, '') FROM people WHERE email = r.author),
         substr(r.author, 1, instr(r.author || '@', '@') - 1)) AS author`;

/** Names who made the page of a revision `r` and who saved it, or nobody where no name was given. */
export const MAKERS = `coalesce((SELECT p.name FROM revisions f JOIN people p ON p.email = f.author
           WHERE f.id = (SELECT min(id) FROM revisions WHERE path = r.path)), '') AS creator,
         coalesce((SELECT name FROM people WHERE email = r.author), '') AS maintainer`;

/** Newest drafts of a page that stay. Older ones go, unless they were on the site. */
const DRAFTS = 20;

/** How often a save starts again when others keep saving the same page first. */
const MAX_TRIES = 5;

interface Row {
    id: number;
    content: string;
}

interface Change<T> {
    path: string;
    /** The copy the change started from. */
    version: string;
    mine: T;
    author: string;
    /** Lets the change win where somebody else changed the same place. */
    isForced: boolean;
}

export abstract class Drafts<T> {
    /** The table whose rows point at the draft and the published copy of each page. */
    protected abstract readonly table: "lessons" | "settings";

    constructor(protected readonly db: Database) {}

    protected abstract merge(base: T, mine: T, theirs: T): Merged<T>;
    /** Returns the content as it is kept, or throws what is wrong with it. */
    protected abstract check(path: string, content: T): Promise<T> | T;
    /** Reads a kept copy the way pages are written now. */
    protected abstract parse(content: string): T;

    protected async rows<Found>(sql: string, ...values: unknown[]): Promise<Found[]> {
        return (
            await this.db
                .prepare(sql)
                .bind(...values)
                .all<Found>()
        ).results;
    }

    private async copy(path: string, version?: string): Promise<{ id: number; content: T }> {
        const statement = version
            ? this.db.prepare("SELECT id, content FROM revisions WHERE path = ? AND id = ?").bind(path, Number(version))
            : this.db
                  .prepare(
                      `SELECT r.id, r.content FROM ${this.table} l JOIN revisions r ON r.id = l.draft WHERE l.path = ?`,
                  )
                  .bind(path);

        const row = await statement.first<Row>();

        if (!row) {
            throw new StudioError("outdated");
        }

        return { id: row.id, content: this.parse(row.content) };
    }

    /** Reads the draft, or another saved copy. */
    protected async read(path: string, version?: string): Promise<{ version: string; content: T }> {
        const { id, content } = await this.copy(path, version);

        return { version: String(id), content };
    }

    /** Keeps a change, joined with what others saved since the page was opened. */
    protected async keep({ path, version, mine, author, isForced }: Change<T>): Promise<SaveResult<T>> {
        for (let i = 0; i < MAX_TRIES; i += 1) {
            const now = await this.copy(path);
            let next = mine;

            if (String(now.id) !== version) {
                const base = await this.copy(path, version);
                const { value, clashes } = this.merge(base.content, mine, now.content);

                if (clashes && !isForced) {
                    throw new StudioError("changed");
                }

                next = value;
            }

            const kept = await this.check(path, next);

            // Sent back only when it is not what the browser sent, such as after a merge.
            const resultOf = (id: number): SaveResult<T> => ({
                version: String(id),
                ...(stable(kept) === stable(mine) ? {} : { content: kept }),
            });

            if (stable(kept) === stable(now.content)) {
                return resultOf(now.id);
            }

            const [added] = await this.db.batch<{ id: number }>([
                this.db
                    .prepare(
                        `INSERT INTO revisions (path, author, content)
             SELECT path, ?, ? FROM ${this.table} WHERE path = ? AND draft = ? RETURNING id`,
                    )
                    .bind(author, JSON.stringify(kept), path, now.id),
                this.db
                    .prepare(
                        `UPDATE ${this.table}
             SET draft = (SELECT max(id) FROM revisions WHERE path = ${this.table}.path)
             WHERE path = ? AND draft = ?`,
                    )
                    .bind(path, now.id),
                this.tidying(path),
            ]);

            const id = added?.results[0]?.id;

            if (id) {
                return resultOf(id);
            }
        }

        throw new StudioError("busy");
    }

    /**
     * Clears old drafts away, since saving without being asked makes many. The first copy tells who made
     * the page, and one from today may still be what somebody has open.
     */
    private tidying(path: string): Statement {
        return this.db
            .prepare(
                `DELETE FROM revisions WHERE path = ?1 AND NOT is_kept AND created < datetime('now', '-1 day')
         AND id > (SELECT min(id) FROM revisions WHERE path = ?1)
         AND id NOT IN (SELECT id FROM revisions WHERE path = ?1 AND NOT is_kept ORDER BY id DESC LIMIT ?2)
         AND id NOT IN (SELECT draft FROM ${this.table} WHERE path = ?1)
         AND id NOT IN (SELECT published FROM ${this.table} WHERE path = ?1 AND published IS NOT NULL)`,
            )
            .bind(path, DRAFTS);
    }

    /**
     * Marks the copies that were read as ready for the site, by their paths. One change that came after them stops
     * them all, or the site could show lessons that do not fit together.
     */
    protected async release(versions: Record<string, string>): Promise<void> {
        const copies = JSON.stringify(
            Object.fromEntries(Object.entries(versions).map(([path, version]) => [path, Number(version)])),
        );

        const [done] = await this.db.batch([
            this.db
                .prepare(
                    `UPDATE ${this.table} SET published = draft WHERE path IN (SELECT key FROM json_each(?1))
         AND NOT EXISTS (SELECT 1 FROM json_each(?1) c LEFT JOIN ${this.table} l ON l.path = c.key
           WHERE l.draft IS NOT c.value) RETURNING path`,
                )
                .bind(copies),
            this.db
                .prepare(
                    `UPDATE revisions SET is_kept = 1 WHERE id IN (SELECT published FROM ${this.table}
         WHERE path IN (SELECT key FROM json_each(?1)))`,
                )
                .bind(copies),
        ]);

        if (!done?.results.length) {
            throw new StudioError("meanwhile");
        }
    }
}
