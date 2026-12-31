import { messages, type MessageKey } from "./messages.ts";
import { readSaved, save } from "./storage.ts";
import { SOURCE, isLocale, type Locale, type Localized } from "./types.ts";

const STORAGE_KEY = "locale";

/** Returns the language that somebody chose, or the one of their browser. */
export function likelyLocale(): Locale {
    const saved = readSaved(STORAGE_KEY);

    if (isLocale(saved)) {
        return saved;
    }

    const [language] = navigator.language.toLowerCase().split("-");

    return isLocale(language) ? language : SOURCE;
}

export const i18n = $state<{ locale: Locale }>({ locale: SOURCE });

/** Shows a language that an address asked for, which is no choice for the next visit. */
export function showLocale(locale: Locale): void {
    i18n.locale = locale;

    if (typeof document !== "undefined") {
        document.documentElement.lang = locale;
    }
}

/** Keeps a choice for the next visit. */
export const keepLocale = (locale: Locale): void => save(STORAGE_KEY, locale);

export function setLocale(locale: Locale): void {
    showLocale(locale);
    keepLocale(locale);
}

/** Returns a text in the chosen language, or the original while nobody has translated it. */
export const said = (text: Localized<string>): string => text[i18n.locale] || text[SOURCE];

export function t(key: MessageKey, values: Record<string, string | number> = {}): string {
    return messages[i18n.locale][key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
}
