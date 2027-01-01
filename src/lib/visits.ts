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

/** Where visits go, which is nowhere for a preview or a copy of the site. */
let counter: string | undefined;

function waiting(): Visit[] {
    try {
        const saved: unknown = JSON.parse(readSaved(WAITING) ?? "[]");

        return Array.isArray(saved) ? (saved as Visit[]) : [];
    } catch {
        return [];
    }
}

const wait = (visits: Visit[]): void => save(WAITING, JSON.stringify([...waiting(), ...visits].slice(-MAX_VISITS)));

/** Returns the address before this one, which a page kept that only led on to the language of the reader. */
function referrer(): string {
    try {
        const kept = sessionStorage.getItem("from");

        sessionStorage.removeItem("from");

        return kept ?? document.referrer;
    } catch {
        return document.referrer;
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

    const from = referrer();

    if (!URL.canParse(from)) {
        return "";
    }

    const { origin, hostname } = new URL(from);

    return origin === location.origin ? null : hostname;
}

/** Sends visits as plain text, for which the browser needs not ask Studio first. */
async function send(address: string, visits: Visit[]): Promise<boolean> {
    try {
        const { ok, status } = await fetch(address, {
            method: "POST",
            body: JSON.stringify(visits),
            credentials: "omit",
            keepalive: true,
        });

        // What is refused as broken would be refused forever.
        return ok || status === 400;
    } catch {
        return false;
    }
}

/** Sends what was read without internet, and keeps it for later when that fails. */
async function sendWaiting(): Promise<void> {
    const visits = waiting();

    if (!counter || !visits.length) {
        return;
    }

    save(WAITING, "[]");

    if (!(await send(counter, visits))) {
        wait(visits);
    }
}

export function countVisit(path: string, isMissing: boolean, locale: Locale): void {
    if (!counter) {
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
        wait([visit]);
    } else {
        void send(counter, [visit]);
    }
}

/** Sends what waits to an address of Studio now, and again whenever the internet is back. */
export function startVisits(address: string | undefined): () => void {
    counter = address;

    const onOnline = () => void sendWaiting();

    if (navigator.onLine) {
        onOnline();
    }

    addEventListener("online", onOnline);

    return () => removeEventListener("online", onOnline);
}
