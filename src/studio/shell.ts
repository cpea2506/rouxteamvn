import { createContext } from "svelte";
import type { WidgetSite } from "../lib/widgets/site.ts";
import type ConfirmDialog from "./ConfirmDialog.svelte";
import type { LessonEditor } from "./editor.svelte.ts";
import type { Session } from "./session.svelte.ts";

/** What the pages of Studio share with the lesson that stays open behind them. */
export interface Shell {
    session: Session;
    site: WidgetSite;
    /** What is tried out in the guide and as a first lesson, which is never saved. */
    bench: LessonEditor;
    trial: LessonEditor;
    /** Asks before something that cannot be undone. */
    ask: (...question: Parameters<ConfirmDialog["ask"]>) => Promise<boolean>;
    /** Asks for the name of a new lesson. */
    addLesson: () => void;
    /** Shows the main places once more, beside the lesson that is open. */
    introduce: () => void;
}

export const [shell, provideShell] = createContext<Shell>();
