import { applyMoves, sizeOf, solvedFacelets } from "../cube/model.ts";
import { invertAlg, isMove, parseAlg } from "../cube/notation.ts";
import { lookOf } from "../cube/snapshot.ts";
import { playedAlg } from "./algtext.ts";
import { flat } from "./figures.ts";
import { plain } from "./runs.ts";
import type { FigureBlock, Page } from "./types.ts";
import type { PracticeAnswer, PracticeSet } from "./widgets.ts";

export interface TrainerCase {
    figure: FigureBlock;
    group: string;
}

/** Lists the cubes of a page with the words of the heading above each. */
function casesIn(page: Page): { figure: FigureBlock; words: string[] }[] {
    let words: string[] = [];

    return flat(page.blocks).flatMap((block) => {
        if (block.type === "heading") {
            words = plain(block.runs).trim().split(/\s+/);
        }

        return block.type === "figure" ? [{ figure: block, words }] : [];
    });
}

const nameOf = ({ title }: FigureBlock): string => plain(title).trim();

/** Lists the cubes of a lesson that have one of the answers, by their heading or their own name. */
export const trainerCasesOf = (page: Page, groups: readonly Pick<PracticeAnswer, "name">[]): TrainerCase[] =>
    casesIn(page).flatMap(({ figure, words }) => {
        const group = [...words, nameOf(figure)].find((word) => groups.some(({ name }) => name === word));

        return group ? [{ figure, group }] : [];
    });

/** Enough rounds of turns for every arrangement to be about as likely. */
const MIX_ROUNDS = 10;

type Look = ReturnType<typeof lookOf>;

/** Returns how a cube looks while it is asked about, and once the reader has answered. */
export function looksOf(
    figure: FigureBlock,
    { hidesMarks, mix }: Pick<PracticeSet, "hidesMarks" | "mix">,
    random: () => number = Math.random,
): Record<"question" | "answer", Look> {
    const look = lookOf(figure);
    const size = sizeOf(look.initial);
    const unmarked = { ...look, faded: undefined, arrows: undefined };
    const setup = parseAlg(figure.scramble ?? invertAlg(playedAlg(figure.algs, figure.steps), size), size);
    const solved = solvedFacelets(size);
    const isShown = (slot: number) => look.initial[slot] !== null;

    // A scramble that is kept off the page is not known here, so such a cube stays as it is.
    if (applyMoves(solved, setup).some((face, slot) => isShown(slot) && face !== look.initial[slot])) {
        return { question: hidesMarks ? unmarked : look, answer: look };
    }

    const moves = mix.split(/\s+/).filter((move) => isMove(move, size));

    const mixing = Array.from({ length: MIX_ROUNDS }, () =>
        moves.flatMap((move) => Array<string>(Math.floor(random() * 4)).fill(move)),
    );

    // Mixed before the setup, the case keeps its places and its algorithm, and only the pieces differ.
    const whole = applyMoves(applyMoves(solved, parseAlg(mixing.flat().join(" "), size)), setup);
    const answer = { ...look, initial: whole.map((face, slot) => (isShown(slot) ? face : null)) };

    return { question: hidesMarks ? { ...unmarked, initial: whole } : answer, answer };
}

export type Pool = "all" | "unlearned" | "favourite";

/** Lists what a reader can choose to practise, without a choice that would ask nothing or just as much. */
export function poolsOf(
    cases: readonly TrainerCase[],
    isLearned: (id: string) => boolean,
    isFavourite: (id: string) => boolean,
): Map<Pool, readonly TrainerCase[]> {
    const parts: [Pool, TrainerCase[]][] = [
        ["unlearned", cases.filter(({ figure }) => !isLearned(figure.id))],
        ["favourite", cases.filter(({ figure }) => isFavourite(figure.id))],
    ];

    return new Map<Pool, readonly TrainerCase[]>([
        ["all", cases],
        ...parts.filter(([, part]) => part.length && part.length < cases.length),
    ]);
}

export interface Answers {
    /** What tells the headings with cubes apart, such as "As" for "CMLL As - AntiSune". */
    headings: string[];
    /** The names of the cubes. */
    names: string[];
}

/** Lists what a lesson can ask for, where a single answer would be no question. */
export function answersIn(page: Page): Answers {
    const cases = casesIn(page);
    const headings = [...new Set(cases.map(({ words }) => words))].filter((words) => words.length);
    const isShared = (word: string) => headings.every((heading) => heading.includes(word));
    // Headings that share no word, such as two sentences, name no group of cases.
    const areGroups = headings.every((heading) => heading.length === 1 || heading.some(isShared));
    const apart = headings.map((heading) => heading.find((word) => !isShared(word)) ?? heading.at(-1) ?? "");
    const distinct = (names: string[]) => [...new Set(names.filter(Boolean))];
    const choice = (names: string[]) => (names.length > 1 ? names : []);

    return {
        headings: areGroups ? choice(distinct(apart)) : [],
        names: choice(distinct(cases.map(({ figure }) => nameOf(figure)))),
    };
}

/** Other questions between a wrong answer and the same case again. */
const REST = 3;
/** Right answers a case needs after a wrong one. */
const RIGHTS = 2;

/** Chooses what to ask next, where a case that went wrong comes back until it was right twice. */
export class Round<T> {
    private readonly weak = new Map<T, { rest: number; rights: number }>();

    constructor(
        private readonly cases: readonly T[],
        private readonly random: () => number = Math.random,
    ) {}

    note(asked: T, isRight: boolean): void {
        const rights = isRight ? (this.weak.get(asked)?.rights ?? RIGHTS) + 1 : 0;

        if (rights < RIGHTS) {
            this.weak.set(asked, { rest: REST, rights });
        } else {
            this.weak.delete(asked);
        }
    }

    next(current?: T): T | undefined {
        const others = this.cases.filter((each) => each !== current);
        const due = others.find((each) => this.weak.get(each)?.rest === 0);
        const fresh = others.filter((each) => !this.weak.has(each));
        const from = fresh.length ? fresh : others;

        for (const each of this.weak.values()) {
            each.rest = Math.max(each.rest - 1, 0);
        }

        return due ?? from[Math.floor(this.random() * from.length)] ?? current;
    }
}
