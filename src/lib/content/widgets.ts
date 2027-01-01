// The parts of a page that are more than text, whose words and choices all come from Studio.
import type { Rarest } from "../solving/goal.ts";
import type { Localized } from "../types.ts";

export interface PracticeAnswer {
    /** The name of a cube or a word in the heading above it. */
    name: string;
    /** What the button says when that is not the name. */
    label: Localized<string>;
    /** Shown once the reader has answered. */
    hint: Localized<string>;
}

export interface PracticeSet {
    /** Lesson whose cubes are asked about. */
    source: string;
    /** What the choice of a set says when that is not the name of its lesson. */
    name: Localized<string>;
    question: Localized<string>;
    groups: PracticeAnswer[];
    /** Whether faded and grey stickers and arrows wait for the answer, which they would give away. */
    hidesMarks: boolean;
    /** Moves that bring other pieces to a case and leave it the same, such as `U M2`. */
    mix: string;
}

/** What practice says, where the words of the site stand in for an empty text. */
interface PracticeWords {
    right: Localized<string>;
    /** Can have `{answer}` where the right answer goes. */
    wrong: Localized<string>;
    next: Localized<string>;
    showsScore: boolean;
}

export const BUTTON_STYLES = ["filled", "outlined", "plain"] as const;
type ButtonStyle = (typeof BUTTON_STYLES)[number];
export const BUTTON_ALIGNS = ["start", "center", "end"] as const;

export interface ButtonLink {
    label: Localized<string>;
    href: string;
    style: ButtonStyle;
    hasArrow: boolean;
    /** Where the text stands in a button that is wider. */
    align: (typeof BUTTON_ALIGNS)[number];
}

/** Something to solve from a scramble, named by the pieces of a cube and the moves that may be used. */
export interface SolvingGoal {
    /** Goals of the same name stand together and are told apart by their part. */
    name: Localized<string>;
    part: Localized<string>;
    /** Pieces to solve by their sides, such as `DL DFL`. */
    pieces: string;
    /** The ones among them that are in place from the start. */
    placed: string;
    moves: string;
    /** The easiest and the hardest difficulty, as the number of moves in the shortest way. */
    least: number;
    most: number;
    /** Arrangements of the hardest level, which the build adds. */
    rarest?: Rarest;
}

/** What is kept of each kind. */
export interface Widgets {
    buttons: { items: ButtonLink[] };
    /** Lessons to choose from, where one alone needs no choice. */
    practice: { sets: PracticeSet[] } & PracticeWords;
    solving: { goals: SolvingGoal[] };
    favourites: Record<never, never>;
    /** The lesson that the reader read last, or the first one for somebody new. */
    continue: Record<never, never>;
    divider: Record<never, never>;
}

export type WidgetKind = keyof Widgets;
export const WIDGET_KINDS = [
    "buttons",
    "divider",
    "practice",
    "solving",
    "favourites",
    "continue",
] as const satisfies readonly WidgetKind[];

export type Widget = { [Kind in WidgetKind]: { kind: Kind; data: Widgets[Kind] } }[WidgetKind];

export const isWidgetKind = (kind: unknown): kind is WidgetKind => WIDGET_KINDS.some((each) => each === kind);
