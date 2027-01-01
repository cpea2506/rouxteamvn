import { error } from "@sveltejs/kit";
import { alertOf, isShut, textOf } from "#studio/failures.ts";
import { begin } from "#studio/client.ts";
import { StudioError } from "#studio/shared/lessons.ts";
import type { LayoutLoad } from "./$types";

export const load: LayoutLoad = async ({ fetch }) => {
    // Fetched side by side, since nearly everybody who comes is signed in.
    const studio = import("#studio/Studio.svelte");

    try {
        const begun = await begin(fetch);

        return { begun, Studio: (await studio).default };
    } catch (failed) {
        if (!(failed instanceof StudioError)) {
            throw failed;
        }

        if (isShut(failed.failure)) {
            // It goes on loading behind the sign-in, where only the next step needs it.
            studio.catch(() => undefined);

            return {};
        }

        error(503, textOf(alertOf(failed)));
    }
};
