// Builds Studio for the web into a folder, which `scripts/deploy-studio.ts` puts on Cloudflare.
import { rmSync } from "node:fs";
import { $ } from "bun";
import { STUDIO, STUDIO_WORKER } from "./folders.ts";

/** Builds the pages and the server. */
export async function buildStudio(): Promise<void> {
    rmSync(STUDIO, { recursive: true, force: true });
    // Kit looks for its files from the folder it is started in.
    await $`bunx --bun vite build`.cwd("studio");
    await Bun.build({
        entrypoints: ["./src/studio/server/worker.ts"],
        outdir: `${STUDIO_WORKER}/bundle`,
        target: "browser",
        // Names stay, so an error in the logs of Cloudflare still tells where it came from.
        minify: { whitespace: true, syntax: true },
    });
}

if (import.meta.main) {
    await buildStudio();
    console.log(`Built Studio into ${STUDIO}/`);
}
