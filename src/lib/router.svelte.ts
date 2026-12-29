import { untrack } from "svelte";
import type { HTMLAnchorAttributes } from "svelte/elements";
import { pageAt, type Addresses } from "./addresses.ts";
import { i18n, showLocale } from "./i18n.svelte.ts";
import { decode, targetOf } from "./links.ts";
import { isReportLink } from "./report.ts";
import { arrive, scrollToAnchor } from "./scroll.ts";
import { localized, type Locale } from "./types.ts";

interface Route {
    /** Path the page is kept under, empty for the home page, or the address of a page that does not exist. */
    path: string;
    /** Element id to scroll to after navigating. */
    anchor: string;
}

/** Returns the address all pages are under, which for Studio is not the root of its site. */
const root = (): string => new URL(document.baseURI).pathname;

/** Empty until the names of the pages are known, and a page without an address goes by its path. */
let addresses = $state.raw<Addresses>(localized(() => ({})));
/** Set where the address decides on the language, as on the site. */
let hasLanguages = false;
/** Addresses that led to a page before it had its present name, which the back button still leads to. */
const former: Record<string, string> = {};

/** Marks an address without a page that is the path of one, which would open that page otherwise. */
const MISSING = "/";

/** Returns an address without a page as the reader typed it. */
export const typedOf = (path: string): string => (path.startsWith(MISSING) ? path.slice(MISSING.length) : path);

/** Returns the address of a page, relative to the root of the site. */
export function href(path: string, anchor = ""): string {
    const address = addresses[i18n.locale][path] ?? typedOf(path);

    return `${address ? `${encodeURI(address)}/` : "./"}${anchor ? `#${anchor}` : ""}`;
}

/** Returns the attributes of a link, which opens another website in a tab of its own. */
export function linkTo(link: string): Pick<HTMLAnchorAttributes, "href" | "target" | "rel" | "aria-haspopup"> {
    const target = targetOf(link);

    return target
        ? { href: href(target.path, target.anchor), ...(isReportLink(target) && { "aria-haspopup": "dialog" }) }
        : { href: link, target: "_blank", rel: "noopener noreferrer" };
}

/** Returns the page and the place that an address of this site leads to. */
export function read({ pathname, hash }: { pathname: string; hash: string }): Route & { locale?: Locale } {
    const address = decode(pathname.slice(root().length)).replace(/\/$/, "");
    const anchor = decode(hash.slice(1));
    const found = pageAt(addresses, address, i18n.locale);

    if (found) {
        return { ...found, anchor };
    }

    const isPath = Object.values(addresses).some((each) => Object.hasOwn(each, address));

    return { path: former[address] ?? (isPath ? MISSING + address : address), anchor };
}

const { path, anchor } = read(location);

export const route = $state<Route>({ path, anchor });

/** Gives the pages their addresses, and reads again which one is open. */
export function nameAddresses(next: Addresses, isByLanguage = false): void {
    for (const each of Object.values(untrack(() => addresses))) {
        for (const [page, address] of Object.entries(each)) {
            former[address] = page;
        }
    }

    addresses = next;
    hasLanguages = isByLanguage;

    const now = untrack(() => read(location));

    // The bare address of the site opens in the language of the reader.
    if (hasLanguages && now.locale && location.pathname !== root()) {
        showLocale(now.locale);
    }

    route.path = now.path;
    route.anchor = now.anchor;
}

/** Shows the address the open page has now, which changes with its name and with the language. */
export function keepAddress(): void {
    const { path: page } = route;

    if (!Object.hasOwn(addresses[i18n.locale], page)) {
        return;
    }

    // The bare address of the site is written as a dot, which no address in the bar holds.
    if (root() + href(page).replace("./", "") !== location.pathname) {
        history.replaceState(
            history.state,
            "",
            href(
                page,
                untrack(() => route.anchor),
            ),
        );
    }
}

/** Where the reader comes from, for a report about it. */
export const trail: Route = { path: "", anchor: "" };

function sync(): void {
    arrive();
    const next = read(location);

    if (next.path !== route.path) {
        Object.assign(trail, { path: route.path, anchor: route.anchor });
        // Only the page a reader lands on is there before the scripts, so later ones may fade in.
        delete document.documentElement.dataset.first;
    }

    if (hasLanguages && next.locale) {
        showLocale(next.locale);
    }

    route.path = next.path;
    route.anchor = next.anchor;
}

/** Opens a page, or scrolls again to a place whose address is already open. */
export function navigate(path: string, anchor = ""): void {
    if (path !== route.path || anchor !== route.anchor) {
        history.pushState(null, "", href(path, anchor));
        // A page that was just made has no address yet.
        former[addresses[i18n.locale][path] ?? path] = path;
        sync();
    } else if (!scrollToAnchor(anchor)) {
        scrollTo(0, 0);
    }
}

/** Shows another page instead of the one that is open, which leaves nothing to go back to. */
export function replace(path: string): void {
    if (path !== route.path) {
        history.replaceState(history.state, "", href(path));
        route.path = path;
    }
}

/** Takes the place away from the address once it has done its work. */
export function forgetAnchor(): void {
    history.replaceState(history.state, "", href(route.path));
    route.anchor = "";
}

/** Opens links to pages of the site without loading everything again. */
function onClick(event: MouseEvent): void {
    const { target, button, ctrlKey, metaKey, shiftKey, altKey } = event;
    const link = target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null;
    const isPlain = !button && !ctrlKey && !metaKey && !shiftKey && !altKey;

    if (!link || !isPlain || event.defaultPrevented || link.target || link.isContentEditable) {
        return;
    }

    if (link.origin !== location.origin || !link.pathname.startsWith(root())) {
        return;
    }

    event.preventDefault();
    const { path, anchor } = read(link);

    navigate(path, anchor);
}

export function startRouter(): () => void {
    addEventListener("popstate", sync);
    addEventListener("click", onClick);

    return () => {
        removeEventListener("popstate", sync);
        removeEventListener("click", onClick);
    };
}
