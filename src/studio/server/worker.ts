// Runs Studio on the web. Its page is there for everybody, and every request for data needs a sign-in.
import { StudioError } from "../shared/lessons.ts";
import { answer } from "./api.ts";
import { backUp, type Store } from "./backup.ts";
import type { Database } from "./database.ts";
import { noteBackup } from "./notes.ts";
import { Visits, type Counter } from "./visits.ts";

interface Env {
    DB: Database;
    /** The page of Studio with its scripts. */
    ASSETS: { fetch(request: Request): Promise<Response> };
    SITE: string;
    /** Secret address that starts a new build of the public site. */
    DEPLOY_HOOK?: string;
    BACKUPS: Store;
    /** Where opened pages are written, read and held back when they are too many. */
    VISITS: Counter["dataset"];
    ANALYTICS: Counter["sql"];
    PACE: Counter["pace"];
    ACCOUNT: string;
    DATABASE: string;
    /** Secret token for the export, which can change the database as well. */
    BACKUP_TOKEN?: string;
}

async function rebuild({ DEPLOY_HOOK }: Env): Promise<void> {
    if (!DEPLOY_HOOK) {
        throw new StudioError("build", "DEPLOY_HOOK");
    }

    // The reason stays out, since it can name the secret address.
    const response = await fetch(DEPLOY_HOOK, { method: "POST", signal: AbortSignal.timeout(10_000) }).catch(
        () => undefined,
    );

    if (!response?.ok) {
        throw new StudioError("build", `Cloudflare ${response?.status ?? ""}`.trim());
    }
}

async function respond(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (/^\/(api|media)\//.test(pathname)) {
        return answer(request, {
            db: env.DB,
            site: env.SITE,
            rebuild: () => rebuild(env),
            visits: new Visits(env.DB, { dataset: env.VISITS, sql: env.ANALYTICS, pace: env.PACE }),
        });
    }

    const response = await env.ASSETS.fetch(request);
    const isPage = response.headers.get("content-type")?.startsWith("text/html");

    // A file that an older Studio had is answered with the page, which must not be kept in its place.
    if (!response.ok || isPage || !pathname.startsWith("/_app/immutable/")) {
        return response;
    }

    const { body, status, headers } = response;
    const kept = new Headers(headers);

    kept.set("Cache-Control", "public, max-age=31536000, immutable");

    return new Response(body, { status, headers: kept });
}

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const address = new URL(request.url);

        // A domain of its own would otherwise answer without encryption as well.
        if (address.protocol === "http:") {
            address.protocol = "https:";

            return new Response(null, { status: 308, headers: { Location: address.href } });
        }

        const { body, status, headers } = await respond(request, env);
        const guarded = new Headers(headers);

        // The page names what it may load itself, but who may frame it only counts here.
        guarded.set("Content-Security-Policy", "frame-ancestors 'none'");
        guarded.set("Strict-Transport-Security", "max-age=31536000");
        guarded.set("Referrer-Policy", "strict-origin-when-cross-origin");
        guarded.set("X-Content-Type-Options", "nosniff");
        guarded.set("X-Frame-Options", "DENY");
        guarded.set("X-Robots-Tag", "noindex, nofollow");

        return new Response(body, { status, headers: guarded });
    },

    /** Runs once a week. Administrators see in Studio when it did not. */
    async scheduled({ scheduledTime }: { scheduledTime: number }, env: Env): Promise<void> {
        if (!env.BACKUP_TOKEN) {
            throw new Error("BACKUP_TOKEN is not set");
        }

        const source = { account: env.ACCOUNT, database: env.DATABASE, token: env.BACKUP_TOKEN };

        const day = new Date(scheduledTime).toISOString().slice(0, 10);

        await backUp(source, env.BACKUPS, day);
        await noteBackup(env.DB, day);
    },
};
