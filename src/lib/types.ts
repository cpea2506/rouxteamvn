/** The languages of the site and of Studio. Whatever a new one still needs is an error of the type check. */
export const LOCALES = ["vi", "en"] as const;

export type Locale = (typeof LOCALES)[number];
export type Localized<T> = Record<Locale, T>;

/** The language lessons are written in, which shows wherever a translation is missing. */
export const SOURCE: Locale = "vi";
export const TRANSLATIONS = LOCALES.filter((locale) => locale !== SOURCE);

export const isLocale = (value: unknown): value is Locale => LOCALES.some((locale) => locale === value);

/** Makes something for each language. */
export const localized = <T>(make: (locale: Locale) => T): Localized<T> =>
    Object.fromEntries(LOCALES.map((locale) => [locale, make(locale)])) as Localized<T>;
