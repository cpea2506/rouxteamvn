// Answers what the pages ask the site, while they are shown in Studio.
import { flat } from "../lib/content/figures.ts";
import { trainerCasesOf } from "../lib/content/trainer.ts";
import type { Totals } from "../lib/content/values.ts";
import type { WidgetSite } from "../lib/widgets/site.ts";
import { store } from "./client.ts";
import { HOME, type LessonLink } from "./shared/lessons.ts";
import type { Session } from "./session.svelte.ts";
import { bundleOf } from "./shared/pages.ts";

let asked: Promise<Totals> | undefined;

/** Asks the site once, since the numbers hardly change while somebody writes, and again after a failure. */
export function siteTotals(): Promise<Totals> {
    if (!asked) {
        asked = store.me().then(({ site }) => store.totals(site));
        asked.catch(() => (asked = undefined));
    }

    return asked;
}

/** The day a page that is published now will show as the last change. */
export const today = (): string => new Date().toISOString();

/** Looks through the lessons for a picture, which the guide shows as a sample. */
export async function findPicture(lessons: LessonLink[]): Promise<string | undefined> {
    for (const { path } of lessons) {
        const lesson = await store.open(path).catch(() => undefined);
        const picture = flat(lesson?.blocks ?? []).find((block) => block.type === "image");

        if (picture) {
            return picture.file;
        }
    }

    return undefined;
}

export const widgetSiteOf = (session: Session): WidgetSite => ({
    titleOf: (path) => session.titleOf(path) ?? path,
    // A part that is new has no lesson yet, and the server would refuse to open none.
    casesOf: async ({ source, groups }) =>
        source ? trainerCasesOf(bundleOf(source, await store.open(source)).page, groups) : [],
    // Favourites belong to a reader of the site, and none are kept here.
    cubesOf: () => Promise.resolve([]),
    firstLesson: () => session.lessons.find(({ path }) => path !== HOME)?.path,
    lastPlace: () => undefined,
});
