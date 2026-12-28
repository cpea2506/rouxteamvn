// Builds Studio for the web into a folder, which `scripts/deploy-studio.ts` puts on Cloudflare.
import { mkdirSync, rmSync } from "node:fs";
import { writeFonts } from "./font-files.ts";
import { policyOf } from "./policy.ts";
import { SITE_URL } from "./studio-settings.ts";
import { sveltePlugin } from "./svelte-plugin.ts";

/** A folder of its own, because the site is deployed from the root of the project. */
export const FOLDER = "./dist-studio";
export const OUTPUT = `${FOLDER}/.cloudflare/output/v1`;
export const WORKER = `${OUTPUT}/workers/default`;

/** Builds the page and the server, and returns the rules on what the page may load. */
export async function buildStudio(): Promise<string> {
    rmSync(FOLDER, { recursive: true, force: true });
    mkdirSync(WORKER, { recursive: true });

    const results = await Promise.all([
        Bun.build({
            entrypoints: ["./src/studio/index.html"],
            outdir: `${WORKER}/assets`,
            minify: true,
            splitting: true,
            conditions: ["production"],
            plugins: [sveltePlugin()],
        }),
        Bun.build({
            entrypoints: ["./src/studio/server/worker.ts"],
            outdir: `${WORKER}/bundle`,
            target: "browser",
        }),
    ]);

    for (const message of results.flatMap(({ logs }) => logs)) {
        console.log(message);
    }

    await writeFonts(`${WORKER}/assets`);

    // Only on the own computer Studio shares its address with the site, and lies in a folder there.
    const file = `${WORKER}/assets/index.html`;
    const page = (await Bun.file(file).text()).replace('<base href="/studio/"', '<base href="/"');
    // Studio asks the site itself when a page is online.
    const policy = policyOf(page, { connect: [new URL(SITE_URL).origin], isFramed: false });

    await Bun.write(file, page);

    return policy;
}

if (import.meta.main) {
    await buildStudio();
    console.log(`Built Studio into ${FOLDER}/`);
}
