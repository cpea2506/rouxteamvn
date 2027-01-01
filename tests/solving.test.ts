import { describe, expect, test } from "bun:test";
import { goalOf, lookAfter, spotsAfter, type Goal } from "../src/lib/solving/goal.ts";
import { essence, prepare, rarestOf, waysOf, type Task } from "../src/lib/solving/search.ts";
import { inSlices } from "../src/lib/solving/slices.ts";

const ALL = "U D L R F B M r l";
const LEFT = "DL FL BL DFL DBL";
const RIGHT = "DR FR BR DFR DBR";

const made = (pieces: string, placed: string, moves: string): Goal => goalOf({ pieces, placed, moves })!;

/** Goals of every kind, each with the difficulties that it has. */
const GOALS: Record<string, [goal: Goal, least: number, most: number]> = {
    pair: [made("DL FL DFL", "", ALL), 1, 6],
    block: [made(LEFT, "", ALL), 1, 9],
    second: [made(`${LEFT} ${RIGHT}`, LEFT, "U R r M"), 1, 13],
    last: [made(`${LEFT} ${RIGHT}`, `${LEFT} DR BR DBR`, "U R r M"), 3, 9],
    both: [made(`${LEFT} ${RIGHT}`, "", ALL), 1, 8],
};

const isSolved = ({ pieces }: Goal, spots: readonly number[]): boolean => pieces.every((slot, i) => slot === spots[i]);

/** Runs work to its end at once. */
function done<Result>(work: Generator<void, Result>): Result {
    for (;;) {
        const step = work.next();

        if (step.done) {
            return step.value;
        }
    }
}

/** Returns the same numbers for every run, so a failure can be seen again. */
function seeded(seed: number): () => number {
    let state = seed;

    return () => {
        state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;

        return state / 2_147_483_648;
    };
}

const solves = (goal: Goal, { scramble }: Task, way: readonly string[]): boolean =>
    isSolved(goal, spotsAfter(goal, [...scramble, ...way]));

/** Finds the ways of a length by trying everything, which knows nothing of the solver. */
function tried(goal: Goal, task: Task, length: number): Set<string> {
    const found = new Set<string>();
    const start = spotsAfter(goal, task.scramble);

    function go(spots: readonly number[], way: string[]): void {
        if (way.length === length) {
            if (isSolved(goal, spots)) {
                found.add(essence(way));
            }

            return;
        }

        for (const { label, to } of goal.turns) {
            go(
                spots.map((spot) => to[spot]!),
                [...way, label],
            );
        }
    }

    go(start, []);

    return found;
}

for (const [name, [goal, least, most]] of Object.entries(GOALS)) {
    describe(`the goal "${name}"`, () => {
        const random = seeded(7);
        const levels = Array.from({ length: most - least + 1 }, (_, i) => least + i);
        const tasks = levels.map((level) => done(prepare(goal, level, random))!);

        test("has a scramble for every difficulty", () => {
            expect(tasks.map(({ level }) => level)).toEqual(levels);
        });

        test("leaves alone what is in place", () => {
            for (const { scramble } of tasks) {
                const spots = spotsAfter(goal, scramble);

                expect(goal.placed.every((slot) => spots[goal.pieces.indexOf(slot)] === slot)).toBe(true);
            }
        });

        test("is solved by every way that is listed, and none is listed twice", () => {
            for (const task of tasks) {
                const ways = done(waysOf(goal, task));

                expect(ways.length).toBeGreaterThan(0);
                expect(ways.every((way) => way.length === task.level && solves(goal, task, way))).toBe(true);
                expect(new Set(ways.map(essence)).size).toBe(ways.length);
            }
        });

        test("misses no way and no shorter one, as trying everything shows", () => {
            for (const task of tasks.filter(({ level }) => level <= (goal.turns.length > 12 ? 3 : 5))) {
                for (let length = 0; length < task.level; length += 1) {
                    expect(tried(goal, task, length).size).toBe(0);
                }

                expect(new Set(done(waysOf(goal, task)).map(essence))).toEqual(tried(goal, task, task.level));
            }
        });

        test("does not give its answer away in the scramble", () => {
            expect(tasks.every(({ scramble, level }) => scramble.length > level)).toBe(true);
        });
    });
}

test("the rarest scrambles are known in advance, and are as hard as they say", () => {
    const [goal, , most] = GOALS.block!;
    const rarest = done(rarestOf(goal, most))!;

    expect(rarest.ids).toHaveLength(242);
    // A small map is whole before anybody waits.
    expect(done(rarestOf(GOALS.pair![0], 6))).toBeUndefined();

    // Another name, or the solver that has mapped everything by now would be used again.
    const fresh = { ...goal, id: "fresh", rarest };
    const random = seeded(5);

    for (let i = 0; i < 3; i += 1) {
        const task = done(prepare(fresh, most, random))!;
        const ways = done(waysOf(fresh, task));

        expect(task.level).toBe(most);
        expect(ways.length).toBeGreaterThan(0);
        expect(ways.every((way) => way.length === most && solves(goal, task, way))).toBe(true);
    }
    // Mapping every scramble takes a few seconds, and more on a busy computer.
}, 30_000);

test("a difficulty that a goal does not have gives the nearest one", () => {
    expect(done(prepare(GOALS.last![0], 1, seeded(3)))?.level).toBe(3);
    expect(done(prepare(GOALS.pair![0], 9, seeded(3)))?.level).toBe(6);
});

test("a goal that is half filled in or wrong is no goal", () => {
    const good = { pieces: "DL FL", placed: "", moves: "U R" };

    expect(goalOf(good)).toBeDefined();

    for (const wrong of [
        { pieces: "" },
        { moves: "" },
        { pieces: "UD" },
        { pieces: "D" },
        { pieces: "DL XY" },
        { pieces: "DL LD" },
        { pieces: "UDF" },
        { moves: "U x" },
        { placed: "BR" },
        { placed: "DL FL" },
    ]) {
        expect(goalOf({ ...good, ...wrong })).toBeUndefined();
    }
});

test("a goal that its moves cannot reach ends without a scramble", () => {
    expect(done(prepare(made("DL", "", "R"), 2, seeded(1)))).toBeUndefined();
});

test("work that nobody wants any more stops", async () => {
    let steps = 0;

    function* endless(): Generator<void, string> {
        for (;;) {
            steps += 1;
            yield;
        }
    }

    expect(await inSlices(endless(), () => steps < 10)).toBeUndefined();
});

test("only the pieces of a goal and the middles inside its blocks have a colour", () => {
    const coloured = (pieces: string, scramble: string): number =>
        lookAfter(made(pieces, "", ALL), scramble.split(" ")).initial.filter(Boolean).length;

    // Two edges, a corner and the middle beside them, then three edges and two corners around the same middle.
    expect(coloured("DL FL DFL", "R U2 F' M")).toBe(2 * 2 + 3 + 1);
    expect(coloured(LEFT, "R U2 F' M")).toBe(3 * 2 + 2 * 3 + 1);
    // Both blocks touch the bottom, whose middle belongs to neither.
    expect(coloured(`${LEFT} ${RIGHT}`, "R U2 r' M")).toBe(2 * (3 * 2 + 2 * 3 + 1));
    // Edges alone hold no middle.
    expect(coloured("DL FL", "R")).toBe(2 * 2);
});
