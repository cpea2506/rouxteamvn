import { likelyLocale, showLocale } from "#lib/i18n.svelte.ts";
import type { LayoutLoad } from "./$types";

export const ssr = false;
export const trailingSlash = "always";

/** Chooses the language before anything can fail, since the message about that is already in it. */
export const load: LayoutLoad = () => showLocale(likelyLocale());
