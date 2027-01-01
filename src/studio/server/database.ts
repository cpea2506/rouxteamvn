// Names what Studio needs of its database, which is D1 on the web and SQLite on this computer.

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

/** Asks for all rows that a statement finds or returns. */
export async function rowsOf<Found>(db: Database, sql: string, ...values: unknown[]): Promise<Found[]> {
    const { results } = await db
        .prepare(sql)
        .bind(...values)
        .all<Found>();

    return results;
}
