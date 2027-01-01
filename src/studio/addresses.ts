// Gives the pages of Studio their addresses, which are routes in `studio/src/routes/`.
import { isSettingName, type SettingName } from "../lib/content/settings.ts";
import type { PageLink } from "./shared/lessons.ts";

/** Pages of Studio itself, whose addresses no lesson can have. */
export const OWN_PAGES = {
    guide: "guide",
    tasks: "tasks",
    reports: "reports",
    stats: "statistics",
} as const;

export type OwnPage = keyof typeof OWN_PAGES;

/** Pages of the site that are no lessons. Their names in the database stay what they are. */
const SETTING_PAGES: Record<SettingName, string> = { site: "menu-and-footer" };

const named = <Name extends string>(pages: Record<Name, string>, address: string): Name | undefined =>
    (Object.keys(pages) as Name[]).find((name) => pages[name] === address);

/** Returns which page of Studio itself an address leads to, also from a place inside that page. */
export const ownPageAt = (address: string): OwnPage | undefined => named(OWN_PAGES, address.split("/")[0] ?? "");

/** Returns where Studio opens a lesson, or a page beside the lessons. */
export const addressOf = (path: string): string => (isSettingName(path) ? SETTING_PAGES[path] : path);

/** Returns the page that Studio opens at an address. */
export const pathAt = (address: string): string => named(SETTING_PAGES, address) ?? address;

interface Known {
    /** The pages beside the lessons. */
    pages: readonly PageLink[];
    lessons: readonly PageLink[];
}

/** Returns the lesson or the page beside them that an address opens, or nothing where the open one stays. */
export function openedBy(address: string, { pages, lessons }: Known): string | undefined {
    if (ownPageAt(address)) {
        return undefined;
    }

    const asked = pathAt(address);
    const found = [...pages, ...lessons].find(({ path }) => path === asked);

    // A page that others deleted stays on screen, for what was written in it to be copied.
    return (found ?? (asked ? undefined : lessons[0]))?.path;
}
