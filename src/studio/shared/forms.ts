// Lists what the parts of a page and the whole site hold, which their forms and their checks follow.
import { MOTION_KINDS, MOTION_NUMBERS, MOTION_PACES, MOTION_SIDES, type Motion } from "../../lib/content/motion.ts";
import { PLAIN_ARROW } from "../../lib/content/arrows.ts";
import type { SettingName, Settings } from "../../lib/content/settings.ts";
import {
    ARROW_HEADS,
    ARROW_TIPS,
    ARROW_WIDTHS,
    MAX_BEND,
    type ArrowStyle,
    type CreditsChoice,
} from "../../lib/content/types.ts";
import {
    BUTTON_ALIGNS,
    BUTTON_STYLES,
    type PracticeAnswer,
    type WidgetKind,
    type Widgets,
} from "../../lib/content/widgets.ts";
import { isMove } from "../../lib/cube/notation.ts";
import { choice, toggle, valueIn, type Control } from "../../lib/fields.ts";
import type { MessageKey } from "../../lib/messages.ts";
import { LOCALES, SOURCE, localized, type Locale, type Localized } from "../../lib/types.ts";
import { targetOf } from "../../lib/links.ts";
import { hasVietnamese } from "../../lib/text.ts";
import type { StudioKey } from "../messages.ts";
import { isFields, isLink } from "./safe.ts";

interface Common {
    label: StudioKey;
    isRequired?: boolean;
    /** Set for words short enough to stand beside other fields. */
    isShort?: boolean;
    /** Says more than the name can. */
    help?: StudioKey;
    /** Stands behind one button with the others that are rarely changed. */
    isAdvanced?: boolean;
    /** Tells whether the field makes sense beside what else is chosen. */
    when?: (content: Record<string, unknown>) => boolean;
    /** Returns the one choice that goes with what else is chosen. */
    only?: (content: Record<string, unknown>) => string | undefined;
    /** Tells whether what is written can be used. */
    accepts?: (written: string) => boolean;
    /** Tells whether the field changes nothing beside what else is chosen. */
    isIdle?: (content: Record<string, unknown>) => boolean;
}

export type Field = Common &
    (
        | {
              /** `words` are written in both languages, and every other kind is the same in both. */
              type: "words";
              /** What readers see while the field is empty. */
              standard?: MessageKey;
          }
        | { type: "text" | "link" | "lesson" }
        /** Names from the headings of the lesson that the field `of` holds, each with words of its own. */
        | { type: "answers"; of: string }
        | { type: "list"; fields: Fields }
        | Control<StudioKey>
    );

export type Fields = Record<string, Field>;

/** Makes sure that no part of a page is left out of its form. */
type FieldsOf<T> = { [Key in keyof T]: Field };

const words = (label: StudioKey, isRequired = false): Field => ({ type: "words", label, isRequired });
const spare = (label: StudioKey, standard?: MessageKey): Field => ({ type: "words", label, standard });
const text = (label: StudioKey, isRequired = false): Field => ({ type: "text", label, isRequired });
const link: Field = { type: "link", label: "link", isRequired: true };
const list = (label: StudioKey, fields: Fields): Field => ({ type: "list", label, fields });

const difficulty = (label: StudioKey, start: number): Field => ({
    type: "number",
    label,
    min: 1,
    max: 14,
    step: 1,
    start,
});

const links = { label: { ...words("linkText", true), isShort: true }, href: link };

/** What one answer of a question says, whose name comes from the lesson. */
export const ANSWER: FieldsOf<PracticeAnswer> = {
    name: text("answer", true),
    label: { ...spare("answerLabel"), isShort: true },
    hint: { ...spare("answerHint"), help: "answerHintHelp" },
};

const areMoves = (written: string): boolean => written.split(/\s+/).every((move) => isMove(move) || isMove(move, 4));

/** The form of every part of a page, by its kind. */
export const WIDGETS: { [Kind in WidgetKind]: FieldsOf<Widgets[Kind]> } = {
    buttons: {
        items: list("buttons", {
            ...links,
            style: choice("buttonStyle", BUTTON_STYLES, (style) => `button-${style}`),
            hasArrow: toggle("hasArrow"),
            align: {
                ...choice("align", BUTTON_ALIGNS, (align) => `at-${align}`),
                start: "center",
                when: ({ style }) => style !== "plain",
            },
        }),
    },
    practice: {
        sets: list("entries", {
            source: { type: "lesson", label: "source", isRequired: true },
            question: spare("question", "trainerQuestion"),
            groups: { type: "answers", of: "source", label: "groups", isRequired: true },
            hidesMarks: { ...toggle("hidesMarks"), isAdvanced: true, help: "hidesMarksHelp" },
            mix: { ...text("mix"), isAdvanced: true, help: "mixHelp", accepts: areMoves },
            name: { ...spare("setName"), isAdvanced: true, help: "setNameHelp" },
        }),
        right: { ...spare("rightAnswer", "trainerCorrect"), isAdvanced: true },
        wrong: { ...spare("wrongAnswer", "trainerWrong"), isAdvanced: true, help: "wrongAnswerHelp" },
        next: { ...spare("nextQuestion", "trainerNext"), isAdvanced: true },
        showsScore: { ...toggle("showsScore", true), isAdvanced: true },
    },
    solving: {
        goals: list("solvingGoals", {
            name: { ...words("goalName", true), isShort: true },
            part: { ...spare("goalPart"), isShort: true, help: "goalPartHelp" },
            pieces: { ...text("goalPieces", true), help: "goalPiecesHelp" },
            placed: { ...text("goalPlaced"), help: "goalPlacedHelp" },
            moves: { ...text("goalMoves", true), help: "goalMovesHelp" },
            least: difficulty("goalLeast", 1),
            most: difficulty("goalMost", 6),
        }),
    },
    favourites: {},
    continue: {},
    divider: {},
};

const moves = ({ kind }: Record<string, unknown>): boolean => kind !== "none";

/** How the blocks inside columns arrive. */
export const MOTION: FieldsOf<Motion> = {
    kind: choice("motionKind", MOTION_KINDS, (kind) => `motion-${kind}`),
    side: {
        ...choice("motionSide", MOTION_SIDES, (side) => `side-${side}`),
        when: ({ kind }) => kind === "move",
    },
    duration: { type: "number", label: "duration", ...MOTION_NUMBERS.duration, unit: "seconds", when: moves },
    delay: {
        type: "number",
        label: "delay",
        ...MOTION_NUMBERS.delay,
        unit: "seconds",
        when: moves,
        isAdvanced: true,
    },
    gap: {
        type: "number",
        label: "motionGap",
        ...MOTION_NUMBERS.gap,
        unit: "seconds",
        when: moves,
        isAdvanced: true,
    },
    pace: { ...choice("motionPace", MOTION_PACES, (pace) => `pace-${pace}`), when: moves, isAdvanced: true },
    repeats: { ...toggle("repeats"), when: moves, isAdvanced: true },
    counts: toggle("counts"),
};

/** How an arrow on a cube looks, wherever it starts and ends. */
export const ARROW: FieldsOf<ArrowStyle> = {
    hue: { type: "hue", label: "color", start: "grey" },
    width: { ...choice("arrowWidth", ARROW_WIDTHS, (width) => `width-${width}`), start: PLAIN_ARROW.width },
    bend: { type: "number", label: "bend", min: -MAX_BEND, max: MAX_BEND, step: 5, start: 0, unit: "percent" },
    heads: choice("arrowHeads", ARROW_HEADS, (heads) => `heads-${heads}`),
    tip: choice("arrowTip", ARROW_TIPS, (tip) => `tip-${tip}`),
};

/** Who made a page, for the readers. */
export const CREDITS: FieldsOf<CreditsChoice> = {
    isShown: { ...toggle("showsCredits", true), help: "creditsHelp" },
    creator: { ...text("creator"), when: ({ isShown }) => Boolean(isShown), isAdvanced: true, help: "creditNameHelp" },
    maintainer: { ...text("maintainer"), when: ({ isShown }) => Boolean(isShown), isAdvanced: true },
};

export const SETTINGS: { [Name in SettingName]: FieldsOf<Settings[Name]> } = {
    site: {
        menu: list("menuLinks", links),
        links: list("footerLinks", links),
    },
};

const CONTROLS = ["toggle", "hue", "color", "choice", "number"] satisfies Control["type"][] as string[];

/** Tells whether a field is a single control, which the settings of a person have as well. */
export const isControl = (field: Field): field is Common & Control<StudioKey> => CONTROLS.includes(field.type);

const textIn = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const partsOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const wordsIn = (value: unknown): Localized<string> => {
    const words = isFields(value) ? value : {};

    return localized((locale) => textIn(words[locale]));
};

/** Returns a value with every part the field asks for and no other. */
function tidied(field: Field, value: unknown): unknown {
    switch (field.type) {
        case "words":
            return wordsIn(value);
        case "answers":
            // An answer was only its name before it could say something of its own.
            return partsOf(value)
                .map((each) => tidiedAll(ANSWER, isFields(each) ? each : { name: each }))
                .filter(({ name }) => name);
        case "list":
            return partsOf(value).map((each) => tidiedAll(field.fields, each));
        case "text":
        case "link":
        case "lesson":
            return textIn(value);
        default:
            return valueIn(field, value);
    }
}

export const tidiedAll = (fields: Fields, value: unknown): Record<string, unknown> =>
    Object.fromEntries(
        Object.entries(fields).map(([key, field]) => [key, tidied(field, isFields(value) ? value[key] : undefined)]),
    );

/** Tells whether a field still holds what it starts with. */
export const isUsual = (field: Field, value: unknown): boolean =>
    JSON.stringify(value) === JSON.stringify(tidied(field, undefined));

/** Tells whether a single value cannot be shown on the site. */
export function isWrong(field: Field, value: unknown): boolean {
    const { type, isRequired, accepts } = field;
    const written = type === "words" && isFields(value) ? textIn(value[SOURCE]) : textIn(value);

    switch (type) {
        case "answers":
            return Boolean(isRequired) && !partsOf(value).length;
        case "choice":
        case "number":
        case "hue":
        case "color":
        case "toggle":
            return valueIn(field, value) !== value;
        case "link":
            return written ? !isLink(written) : Boolean(isRequired);
        default:
            return written ? accepts?.(written) === false : Boolean(isRequired);
    }
}

interface Leaf {
    field: Field;
    value: unknown;
    /** Where it is in the page, such as `items.0.name`. */
    place: string;
}

/** Lists the single values of a page in the order of its form. */
export const leavesOf = (fields: Fields, value: unknown, place = ""): Leaf[] =>
    Object.entries(fields).flatMap(([key, field]): Leaf[] => {
        const own = isFields(value) ? value[key] : undefined;
        const at = place + key;

        switch (field.type) {
            case "list":
                return partsOf(own).flatMap((each, i) => leavesOf(field.fields, each, `${at}.${i}.`));
            case "answers":
                return [
                    { field, value: own, place: at },
                    ...partsOf(own).flatMap((each, i) => leavesOf(ANSWER, each, `${at}.${i}.`)),
                ];
            default:
                return [{ field, value: own, place: at }];
        }
    });

/** Returns the pages of this site that a form leads to. */
export const pagesIn = (fields: Fields, content: unknown): string[] =>
    leavesOf(fields, content).flatMap(({ field, value }) => {
        const page = field.type === "link" ? targetOf(textIn(value))?.path : field.type === "lesson" && textIn(value);

        return page ? [page] : [];
    });

interface Said {
    locale?: Locale;
    text: string;
}

/** Returns every text of a form by its place, once for each language it is written in. */
const textsOf = (fields: Fields, content: unknown): Map<string, Said> =>
    new Map(
        leavesOf(fields, content).flatMap(({ field, value, place }): [string, Said][] => {
            if (field.type === "words") {
                return LOCALES.map((locale) => [
                    `${place} ${locale}`,
                    { locale, text: textIn((value as Localized<string>)[locale]) },
                ]);
            }

            // The answers follow as texts of their own, and only their names say which ones there are.
            return field.type === "answers"
                ? []
                : [[place, { text: typeof value === "string" ? value.trim() : JSON.stringify(value ?? "") }]];
        }),
    );

/** Lists the texts that differ between two copies of a form, in its order. */
export function changesIn(fields: Fields, before: unknown, after: unknown) {
    const [old, now] = [textsOf(fields, before), textsOf(fields, after)];

    return [...new Set([...now.keys(), ...old.keys()])]
        .map((place) => ({
            locale: (now.get(place) ?? old.get(place))?.locale,
            before: old.get(place)?.text ?? "",
            after: now.get(place)?.text ?? "",
        }))
        .filter((each) => each.before !== each.after);
}

/** Tells whether something in a form is no such thing, where what is still empty does not count. */
export const hasWrongText = (fields: Fields, content: unknown): boolean =>
    leavesOf(fields, content).some(({ field, value }) => isWrong({ ...field, isRequired: false }, value));

/** Lists the fields that a part cannot do without and that are still empty. */
export const missingIn = (fields: Fields, content: unknown): Leaf[] =>
    leavesOf(fields, content).filter(
        ({ field, value }) => isWrong(field, value) && !isWrong({ ...field, isRequired: false }, value),
    );

/** Tells whether a text of a form is not translated into a language yet. */
export const lacksWords = (locale: Locale, fields: Fields, content: unknown): boolean =>
    leavesOf(fields, content).some(({ field, value }) => {
        const words = field.type === "words" ? (value as Localized<string>) : undefined;

        return words && !words[locale] && hasVietnamese(words[SOURCE]);
    });

/** Tells whether a part is made of entries and has none yet, so there is nothing to show. */
export function isUnfilled(fields: Fields, content: unknown): boolean {
    const lists = Object.keys(fields).filter((key) => fields[key]?.type === "list");

    return lists.length > 0 && lists.every((key) => !partsOf(isFields(content) ? content[key] : undefined).length);
}
