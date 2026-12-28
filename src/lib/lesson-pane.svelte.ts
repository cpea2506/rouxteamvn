import { MediaQuery } from "svelte/reactivity";
import type { Attachment } from "svelte/attachments";
import { readSaved, save } from "./storage.ts";

const AWAY = "list-away";

/** The list of lessons, which stands beside the page on a wide screen and slides over it elsewhere. */
export class LessonPane {
    /** Whether the list lies over the page. */
    isOpen = $state(false);
    /** Whether the list was put away where it has a place, which this browser remembers. */
    private isAway = $state(readSaved(AWAY) === "yes");
    /** The same width as `$tree` in the styles. */
    private readonly room = new MediaQuery("(width > 73.75em)", true);
    private button: HTMLElement | undefined;

    constructor(
        /** Whether the page leaves room for the list, which some pages do without. */
        private readonly hasPlace: () => boolean = () => true,
    ) {}

    readonly isBeside = $derived.by(() => this.room.current && this.hasPlace());
    readonly isShown = $derived.by(() => (this.isBeside ? !this.isAway : this.isOpen));

    toggle(): void {
        if (this.isBeside) {
            this.putAway(!this.isAway);
        } else {
            this.isOpen = !this.isOpen;
        }
    }

    putAway(isAway: boolean): void {
        this.isAway = isAway;
        save(AWAY, isAway ? "yes" : "");
        // The styles read it here, where the page can have it before anything is drawn.
        document.documentElement.dataset.list = isAway ? "away" : "";
    }

    /** Closes the list over the page and leads the focus back to where it was opened. */
    close(): void {
        this.isOpen = false;
        this.button?.focus();
    }

    /** Remembers the button that opens the list. */
    readonly opener: Attachment<HTMLElement> = (button) => {
        this.button = button;

        return () => (this.button = undefined);
    };
}
