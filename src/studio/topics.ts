// Names the topics of the guide apart from what they say, which only loads once somebody opens it.
import { slug } from "../lib/text.ts";
import type { WidgetKind } from "../lib/content/widgets.ts";
import { SOURCE, type Localized } from "../lib/types.ts";
import { OWN_PAGES } from "./addresses.ts";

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

export const NAMES: Record<Topic, Localized<string>> = {
    text: { vi: "Chữ", en: "Text" },
    link: { vi: "Liên kết", en: "Links" },
    list: { vi: "Danh sách", en: "Lists" },
    cube: { vi: "Rubik", en: "Cubes" },
    arrow: { vi: "Mũi tên", en: "Arrows" },
    columns: { vi: "Cột", en: "Columns" },
    steps: { vi: "Các bước", en: "Steps" },
    motion: { vi: "Hiệu ứng", en: "Animation" },
    buttons: { vi: "Nút bấm", en: "Buttons" },
    practice: { vi: "Luyện nhận biết", en: "Recognition practice" },
    solving: { vi: "Luyện giải từng phần", en: "Solving practice" },
    favourites: { vi: "Công thức yêu thích", en: "Favourites" },
    continue: { vi: "Đọc tiếp", en: "Continue reading" },
    picture: { vi: "Hình ảnh", en: "Pictures" },
    embed: { vi: "Nhúng", en: "Embeds" },
    values: { vi: "Số liệu", en: "Site numbers" },
    page: { vi: "Tùy chọn của bài", en: "Lesson options" },
    blocks: { vi: "Khối nội dung", en: "Blocks" },
    languages: { vi: "Hai ngôn ngữ", en: "Two languages" },
    lessons: { vi: "Danh sách bài", en: "Lesson list" },
    publish: { vi: "Lưu và đăng", en: "Saving and publishing" },
    reports: { vi: "Phản hồi", en: "Reader reports" },
    stats: { vi: "Thống kê", en: "Statistics" },
    tasks: { vi: "Việc cần làm", en: "To-do" },
    people: { vi: "Làm cùng nhau", en: "Working together" },
    account: { vi: "Tài khoản và cài đặt", en: "Account and settings" },
    site: { vi: "Menu và chân trang", en: "Menu and footer" },
};

/** Returns the last part of the address of a topic, which follows its name. */
export const slugOf = (topic: Topic): string => slug(NAMES[topic][SOURCE]);

/** Returns where the guide explains something, or leads through the first lesson. */
export const guideAt = (topic?: Topic): string => `${OWN_PAGES.guide}/${topic ? slugOf(topic) : FIRST}`;
