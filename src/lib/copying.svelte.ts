/** Time in which a button says that it has copied. */
const SHOWN_MS = 2000;

/** What a button copies, and whether that just happened. */
export class Copying {
    isDone = $state(false);

    private timer: ReturnType<typeof setTimeout> | undefined;

    /** Tells whether the browser allowed it, since a button that stays the same says that it did not. */
    async copy(text: string): Promise<boolean> {
        try {
            await navigator.clipboard.writeText(text);
        } catch {
            return false;
        }

        this.isDone = true;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => (this.isDone = false), SHOWN_MS);

        return true;
    }
}
