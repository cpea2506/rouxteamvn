// Holds the published lessons on this computer, which the site is built from.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { bundleOf, type Stored } from "../../src/studio/shared/pages.ts";
import { SETTINGS, tidiedAll } from "../../src/studio/settings.ts";
import { upgraded, withMenu } from "../../src/studio/shared/upgrade.ts";
import { SETTING_NAMES, type SettingName, type Settings } from "../../src/lib/content/settings.ts";
import type { PageBundle } from "../../src/lib/content/translations.ts";
import { totalsOf, type Totals } from "../../src/lib/content/values.ts";
import { HOME } from "../../src/studio/lessons.ts";

const FOLDER = new URL("../../content/published/", import.meta.url);
const LESSONS = new URL("lessons.json", FOLDER);
const LINKS = new URL("settings.json", FOLDER);

export const PUBLISHED_MEDIA = "content/published/media";

export interface Picture {
    file: string;
    bytes: Uint8Array;
}

export interface PublishedLesson {
    path: string;
    revision: number;
    /** When the revision was saved, as `2026-12-24 08:15:00`. */
    created: string;
    /** Names of who made the page and who saved this copy, as far as they gave one. */
    creator?: string;
    maintainer?: string;
    content: Stored;
}

/** What belongs to the whole site, such as its name. */
export interface PublishedSetting {
    path: SettingName;
    revision: number;
    content: unknown;
}

export interface Published {
    /** In menu order. */
    lessons: PublishedLesson[];
    settings: PublishedSetting[];
}

export function readPublished(): Published {
    if (!existsSync(LESSONS) || !existsSync(LINKS)) {
        throw new Error(
            "There are no lessons yet. Run `bun run pull`, or `bun run sample` without a Cloudflare account",
        );
    }

    return {
        lessons: (JSON.parse(readFileSync(LESSONS, "utf8")) as PublishedLesson[]).map((lesson) => ({
            ...lesson,
            content: upgraded(lesson.content),
        })),
        settings: JSON.parse(readFileSync(LINKS, "utf8")) as PublishedSetting[],
    };
}

/** Returns the settings by name, since the site cannot do without any of them. */
export function settingsOf(settings: PublishedSetting[]): Settings {
    // Only what the site shows, since every reader downloads it.
    const found = new Map(
        settings.map(({ path, content }) => [
            path,
            tidiedAll(SETTINGS[path], withMenu(content as Record<string, unknown>)),
        ]),
    );

    const missing = SETTING_NAMES.filter((name) => !found.has(name));

    if (missing.length) {
        throw new Error(`Not published yet: ${missing.join(", ")}`);
    }

    return Object.fromEntries(found) as unknown as Settings;
}

/** Tells which copy of each page the site is built from. */
export const revisionsOf = ({ lessons, settings }: Published): Record<string, number> =>
    Object.fromEntries([...lessons, ...settings].map(({ path, revision }) => [path, revision]));

/** Names the pages whose copy in a build is not the one that is published now. */
export const staleIn = (built: Record<string, number>, published: Record<string, number>): string[] =>
    [...new Set([...Object.keys(built), ...Object.keys(published)])].filter((path) => built[path] !== published[path]);

export const publishedPictures = (): Picture[] =>
    readdirSync(new URL("media/", FOLDER)).map((file) => ({
        file,
        bytes: readFileSync(new URL(`media/${file}`, FOLDER)),
    }));

/** Returns the path a page is opened at, which the home page does without. */
export const addressOf = (path: string): string => (path === HOME ? "" : path);

export const publishedBundles = (lessons: PublishedLesson[]): PageBundle[] =>
    lessons.map(({ path, created, creator = "", maintainer = "", content }) =>
        bundleOf(addressOf(path), {
            ...content,
            history: { creator, maintainer, updated: created.slice(0, 10) },
        }),
    );

/** Counts what the site has, for Studio to show where a page holds such a number. */
export const totalsIn = ({ lessons }: Published): Totals => totalsOf(publishedBundles(lessons).map(({ page }) => page));

export function writePublished({ lessons, settings, pictures }: Published & { pictures: Picture[] }): void {
    rmSync(FOLDER, { recursive: true, force: true });
    mkdirSync(new URL("media/", FOLDER), { recursive: true });

    for (const { file, bytes } of pictures) {
        writeFileSync(new URL(`media/${file}`, FOLDER), bytes);
    }

    writeFileSync(LESSONS, JSON.stringify(lessons));
    writeFileSync(LINKS, JSON.stringify(settings));
}
