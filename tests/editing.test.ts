// Checks what each editor command does to the blocks and to the text of the other language.
import { describe, expect, test } from "bun:test";
import {
    AllSelection,
    EditorState,
    NodeSelection,
    TextSelection,
    type Command,
    type Transaction,
} from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { MAX_COLUMNS } from "../src/lib/content/types.ts";
import type { Locale } from "../src/lib/types.ts";
import { duplicate, insertAfter, joinGrid, move, remove, splitGrid, withoutLastLine } from "../src/studio/blocks.ts";
import { addColumn, removeColumn } from "../src/studio/columns.ts";
import {
    linkAt,
    setLink,
    spotsIn,
    startLink,
    waitingText,
    toggleBold,
    toggleBox,
    alignOf,
    setAlign,
} from "../src/studio/commands.ts";
import { indent } from "../src/studio/lists.ts";
import { showBlocks } from "../src/studio/incoming.ts";
import { blocksOf, documentOf, lacksTranslation, runsOf } from "../src/studio/document.ts";
import type { CubeBlock, LessonBlock, Words } from "../src/studio/shared/lessons.ts";
import { cubePrefixOf, pluginsOf, writeAtEnd } from "../src/studio/plugins.ts";
import { nodes } from "../src/studio/schema.ts";

const words = (vi: string, en: string | null): Words => ({
    vi: [{ text: vi }],
    en: en === null ? null : [{ text: en }],
});

const text = (vi: string, en: string | null): LessonBlock => ({
    type: "paragraph",
    look: null,
    ...words(vi, en),
});

const numbered = (): LessonBlock => ({
    type: "list",
    ordered: true,
    start: 1,
    items: [words("a", "x"), words("b", "y"), words("c", "z")],
});

const cube = (id: string): CubeBlock => ({
    type: "cube",
    id,
    fields: { title: id },
    titles: {},
});

const grid = (...ids: string[]): LessonBlock => ({ type: "grid", cubes: ids.map(cube) });

const cubeNode = (id: string) => nodes.cube.create({ ...cube(id) });

/** An editor without a page, which is all the commands need. */
class Editor {
    state: EditorState;

    constructor(
        blocks: LessonBlock[],
        readonly locale: Locale = "vi",
    ) {
        const doc = documentOf(locale, blocks);

        this.state = EditorState.create({ doc, plugins: pluginsOf("t-c", doc) });
    }

    readonly dispatch = (tr: Transaction): void => {
        this.state = this.state.apply(tr);
    };

    run(command: Command): boolean {
        // Commands of two steps read the state between them from the view.
        return command(this.state, this.dispatch, this as unknown as EditorView);
    }

    /** Selects a piece of text, or puts the cursor before it. */
    select(piece: string, isRange = false): this {
        let at = -1;

        this.state.doc.descendants((node, pos) => {
            if (at < 0 && node.text?.includes(piece)) {
                at = pos + node.text.indexOf(piece);
            }
        });

        if (at < 0) {
            throw new Error(`No text ${piece}`);
        }

        const range = TextSelection.create(this.state.doc, at, isRange ? at + piece.length : at);

        this.dispatch(this.state.tr.setSelection(range));

        return this;
    }

    /** Presses a key as the browser would, telling whether the editor answers it. */
    press(key: string, shiftKey = false, held: "ctrlKey" | "metaKey" | "" = ""): boolean {
        const event = {
            key,
            shiftKey,
            ...(held && { [held]: true }),
            keyCode: 0,
            preventDefault() {},
        } as unknown as KeyboardEvent;

        const view = this as unknown as EditorView;

        return this.state.plugins.some((plugin) => plugin.props.handleKeyDown?.call(plugin, view, event) === true);
    }

    cursor(at: number): this {
        this.dispatch(this.state.tr.setSelection(TextSelection.create(this.state.doc, at)));

        return this;
    }

    split(): void {
        this.dispatch(this.state.tr.split(this.state.selection.from));
    }

    delete(from: number, to: number): void {
        this.dispatch(this.state.tr.delete(from, to));
    }

    get selectedCube(): unknown {
        const { selection } = this.state;

        return selection instanceof NodeSelection ? (selection.node.attrs.id as unknown) : undefined;
    }

    /** The blocks in short, each text as Vietnamese/English and `-` where one is missing. */
    get blocks(): string {
        const plain = (runs: Words["vi"]) => runs?.map((run) => run.text).join("") ?? "-";
        const pair = ({ vi, en }: Words) => `${plain(vi)}/${plain(en)}`;

        const short = (blocks: LessonBlock[]): string =>
            blocks
                .map((block) => {
                    switch (block.type) {
                        case "widget":
                            return block.kind;
                        case "columns":
                            return `columns${block.widths.join("")}(${block.columns.map((each) => short(each.blocks)).join(" | ")})`;
                        case "heading":
                            return `h${block.level}:${pair(block)}`;
                        case "paragraph":
                            return `${block.look ?? "p"}:${pair(block)}`;
                        case "list": {
                            const items = block.items.map(
                                (item) =>
                                    pair(item) + (item.children ? `[${item.children.items.map(pair).join()}]` : ""),
                            );

                            return `${block.ordered ? `ol${block.start}` : "ul"}(${items.join()})`;
                        }
                        case "grid":
                            return `grid(${block.cubes.map(({ id }) => id).join()})`;
                        case "image":
                            return block.file;
                        case "embed":
                            return block.src;
                    }
                })
                .join(" ");

        return short(blocksOf(this.locale, this.state.doc));
    }
}

describe("translations follow their text", () => {
    test("splitting keeps the translation on the first half", () => {
        const editor = new Editor([text("một hai", "one two"), text("ba", "three")]).select("hai");

        editor.split();
        expect(editor.blocks).toBe("p:một /one two p:hai/- p:ba/three");
    });

    test("Enter at the start leaves it on the text", () => {
        const editor = new Editor([text("một hai", "one two")]).select("một");

        editor.split();
        expect(editor.blocks).toBe("p:một hai/one two");
    });

    test("emptying the English keeps the Vietnamese", () => {
        const editor = new Editor([text("một", "one"), text("hai", "two")], "en");

        editor.delete(1, 4);
        expect(editor.blocks).toBe("p:một/- p:hai/two");
    });

    test("typing over one selected English text keeps its Vietnamese", () => {
        const editor = new Editor([text("một", "one")], "en").cursor(2);

        // A Mac has a use of its own for Ctrl and A, so its key comes first.
        expect(editor.press("a", false, "metaKey") || editor.press("a", false, "ctrlKey")).toBe(true);
        editor.dispatch(editor.state.tr.insertText("two"));
        expect(editor.blocks).toBe("p:một/two");
    });

    test("a cube after emptied English does not replace the Vietnamese", () => {
        const editor = new Editor([text("một", "one"), text("hai", "two")], "en");

        editor.delete(1, 4);
        editor.cursor(1).run(insertAfter(cubeNode("t-c1")));
        expect(editor.blocks).toBe("p:một/- grid(t-c1) p:hai/two");
    });

    test.each(["Backspace", "Delete"])("%s in emptied English only moves on", (key) => {
        const editor = new Editor([text("một", "one"), text("hai", "two"), text("ba", "three")], "en");

        editor.delete(6, 9);
        expect(editor.cursor(6).press(key)).toBe(true);
        expect(editor.blocks).toBe("p:một/one p:hai/- p:ba/three");
    });

    test("joining text without English keeps both parts for its readers", () => {
        const editor = new Editor([text("một", "one"), text("hai", null)]);

        editor.dispatch(editor.state.tr.join(5));
        expect(editor.blocks).toBe("p:mộthai/one hai");
    });

    test("splitting and joining again changes nothing", () => {
        const editor = new Editor([text("một hai", "one two")]).select("hai");

        editor.split();
        editor.dispatch(editor.state.tr.join(6));
        expect(editor.blocks).toBe("p:một hai/one two");
    });

    test("emptying the Vietnamese deletes the block", () => {
        const editor = new Editor([text("một", "one"), text("hai", "two")]);

        editor.delete(1, 4);
        expect(editor.blocks).toBe("p:hai/two");
    });

    test("text without a translation is found", () => {
        const { children } = documentOf("en", [text("chào", null), text("một", "one"), text("OK", null)]);

        expect(children.map((node) => lacksTranslation("en", node))).toEqual([true, false, false]);
    });

    test("a caption without a translation is found, and a video without a caption stays without one", () => {
        const video: LessonBlock = { type: "embed", src: "https://example.com/", openUrl: "" };
        const doc = documentOf("en", [{ ...video, caption: { vi: "Cách xoay", en: "" } }, video]);

        expect(doc.children.map((node) => lacksTranslation("en", node))).toEqual([true, false]);
        expect(blocksOf("en", doc)[1]).toEqual(video);
    });
});

describe("blocks", () => {
    test("bold takes the word at the cursor, or what is typed next at its end", () => {
        const editor = new Editor([text("ab cd", null)]);
        const runs = () => runsOf(editor.state.doc.firstChild!);

        editor.state = editor.state.apply(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2)));
        editor.run(toggleBold);
        expect(runs()).toEqual([{ text: "ab", bold: true }, { text: " cd" }]);
        editor.run(toggleBold);
        expect(runs()).toEqual([{ text: "ab cd" }]);

        editor.state = editor.state.apply(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 6)));
        editor.run(toggleBold);
        expect(runs()).toEqual([{ text: "ab cd" }]);
        expect(editor.state.storedMarks).toHaveLength(1);
    });
});

describe("lists", () => {
    test("Tab stays in the list where an item cannot go deeper", () => {
        const editor = new Editor([numbered()]).select("a");

        expect(editor.press("Tab")).toBe(true);
        expect(editor.blocks).toBe("ol1(a/x,b/y,c/z)");
    });

    test("an item does not join an inner list of the other kind", () => {
        const mixed: LessonBlock = {
            type: "list",
            ordered: true,
            start: 1,
            items: [{ ...words("a", "x"), children: { ordered: false, items: [words("b", "y")] } }, words("c", "z")],
        };

        const editor = new Editor([mixed]).select("c");

        expect(editor.run(indent)).toBe(false);
        expect(editor.select("a").run(indent)).toBe(false);
    });
});

describe("cubes", () => {
    test("a copy gets its own id and stays selected through moves", () => {
        const editor = new Editor([grid("q-1", "q-2"), text("t", "u")]);

        editor.run(duplicate(1));
        expect(editor.blocks).toBe("grid(q-1,t-c1,q-2) p:t/u");
        editor.run(splitGrid(2));
        expect(editor.blocks).toBe("grid(q-1) grid(t-c1,q-2) p:t/u");
        editor.run(joinGrid(editor.state.selection.from));
        expect(editor.blocks).toBe("grid(q-1,t-c1,q-2) p:t/u");
        editor.run(move(1));
        editor.run(move(1));
        expect(editor.blocks).toBe("grid(q-1,q-2) grid(t-c1) p:t/u");
        editor.run(move(-1));
        expect(editor.blocks).toBe("grid(t-c1) grid(q-1,q-2) p:t/u");
        expect(editor.selectedCube).toBe("t-c1");
    });

    test("a cube of another lesson gets an id of this one", () => {
        const editor = new Editor([text("t", "u")]);

        editor.run(insertAfter(cubeNode("t-c7"), 0));
        editor.run(insertAfter(cubeNode("other-f2")));
        expect(editor.blocks).toBe("p:t/u grid(t-c7,t-c8)");
    });

    test("Shift and Enter writes below a cube instead of over it", () => {
        const editor = new Editor([grid("q-1")]);

        editor.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 1)));
        editor.press("Enter", true);
        expect(editor.blocks).toBe("grid(q-1)");
        expect(editor.state.doc.childCount).toBe(2);
    });

    test("lessons with long or accented names do not share ids", () => {
        const long = "khac/mot-bai-hoc-co-cai-ten-rat-dai-de-thu-";
        const paths = ["fb", "fb/c", `${long}a`, `${long}b`, "fb/tổng", "fb/tong"];

        expect(new Set(paths.map(cubePrefixOf)).size).toBe(paths.length);
        expect(cubePrefixOf("fb")).toBe("fb-c");
    });

    test("deleting the only cube deletes its row", () => {
        const editor = new Editor([grid("q-1"), grid("q-2")]);

        editor.run(remove(1));
        expect(editor.blocks).toBe("grid(q-2)");
    });
});

describe("columns", () => {
    const columns = (...inner: LessonBlock[][]): LessonBlock => ({
        type: "columns",
        widths: inner.map(() => 1),
        columns: inner.map((blocks) => ({ blocks })),
    });

    test("keep at least one, and take no more than fit", () => {
        const editor = new Editor([columns([text("a", "x")])]);

        expect(editor.select("a").run(removeColumn(0))).toBe(false);

        for (let i = 1; i < MAX_COLUMNS; i += 1) {
            expect(editor.run(addColumn)).toBe(true);
        }

        expect(editor.run(addColumn)).toBe(false);
        expect(editor.state.doc.firstChild?.childCount).toBe(MAX_COLUMNS);
    });

    test("a copied cube gets its own id, and the last one that goes leaves a line", () => {
        const editor = new Editor([columns([grid("q-1")], [text("b", "y")])]);

        editor.run(duplicate(3));
        expect(editor.blocks).toBe("columns11(grid(q-1,t-c1) | p:b/y)");
        editor.run(remove(3));
        editor.run(remove(3));
        expect(editor.blocks).toBe("columns11( | p:b/y)");
        expect(editor.state.doc.firstChild?.childCount).toBe(2);
    });
});

test("lines are aligned, except those in a box", () => {
    const editor = new Editor([text("a", "x"), text("b", "y")]);

    editor.select("a").run(setAlign("center"));
    expect(alignOf(editor.state)).toBe("center");
    expect(blocksOf("vi", editor.state.doc)[0]).toMatchObject({ align: "center" });
    editor.run(toggleBox("note"));
    expect(alignOf(editor.state)).toBeUndefined();
    expect(editor.run(setAlign("end"))).toBe(false);
});

describe("writing below the last block", () => {
    test("starts a line there, which is no change until something is written", () => {
        const editor = new Editor([text("a", "x"), grid("q-1")]);
        const before = editor.state.doc;

        expect(editor.run(writeAtEnd)).toBe(true);
        expect(editor.state.doc.childCount).toBe(3);
        expect(editor.state.selection.$from.parent).toBe(editor.state.doc.child(2));
        expect(withoutLastLine(editor.state.doc).eq(before)).toBe(true);

        editor.dispatch(editor.state.tr.insertText("b"));
        expect(withoutLastLine(editor.state.doc).eq(before)).toBe(false);
    });

    test("leaves a lesson alone that ends with text or a list", () => {
        expect(new Editor([grid("q-1"), text("a", "x")]).run(writeAtEnd)).toBe(false);
        expect(new Editor([grid("q-1"), numbered()]).run(writeAtEnd)).toBe(false);
        expect(new Editor([]).run(writeAtEnd)).toBe(false);
    });
});

test("the names of edges and corners have colours in a text, but not in a heading or a link", () => {
    const heading = { type: "heading", level: 2, id: "a", ...words("Cạnh UF", null) } as LessonBlock;
    const linked = { ...text("", null), vi: [{ text: "cạnh UL rồi góc UBL, " }, { text: "xem DF", href: "/fb" }] };
    const editor = new Editor([heading, linked]);

    expect(spotsIn(editor.state.doc).map(({ name }) => name)).toEqual(["UL", "UBL"]);
    expect(spotsIn(editor.state.doc).map(({ from }) => editor.state.doc.textBetween(from, from + 2))).toEqual([
        "UL",
        "UB",
    ]);
});

test("a link is found and changed as a whole, also with a bold word in it", () => {
    const editor = new Editor([
        {
            type: "paragraph",
            look: null,
            vi: [
                { text: "Xem " },
                { text: "bài ", href: "/a" },
                { text: "này", href: "/a", bold: true },
                { text: "." },
            ],
            en: null,
        },
    ]);

    expect(linkAt(editor.select("Xem").state)).toBeUndefined();

    const link = linkAt(editor.select("này").state)!;

    expect(link).toEqual({ href: "/a", from: 5, to: 12 });
    editor.run(setLink(link, "/b"));
    expect(linkAt(editor.state)).toEqual({ ...link, href: "/b" });
    editor.run(setLink(link));
    expect(runsOf(editor.state.doc.child(0))).toEqual([
        { text: "Xem bài " },
        { text: "này", bold: true },
        { text: "." },
    ]);
});

test("the word at the cursor waits for its address, until the cursor moves or it has one", () => {
    const editor = new Editor([text("Xem bài này", null)]);

    editor.select("bài").run(startLink);
    expect(waitingText(editor.state)).toEqual({ href: "", from: 5, to: 8 });

    editor.select("Xem");
    expect(waitingText(editor.state)).toBeUndefined();

    editor.select("bài", true).run(startLink);
    editor.run(setLink(waitingText(editor.state)!, "/a"));
    expect(waitingText(editor.state)).toBeUndefined();
    expect(linkAt(editor.state)).toEqual({ href: "/a", from: 5, to: 8 });
    editor.cursor(6).run(startLink);
    expect(waitingText(editor.state)).toEqual({ href: "/a", from: 5, to: 8 });
});

test("text goes on waiting for its address while somebody else saves the lesson", () => {
    const mine = [text("a", null), text("Xem bài này", null)];
    const editor = new Editor(mine);

    editor.select("bài").run(startLink);

    const { tr } = editor.state;

    showBlocks(tr, mine, [text("a dài hơn", null), mine[1]!]);
    editor.dispatch(tr);

    const { from, to } = waitingText(editor.state)!;

    expect(editor.state.doc.textBetween(from, to)).toBe("bài");
});

test("a selection over several blocks takes no link, since nothing could find it again", () => {
    const editor = new Editor([text("a", null), text("b", null)]);

    editor.dispatch(editor.state.tr.setSelection(new AllSelection(editor.state.doc)));
    expect(editor.run(startLink)).toBe(false);
});
