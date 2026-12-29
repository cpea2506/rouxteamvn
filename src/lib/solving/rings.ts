// Maps the arrangements of a few pieces around the solved one, ring by ring and only as far as asked.
import { SLOTS } from "../cube/model.ts";
import { kindOf, type Turn } from "./goal.ts";

/** Places of an edge or a corner, counted with the ways it can be turned there. */
const PLACES = 24;
/** Arrangements worked through at a time. */
const STRIDE = 2048;
/** Size of a ring that is close enough to everything else to search from. */
const LARGE = 100_000;

const slotsOf = (kind: number): number[] => SLOTS.flatMap((_, slot) => (kindOf(slot) === kind ? [slot] : []));
const SLOTS_OF: Record<number, number[]> = { 2: slotsOf(2), 3: slotsOf(3) };

/** Writes where some pieces are as one number, and looks up where each turn takes them. */
class Part {
    readonly size: number;
    private readonly slots: number[][];
    /** Where every turn leads from each number, all turns of one number side by side. */
    readonly next: Uint16Array;

    constructor(pieces: readonly number[], turns: readonly Turn[]) {
        this.slots = pieces.map((slot) => SLOTS_OF[kindOf(slot)] ?? []);
        this.size = PLACES ** pieces.length;
        this.next = new Uint16Array(this.size * turns.length);

        // Each piece on its own first, since looking up every spot of every number would take long.
        const steps = this.slots.map((slots) =>
            slots.flatMap((spot) => turns.map(({ to }) => slots.indexOf(to[spot] ?? 0))),
        );

        for (let id = 0; id < this.size; id += 1) {
            for (let turn = 0; turn < turns.length; turn += 1) {
                let to = 0;

                for (let i = 0; i < steps.length; i += 1) {
                    const place = Math.floor(id / PLACES ** (steps.length - 1 - i)) % PLACES;

                    to = to * PLACES + (steps[i]?.[place * turns.length + turn] ?? 0);
                }

                this.next[id * turns.length + turn] = to;
            }
        }
    }

    id(spots: readonly number[]): number {
        return spots.reduce((id, spot, i) => id * PLACES + (this.slots[i]?.indexOf(spot) ?? 0), 0);
    }

    spots(id: number): number[] {
        return this.slots.map((slots, i) => {
            const place = Math.floor(id / PLACES ** (this.slots.length - 1 - i)) % PLACES;

            return slots[place] ?? 0;
        });
    }
}

/** Pieces that fit into one map. */
export const MOST_MAPPED = 5;

export class Rings {
    readonly home: number;
    /** The arrangements at each distance that is known. */
    readonly at: Uint32Array[] = [];
    private readonly first: Part;
    private readonly rest: Part;
    private readonly cut: number;
    /** One more than the distance, so that 0 is unknown. */
    private readonly reached: Uint8Array;

    constructor(
        readonly pieces: readonly number[],
        readonly turns: readonly Turn[],
    ) {
        this.cut = Math.min(3, pieces.length - 1);
        this.first = new Part(pieces.slice(0, this.cut), turns);
        this.rest = new Part(pieces.slice(this.cut), turns);
        this.reached = new Uint8Array(this.first.size * this.rest.size);
        this.home = this.id(pieces);
        this.reached[this.home] = 1;
        this.at.push(Uint32Array.of(this.home));
    }

    id(spots: readonly number[]): number {
        return this.first.id(spots.slice(0, this.cut)) * this.rest.size + this.rest.id(spots.slice(this.cut));
    }

    spots(id: number): number[] {
        return [...this.first.spots(Math.floor(id / this.rest.size)), ...this.rest.spots(id % this.rest.size)];
    }

    turned(id: number, turn: number): number {
        const { first, rest } = this;
        const high = Math.floor(id / rest.size);
        const count = this.turns.length;

        return (
            (first.next[high * count + turn] ?? 0) * rest.size +
            (rest.next[(id - high * rest.size) * count + turn] ?? 0)
        );
    }

    get depth(): number {
        return this.at.length - 1;
    }

    /** Whether every arrangement that the turns lead to is known. */
    get isComplete(): boolean {
        return !this.at.at(-1)?.length;
    }

    /** Returns the distance to the solved arrangement, or the least it can be beyond the known rings. */
    atLeast(id: number): number {
        const reached = this.reached[id] ?? 0;

        return reached ? reached - 1 : this.isComplete ? Infinity : this.depth + 1;
    }

    *growTo(depth: number): Generator<void> {
        while (this.depth < depth && !this.isComplete) {
            this.grow();
            yield;
        }
    }

    /** Goes on until a search from anywhere has only a few moves left before it meets a ring. */
    *growLarge(): Generator<void> {
        while (!this.isComplete && (this.at.at(-1)?.length ?? 0) < LARGE) {
            this.grow();
            yield;
        }
    }

    /** The ring that is under way, kept here because more than one search can wait for it. */
    private found: number[] = [];
    private done = 0;

    private grow(): void {
        const last = this.at.at(-1) ?? new Uint32Array();
        const { first, rest, reached, found } = this;
        const count = this.turns.length;
        const mark = this.at.length + 1;
        const end = Math.min(this.done + STRIDE, last.length);

        for (let i = this.done; i < end; i += 1) {
            const id = last[i] ?? 0;
            const high = Math.floor(id / rest.size);
            const low = (id - high * rest.size) * count;

            for (let turn = 0; turn < count; turn += 1) {
                const to = (first.next[high * count + turn] ?? 0) * rest.size + (rest.next[low + turn] ?? 0);

                if (!reached[to]) {
                    reached[to] = mark;
                    found.push(to);
                }
            }
        }

        this.done = end;

        if (end === last.length) {
            this.at.push(Uint32Array.from(found));
            this.found = [];
            this.done = 0;
        }
    }
}
