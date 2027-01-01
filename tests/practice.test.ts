import { describe, expect, test } from "bun:test";
import { buildFigure } from "../src/lib/content/case.ts";
import { slotOf } from "../src/lib/cube/stickers.ts";
import { Round, looksOf, poolsOf, type TrainerCase } from "../src/lib/content/trainer.ts";

const CASES = ["a", "b", "c", "d", "e", "f"];

/** Asks and answers a number of questions, and lists what was asked. */
function asked(
    round: Round<string>,
    first: string,
    count: number,
    isRight: (each: string) => boolean = () => true,
): string[] {
    const list = [first];

    for (let i = 0; i < count; i += 1) {
        const last = list.at(-1)!;

        round.note(last, isRight(last));
        list.push(round.next(last)!);
    }

    return list;
}

test("the same case is never asked twice in a row", () => {
    const list = asked(new Round(CASES), "a", 200, (each) => each > "c");

    expect(list.some((each, i) => each === list[i + 1])).toBe(false);
});

test("a round of one or no case still goes on", () => {
    expect(new Round(["a"]).next("a")).toBe("a");
    expect(new Round<string>([]).next()).toBeUndefined();
});

test("only choices that ask something else than all cases are offered", () => {
    const cases = ["a", "b"].map((id) => ({ figure: { id }, group: "T" }) as unknown as TrainerCase);

    const offered = (learned: string, favourites: string) => [
        ...poolsOf(
            cases,
            (id) => learned.includes(id),
            (id) => favourites.includes(id),
        ).keys(),
    ];

    expect(offered("", "")).toEqual(["all"]);
    expect(offered("a", "b")).toEqual(["all", "unlearned", "favourite"]);
    expect(offered("ab", "ab")).toEqual(["all"]);
});

describe("a cube that is asked about", () => {
    const EDGES = ["UF", "UB", "UL", "UR", "DF", "DB"].map((name) => slotOf(name));
    const MARKED = { alg: "M' U' M'", scramble: "U M' U' M", faded: [0, 1], hide: ["UFR"] };

    const looks = (spec: Parameters<typeof buildFigure>[1], mix: string, random?: () => number) =>
        looksOf({ type: "figure", ...buildFigure("a", spec) }, { hidesMarks: true, mix }, random);

    test("keeps its flipped edges where they are, whatever other pieces are there", () => {
        const flipped = ({ question }: ReturnType<typeof looksOf>) =>
            EDGES.map((slot) => !["U", "D"].includes(question.initial[slot]!));

        const mixed = Array.from({ length: 50 }, () => looks(MARKED, "U M2"));

        expect(flipped(looks(MARKED, ""))).toEqual([true, false, true, true, true, false]);
        expect(new Set(mixed.map((each) => flipped(each).join())).size).toBe(1);
        expect(new Set(mixed.map(({ question }) => question.initial.join())).size).toBeGreaterThan(20);
    });

    test("shows its marks only with the answer", () => {
        const { question, answer } = looks(MARKED, "U M2");
        const greys = answer.initial.flatMap((face, slot) => (face ? [] : [slot]));

        expect(question.initial).not.toContain(null);
        expect([question.faded, answer.faded]).toEqual([undefined, [0, 1]]);
        expect(greys).toHaveLength(1);
        expect(question.initial.filter((_, slot) => !greys.includes(slot))).toEqual(
            answer.initial.filter((_, slot) => !greys.includes(slot)),
        );
    });

    test("stays as it is when its page does not tell the scramble", () => {
        const { question, answer } = looks({ ...MARKED, hidesScramble: true }, "U M2");

        expect(question.initial).toEqual(answer.initial);
        expect(question.faded).toBeUndefined();
    });

    test("leaves out a move that its size does not have", () => {
        expect(looks(MARKED, "Rr", () => 0.9)).toEqual(looks(MARKED, ""));
    });
});
