// Counts what is in the lessons, so an editor sees where work is left.
import { plain } from "../../lib/content/runs.ts";
import { hasVietnamese } from "../../lib/text.ts";
import { SOURCE, TRANSLATIONS } from "../../lib/types.ts";
import type { LessonStats, Words } from "../shared/lessons.ts";
import { cubesIn, wordsIn } from "../shared/pages.ts";
import { storedFrom } from "../shared/upgrade.ts";
import type { Database } from "./database.ts";

/** Tells whether a text still needs a translator, which moves and names in plain letters do not. */
const isUntranslated = (words: Words): boolean =>
    hasVietnamese(plain(words[SOURCE] ?? [])) && TRANSLATIONS.some((locale) => !plain(words[locale] ?? []).trim());

/** Returns the numbers of every lesson as it is written now, in the order of the menu. */
export async function lessonStats(db: Database): Promise<LessonStats[]> {
    const { results } = await db
        .prepare(
            `SELECT l.path, r.content, substr(r.created, 1, 10) AS updated,
         (SELECT count(*) FROM reports p WHERE p.path = l.path AND p.is_done = 0) AS reports
       FROM lessons l JOIN revisions r ON r.id = l.draft ORDER BY l.position`,
        )
        .all<{ path: string; content: string; updated: string; reports: number }>();

    return results.map(({ path, content, updated, reports }) => {
        const { blocks, description } = storedFrom(content);

        return {
            path,
            updated,
            reports,
            cubes: cubesIn(blocks).length,
            untranslated: wordsIn(blocks).filter(isUntranslated).length,
            isDescribed: Boolean(description),
            isEmpty: !blocks.length,
        };
    });
}
