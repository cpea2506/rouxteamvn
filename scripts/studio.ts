// Serves the lesson editor beside the site, with the lessons in a database on this computer. `--sign-in` asks for
// an address and a password, as Studio on the web does.
import { StudioError } from "../src/studio/shared/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import { openLocal, publishedIn } from "./content/local-database.ts";
import { sampleReaders } from "./content/sample-readers.ts";
import { publishedPictures, readPublished, revisionsOf, totalsIn, writePublished } from "./content/published.ts";

const hasSignIn = process.argv.includes("--sign-in");
const PORT = Number(process.env.PORT ?? 3100);
const SITE_PORT = Number(process.env.SITE_PORT ?? 3000);
const SITE = `http://localhost:${SITE_PORT}/`;
const STUDIO = `http://localhost:${PORT}/`;
const HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
const ROOT = `${import.meta.dir}/..`;
/** Who works here. `STUDIO_EMAIL` stands in for another person, who is added to try working together. */
const OWNER = "owner@localhost";
const email = process.env.STUDIO_EMAIL ?? OWNER;

/** The lessons that are being written. `STUDIO_FILE` keeps a trial away from them. */
const FILE = process.env.STUDIO_FILE ?? `${ROOT}/content/studio.sqlite`;

const db = openLocal(FILE, OWNER, () => ({
    ...readPublished(),
    pictures: publishedPictures(),
}));

if (email !== OWNER) {
    db.sqlite.query("INSERT OR IGNORE INTO people (email, role) VALUES (?, 'editor')").run(email);
}

let queue: Promise<unknown> = Promise.resolve();

/** Builds the site data from what is published, one build at a time. */
function rebuild(): Promise<void> {
    const turn = queue.then(async () => {
        writePublished(publishedIn(db));

        const build = Bun.spawn(["bun", "scripts/build-content.ts", "--live"], {
            cwd: ROOT,
            stdin: "ignore",
            stdout: "ignore",
            stderr: "pipe",
        });

        const output = await new Response(build.stderr).text();

        if ((await build.exited) === 0) {
            return;
        }

        // Bun prints the code around an error, while its message is one line.
        const line = output.split("\n").find((each) => each.startsWith("error:"));

        throw new StudioError("build", line ?? output.slice(-600));
    });

    queue = turn.catch(() => undefined);

    return turn;
}

const pathsOnline = (): string[] => publishedIn(db).lessons.map(({ path }) => path);

function respond(request: Request): Response | Promise<Response> {
    // Turns away other websites that point their own name at this computer.
    if (!HOSTS.has(request.headers.get("host") ?? "")) {
        return new Response(null, { status: 403 });
    }

    return answer(request, {
        db,
        site: SITE,
        studio: process.env.STUDIO_URL ?? STUDIO,
        rebuild,
        visits: { add: async () => undefined, over: async (span) => sampleReaders(pathsOnline(), span) },
        ...(!hasSignIn && { email }),
    });
}

const api = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    // Publishing rebuilds the site data, which can outlast the default.
    idleTimeout: 120,
    routes: {
        "/release.json": () => Response.json(revisionsOf(publishedIn(db))),
        "/totals.json": () => Response.json(totalsIn(publishedIn(db))),
    },
    fetch: respond,
});

/** Starts the server of Vite for one of the two apps, which passes on what is for the database. */
const open = (folder: string, port: number) =>
    Bun.spawn(["bunx", "--bun", "vite", "dev", "--port", `${port}`, "--strictPort"], {
        cwd: `${ROOT}/${folder}`,
        env: {
            ...process.env,
            SITE_URL: SITE,
            STUDIO_URL: STUDIO,
            STUDIO_API: api.url.href,
            // Servers that share a cache overwrite the packages of each other, and Vite turns away
            // a second Studio.
            VITE_CACHE: `${ROOT}/node_modules/.vite/${port}`,
        },
        stdio: ["ignore", "ignore", "inherit"],
    });

const servers = [open(".", SITE_PORT), open("studio", PORT)];

for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
        servers.forEach((server) => server.kill());
        process.exit();
    });
}

console.log(`Lesson editor: ${STUDIO}\nSite: ${SITE}`);
