// Lets people in with an address and a password, and knows their browser by a cookie from then on.
import { StudioError } from "../shared/lessons.ts";
import { base64Of } from "../shared/password.ts";
import type { Database } from "./database.ts";
import { countTry, printOf } from "./tries.ts";

const COOKIE = "studio-session";
/** Tells a browser to take the cookie only over https and only for this very host. */
const HOST_ONLY = "__Host-";
const DAY = 86_400_000;
/** How long a remembered browser stays signed in while nobody uses it. */
const STAY = 90 * DAY;
/** The longest that any other browser stays signed in, which also forgets it when it closes. */
const VISIT = DAY;
/** The longest that browsers keep a cookie. How long it counts is decided here. */
const COOKIE_SECONDS = 400 * 86_400;
/** How often somebody may try within a quarter of an hour, from one network and for one address there. */
const MAX_TRIES = { network: 30, pair: 10 };
/** How often an address may be tried from everywhere, which is high or anybody could shut a person out. */
const MAX_ANYWHERE = 300;

const randomKey = (): string => base64Of(crypto.getRandomValues(new Uint8Array(32)));

/** Returns what is kept of a proof. The browser did the slow part, so one quick step more is enough. */
export async function sealed(proof: unknown): Promise<string> {
    if (typeof proof !== "string" || !/^[\w-]{43}$/.test(proof)) {
        throw new StudioError("invalid", "password");
    }

    const salt = randomKey();

    return `${salt}.${await printOf(salt + proof)}`;
}

async function isRight(kept: string, proof: unknown): Promise<boolean> {
    const [salt, print] = kept.split(".");

    return Boolean(salt && print) && print === (await printOf(`${salt}${String(proof)}`));
}

const isSecure = (request: Request): boolean => new URL(request.url).protocol === "https:";
const cookieFor = (request: Request): string => (isSecure(request) ? HOST_ONLY : "") + COOKIE;

const keyIn = (request: Request): string =>
    new RegExp(`(?:^|;\\s*)${cookieFor(request)}=([\\w-]+)`).exec(request.headers.get("cookie") ?? "")?.[1] ?? "";

/**
 * Writes the cookie, which no script can read and no other website can send. An empty key takes it away, and one
 * that is not kept goes when the browser closes.
 */
export const cookieOf = (key: string, request: Request, isKept = false): string =>
    [
        `${cookieFor(request)}=${key}`,
        "Path=/",
        "HttpOnly",
        "SameSite=Strict",
        ...(key && !isKept ? [] : [`Max-Age=${key ? COOKIE_SECONDS : 0}`]),
        ...(isSecure(request) ? ["Secure"] : []),
    ].join("; ");

/** Tells a remembered sign-in from one for a single visit, which never lasts longer than it did at first. */
const isLong = ({ made, expires }: { made: number; expires: number }): boolean => expires - made > VISIT;

export class SignIn {
    constructor(
        private readonly db: Database,
        private readonly now = Date.now(),
    ) {}

    /**
     * Finds out who sent a request, and lets the sign-in last longer while it is used. The address is empty for
     * somebody who was suspended or deleted since, and missing for a browser that is not signed in.
     */
    async emailOf(request: Request): Promise<string | undefined> {
        const key = keyIn(request) && (await printOf(keyIn(request)));

        const found = await this.db
            .prepare(
                `SELECT s.email, s.made, s.expires FROM sessions s LEFT JOIN people p ON p.email = s.email
       WHERE s.key = ? AND s.expires > ? AND (s.email = '' OR s.made >= p.password_set)`,
            )
            .bind(key, this.now)
            .first<{ email: string; made: number; expires: number }>();

        // Once a day is enough, or every request would write.
        if (found?.email && isLong(found) && found.expires < this.now + STAY - DAY) {
            await this.db
                .prepare("UPDATE sessions SET expires = ? WHERE key = ?")
                .bind(this.now + STAY, key)
                .all();
        }

        return found?.email;
    }

    /** Tells whether the browser that sent a request is remembered. */
    async isKept(request: Request): Promise<boolean> {
        const found = await this.db
            .prepare("SELECT made, expires FROM sessions WHERE key = ?")
            .bind(await printOf(keyIn(request)))
            .first<{ made: number; expires: number }>();

        return Boolean(found && isLong(found));
    }

    /** Checks an address with the proof of its password, and returns the key for the cookie. */
    async enter(email: string, proof: unknown, network: string, isKept = false): Promise<string> {
        await this.countTry(email, network);

        const person = await this.db
            .prepare("SELECT password, is_off AS isOff FROM people WHERE email = ?")
            .bind(email)
            .first<{ password: string; isOff: number }>();

        // The same answer for an unknown address and a wrong password, so it tells nothing about the list.
        if (!(await isRight(person?.password ?? "", proof))) {
            throw new StudioError("wrongSignIn");
        }

        if (person?.isOff) {
            throw new StudioError("unlisted");
        }

        return this.open(email, isKept);
    }

    /** Sets another password for whoever knows the old one. Every other browser has to sign in again. */
    async change(email: string, old: unknown, next: unknown, network: string, isKept = false): Promise<string> {
        const password = await sealed(next);

        await this.countTry(email, network);

        const person = await this.db
            .prepare("SELECT password FROM people WHERE email = ?")
            .bind(email)
            .first<{ password: string }>();

        if (!(await isRight(person?.password ?? "", old))) {
            throw new StudioError("wrongPassword");
        }

        // An administrator may have reset the password since it was read, and theirs has to stay.
        const done = await this.db
            .prepare(
                "UPDATE people SET password = ?, password_set = ? WHERE email = ? AND password = ? RETURNING email",
            )
            .bind(password, this.now, email, person?.password)
            .first();

        if (!done) {
            throw new StudioError("wrongPassword");
        }

        return this.open(email, isKept);
    }

    async leave(request: Request): Promise<void> {
        await this.db
            .prepare("DELETE FROM sessions WHERE key = ?")
            .bind(await printOf(keyIn(request)))
            .all();
    }

    private async open(email: string, isKept: boolean): Promise<string> {
        const key = randomKey();

        await this.db.batch([
            this.db.prepare("DELETE FROM sessions WHERE expires <= ?").bind(this.now),
            this.db
                .prepare("INSERT INTO sessions (key, email, made, expires) VALUES (?, ?, ?, ?)")
                .bind(await printOf(key), email, this.now, this.now + (isKept ? STAY : VISIT)),
        ]);

        return key;
    }

    /** Stops whoever tries out passwords. */
    private countTry(email: string, network: string): Promise<void> {
        const limits = {
            [`network ${network}`]: MAX_TRIES.network,
            [`pair ${email} ${network}`]: MAX_TRIES.pair,
            [`address ${email}`]: MAX_ANYWHERE,
        };

        return countTry(this.db, limits, this.now);
    }
}
