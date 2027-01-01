import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { descriptionOf } from "../src/lib/content/description.ts";
import type { Page } from "../src/lib/content/types.ts";

const VISITOR = { chosen: null as string | null, browser: "en-GB", agent: "", from: "", isOnline: true, page: "vi" };

/** Runs the script that picks a language, and returns where it leads and what it keeps for the next page. */
function ledTo(visitor: Partial<typeof VISITOR>): { next?: string; kept: Record<string, string> } {
    const { chosen, browser, agent, from, isOnline, page } = { ...VISITOR, ...visitor };
    const html = readFileSync(new URL("../src/app.html", import.meta.url), "utf8");
    const [, script = ""] = /%sveltekit\.head%\s*<script>([\s\S]*?)<\/script>/.exec(html) ?? [];

    const addresses: Record<string, string> = {
        vi: "https://roux.test/tong-quan/",
        en: "https://roux.test/en/overview/",
    };

    let next: string | undefined;
    const kept: Record<string, string> = {};

    const scope = {
        sessionStorage: { setItem: (key: string, value: string) => (kept[key] = value) },
        localStorage: { getItem: () => chosen },
        navigator: { language: browser, userAgent: agent, onLine: isOnline },
        location: { host: "roux.test", search: "", hash: "#a", replace: (to: string) => (next = to) },
        document: {
            documentElement: { lang: page },
            referrer: from,
            querySelector: (selector: string) => {
                const href = addresses[/hreflang="(\w+)"/.exec(selector)?.[1] ?? ""];

                return href ? { href } : null;
            },
        },
    };

    // eslint-disable-next-line @typescript-eslint/no-implied-eval, @typescript-eslint/no-unsafe-call
    new Function(...Object.keys(scope), script)(...Object.values(scope));

    return { next, kept };
}

test.each([
    ["a browser in another language", {}, "/en/overview/#a"],
    ["a choice that is not the language of the browser", { chosen: "vi", page: "en" }, "/tong-quan/#a"],
    ["the language that was chosen", { chosen: "vi" }, undefined],
    ["a language that the site does not have", { browser: "fr", page: "en" }, undefined],
    ["a search engine", { agent: "Googlebot/2.1" }, undefined],
    ["a link on the site itself", { from: "https://roux.test/en/" }, undefined],
    ["a link in Studio", { from: "https://studio.roux.test/" }, undefined],
    ["a page read offline", { isOnline: false }, undefined],
])("a link opens in the right language for %s", (_, visitor, address) => {
    expect(ledTo(visitor).next).toBe(address);
});

test("a link in another language still tells which website it was on", () => {
    expect(ledTo({ from: "https://www.google.com/" }).kept).toEqual({ from: "https://www.google.com/" });
    expect(ledTo({}).kept).toEqual({ from: "" });
    expect(ledTo({ page: "en" }).kept).toEqual({});
});

test("a long description ends at a word", () => {
    const page = { blocks: [{ type: "paragraph", runs: [{ text: "Roux ".repeat(60) }] }] } as unknown as Page;
    const description = descriptionOf(page) ?? "";

    expect(description.length).toBeLessThanOrEqual(160);
    expect(description).toEndWith("Roux…");
});
