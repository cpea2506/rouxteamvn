// Tells Studio that a page was opened, without anything that says who opened it.
import { readSaved, save } from "./storage.ts";
import type { Locale } from "./types.ts";

export interface Visit {
    /** The page, empty for the home page, or the address nobody could be shown a page for. */
    path: string;
    isMissing: boolean;
    locale: Locale;
    /** Website that led here, empty for none, or null for whoever was on the site already. */
    source: string | null;
    /** Set for a touch screen, by which an iPad differs from a Mac. */
    hasTouch: boolean;
    isOffline: boolean;
}

/** Most visits that wait for the internet, and so the most that are sent at once. */
export const MAX_VISITS = 50;
/** Most letters of an address that are sent. */
export const MAX_ADDRESS = 200;

const WAITING = "visits";

let hasLanded = false;

/** Returns where visits go. Only the real site counts, so a preview or a copy of it sends nothing. */
function counter(): string | undefined {
    const { content, dataset } = document.querySelector<HTMLMetaElement>('meta[name="visits"]') ?? {};

    return dataset?.site === location.origin ? content : undefined;
}

function waiting(): Visit[] {
    try {
        const saved: unknown = JSON.parse(readSaved(WAITING) ?? "[]");

        return Array.isArray(saved) ? (saved as Visit[]) : [];
    } catch {
        return [];
    }
}

/** Returns the website that led here. Loading a page again leads nowhere new. */
function sourceOf(): string | null {
    const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    const isAgain = hasLanded || (entry && entry.type !== "navigate");

    hasLanded = true;

    if (isAgain) {
        return null;
    }

    if (!URL.canParse(document.referrer)) {
        return "";
    }

    const { origin, hostname } = new URL(document.referrer);

    return origin === location.origin ? null : hostname;
}

/** Sends visits as plain text, for which the browser needs not ask Studio first. */
async function send(address: string, visits: Visit[]): Promise<boolean> {
    try {
        const { ok } = await fetch(address, {
            method: "POST",
            body: JSON.stringify(visits),
            credentials: "omit",
            keepalive: true,
        });

        return ok;
    } catch {
        return false;
    }
}

/** Sends what was read without internet, and keeps it when that fails. */
async function sendWaiting(): Promise<void> {
    const address = counter();
    const visits = waiting();

    if (address && visits.length && (await send(address, visits))) {
        save(WAITING, "[]");
    }
}

export function countVisit(path: string, isMissing: boolean, locale: Locale): void {
    const address = counter();

    if (!address) {
        return;
    }

    const visit: Visit = {
        path: path.slice(0, MAX_ADDRESS),
        isMissing,
        locale,
        source: sourceOf(),
        hasTouch: navigator.maxTouchPoints > 1,
        isOffline: !navigator.onLine,
    };

    if (visit.isOffline) {
        save(WAITING, JSON.stringify([...waiting(), visit].slice(-MAX_VISITS)));
    } else {
        void send(address, [visit]);
    }
}

/** Sends what waits now, and again whenever the internet is back. */
export function startVisits(): () => void {
    const onOnline = () => void sendWaiting();

    if (navigator.onLine) {
        onOnline();
    }

    addEventListener("online", onOnline);

    return () => removeEventListener("online", onOnline);
}
