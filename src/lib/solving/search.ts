// Makes scrambles of a chosen difficulty and finds every shortest way to solve them. All of it is worked out
// here while somebody practises, and only as far as it is asked for.
import { SLOTS, layersOf } from "../cube/model.ts";
import { parseAlg } from "../cube/notation.ts";
import { kindOf, spotsAfter, type Goal, type Rarest, type Turn } from "./goal.ts";
import { MOST_MAPPED, Rings } from "./rings.ts";

export interface Task {
    /** Number of moves in the shortest way. */
    level: number;
    scramble: string[];
}

type Random = () => number;
/** Where the pieces are, as one number for each map. */
type Ids = readonly number[];

/** More moves than any goal of a few pieces needs. */
const DEEPEST = 16;
/** Moves added to a scramble, so that it is not the answer turned around. */
const HIDING = 7;
/** Arrangements tried at random before a rare one is looked up. */
const TRIES = 60;
/** Most arrangements of a level that a page brings along. */
const MOST_RARE = 500;
/** Moves that a search of two maps may look ahead without knowing more. */
const AHEAD = 3;
/** Levels of a search that let others have a turn. */
const POLITE = 3;
const FACES = "UDLRFB";

const pickFrom = <Item>(items: ArrayLike<Item>, random: Random): Item | undefined =>
    items[Math.floor(random() * items.length)];

/** Turns come in threes, a quarter, a half and a quarter back. */
const inverseOf = (turn: number): number => turn - (turn % 3) + 2 - (turn % 3);

const reversed = (path: readonly number[]): number[] => path.map(inverseOf).reverse();

/** How little a hand likes each turn, where a turn on the right side is the easiest. */
const EFFORT: Record<string, number> = { U: 1, R: 1, r: 1.1, M: 1.4, L: 1.6, F: 1.6, l: 1.8, D: 1.9, B: 2.6 };

const effortOf = (way: readonly string[]): number =>
    way.reduce((sum, move) => sum + (EFFORT[move[0] ?? ""] ?? 2) * (move.endsWith("2") ? 1.3 : 1), 0);

class Search {
    constructor(
        readonly maps: readonly Rings[],
        private readonly turns: readonly Turn[],
        /** The turns that may be used, by their place among all. */
        private readonly allowed: readonly number[] = turns.map((_, i) => i),
    ) {}

    turned(ids: Ids, turn: number): number[] {
        return ids.map((id, i) => this.maps[i]?.turned(id, turn) ?? 0);
    }

    after(ids: Ids, path: readonly number[]): Ids {
        return path.reduce<Ids>((at, turn) => this.turned(at, turn), ids);
    }

    atLeast(ids: Ids): number {
        return Math.max(...ids.map((id, i) => this.maps[i]?.atLeast(id) ?? 0));
    }

    /** Leaves out what only repeats a turn or swaps two that do not touch each other. */
    private isNew(turn: number, last: number | undefined): boolean {
        const [now, before] = [this.turns[turn], last === undefined ? undefined : this.turns[last]];

        return !now || now.axis !== before?.axis || now.order > before.order;
    }

    private dive(ids: Ids, left: number, path: number[], found: number[][], most: number): void {
        const least = this.atLeast(ids);

        if (!least && !left) {
            found.push([...path]);
        }

        if (least > left || !left) {
            return;
        }

        for (const turn of this.allowed) {
            if (found.length < most && this.isNew(turn, path.at(-1))) {
                path.push(turn);
                this.dive(this.turned(ids, turn), left - 1, path, found, most);
                path.pop();
            }
        }
    }

    private *walk(ids: Ids, left: number, path: number[], found: number[][], most: number): Generator<void> {
        if (path.length >= POLITE || left <= 1) {
            this.dive(ids, left, path, found, most);
            yield;

            return;
        }

        if (this.atLeast(ids) > left) {
            return;
        }

        for (const turn of this.allowed) {
            if (found.length < most && this.isNew(turn, path.at(-1))) {
                path.push(turn);
                yield* this.walk(this.turned(ids, turn), left - 1, path, found, most);
                path.pop();
            }
        }
    }

    /** Lists the ways of one length, up to a number of them. */
    *ways(ids: Ids, length: number, most = Infinity): Generator<void, number[][]> {
        const found: number[][] = [];

        yield* this.walk(ids, length, [], found, most);

        return found;
    }

    /** Returns one of the shortest ways, unless it takes more than some moves. */
    *shortest(ids: Ids, most = DEEPEST): Generator<void, number[] | undefined> {
        for (let length = this.atLeast(ids); length <= most; length += 1) {
            const [way] = yield* this.ways(ids, length, 1);

            if (way) {
                return way;
            }
        }

        return undefined;
    }
}

class Solver {
    private readonly search: Search;
    private readonly pieces: number[][];
    /** Turns that a scramble is written with, the ones everybody knows where the goal has them. */
    private readonly common: number[];

    constructor(private readonly goal: Goal) {
        const { turns, letters } = goal;
        const isTouched = (slot: number) => turns.some(({ to }) => to[slot] !== slot);
        const active = goal.pieces.filter((slot) => isTouched(slot) || !goal.placed.includes(slot));
        const all = turns.map((_, i) => i);

        this.pieces = [active.slice(0, MOST_MAPPED), active.slice(MOST_MAPPED)].filter(({ length }) => length);
        this.search = new Search(
            this.pieces.map((pieces) => new Rings(pieces, turns)),
            turns,
        );
        this.common = [...FACES].every((face) => letters.includes(face))
            ? all.filter((i) => FACES.includes(turns[i]?.label[0] ?? ""))
            : all;
    }

    private idsOf(moves: readonly string[]): number[] {
        return this.pieces.map((pieces, i) => this.search.maps[i]?.id(spotsAfter({ pieces }, moves)) ?? 0);
    }

    private get home(): number[] {
        return this.search.maps.map(({ home }) => home);
    }

    /** Knows enough around the solved cube for searches of this length. */
    private *getReady(level: number): Generator<void> {
        for (const rings of this.search.maps) {
            yield* rings.growLarge();

            if (this.search.maps.length > 1) {
                yield* rings.growTo(level - AHEAD);
            }
        }
    }

    /** Turns at random, of which no two in a row have the same axis. */
    private randomPath(length: number, random: Random, from: readonly number[]): number[] {
        const path: number[] = [];

        while (path.length < length) {
            const axis = this.goal.turns[path.at(-1) ?? -1]?.axis;
            const free = from.filter((turn) => this.goal.turns[turn]?.axis !== axis);
            const turn = pickFrom(free.length ? free : from, random);

            if (turn === undefined) {
                break;
            }

            path.push(turn);
        }

        return path;
    }

    private isPlaced(rings: Rings, id: number): boolean {
        const spots = rings.spots(id);

        return rings.pieces.every((slot, i) => spots[i] === slot || !this.goal.placed.includes(slot));
    }

    /** Puts every piece that is not in place somewhere, no two of them on the same spot. */
    private scattered(pieces: readonly number[], random: Random): number[] {
        const taken = new Set<string>();
        const placed = pieces.filter((slot) => this.goal.placed.includes(slot));
        const cubie = (slot: number) => SLOTS[slot]?.position.join() ?? "";

        placed.forEach((slot) => taken.add(cubie(slot)));

        return pieces.map((slot) => {
            if (placed.includes(slot)) {
                return slot;
            }

            const free = SLOTS.flatMap((_, i) => (kindOf(i) === kindOf(slot) && !taken.has(cubie(i)) ? [i] : []));
            const spot = pickFrom(free, random) ?? slot;

            taken.add(cubie(spot));

            return spot;
        });
    }

    /** Finds an arrangement whose shortest way has exactly this many moves. */
    private *arrangement(level: number, random: Random): Generator<void, Ids | undefined> {
        const [rings, other] = this.search.maps;

        if (!rings) {
            return undefined;
        }

        const isExact = function* (search: Search, ids: Ids): Generator<void, boolean> {
            return (yield* search.shortest(ids, level))?.length === level;
        };

        if (other) {
            const all = this.goal.turns.map((_, i) => i);

            for (let i = 0; i < TRIES; i += 1) {
                const ids = this.search.after(this.home, this.randomPath(level, random, all));

                if (yield* isExact(this.search, ids)) {
                    return ids;
                }
            }

            return undefined;
        }

        const { rarest } = this.goal;

        if (rarest?.level === level) {
            const id = pickFrom(rarest.ids, random);

            return id === undefined ? undefined : [id];
        }

        for (let i = 0; i < TRIES && level > rings.depth; i += 1) {
            const ids = [rings.id(this.scattered(rings.pieces, random))];

            if (yield* isExact(this.search, ids)) {
                return ids;
            }
        }

        const id = pickFrom(yield* this.allAt(rings, level), random);

        return id === undefined ? undefined : [id];
    }

    /** Lists every arrangement of a level, which can take seconds. */
    private *allAt(rings: Rings, level: number): Generator<void, Uint32Array> {
        yield* rings.growTo(level);

        const ring = rings.at[level] ?? new Uint32Array();
        const isFree = !rings.pieces.some((slot) => this.goal.placed.includes(slot));

        return isFree ? ring : ring.filter((each) => this.isPlaced(rings, each));
    }

    /** Lists the arrangements of a level that are too few to be found while somebody waits. */
    *rarest(level: number): Generator<void, Rarest | undefined> {
        const [rings, other] = this.search.maps;

        if (!rings || other) {
            return undefined;
        }

        yield* this.getReady(level);

        // A small map is whole by now and needs no help.
        if (level <= rings.depth) {
            return undefined;
        }

        const ids = yield* this.allAt(rings, level);

        return ids.length && ids.length <= MOST_RARE ? { level, ids: [...ids] } : undefined;
    }

    /** Solves an arrangement without looking for the shortest way, one map after the other. */
    private *someWay(ids: Ids): Generator<void, number[] | undefined> {
        const { turns } = this.goal;
        const [first, second] = this.search.maps;

        if (!first) {
            return undefined;
        }

        const way = yield* new Search([first], turns, this.common).shortest(ids.slice(0, 1));

        if (!second || !way) {
            return way;
        }

        const rest = yield* this.keeping(first, second).shortest(this.search.after(ids, way).slice(1));

        return rest && [...way, ...rest];
    }

    private kept?: Search;

    /** A search for the second map by the turns that leave the first one alone. */
    private keeping(first: Rings, second: Rings): Search {
        const { turns } = this.goal;

        this.kept ??= new Search(
            [second],
            turns,
            turns.flatMap(({ to }, i) => (first.pieces.every((slot) => to[slot] === slot) ? [i] : [])),
        );

        return this.kept;
    }

    /** Writes moves that lead from the solved cube to an arrangement, without giving its answer away. */
    private *scrambleTo(ids: Ids, level: number, random: Random): Generator<void, number[] | undefined> {
        for (let i = 0; i < TRIES; i += 1) {
            const end = this.randomPath(HIDING, random, this.common);
            const way = yield* this.someWay(this.search.after(ids, reversed(end)));
            const path = [...reversed(way ?? []), ...end];

            const isSmooth = path.every((turn, j) => {
                const [now, before] = [this.goal.turns[turn], this.goal.turns[path[j - 1] ?? -1]];

                return now?.axis !== before?.axis || (now && before && now.order !== before.order);
            });

            if (way && isSmooth && path.length > level) {
                return path;
            }
        }

        return undefined;
    }

    *prepare(level: number, random: Random): Generator<void, Task | undefined> {
        yield* this.getReady(level);

        const ids = yield* this.arrangement(level, random);
        const path = ids && (yield* this.scrambleTo(ids, level, random));

        return path && { level, scramble: path.map((turn) => this.goal.turns[turn]?.label ?? "") };
    }

    *waysOf({ level, scramble }: Task): Generator<void, string[][]> {
        yield* this.getReady(level);

        const paths = yield* this.search.ways(this.idsOf(scramble), level);
        const ways = paths.map((path) => path.map((turn) => this.goal.turns[turn]?.label ?? ""));

        return unique(ways.sort((a, b) => effortOf(a) - effortOf(b)));
    }
}

/** Writes what a way does to each layer, the same for turns that only swap places. */
export function essence(way: readonly string[]): string {
    const runs: { axis: number; turns: number[] }[] = [];

    for (const { axis, layers, turns } of parseAlg(way.join(" "))) {
        let run = runs.at(-1);

        if (run?.axis !== axis) {
            run = { axis, turns: layersOf(3).map(() => 0) };
            runs.push(run);
        }

        for (const layer of layers) {
            run.turns[layer + 1] = ((run.turns[layer + 1] ?? 0) + turns + 4) % 4;
        }
    }

    return runs.map(({ axis, turns }) => `${axis}${turns.join("")}`).join(" ");
}

function unique(ways: readonly string[][]): string[][] {
    const seen = new Map<string, string[]>();

    for (const way of ways) {
        const key = essence(way);

        if (!seen.has(key)) {
            seen.set(key, way);
        }
    }

    return [...seen.values()];
}

/** What was worked out for the last goals, which is large but asked for again and again. */
const solvers = new Map<string, Solver>();
const MOST_KEPT = 3;

function solverOf(goal: Goal): Solver {
    const solver = solvers.get(goal.id) ?? new Solver(goal);

    // The one used last goes to the end, and the one at the start is let go.
    solvers.delete(goal.id);
    solvers.set(goal.id, solver);

    for (const id of [...solvers.keys()].slice(0, -MOST_KEPT)) {
        solvers.delete(id);
    }

    return solver;
}

/** Makes a scramble of a difficulty, or of the nearest one that the goal has. */
export function* prepare(goal: Goal, level: number, random: Random = Math.random): Generator<void, Task | undefined> {
    for (let away = 0; away < DEEPEST; away += 1) {
        for (const near of away ? [level - away, level + away] : [level]) {
            const task = near > 0 && near <= DEEPEST ? yield* solverOf(goal).prepare(near, random) : undefined;

            if (task) {
                return task;
            }
        }
    }

    return undefined;
}

/** Works out in advance what the hardest level of a goal would make a reader wait for. */
export const rarestOf = (goal: Goal, level: number): Generator<void, Rarest | undefined> =>
    solverOf(goal).rarest(level);

/** Lists every shortest way to solve a scramble, the easiest to turn first. */
export const waysOf = (goal: Goal, task: Task): Generator<void, string[][]> => solverOf(goal).waysOf(task);
