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
            outdir: `${WORKER}/assets/studio`,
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

    await writeFonts(`${WORKER}/assets/studio`);

    // Every lesson has an address in Studio, and all of them open the one page at the root.
    const page = Bun.file(`${WORKER}/assets/studio/index.html`);
    // Studio asks the site itself when a page is online.
    const policy = policyOf(await page.text(), { connect: [new URL(SITE_URL).origin], isFramed: false });

    await Bun.write(`${WORKER}/assets/index.html`, page);
    await page.delete();

    return policy;
}

if (import.meta.main) {
    await buildStudio();
    console.log(`Built Studio into ${FOLDER}/`);
}
