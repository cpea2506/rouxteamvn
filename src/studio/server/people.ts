// Keeps who may open Studio, what each of them may do and what they chose for themselves.
import { StudioError, type Member, type Person, type PersonChange } from "../shared/lessons.ts";
import type { Following } from "../shared/preferences.ts";
import type { Database, Statement } from "./drafts.ts";
import { IS_THERE } from "./presence.ts";

/** Somebody who may come in, with what they chose. */
export interface Admitted extends Person {
    preferences: Following;
    isNew: boolean;
}

/** Whether somebody else is left who can manage Studio, for a statement whose first value is an address. */
const HAS_OTHER = "EXISTS (SELECT 1 FROM people WHERE role = 'publisher' AND NOT is_off AND email <> ?1)";
/** Whether nobody has this address any more, which is asked after the change in the same step. */
const IS_FREE = "NOT EXISTS (SELECT 1 FROM people WHERE email = ?1)";

export class People {
    constructor(private readonly db: Database) {}

    private async rows<Found>(sql: string, ...values: unknown[]): Promise<Found[]> {
        const statement = this.db.prepare(sql).bind(...values);

        return (await statement.all<Found>()).results;
    }

    /** Finds somebody who may come in, which leaves out those who are switched off or were never added. */
    async admitted(email: string): Promise<Admitted | undefined> {
        const [person] = await this.rows<Person & { preferences: string; isNew: number }>(
            "SELECT email, role, name, preferences, seen IS NULL AS isNew FROM people WHERE email = ? AND NOT is_off",
            email,
        );

        return (
            person && {
                ...person,
                preferences: JSON.parse(person.preferences) as Following,
                isNew: Boolean(person.isNew),
            }
        );
    }

    async all(now = Date.now()): Promise<Member[]> {
        const rows = await this.rows<
            Person & { isOff: number; isHere: number; hasPassword: number; seen: number | null }
        >(
            `SELECT email, role, name, seen, is_off AS isOff, password <> '' AS hasPassword,
         EXISTS (SELECT 1 FROM presence p WHERE p.email = people.email AND ${IS_THERE}) AS isHere
       FROM people ORDER BY coalesce(nullif(name, ''), email) COLLATE NOCASE`,
            now,
        );

        return rows.map(({ isOff, isHere, hasPassword, ...person }) => ({
            ...person,
            hasPassword: Boolean(hasPassword),
            isOff: Boolean(isOff),
            isHere: Boolean(isHere),
        }));
    }

    /** Adds a person with what is kept of their password. */
    async add({ email, role, name }: Person, password: string): Promise<void> {
        const done = await this.rows(
            `INSERT INTO people (email, role, name, password, password_set) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (email) DO NOTHING RETURNING email`,
            email,
            role,
            name,
            password,
            Date.now(),
        );

        if (!done.length) {
            throw new StudioError("personExists");
        }
    }

    /** Changes a person, as long as somebody is left who can manage Studio. */
    async change({ email, role, name, isOff, address }: PersonChange, password?: string): Promise<void> {
        if (address && address !== email && (await this.rows("SELECT 1 FROM people WHERE email = ?", address)).length) {
            throw new StudioError("personExists");
        }

        // Asked in the same step as the change, or two administrators could step down at once.
        const change = this.db
            .prepare(
                `UPDATE people SET role = coalesce(?2, role), name = coalesce(?3, name),
         is_off = coalesce(?4, is_off), email = coalesce(?5, email),
         password = coalesce(?6, password), password_set = iif(?6 IS NULL, password_set, ?7)
       WHERE email = ?1 AND (role <> 'publisher' OR is_off OR ${HAS_OTHER}
         OR (coalesce(?2, role) = 'publisher' AND NOT coalesce(?4, is_off)))
       RETURNING email`,
            )
            .bind(
                email,
                role ?? null,
                name ?? null,
                isOff === undefined ? null : Number(isOff),
                address ?? null,
                password ?? null,
                Date.now(),
            );

        await this.settle(email, [change, ...(address ? this.handOver(email, address) : [])], Boolean(address));
    }

    /** Takes a person off the list, and the address out of all that they wrote. */
    remove(email: string): Promise<void> {
        const change = this.db
            .prepare(
                `DELETE FROM people WHERE email = ?1 AND (role <> 'publisher' OR is_off OR ${HAS_OTHER})
       RETURNING email`,
            )
            .bind(email);

        return this.settle(email, [change, ...this.handOver(email, "")]);
    }

    /** Runs a change, and tells why it did nothing. Whoever may not come in any more is signed out as well. */
    private async settle(email: string, statements: [Statement, ...Statement[]], isMoved = false): Promise<void> {
        // A sign-in without an address still tells its browser why it ended, and nobody can use it again.
        const ending = isMoved ? "DELETE FROM sessions" : "UPDATE sessions SET email = ''";

        const [done] = await this.db.batch([
            ...statements,
            ...["DELETE FROM presence", ending].map((sql) =>
                this.db
                    .prepare(
                        `${sql} WHERE email = ?1 AND NOT EXISTS (SELECT 1 FROM people WHERE email = ?1 AND NOT is_off)`,
                    )
                    .bind(email),
            ),
        ]);

        if (!done?.results.length) {
            const isListed = (await this.rows("SELECT 1 FROM people WHERE email = ?", email)).length;

            throw new StudioError(isListed ? "lastPublisher" : "personGone");
        }
    }

    /** Puts another address on the lessons and pictures of a person, once the change before it was made. */
    private handOver = (email: string, address: string): Statement[] =>
        ["revisions", "pictures"].map((table) =>
            this.db.prepare(`UPDATE ${table} SET author = ?2 WHERE author = ?1 AND ${IS_FREE}`).bind(email, address),
        );

    async rename(email: string, name: string): Promise<void> {
        await this.rows("UPDATE people SET name = ? WHERE email = ? RETURNING email", name, email);
    }

    /** Keeps what somebody chose. A choice that is null goes back to the usual one. */
    async choose(email: string, choices: object): Promise<void> {
        await this.rows(
            "UPDATE people SET preferences = json_patch(preferences, ?) WHERE email = ? RETURNING email",
            JSON.stringify(choices),
            email,
        );
    }
}
