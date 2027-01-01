/** Put before every name by Studio, whose own choices must never reach the site at the same address. */
const PREFIX = typeof document === "undefined" ? "" : (document.documentElement.dataset.keys ?? "");

/** Reads a saved choice, or nothing when the browser blocks storage. */
export function readSaved(key: string): string | null {
    try {
        return localStorage.getItem(PREFIX + key);
    } catch {
        return null;
    }
}

/** Reads saved choices that were written as JSON, where broken ones count as none. */
export function savedIn(key: string): unknown {
    try {
        return JSON.parse(readSaved(key) ?? "{}");
    } catch {
        return {};
    }
}

/** Saves a choice. Where the browser blocks storage it lasts until the page is closed. */
export function save(key: string, value: string): void {
    try {
        localStorage.setItem(PREFIX + key, value);
    } catch {
        // Reading works without it, so a blocked or full storage is not worth a message.
    }
}
