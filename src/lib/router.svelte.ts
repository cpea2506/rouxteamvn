import { untrack } from "svelte";
import type { HTMLAnchorAttributes } from "svelte/elements";
import { browser } from "$app/env";
import { goto } from "$app/navigation";
import { resolve } from "$app/paths";
import { page } from "$app/state";
import { pageAt, type Addresses } from "./addresses.ts";
import { i18n } from "./i18n.svelte.ts";
import { decode, targetOf, type Target } from "./links.ts";
import { isReportLink } from "./report.ts";
import { localized } from "./types.ts";

/**
 * Returns where an address is on this server. The types of Kit leave out the bare one, which it
 * takes as well.
 */
export const placed = (address: string): string => resolve((address && `${encodeURI(address)}/`) as `${string}/`);

/** Empty until the names of the pages are known, and a page without an address goes by its path. */
let addresses = $state.raw<Addresses>(localized(() => ({})));
/** Addresses that led to a page before it had its present name, which the back button still leads to. */
const former: Record<string, string> = {};

/** Gives the pages their addresses. */
export function nameAddresses(next: Addresses): void {
    for (const each of Object.values(untrack(() => addresses))) {
        for (const [path, address] of Object.entries(each)) {
            former[address] = path;
        }
    }

    addresses = next;
}

/** Returns the page and the place that an address of this site leads to. */
export function read({ pathname, hash }: { pathname: string; hash: string }): Target {
    const address = decode(pathname.slice(placed("").length)).replace(/\/$/, "");

    return {
        path: pageAt(addresses, address, i18n.locale)?.path ?? former[address] ?? address,
        anchor: decode(hash.slice(1)),
    };
}

/** The page and the place in it that are open. */
export const route = {
    /** Path the page is kept under, empty for the home page, or the address of a page that does not exist. */
    get path(): string {
        return read({ pathname: page.url.pathname, hash: "" }).path;
    },
    /** Element id the address leads to, which only a browser is told. */
    get anchor(): string {
        return browser ? decode(page.url.hash.slice(1)) : "";
    },
};

/** Returns the address of a page in the open language. */
export function href(path: string, anchor = ""): string {
    const address = addresses[i18n.locale][path] ?? path;

    return placed(address) + (anchor && `#${anchor}`);
}

/** Returns the attributes of a link, which opens another website in a tab of its own. */
export function linkTo(link: string): Pick<HTMLAnchorAttributes, "href" | "target" | "rel" | "aria-haspopup"> {
    const target = targetOf(link);

    return target
        ? { href: href(target.path, target.anchor), ...(isReportLink(target) && { "aria-haspopup": "dialog" }) }
        : { href: link, target: "_blank", rel: "noopener noreferrer" };
}

export const navigate = (path: string, anchor = ""): Promise<void> => goto(href(path, anchor));

/** Shows the address the open page has now, which changes with its name and with the language. */
export function keepAddress(): void {
    const { path } = route;

    if (path in addresses[i18n.locale] && href(path) !== page.url.pathname) {
        void goto(href(path) + page.url.hash, { replace: true, reset: false });
    }
}

/** Takes the place away from the address once it has done its work. */
export const forgetAnchor = (): void => void goto(href(route.path), { replace: true, reset: false });
