import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";
import { SITE_URL } from "../scripts/studio-settings.ts";
import { STUDIO_ASSETS } from "../scripts/folders.ts";
import { policyOf } from "../scripts/policy.ts";

const at = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
    cacheDir: process.env.VITE_CACHE,
    plugins: [
        sveltekit({
            // Nothing of Studio can be drawn before somebody is signed in, so one page stands for every address.
            adapter: adapter({ pages: STUDIO_ASSETS, fallback: "index.html" }),
            preprocess: vitePreprocess(),
            paths: { relative: false },
            // Studio asks the site itself when a page is online.
            csp: {
                mode: "hash",
                directives: policyOf(readFileSync(at("src/app.html"), "utf8"), [new URL(SITE_URL).origin]),
            },
        }),
    ],
    css: { preprocessorOptions: { scss: { loadPaths: [at("../src/styles")] } } },
    build: { assetsInlineLimit: 0 },
    server: {
        // Studio is made of the components of the site.
        fs: { allow: [at("..")] },
        // The database of this computer has a server of its own, which `scripts/studio.ts` starts.
        proxy: Object.fromEntries(["/api", "/media"].map((path) => [path, { target: process.env.STUDIO_API }])),
    },
});
