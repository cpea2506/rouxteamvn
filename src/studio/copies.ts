import type { PageLink } from "./shared/lessons.ts";

interface Copies<Copy> {
    /** The copy that was saved last. */
    draft: Copy;
    /** The copy on the site, if there is one. */
    live: Copy | undefined;
}

/** Opens the saved copy of a page and the one on the site, or nothing once one of them failed. */
export async function copiesOf<Copy>(
    { path, draft, published }: PageLink,
    open: (path: string, version: string) => Promise<Copy | undefined>,
): Promise<Copies<Copy> | undefined> {
    const saved = await open(path, draft);
    const live = saved && published ? await open(path, published) : undefined;

    return saved && (live || !published) ? { draft: saved, live } : undefined;
}
