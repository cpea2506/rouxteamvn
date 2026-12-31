import { localeOf } from "#lib/addresses.ts";
import type { LayoutLoad } from "./$types";

export const prerender = true;
export const trailingSlash = "always";

/** Reads the address itself, since Kit gives a page for an error no parameters. */
export const load: LayoutLoad = ({ url }) => ({ locale: localeOf(url.pathname.slice(1)) });
