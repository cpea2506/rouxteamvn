import type { Handle } from "@sveltejs/kit/hooks";
import { localeOf } from "#lib/addresses.ts";

export const handle: Handle = ({ event, resolve }) =>
    resolve(event, {
        transformPageChunk: ({ html }) => html.replace("%lang%", localeOf(event.params.address ?? "")),
    });
