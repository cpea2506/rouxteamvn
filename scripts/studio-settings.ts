// Names what the site and Studio use on the web, from `.env` or the build variables. docs/hosting.md lists them.

/** Address of the site. Without one it is that of `bun run preview`, which `scripts/deploy-site.ts` refuses. */
export const SITE_URL = new URL(process.env.SITE_URL || "http://localhost:4173/").href;

/** Address of Studio, for a message to somebody new and for the reports that the site sends there. */
export const STUDIO_URL = process.env.STUDIO_URL || "http://localhost:3100/studio/";

type Name = "SITE_URL" | "STUDIO_ACCOUNT" | "STUDIO_DATABASE";

export function setting(name: Name): string {
    const value = process.env[name];

    if (!value) {
        throw new Error(`${name} is not set in .env`);
    }

    return value;
}
