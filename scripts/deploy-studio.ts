// Builds Studio for the web and puts it on Cloudflare. `--dry-run` only checks the build.
import cf from "cf/package.json" with { type: "json" };
import siteConfig from "../cloudflare.config.ts";
import { FOLDER, OUTPUT, WORKER, buildStudio } from "./build-studio.ts";
import { migrationFiles } from "./content/local-database.ts";
import { ask } from "./content/web-database.ts";
import { setting } from "./studio-settings.ts";

const text = (value: string) => ({ type: "text", value });

const configOf = (policy: string) => ({
    name: "rouxmethodvn-studio",
    compatibilityDate: siteConfig.worker.compatibilityDate,
    // Versions have addresses of their own, where an old one would stay open.
    previewUrls: false,
    env: {
        DB: { type: "d1", id: setting("STUDIO_DATABASE") },
        ASSETS: { type: "assets" },
        SITE: text(setting("SITE_URL")),
        POLICY: text(policy),
        DEPLOY_HOOK: { type: "secret" },
        BACKUPS: { type: "r2", name: "rouxmethodvn-backups" },
        ACCOUNT: text(setting("STUDIO_ACCOUNT")),
        DATABASE: text(setting("STUDIO_DATABASE")),
        BACKUP_TOKEN: { type: "secret" },
    },
    // Every Sunday night in Vietnam.
    triggers: [{ type: "scheduled", schedule: "0 18 * * 0" }],
    assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: true,
    },
    manifest: {
        type: "complete",
        mainModule: "worker.js",
        modules: { "worker.js": { type: "esm" } },
    },
});

// Only trying out the build needs no database.
if (!process.argv.includes("--dry-run")) {
    const applied = (await ask("SELECT name FROM d1_migrations")).map(([name]) => String(name));
    const missing = migrationFiles().filter((name) => !applied.includes(name));

    if (missing.length) {
        console.error(`The database lacks ${missing.join(", ")}. Run \`bunx cf d1 migrations apply <id>\` first`);
        process.exit(1);
    }
}

const policy = await buildStudio();

await Bun.write(`${WORKER}/worker.config.json`, JSON.stringify(configOf(policy), null, 2));
await Bun.write(
    `${OUTPUT}/config.json`,
    JSON.stringify({
        producer: { name: "cf", version: cf.version },
        buildContext: { isPreview: false },
    }),
);

const deploy = Bun.spawn(["bunx", "cf", "deploy", "--prebuilt", ...process.argv.slice(2)], {
    cwd: FOLDER,
    stdio: ["inherit", "inherit", "inherit"],
});

process.exit(await deploy.exited);
