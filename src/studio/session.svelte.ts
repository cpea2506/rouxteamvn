import { addressesOf, byLanguage } from "../lib/addresses.ts";
import { isSettingName } from "../lib/content/settings.ts";
import { i18n } from "../lib/i18n.svelte.ts";
import { route } from "../lib/router.svelte.ts";
import { sectionColor, sectionOf } from "../lib/sections.ts";
import { wakeSound } from "../lib/sound.svelte.ts";
import { SOURCE, localized, type Localized } from "../lib/types.ts";
import { LessonEditor } from "./editor.svelte.ts";
import { type Alert, alertOf, attempt, isHalfWritten, isPassing, isShut, isUnsettling, textOf } from "./failures.ts";
import {
    HOME,
    StudioError,
    begin,
    parentOf,
    store,
    type Beginning,
    type Copies,
    type LessonLink,
    type LessonStats,
    type Me,
    type Member,
    type Readers,
    type Report,
    type Task,
    type Person,
    type PersonChange,
    type SettingLink,
    type Span,
} from "./lessons.ts";
import { placeIn } from "./company.ts";
import { OWN_PAGES, ownPageAt } from "./addresses.ts";
import { startIntro } from "./intro.svelte.ts";
import type { StudioKey } from "./messages.ts";
import { own } from "./preferences.svelte.ts";
import { Presence } from "./presence.svelte.ts";
import { Release } from "./release.svelte.ts";
import { SettingEditor } from "./setting.svelte.ts";
import { today } from "./widgets.ts";

/** Longest a text can go unsaved while drafts save themselves, counted from the last change. */
export const AUTOSAVE_MS = 10_000;

/** Returns the path a page has on the site, where the home page has none. */
const sitePathOf = (path: string): string => (path === HOME ? "" : path);

/** What is open in Studio, and the work with the server around it, one piece at a time. */
export class Session {
    readonly editor = new LessonEditor();
    /** Has a page only while one beside the lessons is open. */
    readonly form = new SettingEditor();
    readonly release = new Release();
    readonly presence = new Presence(
        () => {
            // A page of Studio itself lies over the lesson that was open before.
            const own = ownPageAt(route.path);

            return own ? { path: OWN_PAGES[own], place: "" } : { path: this.path, place: this.place };
        },
        (path, page) => {
            this.reopen();
            void this.hear(path, page).then(() => this.catchUp());
        },
        (error) => this.shut(error),
    );

    me: Me;
    lessons: LessonLink[];
    pages: SettingLink[];
    /** Stays empty until it was asked for. */
    people = $state.raw<Member[]>();
    /** What readers reported, once it was asked for. */
    reports = $state.raw<Report[]>();
    /** What is in the lessons and who read them, once it was asked for. */
    stats = $state.raw<LessonStats[]>();
    readers = $state.raw<Readers | null>();
    /** What is to be done, once it was asked for. */
    tasks = $state.raw<Task[]>();
    alert = $state<Alert>();
    /** What keeps drafts from saving themselves, such as a part that is still empty. */
    obstacle = $state<Alert>();
    isBusy = $state(false);
    isSaving = $state(false);
    /** Set when somebody else changed the same place of the lesson. */
    isStale = $state(false);
    /** Set when a published lesson did not reach the site, so publishing it again makes sense. */
    canRetry = $state(false);

    /** The work that was asked for last, which the next one waits for. */
    private last: Promise<unknown> = Promise.resolve();
    /** How much work is under way or waits. */
    private count = 0;
    /** The order of the lessons that is not sent yet, and the one to go back to if it cannot be kept. */
    private order: string[] | undefined;
    private oldOrder: string[] | undefined;
    private isCreating = false;

    /** The page others removed while it was open here. */
    private gone = "";
    /** Set while something is saved that nobody asked for. */
    private isUnasked = false;
    /** Set when a draft could not save itself for a reason that passes. */
    private isOverdue = false;
    /** Set once it was told that nothing can be saved, or the message would come back after every beat. */
    private isShut = false;

    /** What is written for a new task, which stays while other pages are open. */
    readonly task = $state({ text: "", isAbout: false });
    /** What was chosen in the statistics. */
    readonly shown = $state<{ tab: "readers" | "lessons"; span: Span }>({ tab: "readers", span: 30 });

    readonly path = $derived(this.form.path ?? this.editor.path);
    readonly isDirty = $derived(this.form.path ? this.form.isDirty : this.editor.isDirty);
    /** The lessons as the menu shows them, where the open one has its new name before it is saved. */
    readonly menu = $derived.by((): LessonLink[] => {
        const { path, title } = this.editor;

        return this.lessons.map((each) =>
            each.path === path
                ? { ...each, title: localized((locale) => title[locale] || title[SOURCE] || each.title[locale]) }
                : each,
        );
    });

    /** Where the site puts every page once the names in the menu are published. */
    readonly addresses = $derived(
        byLanguage(addressesOf(this.menu.map((each) => ({ ...each, path: sitePathOf(each.path) })))),
    );

    readonly lesson = $derived.by(() => this.lessons.find((each) => each.path === this.path));
    readonly link = $derived.by(() => this.lesson ?? this.pages.find((each) => each.path === this.path));
    readonly site = $derived.by(() => this.me.site);
    readonly isPublisher = $derived.by(() => this.me.role === "publisher");
    /** Administrators delete every lesson, and editors their own as long as it was never on the site. */
    readonly canRemove = $derived(this.isPublisher || Boolean(this.lesson?.isOwn && !this.lesson.published));
    /** Lessons with a draft that readers do not see yet. */
    readonly waiting = $derived(this.menu.filter(({ draft, published }) => draft !== published));
    readonly isDraft = $derived(Boolean(this.link && this.link.draft !== this.link.published));
    readonly isOnline = $derived(Boolean(this.link && this.release.has(this.link)));
    /** The alert as one line, for a dialog that lies over it. */
    readonly alertText = $derived(this.alert ? textOf(this.alert) : "");

    readonly status = $derived.by((): StudioKey | undefined => {
        if (this.isSaving) {
            return "saving";
        }

        if (!this.path) {
            return undefined;
        }

        if (this.isDirty) {
            return "unsaved";
        }

        if (this.isDraft) {
            return this.isPublisher ? "draft" : "waiting";
        }

        if (!this.release.isKnown) {
            return undefined;
        }

        return this.isOnline ? "online" : "goingOnline";
    });

    constructor({ me, settings, lessons }: Beginning) {
        this.me = $state.raw(me);
        this.lessons = $state.raw(lessons);
        this.pages = $state.raw(settings);
    }

    /** The block the cursor is in, once the writer has been in the text. */
    private get place(): string {
        return this.form.path || !this.editor.hasCursor ? "" : placeIn(this.editor.state);
    }

    readonly titleOf = (path: string): string | undefined =>
        this.menu.find((each) => each.path === path)?.title[i18n.locale];

    /** Returns where readers find a page now, in the language that is open. */
    readonly onSite = (path: string, anchor = ""): string => {
        const page = sitePathOf(path);
        const address = (this.release.addresses ?? this.addresses)[i18n.locale][page] ?? page;

        return `${this.site}${address && `${encodeURI(address)}/`}${anchor && `#${encodeURIComponent(anchor)}`}`;
    };

    /** Reads the colour of the open lesson from the editor, where a new one shows before it is saved. */
    readonly accentOf = (path: string): string => {
        const root = sectionOf(path);
        const saved = this.lessons.find((each) => each.path === root)?.color;

        return sectionColor(root === this.editor.path ? this.editor.color : saved);
    };

    /**
     * Does some work once all that was asked for before is done, so nothing may ask for more from inside.
     * Quiet work leaves a message that nobody has read yet.
     */
    run<T>(work: () => Promise<T>, isQuiet = false): Promise<T | undefined> {
        this.count += 1;
        this.isBusy = true;

        if (!isQuiet) {
            this.alert = undefined;
        }

        const turn = this.last.then(() => this.perform(work));

        this.last = turn.catch(() => undefined);

        return turn;
    }

    private async perform<T>(work: () => Promise<T>): Promise<T | undefined> {
        try {
            return await work();
        } catch (error) {
            if (!(error instanceof StudioError)) {
                throw error;
            }

            await this.settle(error);

            return undefined;
        } finally {
            this.count -= 1;
            this.isBusy = this.count > 0;
            this.isSaving = false;
        }
    }

    /** Waits for the work under way, telling whether the same page is still open after it. */
    async isFree(): Promise<boolean> {
        const old = this.path;

        while (this.isBusy) {
            await this.last;
        }

        return old === this.path;
    }

    /** Welcomes whoever has just come, and tells what they should know. Returns how to leave. */
    start(): () => void {
        const { preferences, isNew, backup } = this.me;

        own.follow(preferences);
        void this.release.find(this.site);

        if (isNew) {
            startIntro();
        }

        if (backup?.isLate) {
            this.alert = { key: "failedBackup" };
        }

        return this.presence.start();
    }

    /** Opens a page, as part of work that is already running. */
    async load(path: string): Promise<true> {
        if (isSettingName(path)) {
            const [setting] = await Promise.all([store.openSetting(path), this.refresh()]);

            this.form.open(setting);
        } else {
            const [lesson] = await Promise.all([store.open(path), this.refresh()]);

            this.form.close();
            this.editor.open(lesson, i18n.locale);
        }

        this.isStale = false;
        this.canRetry = false;
        this.isOverdue = false;
        this.obstacle = undefined;

        return true;
    }

    async save(isForced = false): Promise<void> {
        if (!(await this.isFree()) || !this.isDirty || (this.isStale && !isForced)) {
            return;
        }

        void wakeSound();

        const { form, editor } = this;

        await this.run(async () => {
            this.isSaving = true;

            if (form.path) {
                const saved = form.sending();

                saved(await store.saveSetting(form.setting(form.path), isForced));
            } else {
                const saved = editor.sending();

                saved(await store.save(editor.lesson(), isForced));
                editor.history = {
                    creator: editor.history?.creator ?? "",
                    maintainer: this.me.name,
                    updated: today().slice(0, 10),
                };
            }

            this.isStale = false;
            this.obstacle = undefined;

            const failure = this.alert?.failure;

            if (failure && (isPassing(failure) || isHalfWritten(failure))) {
                this.alert = undefined;
            }

            await this.refresh();
        }, this.isUnasked);
    }

    /** Saves without being asked, which stays quiet about a lesson that is not finished yet. */
    async autosave(): Promise<void> {
        const isHopeless = isShut(this.alert?.failure) || this.alert?.key === "failedGone";

        this.isOverdue = this.isBusy;

        if (this.isBusy || this.isStale || isHopeless) {
            return;
        }

        this.isUnasked = true;
        await this.save().finally(() => (this.isUnasked = false));
    }

    /** Saves what could not save itself before, now that the server answers. */
    private async catchUp(): Promise<void> {
        if (this.isOverdue && own.all.autosaves) {
            await this.autosave();
        }
    }

    publish(path: string, version: string): Promise<void> {
        return this.run(async () => {
            if (isSettingName(path)) {
                this.pages = await store.publishSetting(path, version);
            } else {
                this.lessons = await store.publish({ [path]: version });
            }

            this.canRetry = false;
        });
    }

    /** Puts several lessons on the site in one go, which builds it only once. */
    publishAll(lessons: LessonLink[]): Promise<void> {
        return this.run(async () => {
            this.lessons = await store.publish(Object.fromEntries(lessons.map(({ path, draft }) => [path, draft])));
            this.canRetry = false;
        });
    }

    /** Builds the site again after that failed, from what was published and deleted before. */
    build(): Promise<void> {
        return this.run(async () => {
            await store.build();
            this.canRetry = false;
        });
    }

    /** Asks the site for the published copy of the open page until it shows there. */
    awaitRelease(): (() => void) | undefined {
        if (!this.link || this.isDraft || this.isOnline) {
            return undefined;
        }

        return this.release.watch(this.site, () => {
            this.canRetry = true;

            if (this.isPublisher) {
                this.alert = { key: "failedRelease" };
            }
        });
    }

    /** Puts the lessons in another order, where only the last one counts of several that come in quick succession. */
    async reorder(paths: string[]): Promise<void> {
        const isWaiting = Boolean(this.order);

        this.oldOrder ??= this.lessons.map(({ path }) => path);
        this.order = paths;
        // The new order shows at once, since writing it takes a moment.
        this.sort(paths);

        if (isWaiting) {
            return;
        }

        await this.run(async () => {
            const next = this.order;

            this.order = undefined;

            if (!next) {
                return;
            }

            try {
                this.lessons = await store.reorder(next);
                this.oldOrder = this.order && next;
                this.sort(this.order ?? next);
            } catch (error) {
                this.sort(this.oldOrder ?? []);
                this.order = this.oldOrder = undefined;
                throw error;
            }
        });
    }

    private sort(paths: readonly string[]): void {
        const placeOf = ({ path }: LessonLink): number => paths.indexOf(path);

        this.lessons = this.lessons.toSorted((a, b) => placeOf(a) - placeOf(b));
    }

    /** Makes a lesson, and opens it in the same go so no other one opens between. */
    async create(
        title: Localized<string>,
        parent: string,
        follow: (path: string) => Promise<unknown>,
    ): Promise<boolean> {
        let isMade = false;

        // A second press would wait its turn and then make the same lesson again.
        if (this.isCreating) {
            return false;
        }

        this.isCreating = true;
        await this.run(async () => {
            const made = await store.create(title, parent);

            isMade = true;
            await follow(made.path);
        }).finally(() => (this.isCreating = false));

        return isMade;
    }

    /** Tells whether nothing speaks against removing the open lesson, and says so otherwise. */
    async isRemovable(): Promise<boolean> {
        const { path } = this.editor;

        return Boolean(await this.run(() => store.checkRemoval(path).then(() => true)));
    }

    /** Removes the open lesson, and opens the one above it. */
    async remove(follow: (path: string) => Promise<unknown>): Promise<void> {
        const { path, version } = this.editor;

        await this.run(async () => {
            let failed: StudioError | undefined;

            try {
                this.lessons = await store.remove(path, version);
            } catch (error) {
                // The lesson is gone even when the site could not be built without it.
                if (!(error instanceof StudioError) || error.failure !== "build") {
                    throw error;
                }

                failed = error;
                await this.refresh();
            }

            await follow(parentOf(path) || (this.lessons[0]?.path ?? ""));

            if (failed) {
                throw failed;
            }
        });
    }

    async loadPeople(): Promise<void> {
        await this.isFree();
        await this.run(async () => (this.people = await store.people()));
    }

    /** Changes who may do what, and tells whether that worked. */
    private async manage(work: () => Promise<Member[]>): Promise<boolean> {
        await this.isFree();

        const people = await this.run(async () => {
            this.people = await work();

            const me = this.people.find(({ email }) => email === this.me.email);

            // Administrators can take the role from themselves, which hides what only they may do.
            if (me) {
                this.me = { ...this.me, name: me.name, role: me.role };
            }

            return this.people;
        });

        return Boolean(people);
    }

    addPerson = (person: Person, password: string): Promise<boolean> =>
        this.manage(() => store.addPerson(person, password));

    changePerson = (change: PersonChange, password?: string): Promise<boolean> =>
        this.manage(() => store.changePerson(change, password));

    removePerson = (email: string): Promise<boolean> => this.manage(() => store.removePerson(email));

    async loadStats(): Promise<void> {
        await this.isFree();
        await this.run(async () => (this.stats = await store.stats()));
    }

    /** Keeps the numbers in sight until those of the other days are there. */
    async loadReaders(span: Span): Promise<void> {
        await this.isFree();
        await this.run(async () => (this.readers = await store.readers(span)));
    }

    async loadReports(): Promise<void> {
        await this.handle(() => store.reports());
    }

    settleReport = ({ id }: Report, isDone: boolean): Promise<void> =>
        this.handle(() => store.settleReport(id, isDone));

    removeReport = ({ id }: Report): Promise<void> => this.handle(() => store.removeReport(id));

    /** Changes the reports, and shows at once how many still wait. */
    private async handle(work: () => Promise<Report[]>): Promise<void> {
        await this.isFree();
        await this.run(async () => {
            this.reports = await work();
            this.presence.reports = this.reports.filter(({ isDone }) => !isDone).length;
        });
    }

    async loadTasks(): Promise<void> {
        await this.plan(() => store.tasks());
    }

    addTask = (text: string, path: string): Promise<boolean> => this.plan(() => store.addTask(text, path));

    settleTask = ({ id }: Task, isDone: boolean): Promise<boolean> => this.plan(() => store.settleTask(id, isDone));

    removeTask = ({ id }: Task): Promise<boolean> => this.plan(() => store.removeTask(id));

    /** Changes the tasks and shows at once how many are left. Tells whether it worked. */
    private async plan(work: () => Promise<Task[]>): Promise<boolean> {
        await this.isFree();

        const tasks = await this.run(async () => {
            this.tasks = await work();
            this.presence.tasks = this.tasks.filter(({ isDone }) => !isDone).length;

            return this.tasks;
        });

        return Boolean(tasks);
    }

    /** Tells at once that nothing can be saved any more, before somebody goes on writing. */
    private shut(error: StudioError): void {
        if (!this.isShut && isShut(error.failure)) {
            this.isShut = true;
            this.tell(error);
        }
    }

    private tell(error: StudioError): void {
        this.alert = alertOf(error, (path) => this.titleOf(path));

        // Somebody who is writing has to hear that it is their own account, and what becomes of the text.
        if (error.failure === "unlisted") {
            this.alert.key = "failedEnded";
        }
    }

    /** Takes that message away, as soon as the server answers again. */
    private reopen(): void {
        this.isShut = false;

        if (isShut(this.alert?.failure)) {
            this.alert = undefined;
        }
    }

    /** Signs somebody in. What was written before the last sign-in ran out is still there. */
    signIn = (email: string, password: string, isKept: boolean): Promise<string> =>
        attempt(async () => {
            await store.signIn(email, password, isKept);
            this.isShut = false;
            this.alert = undefined;
            await this.isFree();
            await this.run(async () => {
                const { me, settings, lessons } = await begin();

                this.me = me;
                this.pages = settings;
                this.lessons = lessons;
                own.follow(me.preferences);
            });
            void this.presence.beat();
        });

    setName = (name: string): Promise<string> => attempt(async () => (this.me = await store.setName(name)));

    setPassword = (old: string, next: string): Promise<string> =>
        attempt(() => store.changePassword(this.me.email, old, next));

    /** Follows what others did to the open page, without a stop to what is being written. */
    private async hear(path: string, page: Copies | null): Promise<void> {
        const { version } = isSettingName(path) ? this.form : this.editor;

        const isSame = (): boolean =>
            path === this.path &&
            version === (isSettingName(path) ? this.form : this.editor).version &&
            !this.isBusy &&
            !this.isStale;

        if (!path || !isSame()) {
            return;
        }

        if (!page) {
            // Told once, or it would come back after every beat.
            if (this.gone !== path) {
                this.gone = path;
                this.alert = { key: "failedGone" };
            }

            return;
        }

        try {
            // Writing with an input method must not be cut off, and the next beat comes soon.
            if (page.draft !== version && !this.editor.view?.composing) {
                await this.takeNewer(path, page.draft, isSame);
            }

            if (this.link && (this.link.draft !== page.draft || this.link.published !== page.published)) {
                await this.refresh();
            }
        } catch (error) {
            // The next beat tries again.
            if (!(error instanceof StudioError)) {
                throw error;
            }
        }
    }

    private async takeNewer(path: string, version: string, isSame: () => boolean): Promise<void> {
        const { form, editor } = this;

        if (isSettingName(path)) {
            const setting = await store.openSetting(path, version);

            this.isStale = isSame() ? !form.receive(setting) : this.isStale;
        } else {
            const lesson = await store.open(path, version);

            this.isStale = isSame() ? !editor.receive(lesson) : this.isStale;
        }
    }

    private async refresh(): Promise<void> {
        [this.pages, this.lessons] = await Promise.all([store.settings(), store.menu()]);
    }

    private async settle(error: StudioError): Promise<void> {
        const { failure } = error;

        if (failure === "changed") {
            this.isStale = true;

            return;
        }

        if (this.isUnasked && isHalfWritten(failure)) {
            this.obstacle = alertOf(error);

            return;
        }

        this.isOverdue = this.isUnasked && isPassing(failure);
        this.tell(error);

        if (failure === "build") {
            this.canRetry = true;
        }

        // The alert already tells what is wrong, which a menu that does not load either adds nothing to.
        if (isUnsettling(failure)) {
            await this.refresh().catch(() => undefined);
        }

        // Trying again cannot help here, and what was written can only be copied.
        if (failure === "outdated" && this.path && !this.link) {
            this.gone = this.path;
            this.alert = { key: "failedGone" };
        }
    }
}
