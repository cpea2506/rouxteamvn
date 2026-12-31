// Describes every tool of Studio for the guide, which shows each of them working on made-up content.
import {
    COLUMN_LOOKS,
    COLUMN_ORDERS,
    COLUMN_WIDTHS,
    CUBE_FRAMES,
    IMAGE_SIZES,
    MAX_COLUMNS,
    PAGE_PARTS,
    PAGE_WIDTHS,
    PLACES,
    SITE_VALUES,
    type ColumnsStyle,
    type CubeFields,
    type HeadingLevel,
    type Look,
    type PagePart,
    type Run,
} from "../lib/content/types.ts";
import { SOURCE, type Localized } from "../lib/types.ts";
import { slug } from "../lib/text.ts";
import { CUBE_SIZES } from "../lib/cube/model.ts";
import { STILL } from "../lib/content/motion.ts";
import { PLACEHOLDER } from "../lib/content/values.ts";
import type { WidgetKind } from "../lib/content/widgets.ts";
import { OWN_PAGES } from "./addresses.ts";
import { BUTTON_FIELDS } from "./buttons.ts";
import { CORNERS, SCOPES, draftOf, fieldsOf, type CubeDraft } from "./draft.ts";
import type { CubeBlock, LessonBlock } from "./lessons.ts";
import type { StudioKey } from "./messages.ts";
import { ARROW, CREDITS, MOTION, SETTINGS, WIDGETS, tidiedAll, type Field, type Fields } from "./settings.ts";

/** The first page of the guide, which leads through a whole lesson, by its address. */
export const FIRST = "lam-thu-bai-dau-tien";

/** Pages of the guide, named after what they are about. */
export type Topic =
    | Exclude<WidgetKind, "divider">
    | "text"
    | "link"
    | "list"
    | "cube"
    | "arrow"
    | "columns"
    | "steps"
    | "motion"
    | "picture"
    | "embed"
    | "values"
    | "page"
    | "blocks"
    | "languages"
    | "lessons"
    | "publish"
    | "reports"
    | "stats"
    | "tasks"
    | "people"
    | "account"
    | "site";

/** Set for what only administrators can do, which nobody else is told about. */
interface Audience {
    isForAdmins?: boolean;
}

type Advice = Localized<string> & Audience;

export const forAdmins = <Told extends object>(told: Told): Told & Audience => ({ ...told, isForAdmins: true });

/** A name that is a text of Studio, or a value that reads the same in every language. */
type Named = StudioKey | { value: string };

/** One thing that can be set, with what it can be. */
export interface Property extends Audience {
    label: StudioKey;
    /** Is empty for a switch, whose name says it all. */
    values: Named[];
    unit?: "seconds" | "percent" | "turns";
    isRequired?: boolean;
    help?: StudioKey;
    /** What there is to know about it, where the form itself says nothing. */
    about?: Localized<string>;
    /** The tab it is on. */
    tab?: StudioKey;
    /** What each entry of a list holds. */
    inner?: Property[];
}

export interface Sample {
    name: Localized<string>;
    blocks: LessonBlock[];
}

export interface Entry extends Audience {
    id: Topic;
    name: Localized<string>;
    purpose: Localized<string>;
    when: Localized<string>;
    /** What happens then, for the writer or for the readers. */
    result: Localized<string>;
    steps: Advice[];
    /** What can be tried, where the first one is how the tool starts. Is empty for what is done elsewhere. */
    samples: Sample[];
    properties: Property[];
    /** Set for what is done with the bar above the text and not in the panel. */
    isInText?: boolean;
    /** Set for what belongs to the whole page. */
    isPage?: boolean;
}

const w = (vi: string, en: string): Localized<string> => ({ vi, en });
const run = (text: string, more: Partial<Run> = {}): Run => ({ text, ...more });

const text = (vi: string, en: string, look: Look | null = null): LessonBlock => ({
    type: "paragraph",
    look,
    vi: [run(vi)],
    en: [run(en)],
});

const title = (vi: string, en: string, level: HeadingLevel = 3): LessonBlock => ({
    type: "heading",
    level,
    id: "",
    vi: [run(vi)],
    en: [run(en)],
});

let cubes = 0;

const cube = (fields: CubeFields): CubeBlock => ({
    type: "cube",
    id: `guide-c${(cubes += 1)}`,
    fields,
    titles: {},
});

const grid = (...all: CubeFields[]): LessonBlock => ({ type: "grid", cubes: all.map(cube) });

const drawn = (alg: string, changes: Partial<CubeDraft>): CubeFields => fieldsOf({ ...draftOf({ alg }), ...changes });

const columns = (style: Partial<ColumnsStyle>, ...inner: LessonBlock[][]): LessonBlock => ({
    type: "columns",
    widths: inner.map(() => 1),
    ...style,
    columns: inner.map((blocks) => ({ blocks })),
});

const widget = (kind: WidgetKind, data: Record<string, unknown> = {}): LessonBlock =>
    ({ type: "widget", kind, data: tidiedAll(WIDGETS[kind], data) }) as LessonBlock;

const part = (n: number, ...more: LessonBlock[]): LessonBlock[] => [
    title(`Phần ${n}`, `Part ${n}`),
    text("Bấm vào chữ này để sửa.", "Click this text to edit it."),
    ...more,
];

const step = (name: Localized<string>, color: string, about: Localized<string>, alg: string): LessonBlock[] => [
    { type: "heading", level: 3, id: "", vi: [run(name.vi, { color })], en: [run(name.en, { color })] },
    text(about.vi, about.en),
    grid(drawn(alg, { frame: "none" })),
];

const value = (name: string): Named => ({ value: name });
const range = (from: number, to: number): Named[] => [value(`${from} – ${to}`)];

/** What turning on an option does, where its name alone does not say it. */
const SWITCHES: Partial<Record<StudioKey, Localized<string>>> = {
    showScramble: w(
        "Người xem thấy scramble ngay dưới rubik để tự tráo theo.",
        "Readers see the scramble right below the cube, so they can set up their own.",
    ),
    still: w(
        "Người xem chỉ thấy một hình, không xoay hay chạy được.",
        "Readers see a picture that cannot be rotated or played.",
    ),
    plays: w("Rubik tự xoay một lượt, không cần bấm nút Phát.", "The cube plays once on its own, without a click."),
    loops: w(
        "Xoay xong thì nghỉ một chút rồi xoay lại từ đầu.",
        "After a short rest it starts again from the beginning.",
    ),
    counts: w(
        "Chỉ áp dụng cho số viết bằng kiểu {@style-big} trong cột.",
        "Only works on numbers in the {@style-big} style inside the columns.",
    ),
    hasArrow: w("Nên dùng cho nút dẫn sang bước tiếp theo.", "Good for a button that leads to the next step."),
};

const switched = (label: StudioKey): Property => ({ label, values: [], about: SWITCHES[label] });

function propertyOf(field: Field): Property {
    const { label, isRequired, help } = field;
    const common = { label, isRequired, help };

    switch (field.type) {
        case "choice":
            return { ...common, values: field.options.map((option) => option.label) };
        case "number": {
            const { min, max, unit } = field;
            const [from, to] = [min, max].map((amount) => (unit === "seconds" ? amount / 1000 : amount));

            return { ...common, values: [value(`${from?.toLocaleString("vi")} – ${to?.toLocaleString("vi")}`)], unit };
        }
        case "toggle":
            return { ...common, ...switched(label) };
        case "hue":
            return { ...common, values: ["moreColors"] };
        case "color":
            return { ...common, values: ["moreColors", "ownColor"] };
        case "list":
            return { ...common, values: ["kind-list"], inner: propertiesOf(field.fields) };
        default:
            return { ...common, values: [`kind-${field.type}`] };
    }
}

/**
 * Reads what can be set from the same definition that the form follows, so the two never differ. What the form
 * keeps behind a button is left out, since it explains itself there.
 */
export const propertiesOf = (fields: Fields): Property[] =>
    Object.values(fields)
        .filter(({ isAdvanced }) => !isAdvanced)
        .map(propertyOf);

const button = (vi: string, en: string, style: string, hasArrow = false) => ({
    label: w(vi, en),
    href: "/",
    style,
    hasArrow,
});

const onTab = (tab: StudioKey, ...properties: Property[]): Property[] => properties.map((each) => ({ ...each, tab }));

const SIZES = CUBE_SIZES.map((size) => `${size}x${size}`);

/** What a page loses without each of its elements. */
const PARTS: Record<PagePart, Localized<string>> = {
    title: w("Tên lớn ở đầu trang.", "The large name at the top of the page."),
    menu: w("Tắt thì trang chỉ mở được bằng liên kết.", "Without it, the page only opens through a link."),
    lists: w("Danh sách bài bên trái và mục lục bên phải.", "The lessons at the left and the contents at the right."),
    crumbs: w("Cho biết bài nằm trong mục nào.", "Shows which section the lesson is in."),
    outline: w(
        "Nút mở danh sách tiêu đề, dùng trên màn hình hẹp.",
        "The button that lists the headings on a narrow screen.",
    ),
    report: w("Dòng để người xem báo lỗi ở cuối bài.", "The line at the end that readers report mistakes with."),
    pager: w("Dẫn tới bài liền trước và liền sau trong menu.", "Lead to the lessons before and after it in the menu."),
    rules: w("Đường kẻ mảnh phía trên mỗi {@style-h2}.", "The thin line above each {@style-h2}."),
};

export const ENTRIES: Entry[] = [
    {
        id: "text",
        name: w("Chữ", "Text"),
        purpose: w(
            "Kiểu chữ cho biết dòng nào là tiêu đề, dòng nào là lời giải thích, dòng nào là công thức.",
            "Text styles show which line is a heading, which one is an explanation and which one is an algorithm.",
        ),
        when: w(
            "Khi dòng chữ có vai trò riêng, ví dụ tên một bước giải hay công thức đứng một mình.",
            "When a line has a special role, such as the name of a step or an algorithm on its own line.",
        ),
        result: w(
            "Trang tự tạo mục lục từ các tiêu đề, và người xem lướt qua vẫn tìm được công thức.",
            "The table of contents is built from the headings, and readers can spot an algorithm at a glance.",
        ),
        steps: [
            w(
                "Bấm vào một dòng rồi chọn kiểu trong ô {@style}. Cả dòng đổi theo.",
                "Click a line, then choose a style in the {@style} menu. The style applies to the whole line.",
            ),
            w(
                "Bôi đen vài chữ để in đậm, in nghiêng, tô màu hoặc gắn liên kết.",
                "Select some words to make them bold, italic, coloured or a link.",
            ),
            w(
                "{@style-moves}, {@style-result} và {@style-note} nằm trong menu {@box}, vì chúng đóng khung cả dòng.",
                "{@style-moves}, {@style-result} and {@style-note} are in the {@box} menu, because they put a box around the whole line.",
            ),
        ],
        samples: [
            {
                name: w("Kiểu chữ", "Styles"),
                blocks: [
                    text("Dòng phụ", "Kicker", "kicker"),
                    title("Tiêu đề lớn", "Large heading", 1),
                    text("Mở đầu nói bài này để làm gì.", "The intro says what this page is for.", "lead"),
                    title("Tiêu đề 1", "Heading 1", 2),
                    text("Văn bản là chữ thường của bài.", "Text is the plain text of a lesson."),
                    title("Tiêu đề 2", "Heading 2", 3),
                    title("Tiêu đề 3", "Heading 3", 4),
                    text("Lời dẫn đứng trước một danh sách", "A lead-in goes before a list", "label"),
                    text("Chú thích đứng dưới hình", "A caption goes below a picture", "caption"),
                    text("24", "24", "big"),
                    text("AB", "AB", "badge"),
                ],
            },
            {
                name: w("Khung", "Boxes"),
                blocks: [
                    text("R U R' U'", "R U R' U'", "moves"),
                    text("Kết quả sau công thức", "What the algorithm leads to", "result"),
                    text("Ghi chú để người xem không bỏ qua", "A note that is hard to miss", "note"),
                ],
            },
            {
                name: w("Trong dòng", "Within a line"),
                blocks: [
                    {
                        type: "paragraph",
                        look: null,
                        vi: [
                            run("Chữ "),
                            run("đậm", { bold: true }),
                            run(", "),
                            run("nghiêng", { italic: true }),
                            run(", "),
                            run("có màu", { color: "blue" }),
                            run(" và "),
                            run("liên kết", { href: "/" }),
                            run("."),
                        ],
                        en: [
                            run("Words that are "),
                            run("bold", { bold: true }),
                            run(", "),
                            run("italic", { italic: true }),
                            run(", "),
                            run("coloured", { color: "blue" }),
                            run(" and "),
                            run("linked", { href: "/" }),
                            run("."),
                        ],
                    },
                ],
            },
        ],
        properties: [
            {
                label: "style",
                values: [
                    "style-text",
                    "style-h1",
                    "style-h2",
                    "style-h3",
                    "style-h4",
                    "style-label",
                    "style-kicker",
                    "style-lead",
                    "style-caption",
                    "style-big",
                    "style-badge",
                ],
            },
            { label: "box", values: ["style-moves", "style-result", "style-note"] },
            { label: "align", values: ["align-start", "align-center", "align-end"] },
            { label: "format", values: ["bold", "italic", "link", "clear"] },
            {
                label: "color",
                values: ["moreColors", "ownColor"],
                about: w(
                    "Với dòng có khung, chọn trước màu dành cho {@letters} hay {@box}.",
                    "For a line with a box, first choose whether it colours the {@letters} or the {@box}.",
                ),
            },
        ],
        isInText: true,
    },
    {
        id: "link",
        name: w("Liên kết", "Links"),
        purpose: w(
            "Đưa người xem từ một chữ tới bài khác, một mục trong bài hoặc một trang web khác.",
            "Lead readers from a word to another lesson, a part of one, or another website.",
        ),
        when: w(
            "Khi nhắc tới một bài khác hoặc nguồn của công thức.",
            "When you mention another lesson or the source of an algorithm.",
        ),
        result: w(
            "Người xem bấm vào chữ là tới nơi. Trang web khác mở ở tab mới.",
            "One click takes readers there. Other websites open in a new tab.",
        ),
        steps: [
            w(
                "Bôi đen chữ rồi bấm {@link} trên thanh công cụ.",
                "Select the words, then click {@link} in the toolbar.",
            ),
            w(
                "Chọn một bài, hoặc dán địa chỉ rồi bấm {@apply}.",
                "Choose a lesson, or paste an address and click {@apply}.",
            ),
            w(
                "Để bỏ, đặt con trỏ vào chữ đó, bấm {@link} rồi chọn {@noLink}.",
                "To remove it, place the cursor in the words, click {@link} and choose {@noLink}.",
            ),
        ],
        samples: [
            {
                name: w("Trong câu", "In a sentence"),
                blocks: [
                    {
                        type: "paragraph",
                        look: null,
                        vi: [run("Xem thêm ở "), run("trang chủ", { href: "/" }), run(".")],
                        en: [run("See more on the "), run("home page", { href: "/" }), run(".")],
                    },
                ],
            },
        ],
        properties: [
            { label: "linkAddress", values: ["kind-link"] },
            { label: "linkLesson", values: ["kind-lesson", "reportForm"] },
        ],
        isInText: true,
    },
    {
        id: "list",
        name: w("Danh sách", "Lists"),
        purpose: w(
            "Dùng dấu đầu dòng cho các ý ngang nhau, và số cho việc phải làm theo thứ tự.",
            "Use bullets for points of equal weight, and numbers for steps done in order.",
        ),
        when: w(
            "Khi một trường hợp có nhiều dấu hiệu nhận biết, hoặc khi có nhiều việc phải làm lần lượt.",
            "When a case has several recognition cues, or when there are several things to do in order.",
        ),
        result: w(
            "Số thứ tự tự cập nhật khi bạn thêm, xóa hoặc đổi chỗ một dòng.",
            "The numbers update when you add, delete or move a line.",
        ),
        steps: [
            w(
                "Gõ dấu gạch ngang rồi dấu cách để bắt đầu danh sách. Gõ 1. rồi dấu cách để đánh số.",
                "Type a dash and a space to start a list. Type 1. and a space for numbers.",
            ),
            w("Nhấn Tab để tăng thụt lề, Shift + Tab để giảm.", "Press Tab to indent and Shift + Tab to outdent."),
        ],
        samples: [
            {
                name: w("Dấu đầu dòng", "Bullets"),
                blocks: [
                    {
                        type: "list",
                        ordered: false,
                        start: 1,
                        items: [
                            {
                                vi: [run("Ý thứ nhất")],
                                en: [run("First point")],
                                children: {
                                    ordered: false,
                                    items: [{ vi: [run("Ý bên trong")], en: [run("A point inside")] }],
                                },
                            },
                            { vi: [run("Ý thứ hai")], en: [run("Second point")] },
                        ],
                    },
                ],
            },
            {
                name: w("Đánh số", "Numbers"),
                blocks: [
                    {
                        type: "list",
                        ordered: true,
                        start: 1,
                        items: [
                            { vi: [run("Làm việc này trước")], en: [run("Do this first")] },
                            { vi: [run("Rồi làm việc này")], en: [run("Then do this")] },
                        ],
                    },
                ],
            },
        ],
        properties: [
            { label: "listOptions", values: ["newBullets", "newNumbers"] },
            { label: "startAt", values: range(1, 999) },
        ],
        isInText: true,
    },
    {
        id: "cube",
        name: w("Rubik", "Cubes"),
        purpose: w(
            "Rubik mà người xem xoay được và chạy từng bước, luôn khớp với công thức của nó.",
            "A cube that readers can rotate and play move by move. It always matches its algorithm.",
        ),
        when: w(
            "Mỗi khi nói về một trường hợp, một bước xoay hay một công thức.",
            "Whenever you write about a case, a move or an algorithm.",
        ),
        result: w(
            "Người xem chạy được công thức, tua từng bước và xoay cả rubik để xem mặt khác.",
            "Readers can play the algorithm, step through it and rotate the cube to see any side.",
        ),
        steps: [
            w(
                "Bấm vào rubik rồi gõ công thức. Rubik tự về đúng trường hợp mà công thức đó giải.",
                "Click the cube and type an algorithm. The cube is set to the case that the algorithm solves.",
            ),
            w(
                "Mở {@marks} để tô xám hoặc làm mờ ô, {@display} để chọn {@angle}, {@frame} và {@playback}.",
                "Open {@marks} to grey out or fade stickers, {@display} to choose the {@angle}, {@frame} and {@playback}.",
            ),
            w(
                "Thêm nhiều công thức để người xem chọn, hoặc bật {@stepByStep} để chúng chạy nối tiếp.",
                "Add more algorithms for readers to choose from, or turn on {@stepByStep} to play them in sequence.",
            ),
        ],
        samples: [
            { name: w("Một công thức", "One algorithm"), blocks: [grid({ alg: "R U R' U'" })] },
            { name: w("Chưa có công thức", "No algorithm yet"), blocks: [grid({})] },
            {
                name: w("Nhiều cách giải", "Several solutions"),
                blocks: [grid({ alg: "*R U R' | y' R' F R F'" }, { alg: "L' U' L" })],
            },
            {
                name: w("Từng bước", "Step by step"),
                blocks: [
                    grid({
                        alg: "R U R' | U' F' U F",
                        steps: "true",
                        names: "Một | Hai",
                        scramble: "F' U' F U R U' R'",
                    }),
                ],
            },
            {
                name: w("Tự chạy", "Autoplay"),
                blocks: [grid(drawn("R U R' U'", { plays: true, loops: true, frame: "ground" }))],
            },
            { name: w("Ảnh tĩnh", "Still image"), blocks: [grid(drawn("R U R' U'", { still: "back" }))] },
        ],
        properties: [
            ...onTab(
                "setup",
                { label: "cubeTitle", values: ["kind-words"] },
                { label: "scramble", values: ["kind-text"] },
                switched("showScramble"),
                {
                    label: "algorithm",
                    values: ["kind-text"],
                    about: w(
                        "Thêm nhiều công thức bằng dấu cộng. Nút ngón tay cái đánh dấu công thức {@best}.",
                        "Add more with the plus. The thumb marks one as {@best}.",
                    ),
                },
                {
                    ...switched("stepByStep"),
                    about: w("Có từ công thức thứ hai.", "From the second algorithm on."),
                },
                {
                    ...switched("startsSolved"),
                    about: w("Chỉ có khi ô {@scramble} trống.", "Only while {@scramble} is empty."),
                },
                { label: "cubeSize", values: SIZES.map(value) },
            ),
            ...onTab(
                "marks",
                { label: "stickers", values: ["grey", "fade", "arrow"] },
                {
                    label: "scope",
                    values: SCOPES.map((scope): StudioKey => `scope-${scope}`),
                    about: w(
                        "Với {@scope-layer}, bấm vào tâm hoặc góc để chọn tầng ngoài, bấm vào cạnh để chọn M, E hoặc S.",
                        "With {@scope-layer}, a centre or corner chooses the outer layer, and an edge chooses M, E or S.",
                    ),
                },
                {
                    label: "invert",
                    values: ["grey", "fade"],
                    about: w(
                        "Ô đang có màu thành ô được đánh dấu, và ngược lại.",
                        "Swaps marked and unmarked stickers.",
                    ),
                },
                {
                    label: "unmark",
                    values: ["grey", "fade"],
                    about: w(
                        "Trả màu cho mọi ô thuộc kiểu đang chọn.",
                        "Gives every sticker of that kind its colour back.",
                    ),
                },
            ),
            ...onTab(
                "angle",
                { label: "angle", values: CORNERS.map(({ name }) => name) },
                {
                    label: "yaw",
                    values: [value("0° – 359°")],
                    about: w("Gõ được cả phép tính, ví dụ 45 + 90.", "Takes a sum as well, such as 45 + 90."),
                },
                { label: "pitch", values: [value("−85° – 85°")] },
                {
                    label: "frame",
                    values: ["frame-full", ...CUBE_FRAMES.map((frame): StudioKey => `frame-${frame}`)],
                },
            ),
            ...onTab("display", switched("still"), switched("plays"), switched("loops")),
        ],
    },
    {
        id: "arrow",
        name: w("Mũi tên", "Arrows"),
        purpose: w(
            "Mũi tên cho biết viên nào di chuyển tới đâu, hoặc chỗ nào cần chú ý.",
            "An arrow shows where a piece goes, or where to look.",
        ),
        when: w(
            "Khi cần chỉ hướng đi của một Pair, hoặc hai viên đổi chỗ cho nhau như trong bước L4E.",
            "To show where a pair goes, or which two pieces swap, as in L4E.",
        ),
        result: w(
            "Mũi tên ẩn đi khi rubik bắt đầu xoay, rồi hiện lại khi rubik về trạng thái ban đầu.",
            "The arrow disappears with the first move and returns when the cube is back at its start.",
        ),
        steps: [
            w("Chọn rubik, mở {@marks} rồi chọn {@arrow}.", "Select the cube, open {@marks} and choose {@arrow}."),
            w(
                "Bấm vào điểm đầu rồi điểm cuối. Mỗi điểm là một ô, hoặc một chỗ trống cạnh rubik.",
                "Click the start, then the end. Each can be a sticker or an empty spot beside the cube.",
            ),
            w(
                "Mở từng mũi tên trong danh sách để đổi màu, độ dày, độ cong và đầu mũi tên.",
                "Open an arrow in the list to change its colour, thickness, curve and arrowheads.",
            ),
        ],
        samples: [
            {
                name: w("Cong", "Curved"),
                blocks: [
                    grid({
                        alg: "R U R' U'",
                        arrows: "UBL>UFR:red:bend=45:width=thick UFL>UBR:blue:bend=-30:tip=open",
                    }),
                ],
            },
            {
                name: w("Từ ngoài rubik", "From outside the cube"),
                blocks: [grid({ alg: "R U R' U'", arrows: "@-90,-80>UBL:purple:bend=25:width=thick" })],
            },
            {
                name: w("Các kiểu đầu", "Arrowheads"),
                blocks: [
                    grid({
                        alg: "R U R' U'",
                        arrows: "UBL>UBR:green:width=medium UFL>UFR:green:heads=both FDL>FDR:orange:tip=open:width=thick",
                    }),
                ],
            },
        ],
        properties: [
            ...propertiesOf(ARROW),
            {
                label: "startsAt",
                values: ["scope-sticker", "besideCube"],
                about: w("Chọn theo tên khi khó bấm trúng một ô.", "Choose by name when a sticker is hard to click."),
            },
            { label: "endsAt", values: ["scope-sticker", "besideCube"] },
        ],
    },
    {
        id: "columns",
        name: w("Cột", "Columns"),
        purpose: w(
            "Cột giúp xếp chữ và rubik cạnh nhau hoặc thành từng hàng.",
            "Columns arrange text and cubes side by side or in rows.",
        ),
        when: w(
            "Khi muốn so sánh hai trường hợp, hoặc đặt lời giải thích cạnh rubik.",
            "To compare two cases, or to place an explanation next to a cube.",
        ),
        result: w(
            "Trên điện thoại, các cột tự xếp chồng theo chiều dọc.",
            "On a phone, columns that sit side by side stack vertically.",
        ),
        steps: [
            w(
                "Bấm vào một cột trong trang, hoặc bấm tên cột trong bảng bên cạnh. Cột đang chọn có viền.",
                "Click a column on the page, or its name in the panel. The selected column has an outline.",
            ),
            w(
                "Chọn {@arrangement} để đổi cách hiển thị. Nội dung trong cột giữ nguyên.",
                "Use {@arrangement} to change how they are shown. The content stays the same.",
            ),
            w("Thêm, đổi chỗ hoặc xóa từng cột ngay trong danh sách.", "Add, move or delete columns in the same list."),
        ],
        samples: [
            { name: w("Cạnh nhau", "Side by side"), blocks: [columns({}, part(1), part(2))] },
            {
                name: w("Độ rộng khác nhau", "Different widths"),
                blocks: [columns({ widths: [2, 1], places: ["center", "start"] }, part(1), [grid({ alg: "R U R'" })])],
            },
            { name: w("Thành hàng", "Rows"), blocks: [columns({ order: "rows" }, part(1), part(2), part(3))] },
            {
                name: w("Nhiều cột", "Many columns"),
                blocks: [columns({ look: "card" }, ...[1, 2, 3, 4, 5, 6].map((n) => part(n)))],
            },
            {
                name: w("Nền chung", "Shared background"),
                blocks: [
                    columns({ look: "stage", widths: [1, 1], places: ["center", "center"] }, part(1), [
                        grid(drawn("R U R'", { frame: "none" })),
                    ]),
                ],
            },
            { name: w("Có đường kẻ", "With lines"), blocks: [columns({ look: "lined" }, part(1), part(2), part(3))] },
            {
                name: w("Trống", "Empty"),
                blocks: [columns({}, [text("", "")], [text("", "")])],
            },
        ],
        properties: [
            {
                label: "arrangement",
                values: ["arranged-beside", ...COLUMN_ORDERS.map((order): StudioKey => `arranged-${order}`)],
            },
            { label: "columnCount", values: range(1, MAX_COLUMNS) },
            {
                label: "columnWidth",
                values: COLUMN_WIDTHS.map((width): Named => (width ? value(String(width)) : "fitted")),
                help: "columnWidthHelp",
            },
            { label: "columnPlace", values: PLACES.map((place): StudioKey => `place-${place}`) },
            {
                label: "ground",
                values: ["ground-none", ...COLUMN_LOOKS.map((look): StudioKey => `ground-${look}`)],
            },
        ],
    },
    {
        id: "steps",
        name: w("Các bước", "Steps"),
        purpose: w(
            "Một danh sách các bước, bấm vào bước nào thì hiện rubik của bước đó.",
            "A list of steps, where clicking a step shows its cube.",
        ),
        when: w(
            "Khi giới thiệu các bước của một cách giải mà không muốn bày hết rubik ra cùng lúc.",
            "To introduce the steps of a solve without showing all of the cubes at once.",
        ),
        result: w(
            "Rubik nằm bên phải danh sách. Trên màn hình hẹp, rubik mở ra ngay dưới bước được bấm.",
            "The cube stands to the right of the list. On a narrow screen it opens right below the step.",
        ),
        steps: [
            w(
                "Mở menu {@parts} trên thanh công cụ rồi chọn {@stepList}.",
                "Open the {@parts} menu in the toolbar and choose {@stepList}.",
            ),
            w("Viết tên và lời giải thích cho từng bước.", "Write a name and an explanation for each step."),
            w(
                "Bấm vào một bước, rồi bấm {@addCube} trong khung trống. Rubik đó thuộc về bước đang chọn.",
                "Click a step, then {@addCube} in the empty frame. That cube belongs to the step you clicked.",
            ),
            w("Bấm {@addStep} trong bảng bên cạnh để thêm bước.", "Click {@addStep} in the panel for one more."),
        ],
        samples: [
            {
                name: w("Đã xong", "Finished"),
                blocks: [
                    columns(
                        { order: "steps" },
                        step(
                            w("Bước đầu", "First"),
                            "red",
                            w("Bấm vào từng bước để đổi rubik.", "Click each step to change the cube."),
                            "R U R'",
                        ),
                        step(
                            w("Bước giữa", "Second"),
                            "green",
                            w("Mỗi bước có rubik riêng.", "Every step has a cube of its own."),
                            "U2 F' U F",
                        ),
                        step(
                            w("Bước cuối", "Last"),
                            "blue",
                            w("Màu của số lấy theo màu của tên.", "The number takes the colour of the name."),
                            "R2 U R2",
                        ),
                    ),
                ],
            },
            {
                name: w("Mới thêm", "Just added"),
                blocks: [columns({ order: "steps" }, ...[1, 2, 3].map(() => [title("", ""), text("", "")]))],
            },
        ],
        properties: [],
    },
    {
        id: "motion",
        name: w("Hiệu ứng", "Animation"),
        purpose: w(
            "Các phần trong cột hiện ra lần lượt khi người xem cuộn tới.",
            "The parts inside columns appear one after another as readers scroll to them.",
        ),
        when: w(
            "Khi thứ tự xuất hiện giúp người xem hiểu, ví dụ từng bước của một cách giải.",
            "When the order helps readers understand, such as the steps of a solve.",
        ),
        result: w(
            "Mỗi phần chỉ hiện dần một lần, trừ khi bạn bật {@repeats}.",
            "Each part animates once, unless you turn on {@repeats}.",
        ),
        steps: [
            w(
                "Bấm vào cột, chọn {@motionKind} rồi bấm {@playMotion}.",
                "Click the columns, choose a {@motionKind}, then click {@playMotion}.",
            ),
            w(
                "Mở {@advanced} để đổi độ trễ, nhịp chuyển động và chế độ chạy lại.",
                "Open {@advanced} to set the delay, the easing and whether it repeats.",
            ),
        ],
        samples: [
            {
                name: w("Trượt", "Slide"),
                blocks: [columns({ motion: { ...STILL, kind: "move" } }, part(1), part(2), part(3))],
            },
            {
                name: w("Phóng to", "Zoom"),
                blocks: [columns({ motion: { ...STILL, kind: "zoom", pace: "spring" } }, part(1), part(2), part(3))],
            },
            {
                name: w("Đếm số", "Counting"),
                blocks: [
                    columns(
                        { motion: { ...STILL, kind: "fade", counts: true } },
                        [text("24", "24", "big"), text("bài viết", "lessons", "caption")],
                        [text("310", "310", "big"), text("rubik", "cubes", "caption")],
                    ),
                ],
            },
            { name: w("Không", "None"), blocks: [columns({}, part(1), part(2))] },
        ],
        properties: propertiesOf(MOTION),
    },
    {
        id: "buttons",
        name: w("Nút bấm", "Buttons"),
        purpose: w(
            "Nút dẫn người xem tới việc nên làm tiếp theo.",
            "Buttons lead readers to what they should do next.",
        ),
        when: w(
            "Ở cuối bài, để dẫn sang trường hợp tiếp theo hoặc phần luyện tập.",
            "At the end of a lesson, to lead to the next case or to practice.",
        ),
        result: w("Người xem bấm vào nút là tới ngay trang đó.", "One click takes readers there."),
        steps: [
            w(
                "Chọn {@widget-buttons} trong menu {@parts}, rồi điền chữ và liên kết.",
                "Choose {@widget-buttons} in the {@parts} menu, then enter its text and link.",
            ),
            w(
                "Muốn có thêm nút bên cạnh, chọn {@widget-buttons} lần nữa khi nút đầu đang được chọn. Bấm vào nút nào trên trang thì bảng bên phải chỉnh nút đó.",
                "To add one beside it, choose {@widget-buttons} again while the first one is selected. The panel on the right always shows the button you click on the page.",
            ),
            w(
                "Chỉ dùng một nút {@button-filled} cho việc quan trọng nhất.",
                "Use only one {@button-filled} button, for the most important action.",
            ),
        ],
        samples: [
            {
                name: w("Ba kiểu", "Three styles"),
                blocks: [
                    widget("buttons", {
                        items: [
                            button("Bắt đầu", "Start", "filled", true),
                            button("Xem công thức", "See the algorithms", "outlined"),
                            button("Để sau", "Later", "plain"),
                        ],
                    }),
                ],
            },
            {
                name: w("Chữ bên trái", "Text on the left"),
                blocks: [widget("buttons", { items: [{ ...button("Bắt đầu", "Start", "filled"), align: "start" }] })],
            },
            { name: w("Mới thêm", "Just added"), blocks: [widget("buttons")] },
        ],
        properties: propertiesOf(BUTTON_FIELDS),
    },
    {
        id: "practice",
        name: w("Luyện nhận biết", "Recognition practice"),
        purpose: w(
            "Hỏi người xem về các rubik trong một bài, để họ nhận ra trường hợp nhanh hơn.",
            "Quizzes readers on the cubes of a lesson, so they recognise the cases faster.",
        ),
        when: w(
            "Sau một bài có nhiều trường hợp dễ nhầm, ví dụ các nhóm CMLL.",
            "After a lesson with cases that are easy to mix up, such as the CMLL groups.",
        ),
        result: w(
            "Trang hỏi lần lượt từng rubik, báo đúng hay sai và nhắc cách nhận biết.",
            "The page asks about one cube at a time, shows whether the answer is correct and reminds readers how to recognise the case.",
        ),
        steps: [
            w("Chọn bài để lấy rubik.", "Choose the lesson that the cubes come from."),
            w(
                "Đánh dấu những đáp án muốn hỏi. Đáp án là tiêu đề hoặc tên rubik trong bài đó.",
                "Tick the answers to include. They are the headings or cube titles of that lesson.",
            ),
            w(
                "Mở từng đáp án để đổi chữ trên nút và thêm cách nhận biết.",
                "Open an answer to change its text and add how to recognise it.",
            ),
        ],
        samples: [
            { name: w("Mới thêm", "Just added"), blocks: [widget("practice")] },
            { name: w("Chưa chọn bài", "No lesson chosen"), blocks: [widget("practice", { sets: [{}] })] },
        ],
        properties: propertiesOf(WIDGETS.practice),
    },
    {
        id: "solving",
        name: w("Luyện giải từng phần", "Solving practice"),
        purpose: w(
            "Cho người xem một scramble để giải một phần của rubik với số bước xoay ít nhất.",
            "Gives readers a scramble, so they solve a part of the cube in as few moves as possible.",
        ),
        when: w(
            "Sau một bài về cách ghép khối, khi người xem cần tự tìm lời giải.",
            "After a lesson on building blocks, when readers should find solutions of their own.",
        ),
        result: w(
            "Người xem chọn mục tiêu và độ khó, tự giải rồi xem mọi lời giải ngắn nhất.",
            "Readers choose a goal and a difficulty, solve it on their own and then see every shortest solution.",
        ),
        steps: [
            w(
                "Thêm một mục tiêu, rồi ghi các viên cần giải, ví dụ DL FL DFL.",
                "Add a goal and list the pieces to solve, such as DL FL DFL.",
            ),
            w(
                "Nếu có viên đã giải sẵn, ghi chúng vào ô {@goalPlaced}.",
                "If some pieces are solved from the start, list them in {@goalPlaced}.",
            ),
            w(
                "Ghi các bước xoay được dùng và chọn độ khó thấp nhất, cao nhất.",
                "List the moves to use, then choose the easiest and the hardest difficulty.",
            ),
        ],
        samples: [
            {
                name: w("Một khối vuông", "A square"),
                blocks: [
                    widget("solving", {
                        goals: [
                            {
                                name: { vi: "Khối vuông", en: "Square" },
                                pieces: "DL FL DFL",
                                moves: "U D L R F B",
                                least: 1,
                                most: 6,
                            },
                        ],
                    }),
                ],
            },
            { name: w("Mới thêm", "Just added"), blocks: [widget("solving")] },
        ],
        properties: propertiesOf(WIDGETS.solving),
    },
    {
        id: "favourites",
        name: w("Công thức yêu thích", "Favourites"),
        purpose: w(
            "Hiện các công thức mà người xem đã đánh dấu sao. Danh sách được lưu trên thiết bị của họ.",
            "Shows the algorithms a reader has starred. The list is kept on their own device.",
        ),
        when: w("Ở trang mà người xem hay mở lại để ôn.", "On a page that readers come back to for review."),
        result: w(
            "Mỗi người thấy danh sách của riêng mình. Nếu chưa đánh dấu sao công thức nào, trang chỉ cách thêm.",
            "Each reader sees their own list. If it is empty, the page explains how to add favourites.",
        ),
        steps: [w("Thêm phần này vào trang. Không cần điền gì.", "Add it to a page. There is nothing to fill in.")],
        samples: [{ name: w("Mặc định", "Default"), blocks: [widget("favourites")] }],
        properties: [],
    },
    {
        id: "continue",
        name: w("Đọc tiếp", "Continue reading"),
        purpose: w(
            "Đưa người xem về bài và phần họ đang đọc dở. Chỗ đọc được lưu trên thiết bị của họ.",
            "Leads readers back to the lesson and the part where they stopped. The place is kept on their own device.",
        ),
        when: w("Ở trang chủ, ngay dưới phần mở đầu.", "On the home page, right below its opening."),
        result: w(
            "Người mới thấy bài đầu tiên trong danh sách. Người quay lại thấy bài đọc gần nhất.",
            "Somebody new sees the first lesson of the list. Somebody who comes back sees the one they read last.",
        ),
        steps: [w("Thêm phần này vào trang. Không cần điền gì.", "Add it to a page. There is nothing to fill in.")],
        samples: [{ name: w("Mặc định", "Default"), blocks: [widget("continue")] }],
        properties: [],
    },
    {
        id: "picture",
        name: w("Hình ảnh", "Pictures"),
        purpose: w(
            "Hình cho thấy những gì rubik không thể hiện được, như cách đặt ngón tay.",
            "A picture shows what the cube cannot, such as finger placement.",
        ),
        when: w(
            "Khi cần cho thấy bàn tay, dụng cụ hoặc một chiếc rubik thật.",
            "To show hands, a tool or a real cube.",
        ),
        result: w(
            "Hình tự thu nhỏ cho vừa màn hình và chỉ tải khi người xem sắp cuộn tới.",
            "The picture scales to fit the screen and only loads when readers are about to reach it.",
        ),
        steps: [
            w(
                "Bấm nút {@picture}, kéo tệp vào bài, hoặc dán hình đã sao chép.",
                "Click the {@picture} button, drop a file onto the lesson, or paste a copied picture.",
            ),
            w("Viết {@alt} cho người không nhìn thấy hình.", "Write the {@alt} for people who do not see the picture."),
        ],
        samples: [],
        properties: [
            { label: "size", values: [...IMAGE_SIZES, "full"] },
            { label: "alt", values: ["kind-words"] },
            { label: "align", values: ["align-start", "align-center", "align-end"] },
        ],
    },
    {
        id: "embed",
        name: w("Nhúng", "Embeds"),
        purpose: w("Đưa một video hoặc một trang web vào giữa bài.", "Puts a video or a website inside a lesson."),
        when: w(
            "Khi đã có video quay cách xoay, hoặc một công cụ có sẵn trên trang web khác.",
            "When there is already a video of the finger tricks, or a tool on another website.",
        ),
        result: w(
            "Video hoặc trang web hiện ngay trong bài và chỉ tải khi người xem cuộn tới.",
            "The video or website appears inside the lesson and only loads when readers scroll to it.",
        ),
        steps: [w("Bấm {@embedShort} rồi dán liên kết.", "Click {@embedShort} and paste a link.")],
        samples: [
            {
                name: w("Trang web", "Website"),
                blocks: [{ type: "embed", src: "https://example.com/", openUrl: "" }],
            },
        ],
        properties: [{ label: "embedLink", values: ["kind-website"], isRequired: true }],
    },
    {
        id: "values",
        name: w("Số liệu", "Site numbers"),
        purpose: w(
            "Chèn một con số do trang web tự đếm nên luôn đúng.",
            "Inserts a number that the site counts itself, so it is always up to date.",
        ),
        when: w(
            "Khi muốn nói trang có bao nhiêu bài hoặc bao nhiêu rubik.",
            "To mention how many lessons or cubes the site has.",
        ),
        result: w("Con số tự cập nhật mỗi khi có bài được đăng.", "The number updates whenever a lesson is published."),
        steps: [
            w(
                "Đặt con trỏ vào chỗ cần chèn, mở menu {@parts} rồi chọn số liệu.",
                "Place the cursor in the text, open the {@parts} menu and choose a number.",
            ),
        ],
        samples: [
            {
                name: w("Trong câu", "In a sentence"),
                blocks: SITE_VALUES.map((name): LessonBlock => ({
                    type: "paragraph",
                    look: null,
                    vi: [run("Trang này có: "), run(PLACEHOLDER, { value: name })],
                    en: [run("This site has: "), run(PLACEHOLDER, { value: name })],
                })),
            },
        ],
        properties: [
            {
                label: "siteValues",
                values: SITE_VALUES.map((name): StudioKey => `value-${name}`),
            },
        ],
        isInText: true,
    },
    {
        id: "page",
        name: w("Tùy chọn của bài", "Lesson options"),
        purpose: w(
            "Tên trong menu, người viết và các thành phần quanh nội dung.",
            "The name in the menu, the authors and the elements around the content.",
        ),
        when: w(
            "Khi tên bài quá dài so với menu, hoặc khi trang cần rộng hơn hay hẹp hơn.",
            "When a name is too long for the menu, or a page should be wider or narrower.",
        ),
        result: w(
            "Chỉ trang này thay đổi. Các bài khác giữ nguyên.",
            "Only this page changes. Other lessons stay the same.",
        ),
        steps: [
            w(
                "Bấm vào chữ trong bài. Bảng bên cạnh hiện ba tab {@general}, {@display} và {@credits}.",
                "Click any text in the lesson. The panel shows the tabs {@general}, {@display} and {@credits}.",
            ),
            w(
                "Đang chọn một rubik hay một cột thì bấm {@level-page} ở đầu bảng.",
                "While a cube or a column is selected, click {@level-page} at the top of the panel.",
            ),
        ],
        samples: [
            {
                name: w("Mặc định", "Default"),
                blocks: [title("Một mục", "A part", 2), text("Nội dung của trang.", "What the page is about.")],
            },
        ],
        properties: [
            ...onTab(
                "general",
                { label: "menuName", values: ["kind-words"], isRequired: true },
                {
                    label: "shareText",
                    values: ["kind-text"],
                    about: w(
                        "Không có ở trang chủ, vì trang chủ dùng mô tả chung của cả trang web.",
                        "Not on the home page, which goes by the description of the whole site.",
                    ),
                },
                {
                    label: "sectionColor",
                    values: ["moreColors", "ownColor"],
                    about: w(
                        "Chỉ có ở mục chính. Các bài con dùng chung màu đó.",
                        "Main items only. Lessons inside share it.",
                    ),
                },
            ),
            ...onTab("display", ...PAGE_PARTS.map((part) => ({ ...switched(`part-${part}`), about: PARTS[part] })), {
                label: "pageWidth",
                values: [...PAGE_WIDTHS.map((width): StudioKey => `width-${width}`), "width-wide"],
                about: w("Chỉ có khi tắt {@part-lists}.", "Only while {@part-lists} is off."),
            }),
            ...onTab("credits", ...propertiesOf(CREDITS)),
        ],
        isPage: true,
    },
    {
        id: "blocks",
        name: w("Khối nội dung", "Blocks"),
        purpose: w(
            "Mỗi đoạn chữ, rubik hay hình là một khối mà bạn thêm, di chuyển và nhân bản được.",
            "Every paragraph, cube or picture is a block that you can add, move and duplicate.",
        ),
        when: w(
            "Khi muốn chèn một phần vào giữa bài, hoặc đổi thứ tự các trường hợp.",
            "To add something in the middle of a lesson, or to reorder cases.",
        ),
        result: w(
            "Khối tới chỗ mới cùng mọi thiết lập của nó.",
            "The block goes to its new place with all its settings.",
        ),
        steps: [
            w(
                "Đưa chuột tới một khối. Hai nút hiện ra ở bên trái: dấu cộng và sáu chấm.",
                "Point at a block. Two buttons appear at its left: a plus and six dots.",
            ),
            w("Bấm dấu cộng để thêm một khối bên dưới.", "Click the plus to add a block below."),
            w(
                "Kéo sáu chấm tới chỗ mới, các khối khác tự nhường chỗ. Bấm vào sáu chấm để mở menu.",
                "Drag the dots to a new place, and the other blocks make room. Click them for the menu.",
            ),
        ],
        samples: [],
        properties: [
            {
                label: "addBelow",
                values: [
                    "newText",
                    "newHeading",
                    "newBullets",
                    "newNumbers",
                    "cube",
                    "picture",
                    "embedShort",
                    "columns",
                    "stepList",
                    ...Object.keys(WIDGETS).map((kind) => `widget-${kind as WidgetKind}` as const),
                ],
            },
            { label: "blockMenu", values: ["moveUp", "moveDown", "duplicate", "splitRow", "joinRow", "remove"] },
        ],
    },
    {
        id: "languages",
        name: w("Hai ngôn ngữ", "Two languages"),
        purpose: w(
            "Mỗi bài có bản tiếng Việt và bản tiếng Anh, dùng chung rubik, hình và bố cục.",
            "Each lesson has a Vietnamese and an English version that share cubes, pictures and layout.",
        ),
        when: w("Sau khi viết xong bản tiếng Việt.", "Once the Vietnamese text is finished."),
        result: w(
            "Người xem đổi ngôn ngữ ngay trên trang và vẫn ở đúng chỗ đang đọc.",
            "Readers switch the language on the page and stay where they are.",
        ),
        steps: [
            w(
                "Bấm VI hoặc EN ở phía trên. Cả bài và giao diện Studio đổi theo.",
                "Click VI or EN at the top. The lesson and Studio itself both change.",
            ),
            w("Gõ bản dịch thay cho chữ đang được đánh dấu.", "Type the translation over the text that is marked."),
        ],
        samples: [],
        properties: [],
    },
    {
        id: "lessons",
        name: w("Danh sách bài", "Lesson list"),
        purpose: w(
            "Tất cả các trang, theo đúng thứ tự người xem thấy trong menu.",
            "All pages, in the same order as the menu on the site.",
        ),
        when: w("Khi mở hoặc tạo một bài.", "To open or create a lesson."),
        result: w(
            "Bài mới là bản nháp. Người xem chưa thấy cho tới khi bài được đăng.",
            "A new lesson is a draft. Readers do not see it until it is published.",
        ),
        steps: [
            w(
                "Bấm dấu cộng cạnh dòng {@lessons}, đặt tên và chọn vị trí trong ô {@under}.",
                "Click the plus next to {@lessons}, enter a name and choose a {@under}.",
            ),
            w(
                "Bấm dấu {@fold} ở cuối một dòng để ẩn các bài con. Nút ba gạch ở góc trên bên trái ẩn cả danh sách.",
                "Click {@fold} at the end of a row to hide the lessons inside. The button with three lines at the top left hides the whole list.",
            ),
            forAdmins(
                w(
                    "Kéo một bài lên hoặc xuống để đổi thứ tự. Bạn cũng có thể mở bài rồi bấm các mũi tên cạnh tên bài.",
                    "Drag a lesson up or down to reorder it, or open it and use the arrows next to its name.",
                ),
            ),
            w(
                "Để xóa, bấm vào chữ trong bài rồi chọn {@removeLesson} trong bảng bên cạnh. Biên tập viên chỉ xóa được bài do mình tạo, khi bài chưa lên trang và chưa ai khác sửa.",
                "To delete a lesson, click any text in it and choose {@removeLesson} in the panel. Editors can only delete their own lessons that are not published and that nobody else has changed.",
            ),
        ],
        samples: [],
        properties: [
            { label: "name-vi", values: ["kind-text"], isRequired: true },
            { label: "name-en", values: ["kind-text"] },
            { label: "under", values: ["kind-lesson"] },
        ],
    },
    {
        id: "publish",
        name: w("Lưu và đăng", "Saving and publishing"),
        purpose: w(
            "Lưu để giữ một bản nháp mà cả nhóm thấy. Quản trị viên đăng bản đó lên trang web.",
            "Save keeps a draft for the team. An administrator publishes it on the site.",
        ),
        when: w(
            "Lưu bất cứ lúc nào. Trước khi đăng, cần xem lại rubik, công thức và nội dung.",
            "Save at any time. Before a lesson is published, check its cubes, algorithms and text.",
        ),
        result: w(
            "Trạng thái ở phía trên là {@unsaved}, rồi {@draft} khi đã lưu. Biên tập viên thấy {@waiting}, tức là bản nháp đang đợi quản trị viên đăng. Khi được đăng, trạng thái đổi sang {@goingOnline}, rồi {@online}.",
            "The status at the top says {@unsaved}, then {@draft} once it is saved. Editors see {@waiting}, which means that the draft waits for an administrator to publish it. After that it says {@goingOnline}, then {@online}.",
        ),
        steps: [
            w(
                "Bấm {@save}, hoặc để Studio tự lưu sau khi bạn ngừng sửa 10 giây hay mở trang khác. Bản nháp gồm cả tiếng Việt và tiếng Anh.",
                "Click {@save}, or let Studio save 10 seconds after your last change or when you open another page. The draft includes both languages.",
            ),
            forAdmins(
                w(
                    "Bấm {@review}. Bật {@changes} để thấy các điểm khác với bản đang có trên trang web.",
                    "Click {@review}. Turn on {@changes} to see what differs from the published version.",
                ),
            ),
            forAdmins(w("Kiểm tra bản xem trước rồi bấm {@publish}.", "Check the preview, then click {@publish}.")),
            forAdmins(
                w(
                    "Muốn đăng mọi bản nháp cùng lúc, bấm {@publishAll} ở cuối danh sách bài.",
                    "To publish every draft at once, click {@publishAll} at the end of the lesson list.",
                ),
            ),
        ],
        samples: [],
        properties: [],
    },
    {
        id: "reports",
        name: w("Phản hồi", "Reader reports"),
        purpose: w(
            "Gom những lỗi và góp ý mà người xem gửi từ trang web vào một chỗ.",
            "Collects the mistakes and suggestions that readers send from the site.",
        ),
        when: w(
            "Khi có số bên cạnh {@reports} trong danh sách, tức là còn phản hồi chưa xong.",
            "When a number stands beside {@reports} in the list, which counts the open reports.",
        ),
        result: w(
            "Phản hồi đã xử lý chuyển sang mục {@settled} với mọi người trong Studio. Người xem không nhận được trả lời vì họ không để lại email.",
            "A report you deal with moves to {@settled} for everyone in Studio. Readers get no reply, because they leave no email.",
        ),
        steps: [
            w(
                "Bấm {@reports} ở cuối danh sách, rồi bấm vào tên bài để mở bài cần sửa.",
                "Click {@reports} at the end of the list, then click the lesson to open it.",
            ),
            w(
                "Sửa bài. Khi bản sửa đã lên trang, bấm {@settle}. Bấm nhầm thì vào mục {@settled} và chọn {@reopen}.",
                "Fix the lesson. Once the fix is online, click {@settle}. To take that back, go to {@settled} and click {@reopen}.",
            ),
            w(
                "Muốn đặt thêm chỗ gửi, chẳng hạn ở trang liên hệ, hãy thêm một nút và chọn {@reportForm} làm liên kết.",
                "For another way to send one, such as on a contact page, add a button and choose {@reportForm} as its link.",
            ),
        ],
        samples: [],
        properties: [{ label: "reports", values: ["stillOpen", "settled"] }],
    },
    {
        id: "stats",
        name: w("Thống kê", "Statistics"),
        purpose: w(
            "Cho biết trang nào được xem nhiều và bài nào còn việc cần làm.",
            "Shows which pages are read most and which lessons still need work.",
        ),
        when: w("Khi chọn bài để sửa tiếp theo.", "When you choose which lesson to work on next."),
        result: w(
            "Tab {@statsLessons} đếm theo bản nháp mới nhất. Mở lại {@stats} để thấy số mới.",
            "The {@statsLessons} tab counts the newest drafts. Open {@stats} again for new numbers.",
        ),
        steps: [
            w(
                "Bấm {@stats} ở cuối danh sách. Tab {@statsReaders} có quốc gia, thiết bị và số người xem từng trang.",
                "Click {@stats} at the end of the list. The {@statsReaders} tab has countries, devices and the readers of each page.",
            ),
            w(
                "Trong tab {@statsLessons}, bấm một mục như {@lack-draft} để chỉ xem các trang đó. Bấm tên cột để sắp xếp.",
                "In the {@statsLessons} tab, click one such as {@lack-draft} to list only those pages. Click a column name to sort.",
            ),
            w("Bấm tên trang để mở trang đó.", "Click the name of a page to open it."),
        ],
        samples: [],
        properties: [
            {
                label: "statsLessons",
                values: ["lack-report", "lack-draft", "lack-translation", "lack-content", "lack-description"],
            },
        ],
    },
    {
        id: "tasks",
        name: w("Việc cần làm", "To-do"),
        purpose: w(
            "Giữ ghi chú về những việc cần làm ở một chỗ cho cả nhóm.",
            "Keeps notes of what there is to do in one place for the whole team.",
        ),
        when: w(
            "Khi thấy một việc cần làm mà bạn chưa làm ngay, hoặc muốn nhờ người khác.",
            "When you notice something to do that you leave for later or for somebody else.",
        ),
        result: w(
            "Mọi người trong Studio thấy việc đó cùng tên người ghi. Con số bên cạnh {@tasks} là số việc chưa xong.",
            "Everybody in Studio sees it with the name of who wrote it. The number beside {@tasks} counts what is left.",
        ),
        steps: [
            w(
                "Bấm {@tasks} ở cuối danh sách, viết ghi chú rồi bấm {@taskAdd}.",
                "Click {@tasks} at the end of the list, write the note and click {@taskAdd}.",
            ),
            w(
                "Nếu ghi chú nói về bài đang mở, hãy đánh dấu ô ngay dưới. Người khác bấm vào tên bài để mở bài đó.",
                "Tick the box below it when the note is about the open lesson. Others open that lesson by its name.",
            ),
            w(
                "Làm xong thì bấm {@settle}. Việc chuyển sang mục {@settled} và có thể mở lại bằng {@reopen}.",
                "Click {@settle} once it is done. It moves to {@settled}, where {@reopen} takes it back.",
            ),
        ],
        samples: [],
        properties: [{ label: "tasks", values: ["stillOpen", "settled"] }],
    },
    {
        id: "people",
        name: w("Làm cùng nhau", "Working together"),
        purpose: w(
            "Cho biết ai đang trực tuyến, họ ở bài nào và đang sửa khối nào.",
            "Shows who is online, which lesson they are in and which block they are editing.",
        ),
        when: w("Khi hai người cùng soạn một phần.", "When two people write the same part."),
        result: w(
            "Nếu hai người sửa hai chỗ khác nhau, Studio giữ cả hai. Nếu cùng một chỗ, Studio hỏi bạn muốn giữ bản nào.",
            "When two people edit different places, both changes are kept. When they edit the same place, Studio asks which version to keep.",
        ),
        steps: [
            w(
                "Bấm vào các ảnh đại diện ở phía trên để xem ai đang ở đâu. Bấm vào một người để tới chỗ họ đang sửa.",
                "Click the avatars at the top to see where everyone is. Click a person to go to the block they are in.",
            ),
            forAdmins(
                w(
                    "Trong menu đó, chọn {@people} để thêm thành viên, đổi vai trò, đặt lại mật khẩu, tạm khóa hoặc xóa một người.",
                    "In the same menu, choose {@people} to add, suspend or delete a person, change a role or reset a password.",
                ),
            ),
        ],
        samples: [],
        properties: [
            forAdmins({
                label: "role",
                values: ["editor", "publisher"],
                about: w(
                    "{@editor} viết bài và lưu nháp. {@publisher} còn đăng, sắp xếp, xóa bài và quản lý thành viên.",
                    "{@editor} writes lessons and saves drafts. {@publisher} also publishes, reorders and deletes them, and manages people.",
                ),
            } satisfies Property),
        ],
    },
    {
        id: "account",
        name: w("Tài khoản và cài đặt", "Account and settings"),
        purpose: w(
            "Tên hiển thị, mật khẩu và những cài đặt chỉ dành cho Studio của bạn.",
            "Your display name, your password and the settings of your own Studio.",
        ),
        when: w(
            "Khi mới vào lần đầu, khi muốn đổi mật khẩu, hoặc khi muốn màu rubik giống chiếc bạn đang dùng.",
            "On your first visit, to change your password, or to match the colours to the cube you own.",
        ),
        result: w(
            "Thay đổi có hiệu lực ngay. Màu rubik và mục {@prefs-editing} theo tài khoản của bạn sang máy khác. Phần còn lại chỉ áp dụng trên máy này.",
            "Changes apply at once. The colours of the cube and {@prefs-editing} follow your account to other computers. The rest applies to this computer only.",
        ),
        steps: [
            w(
                "Bấm vào ảnh đại diện của bạn, chọn {@prefs-account} rồi điền {@ownName} để mọi người nhận ra bạn.",
                "Click your avatar, choose {@prefs-account} and enter your {@ownName}, so others can recognise you.",
            ),
            w(
                "Bấm {@preferences} ở cuối danh sách bài. Trong mục {@prefs-cubes}, bạn chọn màu cho từng mặt của rubik.",
                "Click {@preferences} below the lesson list. Under {@prefs-cubes} you can choose a colour for each face.",
            ),
            w(
                "Trong mục {@prefs-keys}, bạn xem và đổi được mọi phím tắt. Rê chuột lên một nút cũng thấy phím tắt của nút đó.",
                "Under {@prefs-keys} you can see and change every shortcut. Pointing at a button shows its shortcut as well.",
            ),
            w(
                "Trên máy dùng chung, hãy chọn {@signOut} khi xong việc.",
                "On a shared computer, choose {@signOut} when you are done.",
            ),
        ],
        samples: [],
        properties: [],
    },
    {
        isForAdmins: true,
        id: "site",
        name: w("Menu và chân trang", "Menu and footer"),
        purpose: w(
            "Các liên kết có mặt trên mọi trang, ngoài danh sách bài.",
            "The links that stand on every page beside the lessons.",
        ),
        when: w(
            "Khi thêm một trang ngoài các bài học, ví dụ trang luyện tập hoặc liên hệ.",
            "When you add a page beside the lessons, such as one for practice or contact.",
        ),
        result: w("Mọi trang đổi cùng lúc sau khi đăng.", "Every page changes at once after publishing."),
        steps: [
            w(
                "Mở {@page-site} ngay dưới danh sách bài, sửa các ô rồi lưu và đăng như một bài.",
                "Open {@page-site} right below the lessons, edit the fields, then save and publish as you would a lesson.",
            ),
        ],
        samples: [],
        properties: propertiesOf(SETTINGS.site),
    },
];

/** Returns the last part of the address of a topic, which follows its name. */
export const slugOf = ({ name }: Pick<Entry, "name">): string => slug(name[SOURCE]);

/** Returns where the guide explains something, or leads through the first lesson. */
export function guideAt(topic?: Topic): string {
    const entry = ENTRIES.find(({ id }) => id === topic);

    return `${OWN_PAGES.guide}/${entry ? slugOf(entry) : FIRST}`;
}

/** The topics by where their controls are, so what shares a panel or a bar stands together. */
export const CHAPTERS: { name: Localized<string>; topics: Topic[] }[] = [
    { name: w("Thanh công cụ", "Toolbar"), topics: ["text", "link", "list", "values"] },
    { name: w("Bảng rubik", "Cube panel"), topics: ["cube", "arrow"] },
    { name: w("Bảng cột", "Column panel"), topics: ["columns", "steps", "motion"] },
    {
        name: w("Thành phần khác", "Other parts"),
        topics: ["picture", "embed", "buttons", "practice", "solving", "favourites", "continue"],
    },
    { name: w("Cả bài", "Whole lesson"), topics: ["page", "blocks", "languages", "publish"] },
    { name: w("Studio", "Studio"), topics: ["lessons", "tasks", "reports", "stats", "people", "account", "site"] },
];
