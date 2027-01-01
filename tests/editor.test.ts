// Joins what several people write in one lesson, in the editor as it is but without a browser to show it.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Node } from "prosemirror-model";
import { TextSelection, type EditorState, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { Locale } from "../src/lib/types.ts";
import type { LessonEditor } from "../src/studio/editor.svelte.ts";
import type { Lesson, LessonBlock } from "../src/studio/shared/lessons.ts";
import { startBrowser, stopBrowser } from "./browser.ts";

const run = (value: string) => [{ text: value }];

const line = (vi: string, en: string | null = null): LessonBlock => ({
    type: "paragraph",
    look: null,
    vi: run(vi),
    en: en === null ? null : run(en),
});

const heading = (vi: string, id: string): LessonBlock => ({ type: "heading", level: 2, id, vi: run(vi), en: null });

const lesson = (version: string, ...blocks: LessonBlock[]): Lesson => ({
    path: "bai",
    version,
    title: { vi: "Bài", en: "Lesson" },
    banner: { vi: "Bài", en: "Lesson" },
    blocks,
});

let make: () => LessonEditor;
let newSteps: () => Node;

beforeAll(async () => {
    await startBrowser();

    const module = await import("../src/studio/editor.svelte.ts");

    const { newColumns } = await import("../src/studio/columns.ts");

    make = () => new module.LessonEditor();
    newSteps = () => newColumns(3, "steps");
});

afterAll(stopBrowser);

/** Opens a lesson in a view that keeps the state and draws nothing. */
function open(first: Lesson, locale: Locale = "vi"): LessonEditor {
    const editor = make();

    const view = {
        state: editor.state,
        hasFocus: () => true,
        dom: { children: [], contains: () => false, blur: () => undefined },
        updateState: (state: EditorState) => void (view.state = state),
        dispatch: (tr: Transaction) => view.updateState((editor.state = view.state.apply(tr))),
    };

    editor.view = view as unknown as EditorView;
    editor.open(first, locale);

    return editor;
}

const dispatch = ({ view }: LessonEditor, change: (tr: Transaction) => Transaction): void =>
    view!.dispatch(change(view!.state.tr));

/** Returns where the text of a block ends, by its place in the page. */
function endOf({ state: { doc } }: LessonEditor, at: number): number {
    const start = doc.resolve(0).posAtIndex(at);

    return start + doc.child(at).nodeSize - 1;
}

/** Types at the end of a block, with the cursor behind it. */
const type = (editor: LessonEditor, at: number, text: string): void =>
    dispatch(editor, (tr) =>
        tr.setSelection(TextSelection.create(tr.doc, endOf(editor, at))).insertText(text, endOf(editor, at)),
    );

/** Starts a new block behind another one, as Enter does. */
const enter = (editor: LessonEditor, at: number): void => dispatch(editor, (tr) => tr.split(endOf(editor, at)));

const textAt = ({ state: { doc } }: LessonEditor, at: number): string => doc.child(at).textContent;
const blockAt = (editor: LessonEditor, at: number) => editor.lesson().blocks[at];
const before = ({ state: { selection } }: LessonEditor): string => selection.$from.parent.textContent;

describe("a save of a colleague", () => {
    test("comes in beside what is typed here, which stays with the cursor in it", () => {
        const editor = open(lesson("1", line("Một"), line("Hai")));

        type(editor, 1, " của tôi");
        expect(editor.receive(lesson("2", line("Một của bạn"), line("Hai")))).toBe(true);

        expect([textAt(editor, 0), textAt(editor, 1)]).toEqual(["Một của bạn", "Hai của tôi"]);
        expect([before(editor), editor.version, editor.isDirty]).toEqual(["Hai của tôi", "2", true]);
    });

    test("is all there is to see where nothing was typed, and leaves nothing to save", () => {
        const editor = open(lesson("1", line("Một")));

        expect(editor.receive(lesson("2", line("Một"), line("Hai")))).toBe(true);
        expect([editor.state.doc.childCount, editor.isDirty]).toEqual([2, false]);
    });

    test("is told, and not shown, where it changes the same text", () => {
        const editor = open(lesson("1", line("Một")));

        type(editor, 0, " của tôi");
        expect(editor.receive(lesson("2", line("Một của bạn")))).toBe(false);
        expect([textAt(editor, 0), editor.version]).toEqual(["Một của tôi", "1"]);
    });

    test("leaves the blocks alone that did not change, so their cubes are not drawn anew", () => {
        const editor = open(lesson("1", line("Một"), line("Hai"), line("Ba"), line("Bốn")));
        const old = editor.state.doc.children;

        editor.receive(lesson("2", line("Một"), line("Hai mới"), line("Ba"), line("Bốn")));

        const now = editor.state.doc.children;

        expect(now.map((node, i) => node === old[i])).toEqual([true, false, true, true]);
    });

    test("leaves the empty lines of new steps, with the cursor in them", () => {
        const editor = open(lesson("1", line("Một"), line("Hai")));
        const place = endOf(editor, 0) + 1;

        dispatch(editor, (tr) => tr.insert(place, newSteps()));

        const steps = editor.state.doc.child(1);

        dispatch(editor, (tr) => tr.setSelection(TextSelection.near(tr.doc.resolve(place))));

        const { from } = editor.state.selection;

        expect(editor.receive(lesson("2", line("Một"), line("Hai mới")))).toBe(true);
        expect(editor.state.doc.child(1).eq(steps)).toBe(true);
        expect([textAt(editor, 2), editor.state.selection.from]).toEqual(["Hai mới", from]);
    });
});

describe("a save from here", () => {
    test("counts only what was sent, and not what was typed since", () => {
        const editor = open(lesson("1", line("Một")));

        type(editor, 0, " hai");
        const saved = editor.sending();

        type(editor, 0, " ba");
        saved({ version: "2" });

        expect([editor.isDirty, editor.version, textAt(editor, 0)]).toEqual([true, "2", "Một hai ba"]);
        editor.sending()({ version: "3" });
        expect(editor.isDirty).toBe(false);
    });

    test("brings what a colleague saved before, beside what was typed since", () => {
        const editor = open(lesson("1", line("Một"), line("Hai"), line("Ba")));

        type(editor, 0, "!");
        const saved = editor.sending();

        type(editor, 1, "!");
        saved({ version: "3", content: lesson("3", line("Một!"), line("Hai"), line("Ba của bạn")) });

        expect(editor.state.doc.children.map(({ textContent }) => textContent)).toEqual(["Một!", "Hai!", "Ba của bạn"]);
        expect([editor.isDirty, editor.version]).toEqual([true, "3"]);
    });

    test("does not take over the version of a colleague whose text was typed over meanwhile", () => {
        const editor = open(lesson("1", line("Một"), line("Hai")));

        type(editor, 0, "!");
        const saved = editor.sending();

        type(editor, 1, " của tôi");
        const kept = lesson("3", line("Một!"), line("Hai của bạn"));

        saved({ version: "3", content: kept });
        expect([textAt(editor, 1), editor.version, editor.isDirty]).toEqual(["Hai của tôi", "1", true]);
        // The next beat asks for the newer copy, and this is how somebody hears of it.
        expect(editor.receive(kept)).toBe(false);
    });

    const SETTINGS: Required<Pick<Lesson, "description" | "color" | "layout" | "credits">> = {
        description: "Mới",
        color: "teal",
        layout: { hides: ["pager"] },
        credits: { isShown: true, creator: "Lan", maintainer: "" },
    };

    test.each(Object.keys(SETTINGS) as (keyof typeof SETTINGS)[])(
        "takes over the %s of a page and goes back to none",
        (name) => {
            const value = SETTINGS[name];
            const first = lesson("1", line("Một"));
            const editor = open(first);

            expect(editor.receive({ ...first, version: "2", [name]: value })).toBe(true);
            expect([editor.lesson()[name], editor.isDirty]).toEqual([value, false]);

            expect(editor.receive({ ...first, version: "3" })).toBe(true);
            expect([editor.lesson()[name], editor.isDirty]).toEqual([undefined, false]);
        },
    );

    test("keeps the space that somebody has just typed at the end of a description", () => {
        const editor = open(lesson("1", line("Một")));

        editor.setDescription("Cách ");
        editor.sending()({ version: "2", content: { ...lesson("2", line("Một")), description: "Cách" } });

        expect(editor.description).toBe("Cách ");
    });

    test("gives new headings their ids without moving the cursor", () => {
        const editor = open(lesson("1", heading("Mở đầu", "")));

        type(editor, 0, "!");
        editor.sending()({ version: "2", content: lesson("2", heading("Mở đầu!", "mo-dau")) });

        expect(blockAt(editor, 0)).toMatchObject({ id: "mo-dau" });
        expect([before(editor), editor.isDirty]).toEqual(["Mở đầu!", false]);
    });
});

describe("a paragraph made on the English page", () => {
    /** Writes one behind the first block and saves it. */
    function written(text = "Hello"): LessonEditor {
        const editor = open(lesson("1", line("Một", "One")), "en");

        enter(editor, 0);
        type(editor, 1, text);
        expect(blockAt(editor, 1)).toMatchObject({ vi: run(text), en: null });
        editor.sending()({ version: "2" });

        return editor;
    }

    test("is as good as saved, and takes later words into the English text only", () => {
        const editor = written();

        expect(editor.isDirty).toBe(false);
        type(editor, 1, " there");
        expect(blockAt(editor, 1)).toMatchObject({ vi: run("Hello"), en: run("Hello there") });

        const reloaded = open(lesson("2", line("Một", "One"), line("Hello")), "en");

        type(reloaded, 1, " there");
        expect(editor.lesson().blocks).toEqual(reloaded.lesson().blocks);
    });

    test("is not replaced by the translation of a colleague while somebody types in it", () => {
        const editor = written();

        type(editor, 1, " there");
        expect(editor.receive(lesson("3", line("Một", "One"), line("Hello", "Hi")))).toBe(false);
        expect(textAt(editor, 1)).toBe("Hello there");
    });

    test("is found again when typing went on during the save, and so is the one behind it", () => {
        const editor = open(lesson("1", line("Một", "One")), "en");

        enter(editor, 0);
        type(editor, 1, "Hello");
        enter(editor, 1);
        type(editor, 2, "World");
        const saved = editor.sending();

        type(editor, 1, " there");
        saved({ version: "2" });
        type(editor, 2, " too");

        expect(editor.lesson().blocks.slice(1)).toEqual([line("Hello", "Hello there"), line("World", "World too")]);
    });

    test("does not hand its text to the next one when it was deleted during the save", () => {
        const editor = open(lesson("1", line("Một", "One")), "en");

        enter(editor, 0);
        type(editor, 1, "Hello");
        enter(editor, 1);
        type(editor, 2, "Help");
        const saved = editor.sending();

        dispatch(editor, (tr) => tr.delete(tr.doc.resolve(0).posAtIndex(1), tr.doc.resolve(0).posAtIndex(2)));
        saved({ version: "2" });
        type(editor, 1, "!");

        expect(blockAt(editor, 1)).toEqual(line("Help", "Help!"));
    });

    test("stays untranslated until it was saved", () => {
        const editor = open(lesson("1", line("Một", "One")), "en");
        const saved = editor.sending();

        enter(editor, 0);
        type(editor, 1, "Hello");
        saved({ version: "2" });
        type(editor, 1, " there");

        expect(blockAt(editor, 1)).toEqual(line("Hello there"));
    });
});

describe("columns", () => {
    const columns = (places: string[] | undefined, ...texts: string[]): LessonBlock =>
        ({
            type: "columns",
            widths: texts.map(() => 1),
            ...(places && { places }),
            motion: { kind: "none" },
            columns: texts.map((text) => ({ blocks: [line(text)] })),
        }) as unknown as LessonBlock;

    test("get a place each again with the next change, when one of them has none", () => {
        const editor = open(lesson("1", columns(["center"], "a", "b"), line("x")));

        type(editor, 1, "!");
        expect(blockAt(editor, 0)).toMatchObject({ widths: [1, 1], places: ["center", "start"] });
    });
});

test("another language leaves nothing to save", () => {
    const editor = open({ ...lesson("1", line("Một", "One")), color: "teal" });

    editor.switchTo("en");

    expect([textAt(editor, 0), editor.isDirty]).toEqual(["One", false]);
});
