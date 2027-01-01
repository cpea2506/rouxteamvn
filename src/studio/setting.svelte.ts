import type { SettingName } from "../lib/content/settings.ts";
import type { SaveResult, Setting } from "./shared/lessons.ts";
import { merged, stable } from "./shared/merge.ts";
import { SETTINGS, tidiedAll } from "./shared/forms.ts";

type Content = Setting["content"];

/** Longest pause within one step of undo, the same as in a lesson. */
const PAUSE = 500;

/** The page with the links of the menu and the footer, while it is being edited. */
export class SettingEditor {
    path = $state<SettingName>();
    content = $state.raw<Content>({});
    version = "";

    /** The content as it was last saved, by anybody. */
    private base: Content = {};
    private saved = $state("");
    private past = $state.raw<Content[]>([]);
    private future: Content[] = [];
    private last = { place: "", at: 0 };

    readonly canUndo = $derived(this.past.length > 0);
    readonly isDirty = $derived(Boolean(this.path) && stable(this.content) !== this.saved);

    open({ path, version, content }: Setting): void {
        this.path = path;
        this.version = version;
        this.content = this.base = tidiedAll(SETTINGS[path], content);
        this.saved = stable(this.content);
        this.past = [];
        this.future = [];
        this.last = { place: "", at: 0 };
    }

    close(): void {
        this.path = undefined;
    }

    /** Takes in a change, as one step of undo with others made at the same place right before. */
    change(content: Content, place: string): void {
        const now = Date.now();

        if (place !== this.last.place || now - this.last.at > PAUSE) {
            this.past = [...this.past, this.content];
        }

        this.last = { place, at: now };
        this.future = [];
        this.content = content;
    }

    step(isForward: boolean): void {
        const next = (isForward ? this.future : this.past).at(-1);

        if (next) {
            this.past = isForward ? [...this.past, this.content] : this.past.slice(0, -1);
            this.future = isForward ? this.future.slice(0, -1) : [...this.future, this.content];
            this.content = next;
            this.last = { place: "", at: 0 };
        }
    }

    setting(path: SettingName): Setting {
        return { path, version: this.version, content: this.content };
    }

    /** Remembers what was sent as saved, since typing can go on while the server writes it. */
    sending(): (result: SaveResult<Content>) => void {
        const sent = this.content;

        return ({ version, content: kept = sent }) => {
            this.takeIn(sent, kept);
            this.version = version;
        };
    }

    /** Takes in what somebody else saved, unless it changes a place that was also changed here. */
    receive({ path, version, content }: Setting): boolean {
        const theirs = tidiedAll(SETTINGS[path], content);

        if (merged(this.base, this.content, theirs).clashes) {
            return false;
        }

        this.takeIn(this.base, theirs);
        this.version = version;

        return true;
    }

    /** Shows what is kept now. Older steps get it as well, or undo would take the work of others back. */
    private takeIn(base: Content, kept: Content): void {
        const next = (content: Content): Content =>
            content === base || base === kept ? kept : merged(base, content, kept).value;

        if (base !== kept) {
            this.past = this.past.map(next);
            this.future = this.future.map(next);
            this.content = next(this.content);
        }

        this.base = kept;
        this.saved = stable(kept);
    }
}
