import { readSaved, save } from "./storage.ts";

export type ThemeMode = "auto" | "light" | "dark";

const STORAGE_KEY = "theme";

function stored(): ThemeMode {
    const value = readSaved(STORAGE_KEY);

    return value === "light" || value === "dark" ? value : "auto";
}

function apply(mode: ThemeMode): void {
    if (mode === "auto") {
        document.documentElement.removeAttribute("data-theme");
    } else {
        document.documentElement.dataset.theme = mode;
    }

    // The bar of the browser takes the colour of the page, which Studio leaves to the browser.
    for (const meta of document.querySelectorAll<HTMLMetaElement>("meta[data-of]")) {
        const { of } = meta.dataset;

        meta.media = mode === "auto" ? `(prefers-color-scheme: ${of})` : mode === of ? "all" : "not all";
    }
}

export const theme = $state<{ mode: ThemeMode }>({ mode: stored() });

export function setTheme(mode: ThemeMode): void {
    theme.mode = mode;
    save(STORAGE_KEY, mode);
    apply(mode);
}
