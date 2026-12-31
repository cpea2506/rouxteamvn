<script lang="ts">
    import { NodeSelection, TextSelection } from "prosemirror-state";
    import { onMount, tick, untrack } from "svelte";
    import { scrollY } from "svelte/reactivity/window";
    import Credits from "../lib/Credits.svelte";
    import CloseButton from "../lib/CloseButton.svelte";
    import Skeleton from "../lib/Skeleton.svelte";
    import { i18n, t } from "../lib/i18n.svelte.ts";
    import { STUDIO_NAME } from "../lib/identity.ts";
    import { provideWidgetSite } from "../lib/widgets/site.ts";
    import SpotCube from "../lib/SpotCube.svelte";
    import Tooltip from "../lib/Tooltip.svelte";
    import { LessonPane } from "../lib/lesson-pane.svelte.ts";
    import LoadFailed from "../lib/LoadFailed.svelte";
    import Pane from "../lib/Pane.svelte";
    import { Swipe } from "../lib/swipe.svelte.ts";
    import { addressesOf } from "../lib/addresses.ts";
    import { href, keepAddress, nameAddresses, navigate, route, startRouter } from "../lib/router.svelte.ts";
    import { scrollBack } from "../lib/scroll.ts";
    import type { Localized } from "../lib/types.ts";
    import BlockHandle from "./BlockHandle.svelte";
    import ConfirmDialog from "./ConfirmDialog.svelte";
    import Crowd from "./Crowd.svelte";
    import EmbedMenu from "./EmbedMenu.svelte";
    import Header from "./Header.svelte";
    import Intro from "./Intro.svelte";
    import LessonTree from "./LessonTree.svelte";
    import Notice from "./Notice.svelte";
    import Panel from "./Panel.svelte";
    import PeopleDialog from "./PeopleDialog.svelte";
    import ReportsPage from "./ReportsPage.svelte";
    import TasksPage from "./TasksPage.svelte";
    import PublishAll from "./PublishAll.svelte";
    import ReviewDialog from "./ReviewDialog.svelte";
    import SettingForm from "./SettingForm.svelte";
    import SettingReview from "./SettingReview.svelte";
    import SettingsWindow from "./SettingsWindow.svelte";
    import SignIn from "./SignIn.svelte";
    import StudioPage from "./StudioPage.svelte";
    import Toolbar from "./Toolbar.svelte";
    import { isDropped } from "./carry.ts";
    import { blockIn, showCompany } from "./company.ts";
    import { LessonEditor } from "./editor.svelte.ts";
    import { addressOf, ownPageAt, pathAt, type OwnPage } from "./addresses.ts";
    import { isShut } from "./failures.ts";
    import { drawRest } from "./filling.ts";
    import { closeIntro, startIntro, stopOf } from "./intro.svelte.ts";
    import { HOME, store, type Person, type Report, type Task } from "./lessons.ts";
    import { addEmbed, addPictures, type Target } from "./media.ts";
    import { say } from "./messages.ts";
    import { nameOfBlock } from "./naming.ts";
    import { stepBack, stepForward } from "./plugins.ts";
    import { own } from "./preferences.svelte.ts";
    import { firstUnfinished } from "./blocks.ts";
    import { panel } from "./panel.svelte.ts";
    import { creditsOf } from "./shared/pages.ts";
    import { AUTOSAVE_MS, Session } from "./session.svelte.ts";
    import { actionOf } from "./shortcuts.ts";
    import { FIRST, guideAt } from "./topics.ts";
    import { widgetSiteOf } from "./widgets.ts";

    /** Name under which the browser keeps that the list was put away. */
    const session = new Session();
    const { editor, form } = session;
    const site = widgetSiteOf(session);

    provideWidgetSite(site);

    /** What is tried out in the guide and as a first lesson, which is never saved. */
    const bench = new LessonEditor();
    const trial = new LessonEditor();

    /** The lesson that the address leads to, or the page beside them. */
    const target = $derived(pathAt(route.path));
    /** The page the address last asked for. */
    let requested = $state("");
    let latest = "";

    /**
     * The address of a page of Studio itself, which lies over the lesson. It stays until the page after it is
     * there, or the lesson from before would flash up in between.
     */
    const over = $derived.by(() => {
        const isComing = [...session.pages, ...session.lessons].some(({ path }) => path === target);

        if (ownPageAt(route.path)) {
            latest = route.path;
        } else if (!isComing || session.path === target) {
            latest = "";
        }

        return latest;
    });

    const apart = $derived(ownPageAt(over));
    const topic = $derived(over.split("/")[1] ?? "");
    /** Whether a page of Studio is open to somebody the server knows, before which it has nothing to show. */
    const isShown = (page: OwnPage): boolean => apart === page && Boolean(session.me);

    /** Whether the statistics were open once, after which they stay to keep what was chosen in them. */
    let hasStats = $state(false);

    $effect.pre(() => {
        hasStats ||= isShown("stats");
    });

    /** Set for an address that leads nowhere, which that of a page others deleted while it is open does not. */
    const isMissing = $derived(
        Boolean(target && session.lessons.length) &&
            !ownPageAt(route.path) &&
            target !== session.path &&
            target !== requested &&
            ![...session.pages, ...session.lessons].some(({ path }) => path === target),
    );

    /** Whether the page that was open before is out of sight. */
    const isAside = $derived(Boolean(apart) || isMissing);

    /** The editor in sight, if there is one. */
    const inSight = $derived.by(() => {
        if (apart === "guide") {
            return !topic || topic === FIRST ? trial : bench;
        }

        return isAside || form.path ? undefined : editor;
    });

    /** Only told beside a lesson, whose parts it points at. */
    const stop = $derived(isAside || form.path || !session.path ? undefined : stopOf());

    const pane = new LessonPane();
    let isPanelOpen = $state(false);
    let main = $state<HTMLElement>();
    let tree = $state<LessonTree>();
    let sheet = $state<HTMLElement>();
    let grip = $state<HTMLElement>();
    let details = $state<HTMLButtonElement>();
    let page = $state<HTMLElement>();
    let files = $state<HTMLInputElement>();
    let reviewDialog = $state<ReviewDialog>();
    let settingReview = $state<SettingReview>();
    let publishAll = $state<PublishAll>();
    let peopleDialog = $state<PeopleDialog>();
    let confirmDialog = $state<ConfirmDialog>();
    let settingsWindow = $state<SettingsWindow>();
    let signIn = $state<SignIn>();
    /** Set while nobody is signed in, where no session has ended that a message could be about. */
    const isGate = $derived(!session.me && isShut(session.alert?.failure));
    /** Set until the server knows somebody, who may be nobody that should see Studio. */
    const isUnknown = $derived(!session.me && (!session.alert || isGate));
    /** Set once somebody chose to lose what is not saved, so the browser does not ask as well. */
    let isLeaving = false;
    /** Where the next chosen picture goes. */
    let pictureTarget: Target = {};

    const isScrolled = $derived((scrollY.current ?? 0) > 0);
    const accent = $derived(session.accentOf(editor.path));
    const hasLessonsInside = $derived(session.lessons.some(({ path }) => path.startsWith(`${editor.path}/`)));
    const { presence } = session;
    const credits = $derived(creditsOf(editor));

    const panelSwipe = new Swipe("y", 1, () => closePanel());

    /** Only the top of the sheet is held, since the rest of it scrolls. */
    function catchPanel(event: PointerEvent): void {
        const { target } = event;

        if (target instanceof Element && grip?.contains(target) && !target.closest("button")) {
            panelSwipe.start(event);
        }
    }

    /** Goes to where this page was left, or to its top when it was not open before. */
    const showPlace = (): void => {
        if (!scrollBack()) {
            scrollTo(0, 0);
        }
    };

    async function load(path: string): Promise<true> {
        await session.load(path);
        pane.isOpen = false;
        isPanelOpen = false;
        showPlace();

        return true;
    }

    /** Opens a page the menu has just changed, as part of work that is already running. */
    function follow(path: string): Promise<true> {
        requested = path;
        navigate(addressOf(path));

        return load(path);
    }

    /** Opens the page of the address, which goes back to the one on screen when that fails. */
    async function open(path: string): Promise<void> {
        requested = path;

        const isOpen = await session.run(() => load(path));

        if (!isOpen && session.path) {
            navigate(addressOf(session.path));
        }
    }

    /** Starts over with what did not load. */
    const retry = (): Promise<void> => (session.me && requested ? open(requested) : session.start());

    async function saveAll(): Promise<boolean> {
        await session.save();

        return !session.isDirty;
    }

    /** Tells whether to go on, and asks first where unsaved changes would be lost. */
    async function mayLeave(): Promise<boolean> {
        // Who lets drafts save themselves is only asked when that does not work.
        if (own.all.autosaves && (await session.isFree())) {
            await session.autosave();
        }

        return (
            !session.isDirty ||
            Boolean(
                await confirmDialog?.ask({
                    title: say("leaveTitle"),
                    text: say("confirmLeave"),
                    yes: say("discard"),
                    no: say("stay"),
                    also: { name: say("saveAndGo"), act: saveAll },
                }),
            )
        );
    }

    /** Shows the page as readers will see it, after saving what is on screen. */
    async function review(): Promise<void> {
        // Saving turns the button off for a moment, which takes the focus from it.
        const opener = document.activeElement;

        await session.save();

        const { lesson, link } = session;

        if (!link || session.isDirty) {
            return;
        }

        await (lesson ? reviewDialog?.show(lesson, opener) : settingReview?.show(link, opener));
    }

    /** Lists every draft before all of them go online, after saving what is on screen. */
    async function reviewAll(): Promise<void> {
        await session.save();

        if (!session.isDirty && session.waiting.length) {
            publishAll?.show(session.waiting);
        }
    }

    function showPeople(): void {
        peopleDialog?.show();
        void session.loadPeople();
    }

    async function removePerson(person: Person): Promise<boolean> {
        const isSure = await confirmDialog?.ask({
            title: say("deletePersonTitle", { name: person.name || person.email }),
            text: say("deletePersonText"),
            yes: say("deletePerson"),
            no: say("cancel"),
        });

        return Boolean(isSure) && session.removePerson(person.email);
    }

    async function removeReport(report: Report): Promise<void> {
        const isSure = await confirmDialog?.ask({
            title: say("deleteReportTitle"),
            text: say("deleteReportText"),
            yes: say("deleteReport"),
            no: say("cancel"),
        });

        if (isSure) {
            await session.removeReport(report);
        }
    }

    async function removeTask(task: Task): Promise<void> {
        const isSure = await confirmDialog?.ask({
            title: say("deleteTaskTitle"),
            text: say("deleteTaskText"),
            yes: say("deleteReport"),
            no: say("cancel"),
        });

        if (isSure) {
            await session.removeTask(task);
        }
    }

    async function signOut(): Promise<void> {
        if ((await mayLeave()) && (await session.run(() => store.signOut())) !== undefined) {
            isLeaving = true;
            location.reload();
        }
    }

    const create = async (title: Localized<string>, parent: string): Promise<boolean> =>
        (await mayLeave()) && session.create(title, parent, follow);

    async function removeLesson(): Promise<void> {
        const isSure = await confirmDialog?.ask({
            title: say("removeTitle", { title: editor.title[i18n.locale] }),
            text: say(session.link?.published ? "confirmRemove" : "confirmRemoveDraft"),
            yes: say("removeNow"),
            no: say("cancel"),
        });

        if (isSure) {
            await session.remove(follow);
        }
    }

    $effect(() => session.awaitRelease());

    // Tells the account what was chosen here, once somebody is done choosing.
    $effect(() => {
        if (!session.me || !Object.keys(own.unsent).length) {
            return undefined;
        }

        const timer = setTimeout(() => void own.send(), 800);

        return () => clearTimeout(timer);
    });

    // Marks the blocks that others are changing on the open page.
    $effect(() => {
        const shown = presence.others.filter(
            ({ path, activity, isMe }) => path === editor.path && activity === "editing" && !isMe,
        );

        if (editor.path) {
            untrack(() => editor.run(showCompany(shown), false));
        }
    });

    // Tells the others that something is being written here.
    $effect(() => {
        const changed = form.path ? form.content : editor.doc;

        if (changed && session.isDirty) {
            untrack(() => presence.edit());
        }
    });

    // Tells the others at once which page is open now.
    $effect(() => {
        if (session.path || apart) {
            untrack(() => void presence.beat());
        }
    });

    /** Names the block at a place that somebody else is in. */
    function nameAt(place: string): string {
        const found = form.path ? undefined : blockIn(editor.state.doc, place);

        return found ? nameOfBlock(found.node).slice(0, 60) : "";
    }

    function jumpTo(place: string): void {
        const found = blockIn(editor.state.doc, place);

        if (found) {
            pane.isOpen = false;
            jump(found.pos);
        }
    }

    const addCube = (at?: number): void => editor.addCube(at);

    function choosePicture(target: Target = {}): void {
        pictureTarget = target;
        files?.click();
    }

    /** Puts the cursor in a block and brings it into view. */
    function jump(pos: number): void {
        const { view } = editor;

        if (!view) {
            return;
        }

        const { doc } = view.state;

        const place = doc.nodeAt(pos)?.isAtom
            ? NodeSelection.create(doc, pos)
            : TextSelection.near(doc.resolve(pos + 1));

        drawRest();
        view.dispatch(view.state.tr.setSelection(place));
        view.focus();
        const dom = view.nodeDOM(pos);

        if (dom instanceof HTMLElement) {
            dom.scrollIntoView({ block: "start" });
        }
    }

    // Leads to what is still empty, once saving was refused because of it.
    $effect(() => {
        if (session.alert?.failure === "unfinished") {
            untrack(() => void showUnfinished());
        }
    });

    async function showUnfinished(): Promise<void> {
        const found = firstUnfinished(editor.state.doc);

        if (!found) {
            return;
        }

        jump(found.pos);
        panel.button = found.entry;
        isPanelOpen = true;
        await tick();
        sheet?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus({ preventScroll: true });
    }

    // An address follows the saved name, and before the lessons are there nobody knows what it leads to.
    $effect.pre(() => nameAddresses(addressesOf(session.lessons)));
    $effect(keepAddress);

    // The address holds the lesson, so the back button and a page reload work as elsewhere.
    $effect(() => {
        const { pages, lessons, isBusy } = session;

        if (ownPageAt(route.path)) {
            return;
        }

        const asked = [...pages, ...lessons].find((each) => each.path === target);
        // A page that others deleted stays on screen, for what was written in it to be copied.
        const isLost = !asked && target !== "" && target === session.path;
        const known = isLost ? undefined : (asked ?? (target ? undefined : lessons[0]));

        if (isBusy || !known || known.path === requested) {
            return;
        }

        untrack(() => {
            // The page on screen, which the address returns to when another one does not open.
            if (known.path === session.path) {
                return void (requested = known.path);
            }

            if (!session.isDirty) {
                return void open(known.path);
            }

            // The address stays with the page on screen while the question is open.
            navigate(addressOf(requested));

            void mayLeave().then((isSure) => {
                if (isSure) {
                    requested = known.path;
                    navigate(addressOf(known.path));
                    void open(known.path);
                }
            });
        });
    });

    // A page of Studio opens from the list, which then makes room for it.
    $effect(() => {
        if (isAside) {
            pane.isOpen = isPanelOpen = false;
        }

        // The lesson behind it is still open, so nothing else brings its place back.
        untrack(() => {
            if (isAside || target === session.path) {
                showPlace();
            }
        });
    });

    // Saves a while after the last change, for those who want that.
    $effect(() => {
        const changed = form.path ? form.content : editor.doc;

        if (!changed || !own.all.autosaves || !session.isDirty) {
            return undefined;
        }

        const timer = setTimeout(() => void session.autosave(), AUTOSAVE_MS);

        return () => clearTimeout(timer);
    });

    $effect(() => {
        const { locale } = i18n;

        document.documentElement.lang = locale;
        untrack(() => editor.switchTo(locale));
    });

    $effect(() => {
        const title = apart
            ? say(apart)
            : isMissing
              ? t("notFoundTitle")
              : form.path
                ? say(`page-${form.path}`)
                : editor.title[i18n.locale] || editor.title.vi;

        document.title = title ? `${title} · ${STUDIO_NAME}` : STUDIO_NAME;
    });

    /** Where a cube or picture stands that was chosen to be changed, and nothing while the cursor is in text. */
    const atom = $derived(
        editor.current?.node.type.isAtom && !isDropped(editor.state) ? editor.current.pos : undefined,
    );

    // A cube or a picture is changed in the panel, which a small screen keeps closed.
    $effect(() => {
        if (atom !== undefined) {
            isPanelOpen = true;
        }
    });

    /** Fields whose text is not part of the lesson yet, so the browser undoes the typing in them. */
    const LOOSE = 'dialog, [popover], .panel [aria-invalid="true"]';

    /** Undoes the last change of the page wherever the cursor is, such as in the cube panel. */
    async function travel(event: KeyboardEvent, isForward: boolean): Promise<void> {
        const hasEditor = !isAside || apart === "guide";

        if (!hasEditor || (event.target instanceof Element && event.target.closest(LOOSE))) {
            return;
        }

        event.preventDefault();

        if (!apart && form.path) {
            return form.step(isForward);
        }

        inSight?.run(isForward ? stepForward : stepBack, false);

        // Undoing a new cube takes its panel away, and typing has to go on somewhere.
        await tick();

        if (document.activeElement === document.body) {
            inSight?.view?.focus();
        }
    }

    /** Lets Tab pass the cards by, whose buttons would keep it from the panel in a long lesson. */
    function skipCards(): void {
        const cards = [...(page?.querySelectorAll<HTMLElement>(".cell > .card") ?? [])].filter(
            (card) => !card.contains(document.activeElement),
        );

        cards.forEach((card) => (card.inert = true));
        // The focus moves right after this event.
        setTimeout(() => cards.forEach((card) => (card.inert = false)));
    }

    function closePanel(): void {
        // The text keeps the focus it has, while focusing it anew would bring up a keyboard.
        const hadFocus = sheet?.contains(document.activeElement);

        isPanelOpen = false;

        if (hadFocus) {
            details?.focus();
        }
    }

    /** Closes what lies on top, unless that is a menu or a dialog, which closes by itself. */
    function closeTop(): void {
        if (document.querySelector("dialog[open], .menu:popover-open")) {
            return;
        }

        if (session.alert) {
            session.alert = undefined;
        } else if (pane.isOpen) {
            pane.close();
        } else if (isPanelOpen && grip?.offsetParent) {
            closePanel();
        } else if (stop) {
            closeIntro();
        }
    }

    function onKeydown(event: KeyboardEvent): void {
        if (event.key === "Tab" && !event.defaultPrevented) {
            return skipCards();
        }

        if (event.key === "Escape") {
            return closeTop();
        }

        const { key, shiftKey } = event;
        // The combination that some know from other programs, beside the one that can be changed.
        const isOtherRedo = (event.ctrlKey || event.metaKey) && !event.altKey && shiftKey && key.toLowerCase() === "z";
        const action = isOtherRedo ? "redo" : actionOf(event);

        // The text itself has already answered the ones it handles.
        if (event.defaultPrevented) {
            return;
        }

        if (action === "undo" || action === "redo") {
            void travel(event, action === "redo");
        } else if (action === "save" || action === "cube") {
            event.preventDefault();
            answer(action);
        } else {
            leadBack(event);
        }
    }

    /** Gives keys back to the chosen cube after a press beside it, or a space among its moves would scroll the page. */
    function leadBack(event: KeyboardEvent): void {
        const { activeElement } = document;
        const isTyped = event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
        const isNowhere = activeElement === document.body || activeElement === main;

        if (!isTyped || !isNowhere || !inSight?.isBlockSelected || document.querySelector("dialog[open]")) {
            return;
        }

        inSight.view?.focus();
        inSight.typeMoves(event);

        if (event.key === " ") {
            event.preventDefault();
        }
    }

    function answer(action: "save" | "cube"): void {
        if (action === "cube") {
            // A window over the page would hide where the cube goes.
            if (!document.querySelector("dialog[open]")) {
                inSight?.addCube();
            }
        } else if (!isAside) {
            void session.save();
        }
    }

    /** Shows the main places once more, beside the lesson that is open. */
    function introduce(): void {
        // The introduction points at the list first.
        pane.putAway(false);
        startIntro();
        navigate(addressOf(session.path));
    }

    async function restore(): Promise<void> {
        const isSure = await confirmDialog?.ask({
            title: say("restoreAll"),
            text: say("restoreText"),
            yes: say("restoreNow"),
            no: say("cancel"),
        });

        if (isSure) {
            own.resetAll();
        }
    }

    function onLeave(event: BeforeUnloadEvent): void {
        if (session.isDirty && !isLeaving) {
            event.preventDefault();
        }
    }

    onMount(() => {
        let stopPresence: (() => void) | undefined;

        // The first beat ends being new here, so the account has to be read before it.
        void session.start().finally(() => (stopPresence = presence.start()));

        const stopRouter = startRouter();

        addEventListener("keydown", onKeydown);
        addEventListener("beforeunload", onLeave);

        return () => {
            stopRouter();
            stopPresence?.();
            removeEventListener("keydown", onKeydown);
            removeEventListener("beforeunload", onLeave);
        };
    });
</script>

{#snippet crowd()}
    {#if session.me}
        <Crowd
            me={session.me}
            others={presence.others}
            path={session.path}
            titleOf={session.titleOf}
            placeOf={nameAt}
            onjump={jumpTo}
            onaccount={() => settingsWindow?.show("account")}
            onpeople={session.isPublisher ? showPeople : undefined}
            onsignout={signOut}
        />
    {/if}
{/snippet}

{#snippet embedMenu(close: () => void, at?: number)}
    <EmbedMenu {close} onadd={(address) => addEmbed(editor, address, { at })} />
{/snippet}

<a
    class="skip"
    href="#main"
    onclick={(event) => {
        event.preventDefault();
        main?.focus();
    }}
>
    {t("skipToContent")}
</a>
<Header
    {pane}
    isPlain={isAside}
    {stop}
    site={session.site}
    link={session.link}
    address={session.onSite(form.path ? HOME : session.path)}
    status={session.status}
    isPublisher={session.isPublisher}
    isLocked={session.isStale || session.isBusy}
    isDirty={session.isDirty || session.isSaving}
    canPublish={session.isDirty || session.isDraft || session.canRetry}
    onsave={() => session.save()}
    onreview={review}
    {crowd}
/>

<div class={["shell", { plain: form.path || isAside }]} style:--accent={accent}>
    <Pane {pane} class={stop === "list" ? "shown" : undefined}>
        <LessonTree
            bind:this={tree}
            settings={session.pages}
            lessons={session.menu}
            accentOf={session.accentOf}
            problem={session.alertText}
            onask={() => (session.alert = undefined)}
            path={isAside ? "" : session.path}
            ownPage={apart}
            opening={session.isBusy && requested !== session.path ? requested : ""}
            others={presence.others}
            {crowd}
            canReorder={session.isPublisher}
            onreorder={(paths) => session.reorder(paths)}
            oncreate={create}
            reports={presence.reports}
            tasks={presence.tasks}
            onsettings={() => settingsWindow?.show()}
            onpublishall={session.isPublisher ? reviewAll : undefined}
        />
    </Pane>

    <main id="main" tabindex="-1" bind:this={main}>
        {#if apart === "guide"}
            <!-- Mostly text that few open each day, so it loads apart from the editor. -->
            {#await import("./Guide.svelte")}
                <Skeleton kind="page" label={say("guide")} />
            {:then { default: Guide }}
                <Guide
                    editor={bench}
                    {trial}
                    id={topic}
                    lessons={session.menu}
                    {site}
                    isPublisher={session.isPublisher}
                    onreal={() => tree?.ask()}
                    onintro={introduce}
                />
            {:catch}
                <LoadFailed />
            {/await}
        {:else if isMissing}
            <StudioPage title={t("notFoundTitle")} note={t("notFoundText")} isOpen>
                <a class="chip home" href={href("")}>{t("notFoundHome")}</a>
            </StudioPage>
        {:else if !apart}
            <SettingForm editor={form} lessons={session.menu} />
        {/if}
        <TasksPage
            isOpen={isShown("tasks")}
            tasks={session.tasks}
            waiting={presence.tasks}
            lessons={session.menu}
            canRemoveAny={session.isPublisher}
            path={session.path}
            title={session.titleOf(session.path) ?? ""}
            onadd={session.addTask}
            onload={() => session.loadTasks()}
            onsettle={session.settleTask}
            onremove={removeTask}
        />
        <ReportsPage
            isOpen={isShown("reports")}
            reports={session.reports}
            waiting={presence.reports}
            lessons={session.menu}
            onSite={session.onSite}
            canRemove={session.isPublisher}
            onload={() => session.loadReports()}
            onsettle={session.settleReport}
            onremove={removeReport}
        />
        {#if hasStats}
            {#await import("./StatsPage.svelte")}
                {#if isShown("stats")}<Skeleton kind="page" label={say("stats")} />{/if}
            {:then { default: StatsPage }}
                <StatsPage
                    isOpen={isShown("stats")}
                    lessons={session.menu}
                    stats={session.stats}
                    readers={session.readers}
                    onlessons={() => session.loadStats()}
                    onreaders={(span) => session.loadReaders(span)}
                />
            {:catch}
                {#if isShown("stats")}<LoadFailed />{/if}
            {/await}
        {/if}
        <!-- The lesson stays behind a form, because its editor needs its place. -->
        <div class={["tools", { scrolled: isScrolled }]}>
            <Toolbar
                {editor}
                lessons={session.menu}
                oncube={() => addCube()}
                onpicture={() => choosePicture()}
                {embedMenu}
            />
        </div>

        <!-- Hidden and not left out before the first lesson, because the text editor needs its place. -->
        <div
            class={[
                "page",
                {
                    waiting: !editor.path,
                    unruled: editor.layout?.hides?.includes("rules"),
                    shown: stop === "page",
                },
            ]}
            bind:this={page}
        >
            {#if !editor.layout?.hides?.includes("title")}
                <textarea
                    class="title"
                    rows="1"
                    aria-label={say("heading")}
                    placeholder={say("heading")}
                    bind:value={
                        () => editor.banner[i18n.locale],
                        (text) => editor.setName("banner", i18n.locale, text.replace(/\s*\n\s*/g, " "))
                    }></textarea>
                {#if credits}<Credits {...credits} />{/if}
            {/if}
            <div
                class={["document", { empty: editor.isEmpty }]}
                role="none"
                {@attach (target) =>
                    untrack(() =>
                        editor.mount(target, { site, onfiles: (all, at) => addPictures(session, all, { at }) }),
                    )}
            ></div>
            {#if editor.isEmpty}
                <div class="begin">
                    <p class="note">{say(hasLessonsInside ? "emptyGroup" : "emptyPage")}</p>
                    <button type="button" class="chip" onclick={() => addCube()}>{say("addCube")}</button>
                    <a class="chip" href={href(guideAt())}>{say("seeSteps")}</a>
                </div>
            {/if}
            {#if credits && editor.layout?.hides?.includes("title")}<Credits {...credits} isLast />{/if}
            {#if page && editor.path}
                <BlockHandle {editor} {page} oncube={addCube} onpicture={(at) => choosePicture({ at })} {embedMenu} />
            {/if}
        </div>
        {#if !session.path && !isAside}
            <div class="first">
                {#if session.alert && !session.isBusy}
                    <p class="note bad">{session.alertText}</p>
                    <button type="button" class="button" onclick={retry}>{say("tryAgain")}</button>
                {:else if session.me && !session.isBusy && !session.lessons.length}
                    <p class="note">{say("noLessons")}</p>
                {:else}
                    <Skeleton kind="page" label={say("loading")} />
                {/if}
            </div>
        {/if}
    </main>

    <aside
        bind:this={sheet}
        class={["panel", { open: isPanelOpen, dragging: panelSwipe.isDragging, shown: stop === "details" }]}
        style:transform={panelSwipe.transform}
        onpointerdown={catchPanel}
        onpointermove={(event) => panelSwipe.move(event)}
        onpointerup={(event) => panelSwipe.end(event)}
        onpointercancel={(event) => panelSwipe.end(event)}
    >
        <div class="grip" bind:this={grip}>
            <CloseButton onclick={closePanel} />
        </div>
        {#if editor.path && !isAside}
            <Panel
                {editor}
                lessons={session.menu}
                address={session.addresses[i18n.locale][editor.path === HOME ? "" : editor.path]}
                isFixed={session.lesson?.isFixed ?? true}
                canRemove={session.canRemove}
                onreplace={(at) => choosePicture({ at, isReplacing: true })}
                onremove={removeLesson}
                onembed={(address, at) => addEmbed(editor, address, { at, isReplacing: true })}
            />
        {/if}
    </aside>
</div>

<button
    type="button"
    class={["chip details", { spare: form.path || isAside, shown: stop === "details" }]}
    bind:this={details}
    onclick={() => (isPanelOpen = true)}
>
    {say("details")}
</button>

<input
    type="file"
    accept="image/png,image/jpeg,image/gif,image/webp"
    hidden
    bind:this={files}
    onchange={(event) => {
        const { currentTarget: input } = event;

        addPictures(session, [...(input.files ?? [])], pictureTarget);
        input.value = "";
    }}
/>

<ReviewDialog
    bind:this={reviewDialog}
    canPublish={session.isPublisher}
    {accent}
    onopen={(path, version) => session.run(() => store.open(path, version))}
    onpublish={(path, version) => session.publish(path, version)}
/>
<SettingReview
    bind:this={settingReview}
    canPublish={session.isPublisher}
    onopen={(path, version) => session.run(() => store.openSetting(path, version))}
    onpublish={(path, version) => session.publish(path, version)}
/>
<PublishAll bind:this={publishAll} onpublish={(lessons) => session.publishAll(lessons)} />
<PeopleDialog
    bind:this={peopleDialog}
    people={session.people}
    own={session.me?.email ?? ""}
    studio={session.me?.studio ?? ""}
    isLocal={!session.me?.canSignOut}
    problem={session.alertText}
    onclear={() => (session.alert = undefined)}
    onretry={() => session.loadPeople()}
    onadd={session.addPerson}
    onchange={session.changePerson}
    onremove={removePerson}
/>
<SettingsWindow
    bind:this={settingsWindow}
    me={session.me}
    onname={session.setName}
    onpassword={session.setPassword}
    onsignout={signOut}
    onrestore={restore}
/>
<ConfirmDialog bind:this={confirmDialog} />
<SignIn
    bind:this={signIn}
    {isGate}
    email={session.me?.email ?? ""}
    onsignin={session.signIn}
    ondone={() => inSight?.hasCursor && inSight.view?.focus()}
/>

{#if isUnknown}<div class="cover"></div>{/if}
{#if stop}<Intro canPublish={session.isPublisher} />{/if}

<Tooltip />
<SpotCube />
<Notice
    alert={isGate ? undefined : session.alert}
    isStale={session.isStale}
    ondismiss={() => (session.alert = undefined)}
    onoverwrite={() => session.save(true)}
    onreload={() => session.run(() => load(session.path))}
    onsignin={() => signIn?.ask()}
    onbuild={() => session.build()}
/>

<style lang="scss">
    @use "mixins" as *;
    @use "studio" as *;

    .grip,
    .chip.details {
        display: none;
    }

    .cover {
        position: fixed;
        inset: 0;
        z-index: 100;
        background: var(--bg);
    }

    .shell {
        display: grid;

        // The panel only widens with room to spare, so the toolbar keeps its one row.
        --side: clamp(350px, 100vw - 1114px, 400px);
        --list: #{$list};
        grid-template-columns: var(--list) minmax(0, 1fr) var(--side);
        transition: grid-template-columns var(--slow) var(--ease);

        @include below(1365px) {
            --side: 316px;
        }
    }

    :global([data-list="away"]) .shell {
        --list: 0px;
    }

    // A form needs neither the tools for text nor the panel, and gets their room.
    .plain {
        grid-template-columns: var(--list) minmax(0, 1fr);

        .tools,
        .page,
        .panel {
            display: none;
        }

        main {
            padding-bottom: 0;
        }
    }

    .panel {
        position: sticky;
        top: var(--topbar);
        height: calc(100dvh - var(--topbar));
        padding: 16px 20px 24px;
        overflow: auto;
        overscroll-behavior: contain;
        border-left: 1px solid var(--line);
    }

    .skip {
        @include skip-link;
    }

    main {
        min-width: 0;
        outline: none;
        padding-bottom: 40vh;

        // The space below the text belongs to the text there, so that a press in it goes on writing.
        &:has(.document:not(.empty)) {
            padding-bottom: 0;
        }
    }

    .document:not(.empty) {
        --below: 40vh;
    }

    .tools {
        position: sticky;
        top: var(--topbar);
        z-index: 20;
        padding: 8px 16px;

        // Frosted more than on the site, or a cube behind it looks like a button that is chosen.
        @include glass-bar(88%);
    }

    .page {
        position: relative;
        max-width: 900px;
        margin: 0 auto;

        @include lesson-room;

        &.waiting {
            visibility: hidden;
            height: 0;
        }
    }

    // The large heading of the reading page, as a field.
    .title {
        @include page-title;

        display: block;
        width: 100%;

        // Room for the tails and the stacked accents that the tight lines would cut off.
        margin: -0.15em 0 calc(40px - 0.15em);
        padding: 0.15em 0;
        border: 0;
        background: none;
        color: var(--ink);
        max-width: 48rem;
        text-wrap: balance;
        field-sizing: content;
        overflow: hidden;
        resize: none;

        &::placeholder {
            color: var(--ink);
            opacity: 0.45;
        }
    }

    // The names stand as close to the title as on the site.
    .title + :global(dl) {
        margin-top: -24px;
    }

    // Stands where the lesson will be.
    .first {
        max-width: 900px;
        margin: 0 auto;

        @include lesson-room;

        .bad {
            color: var(--bad);
        }

        .button {
            margin-top: 12px;
        }
    }

    .chip {
        @include chip;
    }

    .home {
        text-decoration: none;
    }

    // What to do first, where the text will be.
    .begin {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 8px;

        p {
            width: 100%;
            margin: 0 0 4px;
            color: var(--muted);
            font-size: var(--size-control);
        }

        .chip {
            text-decoration: none;
        }
    }

    .shown,
    .shell > :global(.tree.shown) {
        @include shown;
    }

    // A frame of its own, or the cube that stays in sight there would cover it.
    .panel.shown {
        outline: 0;

        &::after {
            content: "";
            position: fixed;
            inset: calc(var(--topbar) + 1px) 1px 1px auto;
            z-index: 3;
            box-sizing: border-box;
            width: calc(var(--side) - 2px);
            border: 2px solid var(--ink);
            border-radius: var(--radius-small);
            pointer-events: none;

            @include below($panel) {
                content: none;
            }
        }
    }

    @include below($tree) {
        .shell {
            grid-template-columns: minmax(0, 1fr) 350px;
        }

        .plain {
            grid-template-columns: minmax(0, 1fr);
        }
    }

    // The panel rises from the bottom here, so the text keeps the whole width.
    @include below($panel) {
        .shell {
            grid-template-columns: minmax(0, 1fr);
        }

        // Holds the sheet, with a bar in the middle that tells it can be pulled down.
        .grip {
            position: sticky;
            top: 0;
            z-index: 3;
            display: block;

            // The button lies on the row of the title below, which ends before it.
            height: 24px;
            margin: 0 -20px;
            background: var(--surface);
            touch-action: none;
            user-select: none;

            &::before {
                content: "";
                position: absolute;
                top: 8px;
                left: calc(50% - 18px);
                width: 36px;
                height: 5px;
                border-radius: 3px;
                background: var(--line-strong);
            }
        }

        .panel {
            position: fixed;
            inset: auto 0 0;
            z-index: 40;
            height: auto;
            max-height: 80dvh;
            padding-top: 0;
            border: 0;
            border-radius: var(--radius-lg) var(--radius-lg) 0 0;
            background: var(--surface);
            box-shadow: 0 -8px 40px #{"rgb(0 0 0 / 0.2)"};
            transform: translateY(100%);

            // The button that closes the sheet stands in the row of its title.
            --corner: 44px;
            @include sliding;
        }

        .chip.details {
            position: fixed;
            right: 16px;
            bottom: 16px;
            z-index: 15;
            display: inline-flex;
            padding-inline: 18px;
            border-radius: var(--radius-full);

            @include glass(var(--surface), 80%);
            @include lifted(0 4px 16px #{"rgb(0 0 0 / 0.14)"});

            &.spare {
                display: none;
            }
        }
    }

    @include narrow {
        .tools {
            padding: 6px 10px;
        }
    }
</style>
