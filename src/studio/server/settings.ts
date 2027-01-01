import { SETTING_NAMES, isSettingName, type SettingName } from "../../lib/content/settings.ts";
import { HOME, StudioError, type SettingLink, type SaveResult, type Setting } from "../shared/lessons.ts";
import { SETTINGS, isWrong, leavesOf, pagesIn, tidiedAll } from "../shared/forms.ts";
import { rowsOf, type Database } from "./database.ts";
import { AUTHOR, Drafts } from "./drafts.ts";
import { merged } from "../shared/merge.ts";
import { withMenu } from "../shared/upgrade.ts";

type Content = Record<string, unknown>;

function known(path: string): SettingName {
    if (!isSettingName(path)) {
        throw new StudioError("outdated");
    }

    return path;
}

/** Returns a page that is fit to keep, or throws what is wrong with it. */
export function checkedSetting(path: string, content: Content): Content {
    const fields = SETTINGS[known(path)];
    const kept = tidiedAll(fields, content);
    const wrong = leavesOf(fields, kept).find(({ field, value }) => isWrong(field, value));

    if (wrong) {
        throw new StudioError("invalid", `${path}: ${wrong.place}`);
    }

    return kept;
}

/** Keeps what belongs to the whole site, such as its name and the links around every page. */
export class SettingPages extends Drafts<Content> {
    protected readonly table = "settings";
    protected readonly merge = merged<Content>;
    protected readonly check = checkedSetting;
    protected readonly parse = (content: string) => withMenu(JSON.parse(content) as Content);

    async links(): Promise<SettingLink[]> {
        const found = await rowsOf<SettingLink>(
            this.db,
            `SELECT s.path, CAST(s.draft AS TEXT) AS draft, CAST(s.published AS TEXT) AS published, ${AUTHOR}
       FROM settings s JOIN revisions r ON r.id = s.draft`,
        );

        return SETTING_NAMES.flatMap((name) => found.filter(({ path }) => path === name));
    }

    async open(path: string, version?: string): Promise<Setting> {
        return { path: known(path), ...(await this.read(path, version)) };
    }

    save = ({ path, version, content }: Setting, author: string, isForced: boolean): Promise<SaveResult<Content>> =>
        this.keep({ path, version, mine: content, author, isForced });

    async publish(path: string, version: string): Promise<void> {
        const { content } = await this.open(path, version);
        const missing = await missingPages(this.db, pagesIn(SETTINGS[known(path)], content));

        if (missing.length) {
            throw new StudioError("linking", missing.join(", "));
        }

        await this.release({ [path]: version });
    }
}

/**
 * Returns the pages that are not on the site, where links to them would end at nothing. The home page and those
 * that are just being published always count as there.
 */
export async function missingPages(db: Database, pages: string[], own: string[] = []): Promise<string[]> {
    const { results } = await db
        .prepare("SELECT path FROM lessons WHERE published IS NOT NULL")
        .all<{ path: string }>();

    const online = new Set(["", ...own, ...results.map(({ path }) => path)]);

    return [...new Set(pages)].filter((path) => !online.has(path));
}

/** Lists the pages that every other one leads to, in the drafts of the site as well as online. */
export async function neededPages(db: Database): Promise<Set<string>> {
    const { results } = await db
        .prepare("SELECT s.path, r.content FROM settings s JOIN revisions r ON r.id IN (s.draft, s.published)")
        .all<{ path: string; content: string }>();

    return new Set([
        HOME,
        ...results.flatMap(({ path, content }) =>
            isSettingName(path) ? pagesIn(SETTINGS[path], withMenu(JSON.parse(content) as Content)) : [],
        ),
    ]);
}
