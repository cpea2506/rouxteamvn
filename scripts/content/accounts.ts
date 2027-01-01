// Finds out which accounts made on this computer the database on the web does not have yet.
import type { Database as Sqlite } from "bun:sqlite";
import type { Role } from "../../src/studio/shared/lessons.ts";

/** An account with what its password is checked against, which nobody can turn back into the password. */
interface Account {
    email: string;
    role: Role;
    name: string;
    password: string;
    /** When the password was set, in milliseconds. */
    set: number;
}

/** Lists the accounts somebody can sign in with, which leaves out the one that only this computer knows. */
export const accountsIn = (sqlite: Sqlite): Account[] =>
    sqlite
        .query<Account, []>(
            `SELECT email, role, name, password, password_set AS "set" FROM people
       WHERE password <> '' AND NOT is_off ORDER BY email`,
        )
        .all();

/** What the web knows about an account. */
export type Known = Pick<Account, "role" | "set"> & { isOff: boolean };

/** Picks those that are not there or got their password here later. */
export const newerThan = (accounts: Account[], there: Map<string, Known>): Account[] =>
    accounts.filter(({ email, set }) => set > (there.get(email)?.set ?? -1));

const ROLE_NAMES: Record<Role, string> = { editor: "editor", publisher: "administrator" };

/** Tells what copying an account changes on the web, where it also takes over the role and lets people in again. */
export const changesOf = ({ role }: Account, known: Known | undefined): string =>
    [
        known ? "new password" : `new account as ${ROLE_NAMES[role]}`,
        known && known.role !== role ? `${ROLE_NAMES[known.role]} becomes ${ROLE_NAMES[role]}` : "",
        known?.isOff ? "the suspension ends" : "",
    ]
        .filter(Boolean)
        .join(", ");

const quoted = (value: string | number): string =>
    typeof value === "number" ? String(value) : `'${value.replace(/'/g, "''")}'`;

/** Writes the statement that adds the accounts. One with a newer password on the web stays as it is. */
export const sqlFor = (accounts: Account[]): string =>
    `INSERT INTO people (email, role, name, password, password_set) VALUES ${accounts
        .map(({ email, role, name, password, set }) => `(${[email, role, name, password, set].map(quoted).join(", ")})`)
        .join(", ")}
ON CONFLICT (email) DO UPDATE SET role = excluded.role, name = coalesce(nullif(excluded.name, ''), name),
  password = excluded.password, password_set = excluded.password_set, is_off = 0
WHERE excluded.password_set > people.password_set`;
