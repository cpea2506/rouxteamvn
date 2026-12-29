import { messages, type MessageKey } from "./messages.ts";
import { readSaved, save } from "./storage.ts";
import { SOURCE, isLocale, type Locale, type Localized } from "./types.ts";

const STORAGE_KEY = "locale";

function detectInitialLocale(): Locale {
    const saved = readSaved(STORAGE_KEY);

    if (isLocale(saved)) {
        return saved;
    }

    // Search engines read as English browsers, but the address of a page is that of its original.
    if (/bot|crawl|spider/i.test(navigator.userAgent)) {
        return SOURCE;
    }

    const [language] = navigator.language.toLowerCase().split("-");

    return isLocale(language) ? language : SOURCE;
}

export const i18n = $state<{ locale: Locale }>({ locale: detectInitialLocale() });

/** Shows a language that an address asked for, which is no choice for the next visit. */
export function showLocale(locale: Locale): void {
    i18n.locale = locale;
    document.documentElement.lang = locale;
}

export function setLocale(locale: Locale): void {
    showLocale(locale);
    save(STORAGE_KEY, locale);
}

/** Returns a text in the chosen language, or the original while nobody has translated it. */
export const said = (text: Localized<string>): string => text[i18n.locale] || text[SOURCE];

export function t(key: MessageKey, values: Record<string, string | number> = {}): string {
    return messages[i18n.locale][key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
}
