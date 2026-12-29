// Counts who reads the site in Analytics Engine, apart from the lessons and without keeping who somebody is.
import { isLocale } from "../../lib/types.ts";
import { MAX_ADDRESS, MAX_VISITS, type Visit } from "../../lib/visits.ts";
import {
    HOME,
    OTHER,
    StudioError,
    type Device,
    type PageReach,
    type Readers,
    type Share,
    type Span,
} from "../lessons.ts";
import { isFields } from "../safe.ts";
import type { Database } from "./drafts.ts";
import { printOf } from "./tries.ts";

/** Where visits are written, a data set of Analytics Engine. */
interface Dataset {
    writeDataPoint: (point: { indexes: string[]; blobs: string[]; doubles: number[] }) => void;
}

/** Where they are read again, which is Analytics SQL. */
interface Sql {
    query: (request: { query: string; params: Record<string, string> }) => Promise<{ data: Record<string, unknown>[] }>;
}

/** Stops whoever asks too often, without writing to the database for it. */
interface Pace {
    limit: (request: { key: string }) => Promise<{ success: boolean }>;
}

export interface Counter {
    dataset: Dataset;
    sql: Sql;
    pace: Pace;
}

/** What Cloudflare and the browser tell about a reader. */
export interface Visitor {
    network: string;
    agent: string;
    country: string;
}

/** Takes visits from the site, and tells who read it. */
export interface VisitLog {
    add: (visits: unknown, visitor: Visitor) => Promise<void>;
    over: (span: Span) => Promise<Readers>;
}

/** Name of the data set, which `scripts/deploy-studio.ts` sets up. */
export const DATASET = "visits";

const DAY = 86_400_000;
/** How long somebody counts as reading after they opened a page. */
const PRESENT = 5 * 60_000;
/** Most parts of a whole that are told apart. */
const MAX_SHARES = 8;
const MAX_MISSING = 20;
/** Most rows of one answer, so that made-up addresses cannot fill up Studio. */
const MAX_ROWS = 2000;

/** The columns, in the order in which `add` writes them. */
const COLUMNS = {
    kind: "blob1",
    path: "blob2",
    country: "blob3",
    device: "blob4",
    browser: "blob5",
    locale: "blob6",
    source: "blob7",
    isOffline: "double1",
    hasLanded: "double2",
} as const;

const BOT = /bot|crawl|spider|headless|lighthouse/i;

/** Browsers by what they call themselves. Most also claim to be Chrome or Safari, so those come last. */
const BROWSERS: [string, RegExp][] = [
    ["Cốc Cốc", /coc_coc/i],
    ["Zalo", /zalo/i],
    ["Facebook", /FBA[NV]|FB_IAB/],
    ["Samsung Internet", /SamsungBrowser/],
    ["Edge", /Edg(e|A|iOS)?\//],
    ["Opera", /OPR\/|OPT\//],
    ["Firefox", /Firefox|FxiOS/],
    ["Chrome", /Chrome|CriOS/],
    ["Safari", /Safari/],
];

export const browserOf = (agent: string): string => BROWSERS.find(([, sign]) => sign.test(agent))?.[0] ?? OTHER;

export function deviceOf(agent: string, hasTouch: boolean): Device {
    const isTablet = /iPad|Tablet/.test(agent) || (agent.includes("Android") && !agent.includes("Mobile"));

    if (isTablet || (hasTouch && agent.includes("Macintosh"))) {
        return "tablet";
    }

    return /Mobi|iPhone|Android/.test(agent) ? "phone" : "computer";
}

/** Takes away what a website puts before its name for phones and for leaving links. */
const siteOf = (source: string): string => source.toLowerCase().replace(/^(www|m|l|lm)\./, "");

/** Reads one visit, which anybody could have made up. */
function visitIn(value: unknown): Visit {
    const { path, isMissing, locale, source, hasTouch, isOffline } = isFields(value) ? value : {};
    const isText = (each: unknown): each is string => typeof each === "string" && each.length <= MAX_ADDRESS;

    if (!isText(path) || !isLocale(locale) || !(source === null || isText(source))) {
        throw new StudioError("invalid", "visit");
    }

    return {
        path,
        isMissing: isMissing === true,
        locale,
        source,
        hasTouch: hasTouch === true,
        isOffline: isOffline === true,
    };
}

/** Kept keys, so that only the first visit after a start asks the database. */
const keys = new WeakMap<Database, { day: string; key: string }>();

/** Returns the key of a day. The first visit of the next day replaces it, and no code can be made again. */
async function keyOf(db: Database, day: string): Promise<string> {
    const kept = keys.get(db);

    if (kept?.day === day) {
        return kept.key;
    }

    const [, found] = await db.batch<{ value: string }>([
        db
            .prepare(
                `INSERT INTO notes (name, value) VALUES ('readers', ?)
       ON CONFLICT (name) DO UPDATE SET value = excluded.value
         WHERE substr(notes.value, 1, 10) < substr(excluded.value, 1, 10)`,
            )
            .bind(`${day} ${crypto.randomUUID()}`),
        db.prepare("SELECT value FROM notes WHERE name = 'readers'"),
    ]);

    const key = found?.results[0]?.value ?? "";

    keys.set(db, { day, key });

    return key;
}

const dayOf = (time: number): string => new Date(time).toISOString().slice(0, 10);

/** Adds up the same names, and puts the small ones and the unknown ones together at the end. */
export function sharesOf(rows: Share[]): Share[] {
    const counts = new Map<string, number>();

    for (const { name, count } of rows) {
        counts.set(name, (counts.get(name) ?? 0) + count);
    }

    const all = [...counts].map(([name, count]) => ({ name, count })).sort((one, other) => other.count - one.count);
    const known = all.filter(({ name }) => name !== OTHER);
    const shown = known.slice(0, MAX_SHARES);
    const rest = all.reduce((total, each) => total + (shown.includes(each) ? 0 : each.count), 0);

    return rest ? [...shown, { name: OTHER, count: rest }] : shown;
}

export class Visits implements VisitLog {
    constructor(
        private readonly db: Database,
        private readonly counter: Counter,
        private readonly now = Date.now(),
    ) {}

    /** Writes visits down under a code that stands for the reader today and for nobody tomorrow. */
    async add(visits: unknown, { network, agent, country }: Visitor): Promise<void> {
        if (!Array.isArray(visits) || !visits.length || visits.length > MAX_VISITS) {
            throw new StudioError("invalid", "visits");
        }

        const read = visits.map(visitIn);

        if (BOT.test(agent)) {
            return;
        }

        if (!(await this.counter.pace.limit({ key: network })).success) {
            throw new StudioError("tooManyTries");
        }

        const reader = await printOf(`${await keyOf(this.db, dayOf(this.now))} ${network} ${agent}`);

        for (const { path, isMissing, locale, source, hasTouch, isOffline } of read) {
            this.counter.dataset.writeDataPoint({
                indexes: [reader],
                blobs: [
                    isMissing ? "missing" : "open",
                    path || HOME,
                    // Cloudflare also has codes for an unknown place and for Tor.
                    /^(?!XX)[A-Z]{2}$/.test(country) ? country : OTHER,
                    deviceOf(agent, hasTouch),
                    browserOf(agent),
                    locale,
                    siteOf(source ?? ""),
                ],
                doubles: [Number(isOffline), Number(source !== null)],
            });
        }
    }

    async over(span: Span): Promise<Readers> {
        const { isOffline, hasLanded, ...names } = COLUMNS;
        const since = Date.parse(dayOf(this.now)) - (span - 1) * DAY;
        const opened = `${names.kind} = 'open'`;
        const reach = "COUNT(DISTINCT index1) AS readers, COUNT(*) AS opens";

        const byPage = (column: string) =>
            this.rows(
                `${names.path} AS path, ${column} AS name, COUNT(*) AS count`,
                `${opened} GROUP BY path, name ORDER BY count DESC LIMIT ${MAX_ROWS}`,
                since,
            );

        const by = (column: string, only = opened, most = MAX_ROWS) =>
            this.rows(
                `${column} AS name, COUNT(*) AS count`,
                `${only} GROUP BY name ORDER BY count DESC LIMIT ${most}`,
                since,
            );

        const [days, online, reached, countries, devices, browsers, languages, sources, missing, published] =
            await Promise.all([
                this.rows(
                    `formatDateTime(timestamp, '%Y-%m-%d') AS day, ${reach}, SUM(${isOffline}) AS offline`,
                    `${opened} GROUP BY day ORDER BY day LIMIT ${MAX_ROWS}`,
                    since,
                ),
                this.rows("COUNT(DISTINCT index1) AS readers", `${names.kind} != ''`, this.now - PRESENT),
                this.rows(
                    `${names.path} AS path, ${reach}`,
                    `${opened} GROUP BY path ORDER BY readers DESC LIMIT ${MAX_ROWS}`,
                    since,
                ),
                byPage(names.country),
                byPage(names.device),
                by(names.browser),
                by(names.locale),
                by(names.source, `${opened} AND ${hasLanded} = 1`),
                by(names.path, `${names.kind} = 'missing'`, MAX_MISSING),
                this.db
                    .prepare("SELECT path FROM lessons WHERE published IS NOT NULL")
                    .all<{ path: string }>()
                    .then(({ results }) => new Set(results.map(({ path }) => path))),
            ]);

        const countsOf = (rows: Record<string, unknown>[], path?: string): Share[] =>
            rows
                .filter((row) => path === undefined || row.path === path)
                .map(({ name, count }) => ({ name: String(name), count: Number(count) }));

        const totals = new Map(days.map((row) => [String(row.day), row]));
        const sum = (column: string): number => days.reduce((total, row) => total + Number(row[column]), 0);

        return {
            isSample: false,
            online: Number(online[0]?.readers ?? 0),
            readers: sum("readers"),
            opens: sum("opens"),
            offline: sum("offline"),
            days: Array.from({ length: span }, (_, i) => {
                const day = dayOf(since + i * DAY);
                const { readers = 0, opens = 0 } = totals.get(day) ?? {};

                return { day, readers: Number(readers), opens: Number(opens) };
            }),
            // Anybody can send any address, and a page may be gone by now.
            pages: reached
                .filter(({ path }) => published.has(String(path)))
                .map(({ path, readers, opens }): PageReach => ({
                    path: String(path),
                    readers: Number(readers),
                    opens: Number(opens),
                    countries: sharesOf(countsOf(countries, String(path))),
                    devices: sharesOf(countsOf(devices, String(path))),
                })),
            countries: sharesOf(countsOf(countries)),
            devices: sharesOf(countsOf(devices)),
            browsers: sharesOf(countsOf(browsers)),
            languages: sharesOf(countsOf(languages)),
            sources: sharesOf(countsOf(sources)),
            missing: countsOf(missing),
        };
    }

    /** Asks for visits since a time. Cloudflare may answer with numbers as text. */
    private async rows(columns: string, rest: string, since: number): Promise<Record<string, unknown>[]> {
        const { data } = await this.counter.sql.query({
            query: `SELECT ${columns} FROM events.analyticsEngine."${DATASET}" WHERE timestamp >= $since AND ${rest}`,
            params: { since: new Date(since).toISOString() },
        });

        return data;
    }
}
