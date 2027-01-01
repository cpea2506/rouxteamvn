import { expect, test } from "bun:test";
import { addressesOf, isReserved, pageAt } from "../src/lib/addresses.ts";
import { OWN_PAGES, addressOf, openedBy } from "../src/studio/addresses.ts";

const page = (path: string, vi: string, en = "") => ({ path, title: { vi, en } });

const PAGES = [
    page("", "Trang chủ", "Home"),
    page("fb", "FB", "FB"),
    page("fb/old", "Ghép cạnh FB", "FB pairing"),
    page("khac", "Khác", "More"),
    page("khac/x", "Đổi cạnh"),
];

test("an address follows the names of a page and of those above it, in each language", () => {
    const { vi, en } = addressesOf(PAGES);

    expect(vi).toEqual({ "": "", fb: "fb", "fb/old": "fb/ghep-canh-fb", khac: "khac", "khac/x": "khac/doi-canh" });
    // A page that nobody translated keeps its original name under the translated one.
    expect(en).toMatchObject({ "fb/old": "fb/fb-pairing", khac: "more", "khac/x": "more/doi-canh" });
});

test("two pages never share an address, and none takes one that is in use", () => {
    const { vi } = addressesOf([
        page("a", "Bài"),
        page("b", "Bài"),
        page("c", "Bài 2"),
        page("d", "EN"),
        page("e", "?"),
    ]);

    expect(vi).toEqual({ a: "bai", b: "bai-2", c: "bai-2-2", d: "en-2", e: "e" });
    expect([isReserved("en"), isReserved("en", "fb"), isReserved("con", "fb")]).toEqual([true, false, true]);
});

test("a long name does not end in a hyphen", () => {
    expect(addressesOf([page("a", `${"a".repeat(39)} b`)]).vi.a).toBe("a".repeat(39));
});

test("a page is found in the language that is open before the others", () => {
    const addresses = addressesOf([page("one", "Cube", "Other"), page("two", "Khác", "Cube")]);

    expect(pageAt(addresses, "cube", "vi")).toEqual({ path: "one", locale: "vi" });
    expect(pageAt(addresses, "cube", "en")).toEqual({ path: "two", locale: "en" });
    expect(pageAt(addresses, "one", "vi")).toBeUndefined();
});

test("no lesson takes the address of a page of Studio", () => {
    const own = [...Object.values(OWN_PAGES), addressOf("site")];

    expect(own.filter((address) => !isReserved(address))).toEqual([]);
});

test("Studio keeps what is open where an address leads to no page that is kept", () => {
    const kept = (path: string) => ({ path, draft: "1", published: null, author: "" });
    const known = { pages: [kept("site")], lessons: [kept("home"), kept("fb")] };

    expect(openedBy("fb", known)).toBe("fb");
    expect(openedBy("menu-and-footer", known)).toBe("site");
    // Somebody else deleted it, and what was written there can still be copied.
    expect(openedBy("fb/gone", known)).toBeUndefined();
    expect(openedBy("guide/columns", known)).toBeUndefined();
    expect(openedBy("", known)).toBe("home");
    expect(openedBy("", { pages: [], lessons: [] })).toBeUndefined();
});
