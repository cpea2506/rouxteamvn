// Keeps what the people in Studio want to get done, for all of them to see.
import { calledBy } from "../../lib/text.ts";
import { MAX_TASK, StudioError, type Task } from "../shared/lessons.ts";
import type { Database } from "./database.ts";

/** How many are listed, those that are left first and then the newest. */
const MAX_LISTED = 200;

export class Tasks {
    constructor(
        private readonly db: Database,
        /** Address of the person who asks. */
        private readonly email: string,
        private readonly now = Date.now(),
    ) {}

    async all(): Promise<Task[]> {
        const { results } = await this.db
            .prepare(
                `SELECT t.id, t.path, t.text, t.author, t.created, t.is_done AS isDone, coalesce(p.name, '') AS name
       FROM tasks t LEFT JOIN people p ON p.email = t.author ORDER BY t.is_done, t.id DESC LIMIT ${MAX_LISTED}`,
            )
            .all<Omit<Task, "isDone" | "isMine"> & { isDone: number; name: string }>();

        return results.map(({ name, author, isDone, ...task }) => ({
            ...task,
            // The whole address is only for those who manage people.
            author: calledBy(name, author),
            isMine: author === this.email,
            isDone: Boolean(isDone),
        }));
    }

    async add(text: string, path: string): Promise<void> {
        const written = text.trim();

        if (!written || written.length > MAX_TASK) {
            throw new StudioError("invalid", "task");
        }

        // A lesson that is gone by now leaves a task about none.
        await this.db
            .prepare(
                `INSERT INTO tasks (path, text, author, created)
       VALUES (coalesce((SELECT path FROM lessons WHERE path = ?1), ''), ?2, ?3, ?4)`,
            )
            .bind(path, written, this.email, this.now)
            .all();
    }

    /** Ticks a task off, or takes it back. */
    async settle(id: number, isDone: boolean): Promise<void> {
        await this.db.prepare("UPDATE tasks SET is_done = ? WHERE id = ?").bind(Number(isDone), id).all();
    }

    /** Deletes a task, which only an administrator may do with one of somebody else. */
    async remove(id: number, isAny: boolean): Promise<void> {
        const [gone] = (
            await this.db
                .prepare("DELETE FROM tasks WHERE id = ?1 AND (author = ?2 OR ?3) RETURNING id")
                .bind(id, this.email, Number(isAny))
                .all()
        ).results;

        if (!gone) {
            throw new StudioError("forbidden");
        }
    }
}
