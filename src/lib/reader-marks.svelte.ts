import { readMarks, toggledMark } from "./reader-marks.ts";
import { readSaved, save } from "./storage.ts";

/** Cubes that the reader has marked, by their ids. */
class ReaderMarks {
    readonly #key: string;
    // Replaced as a whole, which is what makes Svelte draw its readers again.
    #ids = $state.raw<ReadonlySet<string>>(new Set());

    constructor(key: string) {
        this.#key = key;
        this.#ids = readMarks(readSaved(key));

        if (typeof window === "undefined") {
            return;
        }

        // Another open tab shares the same marks.
        window.addEventListener("storage", ({ key: changed, newValue }) => {
            if (changed === key) {
                this.#ids = readMarks(newValue);
            }
        });
    }

    all = (): ReadonlySet<string> => this.#ids;

    has = (id: string): boolean => this.#ids.has(id);

    count = (ids: readonly string[]): number => ids.filter(this.has).length;

    toggle = (id: string): void => this.#keep(toggledMark(this.#latest(), id));

    /** Adds many at once, and returns how many of them are new. */
    add(ids: readonly string[]): number {
        const before = this.#latest();
        const next = new Set([...before, ...ids]);

        this.#keep(JSON.stringify([...next]));

        return next.size - before.size;
    }

    /** Another tab may have saved since, while a blocked storage only leaves the marks shown here. */
    #latest(): ReadonlySet<string> {
        const saved = readSaved(this.#key);

        return saved === null ? this.#ids : readMarks(saved);
    }

    #keep(next: string): void {
        this.#ids = readMarks(next);
        save(this.#key, next);
    }
}

export const learned = new ReaderMarks("learned-figures");
export const favourites = new ReaderMarks("favourite-figures");
