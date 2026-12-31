import { asset, resolve } from "$app/paths";
import { SITE } from "#lib/identity.ts";
import { SOURCE } from "#lib/types.ts";
import type { RequestHandler } from "./$types";

export const prerender = true;

/** Tells a phone how the site looks on its home screen, where the icon has room for any shape around it. */
export const GET: RequestHandler = () =>
    Response.json(
        {
            name: SITE.name,
            short_name: SITE.name,
            description: SITE.description[SOURCE],
            lang: SOURCE,
            start_url: resolve(""),
            display: "standalone",
            background_color: "#ffffff",
            icons: ["any", "maskable"].map((purpose) => ({
                src: asset("icon-512.png"),
                sizes: "512x512",
                type: "image/png",
                purpose,
            })),
        },
        { headers: { "content-type": "application/manifest+json" } },
    );
