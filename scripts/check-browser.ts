// Does what people do most in a real browser, on the site from dist/ and in Studio with a database of its own.
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { chromium, firefox, type Browser, type Page } from "playwright-core";
import { messages } from "../src/lib/messages.ts";
import type { PageBundle } from "../src/lib/content/translations.ts";
import type { SiteIndex } from "../src/lib/content/types.ts";

const ROOT = new URL("../", import.meta.url);
const APP = new URL("src/content/app/", ROOT);

/** Browsers that may be installed already, since none is downloaded for this. `BROWSER` names another one. */
const INSTALLED = ["chrome", "msedge", "moz-firefox"];

const readIndex = () => JSON.parse(readFileSync(new URL("index.json", APP), "utf8")) as SiteIndex;

/** Finds the address of the page that has a part of some kind. */
function pageWith(kind: string): string | undefined {
    const files = [...new Bun.Glob("pages/*.json").scanSync(Bun.fileURLToPath(APP))];
    const file = files.find((name) => readFileSync(new URL(name, APP), "utf8").includes(`"kind":"${kind}"`));

    const path = file && (JSON.parse(readFileSync(new URL(file, APP), "utf8")) as PageBundle).page.path;

    return path && readIndex().addresses.vi[path];
}

async function openBrowser(): Promise<Browser> {
    const { BROWSER } = process.env;

    for (const channel of BROWSER ? [BROWSER] : INSTALLED) {
        try {
            return await (channel.includes("firefox") ? firefox : chromium).launch({ channel });
        } catch {
            // The next one may be there.
        }
    }

    throw new Error(`None of these browsers is installed: ${BROWSER ?? INSTALLED.join(", ")}`);
}

/** Finds a port that nothing uses, so a Studio that is open stays as it is. */
const freePort = (): Promise<number> =>
    new Promise((resolve) => {
        const server = createServer().listen(0, "127.0.0.1", () => {
            const { port } = server.address() as AddressInfo;

            server.close(() => resolve(port));
        });
    });

async function serve(
    script: string,
    env: Record<string, string> = {},
): Promise<{ url: string; stop(): Promise<void> }> {
    const port = await freePort();
    const url = `http://localhost:${port}`;

    const server = Bun.spawn(["bun", script], {
        cwd: ROOT.pathname.replace(/^\/(?=\w:)/, ""),
        env: { ...process.env, ...env, PORT: `${port}` },
        stdout: "ignore",
    });

    for (let tries = 0; tries < 100 && !(await fetch(url).catch(() => undefined)); tries += 1) {
        await Bun.sleep(100);
    }

    return {
        url,
        stop: async () => {
            server.kill();
            await server.exited;
        },
    };
}

/** Finds the address of the first lesson whose content fits, whatever lessons there are. */
function lessonWith(what: string, fits: (page: string) => boolean, isLast = false): string {
    const { order, addresses } = readIndex();
    const paths = isLast ? order.toReversed() : order;

    const path = paths.find((each) => {
        const file = new URL(`pages/${each.replaceAll("/", "__")}.json`, APP);

        return existsSync(file) && fits(readFileSync(file, "utf8"));
    });

    if (!path) {
        throw new Error(`No lesson has ${what}`);
    }

    return addresses.vi[path] ?? path;
}

/** Returns the path of the page at a Vietnamese address. */
const pathAt = (address: string): string =>
    Object.entries(readIndex().addresses.vi).find(([, each]) => each === address)?.[0] ?? "";

const playedLesson = (): string => lessonWith("a cube to play", (page) => page.includes('"algs":[{'));

/** Finds the lesson with the most cubes. */
function longestLesson(): string {
    const { order, addresses } = readIndex();

    const cubesOn = (path: string) => {
        const file = new URL(`pages/${path.replaceAll("/", "__")}.json`, APP);

        return existsSync(file) ? readFileSync(file, "utf8").split('"type":"figure"').length : 0;
    };

    const path = order.toSorted((a, b) => cubesOn(b) - cubesOn(a))[0] ?? "";

    return addresses.vi[path] ?? path;
}

const lastLesson = (): string => lessonWith("text", (page) => page.includes('"type":"paragraph"'), true);

const partedLesson = (): string =>
    lessonWith("several parts", (page) => {
        // A translation has the same headings once more.
        const [original = ""] = page.split('"translations"');

        return original.split('"type":"heading","level":2').length > 2 && !original.includes('"hides"');
    });

/** Finds a cube that stands in a list of several, which is a row on a phone. */
function listedCase(): { path: string; id: string } {
    let id = "";

    const path = lessonWith("a list of cubes", (page) => {
        const { blocks } = (JSON.parse(page) as PageBundle).page;

        const listed = blocks.find((block, i) => {
            const next = blocks[i + 1];

            return block.type === "figure" && block.algs.length && next?.type === "figure" && !next.newGrid;
        });

        id = listed?.type === "figure" ? listed.id : "";

        return Boolean(id);
    });

    return { path, id };
}

function expect(isTrue: boolean, what: string): void {
    if (!isTrue) {
        throw new Error(what);
    }
}

/** Opens a lesson in Studio on a second visit, since the tour lies over it on the first. */
async function openStudio(page: Page, studio: string, path: string): Promise<void> {
    await Promise.all([page.waitForResponse("**/api/presence"), page.goto(studio)]);
    await page.goto(`${studio}/${path}/`);
    await page.locator(".document .ProseMirror > p").first().waitFor();
}

/** Opens another lesson from the list and waits until it is there. */
async function openOther(page: Page): Promise<void> {
    const path = await page.locator("nav .scroller a:not([aria-current])").first().getAttribute("href");

    // Pressed by a script, since looking for a link can scroll the page as well.
    await page.locator(`nav .scroller a[href="${path}"]`).evaluate((link) => (link as HTMLElement).click());
    await page.locator(`nav .scroller a[href="${path}"][aria-current]`).waitFor();
}

/** Goes back to the lesson before, and waits until it has taken its place. */
async function goBack(page: Page, path: string, steps = 1): Promise<void> {
    await page.evaluate((count) => history.go(-count), steps);
    await page.locator(`nav .scroller a[href="/${encodeURI(path)}/"][aria-current]`).waitFor();
    await page.waitForTimeout(300);
}

/** Tells where the block a third down the window is, by its number and its distance from the top. */
const placeOf = (page: Page): Promise<{ at: number; top: number }> =>
    page.evaluate(() => {
        const blocks = [...document.querySelectorAll(".document .ProseMirror > *")];
        const at = blocks.findIndex((each) => each.getBoundingClientRect().bottom > innerHeight / 3);

        return { at, top: blocks[at]?.getBoundingClientRect().top ?? 0 };
    });

/** Every trial starts on a page of its own and fails with whatever the page reports. */
type Trial = (page: Page, site: string, studio: string) => Promise<void>;

const trials: Record<string, Trial> = {
    "a cube plays to its last move and starts over": async (page, site) => {
        await page.goto(`${site}/${playedLesson()}/`);

        const figure = page.locator("figure", { has: page.locator(".controls .primary") }).first();
        const canvas = figure.locator("canvas").first();
        const opener = figure.locator(".opener");

        // The letters beside a cube show only under the pointer, so it leaves before each picture.
        const picture = async () => {
            await page.mouse.move(0, 0);
            await page.waitForTimeout(500);

            return canvas.evaluate((element) => (element as HTMLCanvasElement).toDataURL());
        };

        await figure.scrollIntoViewIfNeeded();

        // A case in a list is a row until it is opened.
        if (await opener.isVisible()) {
            await opener.click();
        }

        const start = await picture();

        await figure.getByRole("button", { name: messages.vi.play, exact: true }).click();
        await figure.getByRole("button", { name: messages.vi.pause, exact: true }).waitFor();
        // A long algorithm at the usual speed takes less than this.
        await figure.getByRole("button", { name: messages.vi.play, exact: true }).waitFor({ timeout: 60_000 });
        // The moves stand in the text of the algorithm, or under the cube where there is no text.
        const moves = figure.locator("button.move, .sequence button");
        const states = await moves.evaluateAll((all) => all.map((move) => move.classList.contains("active")));

        expect(states.lastIndexOf(true) >= 0, "No move is marked after the algorithm");

        const end = await picture();

        expect(start !== end, "The cube looks the same after the algorithm");
        await figure.getByRole("button", { name: messages.vi.stepForward, exact: true }).click();
        expect((await picture()) === end, "The cube stopped before its last move");
        await figure.getByRole("button", { name: messages.vi.resetCube, exact: true }).click();
        await figure.locator("button.active:is(.move, .sequence button)").waitFor({ state: "detached" });
        expect((await picture()) === start, "The cube did not go back to its start");
    },
    "cubes far below wait, and nothing moves once they are built": async (page, site) => {
        // A low window, since the sample lessons are short.
        await page.setViewportSize({ width: 390, height: 300 });
        await page.goto(`${site}/${longestLesson()}/`);

        const waiting = page.locator("main .cube-view[role=img]");

        const heights = () =>
            page.locator("main figure").evaluateAll((all) => all.map((each) => each.getBoundingClientRect().height));

        await page.locator("main article:not(.growing)").waitFor();
        await page.locator("main figure").first().scrollIntoViewIfNeeded();
        await page.locator("main .cube-view[role=group]").first().waitFor();
        expect((await waiting.count()) > 0, "Every cube is built at once");

        const before = await heights();

        await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
        expect(!(await waiting.count()), "A printed page lacks some cubes");
        expect(String(await heights()) === String(before), "A card changed its height when its cube was built");
    },
    "a long lesson that a link leads to is as whole as one that is opened": async (page, site) => {
        const path = longestLesson();
        const count = () => page.locator("main figure").count();

        await page.goto(`${site}/${path}/`);

        const all = await count();

        await page.goto(site);
        await page
            .locator(`nav .scroller a[href="/${encodeURI(path)}/"]`)
            .evaluate((link) => (link as HTMLElement).click());
        await page.locator("main .pager").waitFor();
        expect((await count()) === all, `Only ${await count()} of ${all} cubes are there`);
    },
    "the language changes and stays": async (page, site) => {
        await page.goto(site);
        await page.getByRole("button", { name: "EN", exact: true }).first().click();
        await page.locator("html[lang=en]").waitFor();
        await page.reload();
        await page.locator("html[lang=en]").waitFor();
    },
    "a search leads to a lesson": async (page, site) => {
        await page.goto(site);
        await page.getByRole("button", { name: messages.vi.searchButton }).first().click();
        await page.getByRole("combobox").fill("cmll");
        await page.locator("#result-0").waitFor();
        await page.keyboard.press("Enter");
        await page.waitForURL(/cmll/);
        await page.getByRole("heading", { level: 1 }).waitFor();
    },
    "a question can be answered": async (page, site) => {
        await page.goto(`${site}/${pageWith("practice")}/`);

        const options = page.locator(".options button");

        await options.first().click();
        await page.locator(".verdict .good, .verdict .bad").waitFor();
        await page.locator(".asked .button").click();
        await page.locator(".options button:enabled").first().waitFor();
    },
    "a listed solution of a scramble plays": async (page, site) => {
        const path = pageWith("solving");

        // Only the sample lessons have such a page until one is published.
        if (!path) {
            return;
        }

        await page.goto(`${site}/${path}/`);

        const scramble = page.locator(".solving .scramble .mono");
        const [show, next] = [0, 1].map((i) => page.locator(".solving .actions button:enabled").nth(i));

        await show?.click();
        await page.locator(".solving .ways li button").first().click();
        await page.locator('.solving .ways li button[aria-pressed="true"]').waitFor();
        await page.locator(".solving .cube .controls").waitFor();

        const before = await scramble.textContent();

        await next?.click();
        await page.locator(".solving .ways").waitFor({ state: "detached" });
        expect((await scramble.textContent()) !== before, "The next scramble is the same");
    },
    "every language has addresses of its own, and a link opens in that of the reader": async (page, site) => {
        const { addresses } = readIndex();

        const { vi: here = "", en: there = "" } = Object.fromEntries(
            Object.entries(addresses).map(([locale, all]) => [locale, all[pathAt(playedLesson())]]),
        );

        const isAt = (address: string) => page.waitForURL(`${site}/${address}/`);
        const language = () => page.evaluate(() => document.documentElement.lang);

        // The page that opens first is left before it is there.
        const follow = (address: string) => page.goto(`${site}/${address}/`).catch(() => undefined);

        await follow(there);
        await isAt(here);
        expect((await language()) === "vi", "A Vietnamese browser does not get Vietnamese");
        await page.getByRole("button", { name: "EN", exact: true }).first().click();
        await isAt(there);
        await page.locator(".pager .next").click();
        await page.waitForURL((url) => url.pathname.startsWith("/en/") && url.pathname !== `/${there}/`);
        await page.goBack();
        await isAt(there);

        await follow(here);
        await isAt(there);
        expect((await language()) === "en", "The language that was chosen does not stay");
    },
    "a new menu name shows at once, moves the lesson and keeps the way back": async (page, _, studio) => {
        const name = `Doi ten ${Date.now()}`;

        // A lesson of its own, since the others would not find theirs under another name.
        await openStudio(page, studio, lastLesson());

        const first = await page.locator(".ProseMirror > *").first().elementHandle();
        const stays = async () => (await first?.evaluate((element) => element.isConnected)) ?? false;

        await page.locator("aside.panel .tab label textarea").first().fill(name);
        await page.locator("nav [aria-current]", { hasText: name }).waitFor();
        expect(await stays(), "The text was drawn again while a name was typed");
        await page.locator("header .actions button.button").first().click();
        await page.waitForURL((url) => url.pathname.endsWith(`/${name.toLowerCase().replaceAll(" ", "-")}/`));
        expect(await stays(), "The text was drawn again when the name was saved");
        await openOther(page);
        await page.goBack();
        await page.locator("nav .scroller a[aria-current]", { hasText: name }).waitFor();
    },
    "the outline shows the part being read": async (page, site) => {
        await page.setViewportSize({ width: 1600, height: 900 });
        await page.goto(`${site}/${partedLesson()}/`);

        const part = page.locator(".toc a.part").nth(1);

        await part.click();
        await page.locator(".toc a.part[aria-current=location]").waitFor();
        expect((await part.getAttribute("aria-current")) === "location", "Another part is marked");
    },
    "a phone steps from part to part": async (page, site) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(`${site}/${partedLesson()}/`);

        for (const [side, count] of [
            ["next", "1/"],
            ["next", "2/"],
            ["previous", "1/"],
        ]) {
            // Pressed by a script, since looking for a button can scroll the page as well.
            await page.locator(`nav.parts .${side}`).evaluate((step) => (step as HTMLElement).click());
            await page.locator("nav.parts .count", { hasText: count }).waitFor();
        }
    },
    "a phone opens a case that is linked to, and the home page leads back to its lesson": async (page, site) => {
        const { path, id } = listedCase();

        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(`${site}/${path}/#${id}`);

        const row = page.locator(`[id="${id}"]`);
        const controls = row.locator(".controls");
        const opener = row.locator(".opener");

        await controls.waitFor();
        await opener.click();
        await controls.waitFor({ state: "hidden" });
        await opener.click();
        await controls.waitFor();

        // Only the sample home page is sure to have the part that leads back.
        if (readFileSync(new URL("pages/home.json", APP), "utf8").includes('"kind":"continue"')) {
            await page.goto(site);
            await page.locator(`main a[href^="/${path}/"]`, { hasText: messages.vi.continueLesson }).waitFor();
        }
    },
    "a draft is saved": async (page, _, studio) => {
        const words = `Thử lưu ${Date.now()}`;

        await openStudio(page, studio, playedLesson());

        const text = page.locator(".ProseMirror > p").first();

        await text.click();
        await page.keyboard.press("End");
        await page.keyboard.type(` ${words}`);
        await page.locator("header .actions button.button").first().click();
        await page.locator("header .actions button.button:disabled").first().waitFor();
        await page.reload();
        await page.locator(".ProseMirror", { hasText: words }).waitFor();
    },
    "a link is added and changed beside its words": async (page, _, studio) => {
        await openStudio(page, studio, playedLesson());

        const { pathname } = new URL(page.url());
        const link = page.locator('.ProseMirror a[href="/"]');
        const popup = page.locator('.link[popover="manual"]');

        await page
            .locator(".ProseMirror > p")
            .first()
            .dblclick({ position: { x: 8, y: 12 } });
        await page.locator(".toolbar button[aria-label='Liên kết']").click();
        await page.waitForFunction(() => document.activeElement?.matches(".link input"));
        await page.keyboard.type("/");
        await page.keyboard.press("Enter");
        await popup.waitFor();
        await page.keyboard.press("Escape");
        await popup.waitFor({ state: "hidden" });

        // The popup stays closed until the cursor has left the link.
        await page.keyboard.press("End");
        await link.click();
        await popup.waitFor();
        expect(new URL(page.url()).pathname === pathname, "A press on a link leaves the lesson");
        await popup.locator("button").last().click();
        await link.waitFor({ state: "detached" });
    },
    "a small cube shows where a name is": async (page, site) => {
        await page.goto(`${site}/${lessonWith("a name such as UL", (each) => /"text":"[^"]*\bUL\b/.test(each))}/`);

        const name = page.locator('main [data-spot="UL"]').first();
        const cube = page.locator(".spot");

        await name.hover();
        await cube.waitFor();
        await page.mouse.move(0, 0);
        await cube.waitFor({ state: "hidden" });

        await name.click();
        await page.mouse.move(0, 0);
        await page.waitForTimeout(600);
        expect(await cube.isVisible(), "The cube does not stay after a press");
        await name.click();
        await cube.waitFor({ state: "hidden" });
    },
    "a key plays its move on a small cube": async (page, site) => {
        await page.goto(`${site}/${lessonWith("a set of moves", (each) => /<[MRU], ?U2?>/.test(each))}/`);
        await page.locator("main [data-move]").first().hover();
        await page.locator(".spot canvas").first().waitFor();
    },
    "cubes start with the view that was chosen": async (page, site) => {
        const address = `${site}/${playedLesson()}/`;

        await page.goto(address);
        await page.evaluate(() => localStorage.setItem("preferences", JSON.stringify({ cubeView: "see-through" })));
        await page.goto(address);

        const views = page.locator("main .views").first();

        const pressed = () =>
            views.locator("button").evaluateAll((all) => all.map((each) => each.getAttribute("aria-pressed")).join());

        await views.waitFor();
        expect((await pressed()) === "false,true", "The cube does not start with the chosen view");
        await views.locator("button").first().click();
        expect((await pressed()) === "true,false", "Another view cannot be chosen on the cube");
    },

    "moves typed after a press beside a cube do not scroll the page": async (page, _, studio) => {
        await openStudio(page, studio, playedLesson());

        const cube = page.locator(".document .stage > canvas:first-child").first();

        await cube.click();
        await page.locator("#alg").waitFor({ state: "attached" });

        const before = await page.evaluate(() => scrollY);
        const { x, y } = (await page.locator(".panel").boundingBox())!;

        await page.mouse.click(x + 6, y + 300);
        expect(await page.evaluate(() => document.activeElement === document.body), "The press kept the focus");
        await page.keyboard.press("Space");
        await page.keyboard.type("R U");
        await page.waitForTimeout(400);
        expect((await page.evaluate(() => scrollY)) === before, "The page scrolled");
        expect((await page.locator("#alg").inputValue()).endsWith("R U"), "The moves did not reach the cube");
    },
    "a page of Studio opens in place of the lesson and keeps what is half written": async (page, _, studio) => {
        await openStudio(page, studio, playedLesson());

        for (const name of ["reports", "statistics", "tasks"]) {
            await page.locator(`a[href$="/${name}/"]`).click();
            await page.locator(`a[href$="/${name}/"][aria-current]`).waitFor();
            await page.locator("main .own h1").waitFor();
            expect(!(await page.locator("dialog[open]").count()), `${name} opens in a window`);
        }

        await page.locator(`a[href$="/menu-and-footer/"]`).click();
        await page.locator(`a[href$="/menu-and-footer/"][aria-current]`).waitFor();
        await page.locator(`a[href$="/tasks/"]`).click();

        // The title of a lesson is a field as well, and stays in sight until the page has opened.
        const note = page.locator("main .own form textarea");
        const words = `Việc ${Date.now()}`;

        await note.fill(words);
        await goBack(page, playedLesson(), 5);
        await page.locator('a[href$="/tasks/"]').click();
        expect((await note.inputValue()) === words, "The note is gone");
        await page.locator("main form button:visible").click();
        await page.locator("main li", { hasText: words }).waitFor();
    },
    "a page beside the lessons opens without a jump": async (page, _, studio) => {
        const link = page.locator('a[href$="/menu-and-footer/"]');

        await openStudio(page, studio, playedLesson());
        await page.locator('a[href$="/tasks/"]').click();
        await page.locator("main .own h1").waitFor();
        await page.route("**/api/**", async (request) => {
            await Bun.sleep(300);
            await request.continue();
        });

        // The word that follows a page once it is saved.
        await link.locator(".name").evaluate((name) => name.append(" Nháp"));

        const before = await link.boundingBox();

        await link.click();
        await page.locator(".turning").waitFor({ state: "attached" });
        expect(!(await page.locator(".toolbar").isVisible()), "The lesson from before shows up again");
        expect(JSON.stringify(await link.boundingBox()) === JSON.stringify(before), "The menu moved");
        await page.locator('a[href$="/menu-and-footer/"][aria-current]').waitFor();
    },
    "a new step gets a cube of its own": async (page, _, studio) => {
        await openStudio(page, studio, playedLesson());
        await page.locator(".document .ProseMirror > p").first().click();
        await page.locator(".toolbar .inserts > button").last().click();
        await page.locator(".menu:popover-open .item").nth(1).click();

        const steps = page.locator(".document .steps .column", { has: page.locator(".hint") });

        await page.locator(".document .room button").click();
        await page.waitForFunction(() => document.activeElement?.id === "alg");
        await page.keyboard.type("R U");
        expect((await steps.nth(0).locator(".cell").count()) === 1, "The first step has no cube");
        await steps.nth(1).locator("h3").click();
        await page.locator(".document .room button").waitFor();
        expect(await steps.nth(0).locator(".cell").isHidden(), "The cube of another step is still in sight");
    },
    "a lesson opens without a cursor in it": async (page, _, studio) => {
        const hasCursor = () =>
            page.evaluate(() => {
                const text = document.querySelector(".document .ProseMirror");

                return [document.activeElement, getSelection()?.anchorNode].some(
                    (each) => each && text?.contains(each),
                );
            });

        await openStudio(page, studio, playedLesson());
        await page.locator(".document .ProseMirror > p").first().click();
        await openOther(page);
        expect(!(await hasCursor()), "The cursor of the lesson before is still there");
        await page.mouse.move(0, 0);
        expect(!(await page.locator(".page .handle").count()), "A block has its handle without a cursor or a pointer");

        await page.locator(".document .ProseMirror p").first().click();
        await goBack(page, playedLesson());
        expect(!(await hasCursor()), "Going back puts the cursor into the lesson");
    },
    "going back leads to the same place of a lesson": async (page, _, studio) => {
        await openStudio(page, studio, playedLesson());
        await page.evaluate(() => scrollTo(0, 500));
        await page.waitForTimeout(300);

        const before = await placeOf(page);

        await openOther(page);
        expect(!(await page.evaluate(() => scrollY)), "Another lesson does not open at its top");
        await goBack(page, playedLesson());

        const after = await placeOf(page);

        expect(
            before.at === after.at && Math.abs(before.top - after.top) < 2,
            `The place moved from ${JSON.stringify(before)} to ${JSON.stringify(after)}`,
        );
    },
    "another language keeps the place in a lesson": async (page, _, studio) => {
        await openStudio(page, studio, playedLesson());
        await page.evaluate(() => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2));
        await page.waitForTimeout(300);

        for (const name of ["EN", "VI"]) {
            const before = await placeOf(page);
            const { x, y } = (await page.getByRole("button", { name, exact: true }).first().boundingBox())!;

            // Pressed by its place, since looking for a button can scroll the page as well.
            await page.mouse.click(x + 10, y + 10);
            await page.locator(`html[lang=${name.toLowerCase()}]`).waitFor();
            await page.waitForTimeout(500);

            const after = await placeOf(page);

            expect(
                before.at === after.at && Math.abs(before.top - after.top) < 2,
                `${name} moved the place from ${JSON.stringify(before)} to ${JSON.stringify(after)}`,
            );
        }
    },
};

const folder = mkdtempSync(`${tmpdir()}/roux-browser-`);
const browser = await openBrowser();

const [site, studio] = await Promise.all([
    serve("scripts/preview.ts"),
    serve("scripts/studio.ts", { STUDIO_FILE: `${folder}/studio.sqlite`, SITE_PORT: `${await freePort()}` }),
]);

const results = await Promise.all(
    Object.entries(trials).map(async ([name, trial]) => {
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "vi-VN" });
        const page = await context.newPage();
        const errors: string[] = [];

        page.on("pageerror", ({ message }) => {
            // Firefox says this of a file that a page still waited for when it was closed.
            if (!message.includes("A ServiceWorker intercepted the request")) {
                errors.push(message);
            }
        });
        // The websites and videos inside a lesson are not ours to test.
        await context.route(
            ({ hostname }) => hostname !== "localhost",
            (route) => route.abort(),
        );

        try {
            await trial(page, site.url, studio.url);
            expect(!errors.length, errors.join("\n"));
            console.log(`ok    ${name}`);

            return true;
        } catch (error) {
            console.error(`FAIL  ${name}\n${error instanceof Error ? error.message : String(error)}`);

            return false;
        } finally {
            await context.close();
        }
    }),
);

await browser.close();
await Promise.all([site.stop(), studio.stop()]);
// Windows holds the database for a moment after Studio has ended.
rmSync(folder, { recursive: true, force: true, maxRetries: 50, retryDelay: 100 });
process.exitCode = results.every(Boolean) ? 0 : 1;
