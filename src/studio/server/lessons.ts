// Keeps the lessons in a database, as the web version and the one on this computer both do.
import type { Credits } from "../../lib/content/types.ts";
import { SOURCE, localized, type Localized } from "../../lib/types.ts";
import { StudioError, extrasOf, parentOf, type Lesson, type LessonLink, type SaveResult } from "../shared/lessons.ts";
import { rowsOf, type Database } from "./database.ts";
import { AUTHOR, Drafts, MAKERS } from "./drafts.ts";
import { joinedText, mergedLesson, stable } from "../shared/merge.ts";
import type { Stored } from "../shared/pages.ts";
import { storedFrom } from "../shared/upgrade.ts";
import { checked, linksIn, newPath, picturesIn, websitesIn } from "./rules.ts";
import { missingPages, neededPages } from "./settings.ts";

const contentOf = (page: Stored): Stored => ({
    title: page.title,
    banner: page.banner,
    ...extrasOf(page),
    blocks: page.blocks.map(joinedText),
});

/** Returns how the menu calls a lesson, where a missing name is the original one. */
function namedIn(path: string, stored: string): Localized<string> {
    const title = JSON.parse(stored) as Partial<Localized<string>>;

    return localized((locale) => title[locale] || title[SOURCE] || path);
}

/** Whether nobody else saved a copy of a lesson `l`, for a statement whose first value is an address. */
const IS_OWN = "NOT EXISTS (SELECT 1 FROM revisions o WHERE o.path = l.path AND o.author <> ?1)";

export class Lessons extends Drafts<Stored> {
    protected readonly table = "lessons";
    protected readonly merge = mergedLesson;
    protected readonly parse = storedFrom;

    constructor(
        db: Database,
        /** Hosts of this site, which a lesson must not show inside itself. */
        private readonly own: string[] = [],
    ) {
        super(db);
    }

    /** Lists the lessons in their order, with those that only `email` ever worked on as their own. */
    async menu(email = ""): Promise<LessonLink[]> {
        const [rows, needed] = await Promise.all([
            rowsOf<{
                path: string;
                draft: number;
                published: number | null;
                author: string;
                title: string;
                color: string | null;
                isOwn: number;
            }>(
                this.db,
                `SELECT l.path, l.draft, l.published, ${AUTHOR},
         json_extract(r.content, '$.title') AS title,
         json_extract(r.content, '$.color') AS color, ${IS_OWN} AS isOwn
       FROM lessons l JOIN revisions r ON r.id = l.draft ORDER BY l.position`,
                email,
            ),
            neededPages(this.db),
        ]);

        return rows.map(({ path, draft, published, author, title, color, isOwn }) => ({
            path,
            title: namedIn(path, title),
            ...(color ? { color } : {}),
            isFixed: needed.has(path),
            isOwn: Boolean(isOwn),
            draft: String(draft),
            published: published === null ? null : String(published),
            author,
        }));
    }

    async open(path: string, version?: string): Promise<Lesson> {
        const [{ content, ...found }, history] = await Promise.all([
            this.read(path, version),
            this.historyOf(path, version),
        ]);

        return { path, ...found, ...content, history };
    }

    /** Tells who made a page and who saved this copy, by their names and never by their addresses. */
    private async historyOf(path: string, version?: string): Promise<Credits> {
        const [found] = await rowsOf<Credits>(
            this.db,
            `SELECT ${MAKERS}, substr(r.created, 1, 10) AS updated FROM revisions r
       WHERE r.id = coalesce(?, (SELECT draft FROM lessons WHERE path = ?))`,
            version ? Number(version) : null,
            path,
        );

        return found ?? { creator: "", maintainer: "", updated: "" };
    }

    private async checkPictures({ blocks }: Stored): Promise<void> {
        const files = picturesIn(blocks);

        const [missing] = await rowsOf<{ file: string }>(
            this.db,
            "SELECT value AS file FROM json_each(?) WHERE value NOT IN (SELECT file FROM pictures)",
            JSON.stringify(files),
        );

        if (missing) {
            throw new StudioError("invalid", `picture ${missing.file}`);
        }
    }

    /** Turns away pages of this site, which could reach out of their frame into the lesson. */
    private checkWebsites({ blocks }: Stored): void {
        if (websitesIn(blocks).some((src) => this.own.includes(new URL(src).host))) {
            throw new StudioError("embedAddress");
        }
    }

    protected async check(path: string, lesson: Stored): Promise<Stored> {
        const kept = checked(path, lesson);

        await this.checkPictures(kept);
        this.checkWebsites(kept);

        return kept;
    }

    async save(lesson: Lesson, author: string, isForced: boolean): Promise<SaveResult> {
        const { path, version } = lesson;
        let mine: Stored;

        try {
            mine = contentOf(lesson);
        } catch {
            throw new StudioError("invalid", "blocks");
        }

        return this.keep({ path, version, mine, author, isForced });
    }

    async reorder(paths: string[]): Promise<void> {
        const known = (await rowsOf<{ path: string }>(this.db, "SELECT path FROM lessons")).map(({ path }) => path);

        if (stable([...paths].sort()) !== stable(known.sort())) {
            throw new StudioError("outdated");
        }

        await this.db
            .prepare(`UPDATE lessons SET position = (SELECT key FROM json_each(?) WHERE value = lessons.path)`)
            .bind(JSON.stringify(paths))
            .all();
    }

    async create(title: Localized<string>, parent: string, author: string): Promise<string> {
        const [menu, used, links] = await Promise.all([
            rowsOf<{ path: string; position: number }>(this.db, "SELECT path, position FROM lessons ORDER BY position"),
            rowsOf<{ path: string }>(this.db, "SELECT DISTINCT path FROM revisions"),
            this.menu(),
        ]);

        const path = newPath(
            title,
            parent,
            links,
            used.map((each) => each.path),
        );

        const lesson = checked(path, {
            title: localized((locale) => title[locale].trim() || title[SOURCE]),
            banner: localized(() => ""),
            blocks: [],
        });

        // Deleted lessons leave gaps, so places are counted from the last one and not from the length.
        const last = menu.findLast((each) => !parent || each.path === parent || each.path.startsWith(`${parent}/`));
        const at = (last?.position ?? -1) + 1;

        // A lesson that somebody else just made keeps its place, and its author as the only one.
        const isNew = "NOT EXISTS (SELECT 1 FROM lessons WHERE path = ?)";

        const added = await this.db.batch<{ path: string }>([
            this.db
                .prepare(`UPDATE lessons SET position = position + 1 WHERE position >= ? AND ${isNew}`)
                .bind(at, path),
            this.db
                .prepare(`INSERT INTO revisions (path, author, content) SELECT ?, ?, ? WHERE ${isNew}`)
                .bind(path, author, JSON.stringify(lesson), path),
            this.db
                .prepare(
                    `INSERT INTO lessons (path, position, draft)
           SELECT path, ?, max(id) FROM revisions WHERE path = ? GROUP BY path
           ON CONFLICT DO NOTHING RETURNING path`,
                )
                .bind(at, path),
        ]);

        if (!added.at(-1)?.results.length) {
            throw new StudioError("exists");
        }

        return path;
    }

    /** Throws what speaks against removing a lesson. With a `maker` it has to be theirs alone and never on the site. */
    async checkRemoval(path: string, maker?: string): Promise<void> {
        const [menu, rows, needed] = await Promise.all([
            maker === undefined ? [] : this.menu(maker),
            rowsOf<{ path: string; content: string }>(
                this.db,
                `SELECT l.path, r.content FROM lessons l
       JOIN revisions r ON r.id IN (l.draft, l.published)`,
            ),
            neededPages(this.db),
        ]);

        const mine = menu.find((each) => each.path === path);

        if (maker !== undefined && (!mine?.isOwn || mine.published)) {
            throw new StudioError("forbidden");
        }

        if (needed.has(path)) {
            throw new StudioError("fixed");
        }

        if (rows.some((row) => row.path.startsWith(`${path}/`))) {
            throw new StudioError("parent");
        }

        const linking = rows
            .filter((row) => row.path !== path && linksIn(storedFrom(row.content).blocks).includes(path))
            .map((row) => row.path);

        if (linking.length) {
            throw new StudioError("linked", [...new Set(linking)].join(", "));
        }
    }

    /** Takes a lesson off the menu, while its revisions stay in the database. Tells whether the site had it. */
    async remove(path: string, version: string, maker?: string): Promise<boolean> {
        await this.checkRemoval(path, maker);

        const [gone] = await rowsOf<{ published: number | null }>(
            this.db,
            `DELETE FROM lessons WHERE path = ? AND draft = ?${maker === undefined ? "" : " AND published IS NULL"}
       RETURNING published`,
            path,
            Number(version),
        );

        if (!gone) {
            throw new StudioError("outdated");
        }

        return gone.published !== null;
    }

    /** Puts these copies on the site together, by their paths, where they may lead to each other. */
    async publish(versions: Record<string, string>): Promise<void> {
        const paths = Object.keys(versions);

        // One question for all of them, since a request on Cloudflare may only ask so many.
        const copies = await rowsOf<{ path: string; content: string }>(
            this.db,
            `SELECT path, content FROM revisions WHERE id IN (SELECT value FROM json_each(?))`,
            JSON.stringify(Object.values(versions).map(Number)),
        );

        if (paths.some((path) => !copies.some((copy) => copy.path === path))) {
            throw new StudioError("outdated");
        }

        const pages = copies.flatMap(({ content }) => linksIn(this.parse(content).blocks));
        const missing = await missingPages(this.db, [...paths.map(parentOf), ...pages], paths);

        if (paths.some((path) => missing.includes(parentOf(path)))) {
            throw new StudioError("unpublished");
        }

        if (missing.length) {
            throw new StudioError("linking", missing.join(", "));
        }

        await this.release(versions);
    }

    async addPicture(file: string, type: string, bytes: ArrayBuffer, author: string): Promise<void> {
        await this.db
            .prepare("INSERT OR IGNORE INTO pictures (file, type, author, bytes) VALUES (?, ?, ?, ?)")
            .bind(file, type, author, bytes)
            .all();
    }

    async picture(file: string): Promise<{ type: string; bytes: Uint8Array<ArrayBuffer> } | null> {
        const found = await this.db
            .prepare("SELECT type, bytes FROM pictures WHERE file = ?")
            .bind(file)
            .first<{ type: string; bytes: ArrayLike<number> }>();

        // D1 returns the bytes as a list of numbers.
        return found && { type: found.type, bytes: Uint8Array.from(found.bytes) };
    }
}
