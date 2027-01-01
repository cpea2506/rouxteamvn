import { store } from "./client.ts";
import { StudioError, type Activity, type Beat, type Colleague, type Copies } from "./shared/lessons.ts";

/** How long somebody counts as editing after a change, and as there after any sign of use. */
const EDITING_MS = 12_000;
const HERE_MS = 120_000;

/** Pauses between two beats. They are short only while somebody else is on the same page. */
const PAUSES = { near: 3_000, far: 10_000, hidden: 45_000 };

type Where = Pick<Beat, "path" | "place">;

/** Tells the server where this tab is, and learns who else has Studio open. */
export class Presence {
    others = $state.raw<Colleague[]>([]);
    /** How many reports of readers wait, which stays as it was while the connection is gone. */
    reports = $state(0);
    /** How many tasks are left, in the same way. */
    tasks = $state(0);

    private readonly client = crypto.randomUUID();
    private timer: ReturnType<typeof setTimeout> | undefined;
    private used = Date.now();
    private edited = 0;
    private told: Activity | undefined;
    private isRunning = false;
    private isAsking = false;

    constructor(
        private readonly where: () => Where,
        /** Hears which copies of the open page are the newest. */
        private readonly onheard: (path: string, page: Copies | null) => void,
        private readonly onfailed: (error: StudioError) => void,
    ) {}

    get activity(): Activity {
        const now = Date.now();

        if (document.hidden || now - this.used > HERE_MS) {
            return "idle";
        }

        return now - this.edited < EDITING_MS ? "editing" : "viewing";
    }

    private get beatNow(): Beat {
        return { client: this.client, activity: this.activity, ...this.where() };
    }

    start(): () => void {
        const use = () => this.use();
        const look = () => void this.beat();
        const leave = () => this.leave();

        addEventListener("pointerdown", use);
        addEventListener("keydown", use);
        addEventListener("pagehide", leave);
        addEventListener("pageshow", look);
        document.addEventListener("visibilitychange", look);
        this.isRunning = true;
        void this.beat();

        return () => {
            removeEventListener("pointerdown", use);
            removeEventListener("keydown", use);
            removeEventListener("pagehide", leave);
            removeEventListener("pageshow", look);
            document.removeEventListener("visibilitychange", look);
            this.isRunning = false;
            this.leave();
        };
    }

    private use(): void {
        this.used = Date.now();
        this.tellChange();
    }

    /** Notes a change to the page, which the others see as editing. */
    edit(): void {
        this.edited = this.used = Date.now();
        this.tellChange();
    }

    /** Beats at once when the others would see something new, and otherwise waits for the next beat. */
    private tellChange(): void {
        if (this.isRunning && this.others.length && this.told !== this.activity) {
            void this.beat();
        }
    }

    async beat(): Promise<void> {
        if (!this.isRunning || this.isAsking) {
            return;
        }

        clearTimeout(this.timer);
        this.isAsking = true;

        const beat = this.beatNow;

        try {
            const { others, page, reports, tasks } = await store.beat(beat);

            this.told = beat.activity;
            this.others = others;
            this.reports = reports;
            this.tasks = tasks;
            this.onheard(beat.path, page);
        } catch (error) {
            // Nobody is shown as there without knowing it, such as while the connection is gone.
            this.others = [];

            if (error instanceof StudioError) {
                this.onfailed(error);
            }
        } finally {
            this.isAsking = false;
            this.wait();
        }
    }

    private wait(): void {
        const { path } = this.where();
        const isNear = this.others.some((each) => each.path === path && each.activity !== "idle");
        const pause = document.hidden ? PAUSES.hidden : isNear ? PAUSES.near : PAUSES.far;

        if (this.isRunning) {
            this.timer = setTimeout(() => void this.beat(), pause);
        }
    }

    private leave(): void {
        clearTimeout(this.timer);
        store.leave(this.beatNow);
    }
}
