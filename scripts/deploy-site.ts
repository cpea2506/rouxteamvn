// Puts the built site on Cloudflare, unless the build lacks its addresses or the newest lessons.
import { readFileSync } from "node:fs";
import { staleIn } from "./content/published.ts";
import { ask } from "./content/web-database.ts";

function refuse(reason: string): never {
    console.error(reason);
    process.exit(1);
}

const built = (name: string): string => readFileSync(`./dist/${name}`, "utf8");

if (["sitemap.xml", "index.html"].some((name) => built(name).includes("//localhost"))) {
    refuse("Set SITE_URL and STUDIO_URL, then build the site again");
}

const published = Object.fromEntries(
    (
        await ask(
            `SELECT path, published FROM lessons WHERE published IS NOT NULL
       UNION ALL SELECT path, published FROM settings WHERE published IS NOT NULL`,
        )
    ).map(([path, revision]) => [String(path), Number(revision)]),
);

const stale = staleIn(JSON.parse(built("release.json")) as Record<string, number>, published);

if (stale.length) {
    refuse(`These pages differ from what is published. Run \`bun run pull\` and build again: ${stale.join(", ")}`);
}

const deploy = Bun.spawn(["bunx", "cf", "deploy", "./dist", ...process.argv.slice(2)], {
    stdio: ["inherit", "inherit", "inherit"],
});

process.exit(await deploy.exited);
