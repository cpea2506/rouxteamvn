// Works out the address of every page from its name, in each language. The path a page is kept under never changes.
import { slug } from "./text.ts";
import { LOCALES, SOURCE, TRANSLATIONS, localized, type Locale, type Localized } from "./types.ts";

/** Address of each page by its path, without slashes around it. */
export type Addresses = Localized<Record<string, string>>;

export interface Named {
    path: string;
    title: Partial<Localized<string>>;
}

/** Addresses at the root of the site that something else has already. */
const RESERVED = new Set<string>([
    ...TRANSLATIONS,
    "studio",
    "site",
    "offline",
    "api",
    "media",
    // Pages of Studio, which opens every lesson at the address it has on the site.
    "guide",
    "tasks",
    "reports",
    "statistics",
    "menu-and-footer",
]);

/** File names that Windows keeps for devices, which cannot be built there. */
const DEVICES = /^(con|prn|aux|nul|com\d|lpt\d)$/;

/** Whether a page cannot have this name in its address. */
export const isReserved = (name: string, parent = ""): boolean => DEVICES.test(name) || (!parent && RESERVED.has(name));

const splitOf = (path: string): [parent: string, name: string] => {
    const at = path.lastIndexOf("/");

    return [path.slice(0, Math.max(at, 0)), path.slice(at + 1)];
};

function addressesIn(locale: Locale, pages: readonly Named[]): Record<string, string> {
    const titles = new Map(pages.map(({ path, title }) => [path, title[locale] || title[SOURCE] || ""]));
    const found = new Map<string, string>();
    const taken = new Set<string>();

    const addressOf = (path: string): string => {
        const known = found.get(path);

        if (known !== undefined || !path) {
            return known ?? "";
        }

        const [above, last] = splitOf(path);
        const parent = above && addressOf(above);
        // Cutting a long name can leave a hyphen at its end.
        const name = (slug(titles.get(path) ?? "") || slug(last) || "page").replace(/-$/, "");
        const start = parent ? `${parent}/` : "";
        let address = start + name;

        for (let i = 2; taken.has(address) || isReserved(address.slice(start.length), parent); i += 1) {
            address = `${start}${name}-${i}`;
        }

        taken.add(address);
        found.set(path, address);

        return address;
    };

    return Object.fromEntries(pages.map(({ path }) => [path, addressOf(path)]));
}

/** Returns the addresses in every language, which follow the names and so have to be made anew with them. */
export const addressesOf = (pages: readonly Named[]): Addresses => localized((locale) => addressesIn(locale, pages));

/** Puts every translation under its language, so an address tells which one it is in. */
export const byLanguage = (addresses: Addresses): Addresses =>
    localized((locale) =>
        locale === SOURCE
            ? addresses[locale]
            : Object.fromEntries(
                  Object.entries(addresses[locale]).map(([path, address]) => [
                      path,
                      [locale, address].filter(Boolean).join("/"),
                  ]),
              ),
    );

/** Returns the language that an address is in, which every translation has at its start. */
export const localeOf = (address: string): Locale =>
    TRANSLATIONS.find((locale) => address === locale || address.startsWith(`${locale}/`)) ?? SOURCE;

/** Finds the page at an address, where the language that is open comes before the others. */
export function pageAt(
    addresses: Addresses,
    address: string,
    first: Locale,
): { path: string; locale: Locale } | undefined {
    for (const locale of [first, ...LOCALES.filter((each) => each !== first)]) {
        const found = Object.entries(addresses[locale]).find(([, each]) => each === address);

        if (found) {
            return { path: found[0], locale };
        }
    }

    return undefined;
}
