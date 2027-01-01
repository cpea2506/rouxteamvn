// Counts how often somebody asks for what a stranger may ask, such as to sign in.
import { StudioError } from "../shared/lessons.ts";
import { base64Of } from "../shared/password.ts";
import type { Database } from "./database.ts";

const TRIES_TIME = 15 * 60_000;

/** Returns a fingerprint, so that neither an address nor a key is kept as it is. */
export const printOf = async (text: string): Promise<string> =>
    base64Of(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

/** Returns what one customer has, which is a whole address or the first half of an IPv6 one. */
export function networkOf(address: string): string {
    if (!address.includes(":") || address.includes(".")) {
        return address;
    }

    const [head = [], tail = []] = address.split("::").map((part) => part.split(":").filter(Boolean));
    const gap = Array.from({ length: Math.max(0, 8 - head.length - tail.length) }, () => "0");

    return [...head, ...gap, ...tail]
        .slice(0, 4)
        .map((group) => parseInt(group, 16).toString(16))
        .join(":");
}

/**
 * Stops whoever asks more often than one of the limits allows. A single step asks and counts, so many requests at
 * once count as well, and one that is stopped writes nothing.
 */
export async function countTry(db: Database, limits: Record<string, number>, now: number): Promise<void> {
    const tries = await Promise.all(
        Object.entries(limits).map(async ([who, most]) => ({ who: await printOf(who), most })),
    );

    const [, counted] = await db.batch([
        db.prepare("DELETE FROM tries WHERE since < ?").bind(now - TRIES_TIME),
        db
            .prepare(
                `INSERT INTO tries (who, count, since)
       SELECT value ->> 'who', 1, ?2 FROM json_each(?1) WHERE NOT EXISTS (
         SELECT 1 FROM json_each(?1) l JOIN tries t ON t.who = l.value ->> 'who' WHERE t.count >= l.value ->> 'most')
       ON CONFLICT (who) DO UPDATE SET count = count + 1 RETURNING who`,
            )
            .bind(JSON.stringify(tries), now),
    ]);

    if (!counted?.results.length) {
        throw new StudioError("tooManyTries");
    }
}
