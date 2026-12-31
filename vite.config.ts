import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, type Plugin } from "vite";
import { policyOf } from "./scripts/policy.ts";
import { SITE_URL, STUDIO_URL } from "./scripts/studio-settings.ts";

/** Set by `scripts/studio.ts`, which starts the site beside Studio. */
const { STUDIO_API, VITE_CACHE } = process.env;

/**
 * Numbers of the pages in the database of a local Studio, which differ from those in `static`.
 * No proxy, since Kit answers with its files before one is asked.
 */
const database: Plugin = {
    name: "local-database",
    configureServer({ middlewares }) {
        for (const path of STUDIO_API ? ["/release.json", "/totals.json"] : []) {
            middlewares.use(path, (_, response, next) => {
                fetch(new URL(path, STUDIO_API))
                    .then(async (answer) => response.end(await answer.text()))
                    .catch(next);
            });
        }
    },
};

export default defineConfig({
    cacheDir: VITE_CACHE,
    plugins: [
        database,
        sveltekit({
            // Cloudflare shows this file for an address that does not exist, however deep it is.
            adapter: adapter({ pages: "dist", fallback: "404.html" }),
            preprocess: vitePreprocess(),
            paths: { origin: new URL(SITE_URL).origin, relative: false },
            csp: {
                mode: "hash",
                directives: policyOf(readFileSync("src/app.html", "utf8"), [new URL(STUDIO_URL).origin]),
            },
            // A lesson may link to a place that somebody has removed since, which is no reason to stop the build.
            prerender: { handleMissingId: "warn" },
        }),
    ],
    css: { preprocessorOptions: { scss: { loadPaths: [fileURLToPath(new URL("src/styles", import.meta.url))] } } },
    // The policy of the site takes no font from inside a stylesheet.
    build: { assetsInlineLimit: 0 },
});
