import { expect, test } from "bun:test";
import { Round, poolsOf, type TrainerCase } from "../src/lib/content/trainer.ts";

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
