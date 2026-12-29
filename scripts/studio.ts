// Serves the lesson editor beside the site, with the lessons in a database on this computer. `--sign-in` asks for
// an address and a password, as Studio on the web does.
import site from "../index.html";
import studio from "../src/studio/index.html";
import type { Addresses } from "../src/lib/addresses.ts";
import type { SiteIndex } from "../src/lib/content/types.ts";
import { StudioError } from "../src/studio/lessons.ts";
import { answer } from "../src/studio/server/api.ts";
import { openLocal, publishedIn } from "./content/local-database.ts";
import { sampleReaders } from "./content/sample-readers.ts";
import { publishedPictures, readPublished, revisionsOf, totalsIn, writePublished } from "./content/published.ts";
import { STUDIO_URL } from "./studio-settings.ts";

const hasSignIn = process.argv.includes("--sign-in");
const PORT = Number(process.env.PORT ?? 3100);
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

/** Reads where the pages are from what the site was built from last. */
async function addressesNow(): Promise<Addresses> {
    const { addresses } = (await Bun.file(`${ROOT}/src/content/app/index.json`).json()) as SiteIndex;

    return addresses;
}

const pathsOnline = (): string[] => publishedIn(db).lessons.map(({ path }) => path);

function respond(request: Request): Response | Promise<Response> {
    // Turns away other websites that point their own name at this computer.
    if (!HOSTS.has(request.headers.get("host") ?? "")) {
        return new Response(null, { status: 403 });
    }

    return answer(request, {
        db,
        site: "/",
        studio: STUDIO_URL,
        rebuild,
        visits: { add: async () => undefined, over: async (span) => sampleReaders(pathsOnline(), span) },
        ...(!hasSignIn && { email }),
    });
}

const server = Bun.serve({
    hostname: "127.0.0.1",
    port: PORT,
    // Publishing rebuilds the site data, which can outlast the default.
    idleTimeout: 120,
    // Bundles again on each page load, so a published lesson shows up without a restart.
    development: { hmr: false },
    routes: {
        "/studio": studio,
        "/studio/*": studio,
        "/*": site,
        "/media/*": respond,
        "/api/*": respond,
        "/release.json": () => Response.json(revisionsOf(publishedIn(db))),
        "/addresses.json": async () => Response.json(await addressesNow()),
        "/totals.json": () => Response.json(totalsIn(publishedIn(db))),
    },
});

console.log(`Lesson editor: ${server.url}studio`);
