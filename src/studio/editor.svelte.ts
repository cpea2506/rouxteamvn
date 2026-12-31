import { closeHistory, undoDepth } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import { AllSelection, EditorState, NodeSelection, TextSelection, type Command } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { isCalm } from "../lib/calm.ts";
import { i18n, setLocale } from "../lib/i18n.svelte.ts";
import { keepInPlace } from "../lib/scroll.ts";
import type { Credits, CreditsChoice, PageLayout } from "../lib/content/types.ts";
import { LOCALES, SOURCE, localized, type Locale, type Localized } from "../lib/types.ts";
import type { WidgetSite } from "../lib/widgets/site.ts";
import { blockAt, findCube, insertAfter, isInStep, withoutLastLine } from "./blocks.ts";
import { insertButton, removeButton, rowOf } from "./buttons.ts";
import { TRANSLATED } from "./commands.ts";
import { blocksOf, cubeOf, documentOf } from "./document.ts";
import { draftOf, newCube, type CubeDraft } from "./draft.ts";
import { drawRest, fill } from "./filling.ts";
import { hints } from "./hints.ts";
import { keepOriginals, nameHeadings, showBlocks, writtenIn } from "./incoming.ts";
import { extrasOf, type Lesson, type SaveResult } from "./lessons.ts";
import { say } from "./messages.ts";
import { chosenOf, focusAlg, focusButton, panel } from "./panel.svelte.ts";
import { cubeIds, cubePrefixOf, nextId, pluginsOf, writeBelow } from "./plugins.ts";
import { nodes, schema } from "./schema.ts";
import { mergedLesson, stable } from "./shared/merge.ts";
import { headingOf, type Stored } from "./shared/pages.ts";
import { nodeViewsOf } from "./views.svelte.ts";

/** Longest pause within one step of undo, the same as for text. */
const PAUSE = 500;

type Name = "title" | "banner";

/**
 * Tells the view what the lesson is called now. It draws a document with other attributes from scratch, which
 * makes every cube flicker at every letter of a name, and it has no public way around that.
 */
function renamed(view: EditorView, { attrs }: Node): void {
    const { docView } = view as unknown as { docView: { node: Node } };
    const { type, content, marks } = docView.node;

    docView.node = type.create(attrs, content, marks);
}

/** The lesson being edited, whose text shows in one language at a time. */
export class LessonEditor {
    path = $state("");
    state = $state.raw<EditorState>(EditorState.create({ schema }));
    view: EditorView | undefined;
    /** Whether the writer has been in the text, since a lesson opens with a cursor nobody sees. */
    hasCursor = $state(false);

    /** Counts what the writer does in the text, for whatever follows where they are. */
    visits = $state(0);

    version = "";
    /** Who wrote the saved copy, which a page shows unless it has names of its own. */
    history = $state.raw<Credits>();
    /** What was last saved, by anybody. */
    private base: Stored | undefined;
    /** The document as it was last saved, in each language it can show. */
    private saved = $state.raw<Node[]>([]);
    private rename = { name: "", at: 0, burst: -1 };

    readonly title = $derived(this.state.doc.attrs.title as Localized<string>);
    readonly banner = $derived(this.state.doc.attrs.banner as Localized<string>);

    readonly description = $derived(this.state.doc.attrs.description as string);

    readonly color = $derived((this.state.doc.attrs.color as string) || undefined);

    readonly layout = $derived((this.state.doc.attrs.layout as PageLayout | null) ?? undefined);

    readonly credits = $derived((this.state.doc.attrs.credits as CreditsChoice | null) ?? undefined);

    /** Whether nothing was written yet. */
    readonly isEmpty = $derived(
        Boolean(this.path) && this.state.doc.childCount === 1 && this.state.doc.firstChild?.content.size === 0
            ? this.state.doc.firstChild.isTextblock
            : false,
    );

    readonly isDirty = $derived.by(() => {
        const now = withoutLastLine(this.state.doc);

        return Boolean(this.path) && !this.saved.some((doc) => withoutLastLine(doc).eq(now));
    });

    mount(target: HTMLElement, props: { site: WidgetSite; onfiles: (files: File[], at?: number) => boolean }) {
        const view: EditorView = new EditorView(target, {
            state: this.state,
            nodeViews: nodeViewsOf(props.site),
            attributes: () => ({
                role: "textbox",
                "aria-multiline": "true",
                "aria-label": say("lessonText"),
            }),
            handleDOMEvents: {
                focus: () => {
                    this.hasCursor = true;
                },
                // The router would follow a link in the text, where a press only places the cursor.
                click: (_view, event) => {
                    if (event.target instanceof Element && event.target.closest("a")) {
                        event.preventDefault();
                    }
                },
            },
            handleKeyDown: (_view, event) => this.typeMoves(event) || this.dropButton(event),
            // Typing over a selected block would replace it, which is never what a letter means.
            handleTextInput: () => this.isBlockSelected,
            dispatchTransaction: (tr) => {
                const old = view.state.doc;

                this.state = view.state.apply(tr);
                // Undo can lead back to the other language, which the rest of the page then follows.
                const { locale } = this.state.doc.attrs;

                if (this.path && locale !== i18n.locale) {
                    setLocale(locale);
                }

                if (locale === old.attrs.locale) {
                    renamed(view, this.state.doc);
                }

                view.updateState(this.state);
            },
            handlePaste: (_view, { clipboardData }) => {
                // Word copies text together with a picture of it, and the text is what is meant.
                const hasText = Boolean(clipboardData?.getData("text/plain"));

                if (!hasText && props.onfiles([...(clipboardData?.files ?? [])])) {
                    return true;
                }

                // Pasting goes on in the new line, and not over the selected block.
                if (this.isBlockSelected) {
                    writeBelow(view.state, view.dispatch);
                }

                return false;
            },
            handleDrop: (_view, event, _slice, isMoved): boolean =>
                !isMoved &&
                props.onfiles(
                    [...(event.dataTransfer?.files ?? [])],
                    view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos,
                ),
        });

        this.view = view;

        const visit = () => (this.visits += 1);

        const fill = ({ target: pressed }: Event) => {
            const step = pressed instanceof Element && pressed.closest(".room button") && pressed.closest(".column");

            if (step) {
                this.addCube(view.posAtDOM(step, 0));
            }
        };

        target.addEventListener("click", fill);

        // Heard before the cube or the text, which keep some presses and keys to themselves.
        target.addEventListener("pointerdown", visit, true);
        target.addEventListener("keydown", visit, true);

        return () => {
            target.removeEventListener("click", fill);
            target.removeEventListener("pointerdown", visit, true);
            target.removeEventListener("keydown", visit, true);
            view.destroy();
            this.view = undefined;
        };
    }

    get isBlockSelected(): boolean {
        return this.state.selection instanceof NodeSelection;
    }

    /** Sends letters typed on a selected cube to its algorithm. */
    typeMoves({ key, ctrlKey, metaKey, altKey }: KeyboardEvent): boolean {
        const isLetter = /^[a-z']$/i.test(key) && !ctrlKey && !metaKey && !altKey;

        if (!isLetter || this.current?.node.type !== nodes.cube || !this.isBlockSelected) {
            return false;
        }

        const field = focusAlg();

        field?.setSelectionRange(field.value.length, field.value.length);

        return false;
    }

    open(lesson: Lesson, locale: Locale): void {
        const { path, version, title, description, color, layout, credits, blocks } = lesson;
        const banner = headingOf(lesson);
        const doc = documentOf(locale, blocks, { title, banner, description, color, layout, credits });

        this.path = path;
        this.version = version;
        this.history = lesson.history;
        this.leaveText();
        this.state = EditorState.create({ doc, plugins: [...pluginsOf(cubePrefixOf(path), doc), hints] });
        fill(() => this.view?.updateState(this.state));
        this.remember(doc);
    }

    /** Takes the cursor out of the text, or the browser would leave it somewhere in the next lesson. */
    private leaveText(): void {
        const dom = this.view?.dom;
        const selection = getSelection();

        this.hasCursor = false;

        if (dom?.contains(selection?.anchorNode ?? null)) {
            selection?.removeAllRanges();
        }

        dom?.blur();
    }

    private remember(doc: Node): void {
        const { locale, title, banner, description, color, layout, credits } = doc.attrs;
        const blocks = blocksOf(locale, doc);

        this.base = {
            title,
            banner,
            ...extrasOf(doc.attrs),
            blocks,
        };
        // Reading a document drops its empty lines, so the one that was saved is kept as well.
        this.saved = [
            doc,
            ...LOCALES.map((each) => documentOf(each, blocks, { title, banner, description, color, layout, credits })),
        ];
    }

    /** Shows the other language as one more step of the history, so undo reaches past it. */
    switchTo(locale: Locale): void {
        const { state, view } = this;
        const { attrs } = state.doc;

        if (!view || !this.path || locale === attrs.locale) {
            return;
        }

        const { doc } = state;
        const next = documentOf(locale, blocksOf(attrs.locale, doc));

        const tr = closeHistory(state.tr)
            .replaceWith(0, doc.content.size, next.content)
            .setDocAttribute("locale", locale)
            .setMeta(TRANSLATED, true)
            // With nothing to go back to, undo would only change the language.
            .setMeta("addToHistory", undoDepth(state) > 0);

        const cube = state.selection instanceof NodeSelection && state.selection.node.attrs.id;
        const found = cube && findCube(tr.doc, cube);
        const block = Math.min(state.selection.$from.index(0), tr.doc.childCount - 1);
        const at = tr.doc.content.content.slice(0, block).reduce((sum, node) => sum + node.nodeSize, 0);

        tr.setSelection(
            found
                ? NodeSelection.create(tr.doc, found.pos)
                : TextSelection.near(tr.doc.resolve(Math.min(at + 1, tr.doc.content.size))),
        );

        void keepInPlace(view.dom, () => view.dispatch(tr));
        view.dispatch(closeHistory(view.state.tr));
    }

    setName(name: Name, locale: Locale, text: string): void {
        const old = this.state.doc.attrs[name] as Localized<string>;
        // A name nobody has translated is the same in every language, and has to stay so.
        const isShared = (each: Locale) => locale === SOURCE && old[each] === old[SOURCE];

        this.type(
            name,
            localized((each) => (each === locale || isShared(each) ? text : old[each])),
        );
    }

    setDescription(text: string): void {
        this.type("description", text);
    }

    /** Keeps what is typed into a field beside the text, where one word is one step of the history. */
    private type(field: string, value: unknown): void {
        const { view, rename } = this;

        if (!view) {
            return;
        }

        const now = Date.now();
        const isSameBurst = rename.name === field && now - rename.at < PAUSE;

        this.rename = { name: field, at: now, burst: isSameBurst ? rename.burst : rename.burst - 1 };

        view.dispatch(
            view.state.tr
                .setDocAttribute(field, value)
                // The history joins changes of one composition, which a name typed letter by letter is.
                .setMeta("composition", this.rename.burst),
        );
    }

    /** Gives the section a colour of its own, or the usual one back. */
    setColor(color = ""): void {
        const { view } = this;

        view?.dispatch(view.state.tr.setDocAttribute("color", color));
    }

    /** Chooses what stands around the text, where nothing special is kept as nothing. */
    setLayout({ width, hides = [] }: PageLayout): void {
        const { view } = this;
        const layout = { ...(width ? { width } : {}), ...(hides.length ? { hides } : {}) };

        view?.dispatch(view.state.tr.setDocAttribute("layout", Object.keys(layout).length ? layout : null));
    }

    setCredits(credits: Record<string, unknown>): void {
        const { view } = this;

        view?.dispatch(view.state.tr.setDocAttribute("credits", credits));
    }

    lesson(): Lesson {
        const { doc } = this.state;
        const { locale, title, banner } = doc.attrs;
        const { path, version } = this;

        return {
            path,
            version,
            title,
            banner,
            ...extrasOf(this),
            blocks: blocksOf(locale, doc),
        };
    }

    /** Adds a cube after a place, or after what is selected, and opens it for typing. */
    addCube(at = this.placeForNew): void {
        const { doc, selection } = this.state;
        // A card would stand taller than a short list of steps.
        const frame = isInStep(doc.resolve(at ?? selection.from)) ? "none" : null;
        const cube = nodes.cube.create(newCube(this.newCubeId(), this.cubeBefore(at), frame));

        this.run(insertAfter(cube, at), false);
        requestAnimationFrame(() => {
            this.reveal();
            focusAlg();
        });
    }

    /** Adds what a command makes at a place, or below the cursor, and brings it into sight. */
    insert(make: (at?: number) => Command, at = this.placeForNew): void {
        this.run(make(at));
        requestAnimationFrame(() => this.reveal());
    }

    /** The end of the lesson while nobody has put the cursor anywhere, which alone tells where to go on. */
    private get placeForNew(): number | undefined {
        return this.hasCursor ? undefined : this.state.doc.content.size;
    }

    /** Scrolls to what is selected where it is out of sight, since the editor only follows its own cursor. */
    private reveal(): void {
        const { view } = this;

        if (!view) {
            return;
        }

        drawRest();

        const { selection } = view.state;

        const found =
            selection instanceof NodeSelection ? view.nodeDOM(selection.from) : view.domAtPos(selection.from).node;

        const block = found instanceof Element ? found : found?.parentElement;
        const { top, bottom } = block?.getBoundingClientRect() ?? { top: 0, bottom: 0 };

        if (top < 0 || bottom > innerHeight) {
            // A long lesson would take seconds to rush past.
            const isFar = Math.abs(top) > 3 * innerHeight;

            block?.scrollIntoView({ block: "center", behavior: isFar || isCalm() ? "auto" : "smooth" });
        }
    }

    /** Adds a button to the row at a place or a row of its own, and leads to its text. */
    addButton(at = this.placeForNew): void {
        this.run(insertButton(at), false);
        // The new one is the last of its row.
        panel.button = Infinity;
        requestAnimationFrame(() => {
            this.reveal();
            focusButton();
        });
    }

    /** Deletes only the chosen button of a row, where the key would take the whole row with it. */
    private dropButton({ key }: KeyboardEvent): boolean {
        const row = this.isBlockSelected ? rowOf(this.current?.node) : undefined;

        if (!row || row.items.length < 2 || (key !== "Delete" && key !== "Backspace")) {
            return false;
        }

        this.run(removeButton(chosenOf(row)), false);

        return true;
    }

    /** Leaves no lesson open, as before the first one. */
    close(): void {
        this.path = "";
        this.leaveText();
        this.state = EditorState.create({ schema });
        this.view?.updateState(this.state);
    }

    /** Remembers what was sent as saved, since typing can go on while the server writes it. */
    sending(): (result: SaveResult) => void {
        const { doc } = this.state;
        const sent = this.lesson();

        return ({ version, content }) => {
            // Typing went on where somebody else changed the text, which the next beat or save tells.
            if (content && mergedLesson(sent, this.lesson(), content).clashes) {
                return;
            }

            const kept = this.settle(doc);

            if (content) {
                this.takeIn(kept, sent, content);
            } else {
                this.remember(kept);
            }

            // Comes last, since the next save would undo the changes of others that are not shown here.
            this.version = version;
        };
    }

    /** Notes which English text both languages have by now, and returns the saved document with the same notes. */
    private settle(sent: Node): Node {
        const { view } = this;
        const { tr } = EditorState.create({ doc: sent });

        keepOriginals(tr, sent);

        if (view && tr.docChanged) {
            const now = view.state.tr.setMeta("addToHistory", false).setMeta(TRANSLATED, true);

            keepOriginals(now, sent);
            view.dispatch(now);
        }

        return tr.doc;
    }

    /** Takes in what somebody else saved, unless it changes a place that was also changed here. */
    receive(lesson: Lesson): boolean {
        const { base } = this;

        if (!base || mergedLesson(base, this.lesson(), lesson).clashes) {
            return false;
        }

        this.takeIn(this.isDirty ? undefined : this.state.doc, base, lesson);
        this.version = lesson.version;
        this.history = lesson.history;

        return true;
    }

    /** Shows what was kept, which holds the changes of others, beside what was typed since. */
    private takeIn(sentDoc: Node | undefined, sent: Stored, kept: Stored): void {
        const { view } = this;

        if (!view) {
            return;
        }

        const { doc } = this.state;
        const mine = this.lesson();
        const now = mergedLesson(sent, mine, kept).value;
        const tr = view.state.tr.setMeta("addToHistory", false).setMeta(TRANSLATED, true);

        // Most saves only bring the ids of new headings, which leave the text and the cursor alone.
        if (writtenIn(now) === writtenIn(mine)) {
            nameHeadings(tr, now.blocks);
        } else {
            showBlocks(tr, mine.blocks, now.blocks);
        }

        for (const name of ["title", "banner"] as const) {
            if (LOCALES.some((locale) => now[name][locale].trim() !== mine[name][locale].trim())) {
                tr.setDocAttribute(name, now[name]);
            }
        }

        if ((now.description ?? "") !== (mine.description ?? "").trim()) {
            tr.setDocAttribute("description", now.description ?? "");
        }

        if (now.color !== mine.color) {
            tr.setDocAttribute("color", now.color ?? "");
        }

        if (stable(now.layout) !== stable(mine.layout)) {
            tr.setDocAttribute("layout", now.layout ?? null);
        }

        if (stable(now.credits) !== stable(mine.credits)) {
            tr.setDocAttribute("credits", now.credits ?? null);
        }

        view.dispatch(tr);
        this.remember(documentOf(doc.attrs.locale, kept.blocks, kept));

        // Empty lines are not kept, so the text that was sent has to count as saved with them.
        if (sentDoc && doc.eq(sentDoc)) {
            this.saved = [...this.saved, tr.doc];
        }
    }

    run = (command: Command, focus = true): boolean => {
        const { view } = this;

        if (!view) {
            return false;
        }

        const isDone = command(view.state, view.dispatch, view);

        if (focus) {
            view.focus();
        }

        return isDone;
    };

    can = (command: Command): boolean => command(this.state);

    /** The text alone, which stays the same while the cursor or a colleague moves. */
    readonly doc = $derived(this.state.doc);

    /** The block the selection is in, which is what the panel shows. */
    readonly current = $derived.by(() => {
        const { doc, selection } = this.state;

        if (selection instanceof NodeSelection) {
            return { node: selection.node, pos: selection.from };
        }

        // The whole page is no block, so the panel then shows the settings of the page.
        if (selection instanceof AllSelection) {
            return undefined;
        }

        return blockAt(doc, selection.from);
    });

    /** Returns the closest cube before a place, which a new one there copies its looks from. */
    cubeBefore(at = this.state.selection.to): CubeDraft | undefined {
        let found: Node | undefined;

        this.state.doc.nodesBetween(0, at, (node) => {
            if (node.type === nodes.cube) {
                found = node;
            }

            return !node.isTextblock;
        });

        return found && draftOf(cubeOf(found).fields);
    }

    newCubeId = (): string => nextId(cubeIds(this.state.doc), cubePrefixOf(this.path));
}
