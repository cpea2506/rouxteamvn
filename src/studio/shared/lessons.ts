import type {
    Align,
    ColumnsStyle,
    Credits,
    CreditsChoice,
    CubeFields,
    HeadingLevel,
    ImageSize,
    Look,
    Mark,
    PageLayout,
    Run,
} from "../../lib/content/types.ts";
import type { Widget } from "../../lib/content/widgets.ts";
import type { SettingName } from "../../lib/content/settings.ts";
import type { NewReport } from "../../lib/report.ts";
import { LOCALES, SOURCE, localized, type Locale, type Localized } from "../../lib/types.ts";
import type { Following } from "./preferences.ts";

/** Text in each language. A missing one means nobody has written it yet, so the original shows. */
export type Words = Localized<Run[] | null>;

export interface LessonItem extends Words {
    children?: { ordered: boolean; items: Words[] };
}

export interface CubeBlock {
    type: "cube";
    id: string;
    fields: CubeFields;
    /** Titles in the translations, whose original is one of the fields. */
    titles: Partial<Localized<string>>;
    mark?: Mark;
}

export type WidgetBlock = { type: "widget"; mark?: Mark } & Widget;

/** Words below a picture or an embed, left out while there are none. */
export interface Captioned {
    caption?: Localized<string>;
}

/** Returns a caption that has words, so that a lesson without one is kept as before there were any. */
export const captionOf = ({ caption }: Captioned): Captioned =>
    caption && LOCALES.some((locale) => caption[locale].trim())
        ? { caption: localized((locale) => caption[locale]) }
        : {};

/** Returns the caption readers of a language see, which is the original while nobody has translated it. */
export const captionIn = (locale: Locale, { caption }: Captioned): string =>
    caption?.[locale].trim() || caption?.[SOURCE].trim() || "";

export type LessonBlock =
    | ({ type: "heading"; level: HeadingLevel; id: string; align?: Align } & Words)
    | ({ type: "paragraph"; look: Look | null; color?: string; align?: Align } & Words)
    | { type: "list"; ordered: boolean; start: number; items: LessonItem[] }
    | ({
          type: "image";
          file: string;
          alt: Localized<string>;
          size: ImageSize | null;
          align?: Align;
          mark?: Mark;
      } & Captioned)
    | ({ type: "embed"; src: string; openUrl: string; mark?: Mark } & Captioned)
    /** Cubes side by side, or a single one. */
    | { type: "grid"; cubes: CubeBlock[] }
    | WidgetBlock
    /** Blocks side by side, which hold any other block but no columns. */
    | ({ type: "columns"; columns: { blocks: LessonBlock[] }[]; mark?: Mark } & ColumnsStyle);

export interface Lesson {
    path: string;
    /** The saved copy this one started from, which tells what others changed since. */
    version: string;
    /** Name in the menu. */
    title: Localized<string>;
    /** Large heading of the page, empty when it is the same as the name. */
    banner: Localized<string>;
    /** What a shared link tells about the page, in the original language like the file that it leads to. */
    description?: string;
    /** Colour of the lesson, where nothing means that of the lesson it is in. */
    color?: string;
    layout?: PageLayout;
    credits?: CreditsChoice;
    /** Who wrote this copy, as far as they gave a name. Studio only shows it and never sends it back. */
    history?: Credits;
    blocks: LessonBlock[];
}

export const EXTRAS = ["description", "color", "layout", "credits"] as const;

type Extras<T> = Partial<Pick<T, Extract<keyof T, (typeof EXTRAS)[number]>>>;

/** Returns what a page can do without, leaving out what it does not have. */
export const extrasOf = <T extends Partial<Record<(typeof EXTRAS)[number], unknown>>>(page: T): Extras<T> =>
    Object.fromEntries(EXTRAS.flatMap((name) => (page[name] ? [[name, page[name]]] : []))) as Extras<T>;

/** A lesson or another page of the site, with the copies that are kept of it. */
export interface PageLink<Path extends string = string> {
    path: Path;
    draft: string;
    /** The copy readers see, or null for a page that is not on the site yet. */
    published: string | null;
    /** Name of who saved the draft, or empty for somebody who was deleted since. */
    author: string;
}

/** Tells whether readers do not see the last saved copy yet. */
export const isDraft = ({ draft, published }: PageLink): boolean => draft !== published;

export interface LessonLink extends PageLink {
    title: Localized<string>;
    color?: string;
    /** Every page leads to this one, so it cannot be deleted. */
    isFixed: boolean;
    /** Nobody else has saved anything in it. */
    isOwn: boolean;
}

export type SettingLink = PageLink<SettingName>;

/** A page beside the lessons, which holds the links of the menu and the footer. */
export interface Setting {
    path: SettingName;
    /** The saved copy this one started from. */
    version: string;
    content: Record<string, unknown>;
}

/** An editor saves drafts. A publisher, called administrator, also puts them on the site and manages people. */
export const ROLES = ["editor", "publisher"] as const;
export type Role = (typeof ROLES)[number];

/** Most bytes of a picture, which has to fit in one row of the database. */
export const MAX_PICTURE = 1_900_000;

/** The page at the address of the site itself, which is always there. */
export const HOME = "home";

/** Returns the path a page has on the site, where the home page has none. */
export const sitePathOf = (path: string): string => (path === HOME ? "" : path);

/** Returns where a page of this site is, as links to it are kept. */
export const linkOf = (path: string): string => `/${sitePathOf(path)}`;

/** Returns the path of the lesson that holds this one, empty for a main item of the menu. */
export const parentOf = (path: string): string => path.split("/").slice(0, -1).join("/");

/** Lists each lesson right after the one that holds it, as the menu of the site does. */
export function inMenuOrder(lessons: readonly LessonLink[], root = ""): LessonLink[] {
    return lessons
        .filter(({ path }) => parentOf(path) === root)
        .flatMap((each) => [each, ...inMenuOrder(lessons, each.path)]);
}

export interface Person {
    email: string;
    role: Role;
    /** What others call them, or empty. */
    name: string;
}

/** A person as those see them who manage people. */
export interface Member extends Person {
    /** Set for somebody who cannot come in for now. */
    isOff: boolean;
    isHere: boolean;
    /** Nobody can sign in without one. */
    hasPassword: boolean;
    /** When they last had Studio open, in milliseconds, or null for somebody who was only invited. */
    seen: number | null;
}

/** What changes about the person with this address. */
export interface PersonChange extends Partial<Omit<Person, "email">> {
    email: string;
    isOff?: boolean;
    /** The new address, which takes over all that the person wrote. */
    address?: string;
}

/** Longest name of a person. */
export const MAX_NAME = 60;

/** What somebody does in Studio, where a tab that is open but not used is idle. */
export const ACTIVITIES = ["editing", "viewing", "idle"] as const;
export type Activity = (typeof ACTIVITIES)[number];

/** Where one tab is, which it tells the server again and again. */
export interface Beat {
    client: string;
    path: string;
    /** The block with the cursor, such as `3` or `3.1.0` inside columns, or empty. */
    place: string;
    activity: Activity;
    isLeaving?: boolean;
}

export interface Colleague extends Omit<Beat, "isLeaving"> {
    name: string;
    /** Set for another tab of the same person. */
    isMe: boolean;
}

/** Which copies of a page are the newest. */
export type Copies = Pick<PageLink, "draft" | "published">;

export interface Company {
    others: Colleague[];
    /** The page this tab has open, or null for one that is gone. */
    page: Copies | null;
    /** How many reports of readers nobody has dealt with yet. */
    reports: number;
    /** How many tasks are left. */
    tasks: number;
}

/** Something that waits until somebody has dealt with it. */
export interface Waiting {
    id: number;
    /** The page it is about, or empty. */
    path: string;
    text: string;
    locale?: Locale;
    created: number;
    isDone: boolean;
}

/** What is in a lesson as it is written now, and what it still lacks. */
export interface LessonStats {
    path: string;
    /** Day of the last save, such as `2026-12-28`. */
    updated: string;
    /** Reports of readers that nobody has dealt with yet. */
    reports: number;
    cubes: number;
    /** Vietnamese texts that lack a translation. */
    untranslated: number;
    /** Whether somebody wrote what a shared link tells about it. */
    isDescribed: boolean;
    isEmpty: boolean;
}

/** Days that the numbers of readers can cover. */
export const SPANS = [7, 30, 90] as const;
export type Span = (typeof SPANS)[number];

export const DEVICES = ["phone", "tablet", "computer"] as const;
export type Device = (typeof DEVICES)[number];

/** One part of a whole, such as the page opens from one country. */
export interface Share {
    name: string;
    count: number;
}

/** Stands for everything small or unknown among the parts of a whole. */
export const OTHER = "other";

interface Reach {
    /** People who read something, each counted once a day. */
    readers: number;
    /** Pages that were opened. */
    opens: number;
}

export interface PageReach extends Reach {
    path: string;
    /** Page opens by country, with codes such as `VN`. */
    countries: Share[];
    devices: Share[];
}

/** Who read the site in the last days, without anything that tells who they are. */
export interface Readers extends Reach {
    /** Set for made-up numbers, which must never pass for real ones. */
    isSample: boolean;
    /** Readers who opened a page in the last minutes. */
    online: number;
    /** Page opens without internet. */
    offline: number;
    days: (Reach & { day: string })[];
    pages: PageReach[];
    countries: Share[];
    devices: Share[];
    browsers: Share[];
    /** Languages the site was read in, such as `vi`. */
    languages: Share[];
    /** Websites that led here, with no name for those who came by themselves. */
    sources: Share[];
    /** Addresses without a page. */
    missing: Share[];
}

/** What a reader wrote about a page. */
export interface Report extends NewReport, Waiting {
    locale: Locale;
}

/** What somebody in Studio wants to get done. */
export interface Task extends Waiting {
    author: string;
    isMine: boolean;
}

/** Most letters of a task. */
export const MAX_TASK = 500;

/** The weekly copy of the database, which only administrators hear about. */
export interface Backup {
    /** Day of the last one, such as `2026-12-28`, or nothing before the first. */
    day: string | null;
    /** Whether the next one should have come by now. */
    isLate: boolean;
}

export interface Me extends Person {
    site: string;
    /** Address of Studio on the web, which goes with the password to somebody new. */
    studio: string;
    /** Whether there is a sign-in, which Studio on the own computer goes without. */
    canSignOut: boolean;
    /** What this person chose, which they find again on every computer. */
    preferences: Following;
    /** Whether this person was never in Studio before, on any computer. */
    isNew: boolean;
    backup?: Backup;
}

export interface SaveResult<T = Omit<Lesson, "path" | "version">> {
    version: string;
    /** What was kept, when it is more than what was sent. */
    content?: T;
}

export type Failure =
    /** Somebody else changed the same place of this lesson. */
    | "changed"
    /** Somebody saved while a publisher was reading what to publish. */
    | "meanwhile"
    /** The menu or a lesson is no longer what the browser still shows. */
    | "outdated"
    | "busy"
    | "invalid"
    /** A part of the page lacks something. The detail names its kind and the empty fields. */
    | "unfinished"
    | "unnamed"
    /** A cube has more moves than a browser can draw. */
    | "longCube"
    | "build"
    | "server"
    | "forbidden"
    | "unpublished"
    /** The lesson links to one that is not on the site. */
    | "linking"
    | "lastPublisher"
    /** The address is on the list already. */
    | "personExists"
    /** Somebody else took the person off the list. */
    | "personGone"
    /** A name is too long, or it is an address that readers would see. */
    | "personName"
    | "offline"
    /** Nobody is signed in here, or not any more. */
    | "expired"
    /** The address or the password is wrong, without telling which. */
    | "wrongSignIn"
    /** The old password does not fit, while somebody sets a new one. */
    | "wrongPassword"
    | "tooManyTries"
    /** Whoever is signed in may not come in, or not any more. */
    | "unlisted"
    | "linked"
    | "fixed"
    | "parent"
    | "exists"
    | "picture"
    /** The address is not one a lesson can show. */
    | "embedAddress"
    | "embedSilent"
    /** The website does not let others show it. */
    | "embedClosed";

export class StudioError extends Error {
    constructor(
        readonly failure: Failure,
        detail = "",
    ) {
        super(detail);
    }
}
