// The steps of a first lesson, each ticked by what the lesson really holds.
import { flat } from "../lib/content/figures.ts";
import type { Localized } from "../lib/types.ts";
import { draftOf, type CubeDraft } from "./draft.ts";
import type { Lesson } from "./lessons.ts";

/** What somebody has made so far, and what they did with it. */
export interface Trial {
    /** Is missing until a lesson was made. */
    lesson: Lesson | undefined;
    hasPlayed: boolean;
    hasRead: boolean;
}

export interface Step {
    name: Localized<string>;
    how: Localized<string>;
    /** Moves to type in this step. */
    moves?: string;
    result: Localized<string>;
    isDone: (trial: Trial) => boolean;
}

const cubesIn = ({ lesson }: Trial): CubeDraft[] =>
    flat(lesson?.blocks ?? []).flatMap((block) =>
        block.type === "grid" ? block.cubes.map(({ fields }) => draftOf(fields)) : [],
    );

const hasWords = ({ lesson }: Trial): boolean =>
    flat(lesson?.blocks ?? []).some(
        (block) =>
            (block.type === "paragraph" || block.type === "heading") &&
            [...(block.vi ?? []), ...(block.en ?? [])].some(({ text }) => text.trim()),
    );

/** A case that cubers know by name, with the moves that set it up and the ones that solve it. */
export const EXAMPLE = { name: "Sune", scramble: "R U2 R' U' R U' R'", alg: "R U R' U R U2 R'" } as const;

export const STEPS: readonly Step[] = [
    {
        name: { vi: "Tạo bài mới", en: "Create a lesson" },
        how: {
            vi: `Bấm {@newLesson} ở dưới rồi đặt tên, ví dụ ${EXAMPLE.name}. Khi làm thật, nút đó là dấu cộng cạnh dòng {@lessons}.`,
            en: `Press {@newLesson} below and give it a name, such as ${EXAMPLE.name}. For a real lesson, that button is the plus beside {@lessons}.`,
        },
        result: { vi: "Một trang trống, có tên bài ở trên cùng.", en: "An empty page with the name at the top." },
        isDone: ({ lesson }) => Boolean(lesson),
    },
    {
        name: { vi: "Thêm rubik", en: "Add a cube" },
        how: {
            vi: "Bấm vào dòng trống trong trang, rồi bấm {@cube} trên thanh công cụ.",
            en: "Click the empty line on the page, then click {@cube} in the toolbar.",
        },
        result: {
            vi: "Một rubik đã giải hiện ra. Các tùy chọn của nó mở ngay bên cạnh.",
            en: "A solved cube appears, and its options open beside it.",
        },
        isDone: (trial) => cubesIn(trial).length > 0,
    },
    {
        name: { vi: "Đặt trường hợp", en: "Set up the case" },
        how: {
            vi: "Trong phần {@setup}, gõ các bước này vào ô {@scramble}.",
            en: "In {@setup}, type these moves into {@scramble}.",
        },
        moves: EXAMPLE.scramble,
        result: {
            vi: `Rubik chuyển sang trường hợp ${EXAMPLE.name}. Muốn người xem chỉ nhìn vài ô, hãy tô xám hoặc làm mờ các ô khác trong {@marks}.`,
            en: `The cube turns into the ${EXAMPLE.name} case. To draw the eye to a few stickers, grey or fade the others in {@marks}.`,
        },
        isDone: (trial) =>
            cubesIn(trial).some(({ scramble, hidden, faded }) => scramble || hidden.length || faded.length),
    },
    {
        name: { vi: "Thêm công thức", en: "Add the algorithm" },
        how: {
            vi: "Gõ công thức này vào ô {@algorithm}, rồi bấm nút Phát dưới rubik.",
            en: "Type this into {@algorithm}, then click play below the cube.",
        },
        moves: EXAMPLE.alg,
        result: {
            vi: "Rubik xoay từng bước cho tới khi được giải xong. Nếu công thức chưa giải xong, Studio báo ngay dưới ô.",
            en: "The cube plays move by move until it is solved. If the algorithm does not solve it, a message appears below the field.",
        },
        isDone: (trial) => trial.hasPlayed && cubesIn(trial).some(({ algs }) => algs.length > 0),
    },
    {
        name: { vi: "Chọn cách chạy", en: "Set the playback" },
        how: {
            vi: "Mở {@display}, rồi bật {@plays}.",
            en: "Open {@display}, then turn on {@plays}.",
        },
        result: {
            vi: "Rubik chạy một lần khi người xem cuộn tới. Nếu họ đã giảm chuyển động trên thiết bị, rubik đứng yên.",
            en: "The cube plays once when readers scroll to it. It stays still for readers who reduced motion on their device.",
        },
        isDone: (trial) => cubesIn(trial).some(({ plays }) => plays),
    },
    {
        name: { vi: "Viết lời giải thích", en: "Add an explanation" },
        how: {
            vi: "Bấm vào chỗ trống dưới rubik và viết cách nhận biết trường hợp này, rồi bấm {@view-read}.",
            en: "Click the empty space below the cube, write how to recognise this case, then click {@view-read}.",
        },
        result: { vi: "Trang hiện đúng như người xem sẽ thấy.", en: "The page just as readers will see it." },
        isDone: (trial) => trial.hasRead && hasWords(trial),
    },
];
