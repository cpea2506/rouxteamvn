// Made-up lessons for the tests and for people without access to the database.
import { STILL } from "../../src/lib/content/motion.ts";
import { SETTING_NAMES, type Settings } from "../../src/lib/content/settings.ts";
import {
    LOOKS,
    PAGE_PARTS,
    type Align,
    type CubeFields,
    type HeadingLevel,
    type Look,
    type PageLayout,
    type Run,
    type SiteValue,
} from "../../src/lib/content/types.ts";
import { PLACEHOLDER } from "../../src/lib/content/values.ts";
import type { Widget } from "../../src/lib/content/widgets.ts";
import type { Localized } from "../../src/lib/types.ts";
import { HOME, type CubeBlock, type LessonBlock, type Words } from "../../src/studio/lessons.ts";
import { checked } from "../../src/studio/server/rules.ts";
import { checkedSetting } from "../../src/studio/server/settings.ts";
import type { Picture, PublishedLesson, PublishedSetting } from "./published.ts";

const CREATED = "2026-01-01 00:00:00";
const PICTURE = "sample.png";
const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

export const samplePictures: Picture[] = [{ file: PICTURE, bytes: Buffer.from(PIXEL, "base64") }];

const words = (vi: string, en: string | null = null): Words => ({
    vi: [{ text: vi }],
    en: en === null ? null : [{ text: en }],
});

const heading = (id: string, vi: string, en: string | null = null, level: HeadingLevel = 2): LessonBlock => ({
    type: "heading",
    level,
    id,
    ...words(vi, en),
});

const paragraph = (vi: string, en: string | null = null, look: Look | null = null): LessonBlock => ({
    type: "paragraph",
    look,
    ...words(vi, en),
});

const cube = (id: string, fields: CubeFields): CubeBlock => ({ type: "cube", id, fields, titles: {} });

/** Edges of the top layer, which are of no interest while the corners are solved. */
const TOP_EDGES = "UF UR UB UL FU RU BU LU";

const grid = (...cubes: CubeBlock[]): LessonBlock => ({ type: "grid", cubes });

const picture = (align?: Align): LessonBlock => ({
    type: "image",
    file: PICTURE,
    alt: { vi: "Ảnh mẫu", en: "Sample picture" },
    size: "small",
    ...(align ? { align } : {}),
});

const both = (vi: string, en = ""): Localized<string> => ({ vi, en });

const widget = (part: Widget): LessonBlock => ({ type: "widget", ...part });

const intro = (name: string): LessonBlock[] => [
    paragraph(`Bài mẫu về ${name}.`, `A sample lesson about ${name}.`),
    heading("vi-du", "Ví dụ", "Example"),
];

/** One of every block, so the tests and the editor meet them all. */
const everyBlock: LessonBlock[] = [
    ...intro("mọi loại nội dung"),
    ...LOOKS.map((look) => paragraph(`1. Đoạn kiểu ${look}`, `1. A ${look} paragraph`, look)),
    {
        type: "paragraph",
        look: null,
        vi: [
            { text: "Chữ " },
            { text: "đậm", bold: true },
            { text: ", " },
            { text: "nghiêng", italic: true },
            { text: ", " },
            { text: "có màu", color: "purple" },
            { text: " và " },
            { text: "liên kết", href: "/fb/ghep-canh" },
        ],
        en: null,
    },
    { type: "list", ordered: false, start: 1, items: [words("Một", "One"), words("Hai")] },
    {
        type: "list",
        ordered: true,
        start: 3,
        items: [{ ...words("Ba", "Three"), children: { ordered: false, items: [words("Bên trong", "Inside")] } }],
    },
    picture(),
    { type: "embed", src: "https://www.youtube-nocookie.com/embed/aaaaaaaaaaa", openUrl: "" },
    { type: "embed", src: "https://cubegrass.appspot.com/block_trainer/", openUrl: "" },
    { type: "paragraph", look: "note", color: "teal", ...words("Ghi chú có màu", "A coloured note") },
    grid(cube("fb-khoi-vuong-c1", { alg: "R U R'" }), cube("fb-khoi-vuong-c2", { alg: "F' U F" })),
    grid(cube("fb-khoi-vuong-c4", { size: "4", alg: "Rr U2 r' Uw2", hide: "UFr" })),
    grid(cube("fb-khoi-vuong-c3", { title: "Hàng mới", alg: "*r U2 r' | r U2' r'", hide: "UFR" })),
    {
        type: "columns",
        widths: [2, 1],
        look: "card",
        places: ["center", "center"],
        columns: [
            { blocks: [heading("trong-cot", "Trong cột", "In a column"), paragraph("Bên trái", "On the left")] },
            { blocks: [grid(cube("fb-khoi-vuong-c5", { alg: "L U L'" }))] },
        ],
    },
    { ...paragraph("Ở giữa", "In the middle"), align: "center" } as LessonBlock,
    widget({ kind: "divider", data: {} }),
];

const columns = (...inner: LessonBlock[][]): LessonBlock => ({
    type: "columns",
    widths: inner.map(() => 1),
    columns: inner.map((blocks) => ({ blocks })),
});

const value = (name: SiteValue): Run => ({ text: PLACEHOLDER, value: name });

const total = (name: SiteValue, vi: string, en: string): LessonBlock[] => [
    { type: "paragraph", look: "big", align: "center", vi: [value(name)], en: null },
    { ...paragraph(vi, en, "caption"), align: "center" } as LessonBlock,
];

/** The pages that are more than a lesson, built from the same blocks. */
const home: LessonBlock[] = [
    {
        type: "columns",
        widths: [1, 1],
        look: "stage",
        places: ["end", "center"],
        motion: { ...STILL, kind: "move" },
        columns: [
            {
                blocks: [
                    paragraph("Trang mẫu", "Sample site", "kicker"),
                    heading("mo-dau", "Phương pháp mẫu", "Sample method", 1),
                    paragraph("Lời giới thiệu mẫu.", "A sample introduction.", "lead"),
                    widget({
                        kind: "buttons",
                        data: {
                            items: [
                                {
                                    label: both("Học", "Learn"),
                                    href: "/tongquan",
                                    style: "filled",
                                    hasArrow: true,
                                    align: "center",
                                },
                                {
                                    label: both("Công thức", "Algorithms"),
                                    href: "/cmll/all-cmll",
                                    style: "outlined",
                                    hasArrow: false,
                                    align: "center",
                                },
                            ],
                        },
                    }),
                ],
            },
            {
                blocks: [
                    grid(
                        cube("home-c1", {
                            alg: "U R | U' R'",
                            steps: "true",
                            names: "Một | Hai",
                            scramble: "R U R' U'",
                            hidesScramble: "true",
                            plays: "true",
                            frame: "none",
                        }),
                    ),
                    paragraph("Lời giải mẫu.", "A sample solve.", "caption"),
                ],
            },
        ],
    },
    columns(
        total("pages", "bài viết", "lessons"),
        total("cubes", "rubik", "cubes"),
        total("cases", "trường hợp", "cases"),
    ),
    heading("cac-buoc", "Các bước", "Steps"),
    {
        type: "columns",
        order: "steps",
        widths: [1, 1],
        columns: [
            {
                blocks: [
                    heading("buoc-fb", "FB", null, 3),
                    paragraph("Khối trái.", "The left block."),
                    grid(cube("home-c2", { alg: "L U L'", frame: "ground" })),
                ],
            },
            {
                blocks: [
                    heading("buoc-lse", "LSE", null, 3),
                    paragraph("Sáu cạnh cuối.", "The last six edges."),
                    grid(cube("home-c3", { alg: "M' U M", frame: "ground" })),
                ],
            },
        ],
    },
];

const contact: LessonBlock[] = [
    heading("lien-he", "Liên hệ", "Contact", 1),
    paragraph("Trang liên hệ mẫu.", "A sample contact page.", "lead"),
    columns(
        [paragraph("NM", null, "badge"), paragraph("Người Mẫu", null, "label"), paragraph("Viết bài.", "Writes.")],
        [picture("center")],
    ),
    {
        type: "paragraph",
        look: "caption",
        vi: [{ text: "Cập nhật: " }, value("updated")],
        en: [{ text: "Updated: " }, value("updated")],
    },
];

const practice: LessonBlock[] = [
    paragraph("Chọn nhóm đúng.", "Choose the right group.", "lead"),
    widget({
        kind: "practice",
        data: {
            sets: [
                {
                    source: "cmll/all-cmll",
                    name: both("", ""),
                    question: both("Đây là nhóm nào?", "Which group is this?"),
                    groups: [
                        { name: "T", label: both("", ""), hint: both("Hai ô vàng cạnh nhau.", "Two yellow stickers.") },
                        { name: "S", label: both("Sune", "Sune"), hint: both("", "") },
                    ],
                },
            ],
            right: both("", ""),
            wrong: both("", ""),
            next: both("", ""),
            showsScore: true,
        },
    }),
];

/** Leaves only the page itself, without the menus and lists of a lesson. */
const ALONE: PageLayout = { width: "medium", hides: [...PAGE_PARTS] };

const LESSONS: [path: string, vi: string, en: string, blocks: LessonBlock[], layout?: PageLayout][] = [
    [HOME, "Trang chủ", "Home", home, ALONE],
    ["tongquan", "Tổng quan", "Overview", intro("Roux")],
    ["fb", "FB", "FB", [...intro("FB"), grid(cube("fb-c1", { alg: "L U L'" }))]],
    ["fb/khoi-vuong", "Khối vuông", "Square", everyBlock],
    [
        "fb/ghep-canh",
        "Ghép cạnh",
        "Pairing",
        [...intro("ghép cạnh"), grid(cube("fb-ghep-canh-c1", { alg: "U R U'" })), paragraph("Hết.")],
    ],
    ["sb", "SB", "SB", [...intro("SB"), grid(cube("sb-c1", { alg: "R U R'" }))]],
    ["cmll", "CMLL", "CMLL", intro("CMLL")],
    [
        "cmll/all-cmll",
        "Tổng hợp CMLL",
        "All CMLL",
        [
            heading("t", "T"),
            grid(cube("cmll-all-cmll-f1", { alg: "R U R' U' R' F R F'", hide: TOP_EDGES })),
            heading("s", "S"),
            grid(cube("cmll-all-cmll-f2", { alg: "R U R' U R U2 R'", hide: TOP_EDGES })),
        ],
    ],
    ["lse", "LSE", "LSE", [...intro("LSE"), grid(cube("lse-c1", { alg: "M' U M'" }))]],
    ["oh", "OH", "OH", intro("OH")],
    ["nangcao", "Nâng cao", "Advanced", intro("Advanced")],
    ["contact", "Liên hệ", "Contact", contact, ALONE],
    ["practice", "Luyện tập", "Practice", practice, { hides: PAGE_PARTS.filter((part) => part !== "title") }],
    ["favourites", "Yêu thích", "Favourites", [widget({ kind: "favourites", data: {} })], { hides: ["menu"] }],
];

export const sampleLessons: PublishedLesson[] = LESSONS.map(([path, vi, en, blocks, layout], i) => ({
    path,
    revision: i + 1,
    created: CREATED,
    content: checked(path, { title: { vi, en }, banner: { vi: "", en: "" }, layout, blocks }),
}));

const SETTINGS: Settings = {
    site: {
        menu: [
            { label: both("Luyện tập", "Practice"), href: "/practice" },
            { label: both("Liên hệ", "Contact"), href: "/contact" },
        ],
        links: [{ label: both("Xem bản lưu trữ", "View the archive"), href: "https://example.com/" }],
    },
};

export const sampleSettings: PublishedSetting[] = SETTING_NAMES.map((path, i) => ({
    path,
    revision: LESSONS.length + i + 1,
    content: checkedSetting(path, { ...SETTINGS[path] }),
}));
