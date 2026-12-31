import type { Handle } from "@sveltejs/kit/hooks";
import { localeOf } from "#lib/addresses.ts";
import { t } from "#lib/i18n.svelte.ts";
import { tabTitle } from "#lib/identity.ts";

/** Names the page for unknown addresses, which is the only one that nobody draws before its scripts run. */
const named = (html: string): string =>
    html.includes("<title>") ? html : html.replace("</head>", `<title>${tabTitle(t("notFoundTitle"))}</title></head>`);

export const handle: Handle = ({ event, resolve }) =>
    resolve(event, {
        transformPageChunk: ({ html }) => named(html.replace("%lang%", localeOf(event.params.address ?? ""))),
    });
