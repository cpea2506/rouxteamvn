import { plain } from "./content/runs.ts";
import type { Run } from "./content/types.ts";

const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

export const hasVietnamese = (text: string): boolean => VIETNAMESE.test(text);

/** Tells whether a heading is worth a line in an outline, unlike the one letter names of cases. */
export const isListed = (heading: string): boolean => heading.length > 3;

// Lets "dạ" and "da" match the same search term.
export function normalizeText(text: string): string {
    return text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d");
}

export const slug = (text: string): string =>
    normalizeText(text)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40);

/** Returns the letters that stand for a person, from the first and the last word of the name. */
export function initialsOf(name: string): string {
    const words = name.split(/[\s._-]+/).filter(Boolean);
    const chosen = words.length > 1 ? [words[0], words.at(-1)] : words;

    return chosen.map((word) => [...(word ?? "")][0]?.toUpperCase() ?? "").join("");
}

/** Returns what a person is called, or the first part of the address until there is a name. */
export const calledBy = (name: string | null | undefined, email: string): string =>
    name || email.split("@")[0] || email;

/** Returns the words of a text without how they look. */
export const plainText = (runs: Run[]): string => plain(runs).replace(/\s+/g, " ").trim();
