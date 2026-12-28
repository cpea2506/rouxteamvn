import { beforeEach, describe, expect, test } from "bun:test";
import { buildFigure, cubeSpec } from "../src/lib/content/case.ts";
import { Playback } from "../src/lib/cube/playback.ts";
import { CubePlayer } from "../src/lib/cube/player.ts";
import { lookOf } from "../src/lib/cube/snapshot.ts";

let now = 0;
let next: ((time: number) => void) | undefined;
let rest: (() => void) | undefined;
let drawn = 0;
let sounds = 0;
let player: CubePlayer;
let playback: Playback;

/** Lets time pass in pictures of 50 milliseconds, until nothing asks for another one. */
function pass(ms = 10_000): void {
    for (const end = now + ms; next && now < end;) {
        const run = next;

        next = undefined;
        now += 50;
        run(now);
    }
}

beforeEach(() => {
    now = 1_000;
    next = rest = undefined;
    drawn = sounds = 0;
    player = new CubePlayer({ alg: "R U R'" });
    playback = new Playback(
        { player: () => player, pace: () => 1, draw: () => void (drawn += 1), sound: () => void (sounds += 1) },
        {
            draw: (run) => ((next = run), 1),
            stop: () => (next = undefined),
            wait: (run) => ((rest = run), 0 as never),
            forget: () => (rest = undefined),
        },
    );
});

describe("a cube that plays by itself", () => {
    test("repeats when its lesson says so", () => {
        const loops = (fields: Record<string, string>) =>
            lookOf(buildFigure("a", cubeSpec({ alg: "R U R'", ...fields }))).loops;

        expect(loops({ plays: "true", loops: "true" })).toBe(true);
        expect(loops({ plays: "true" })).toBeFalsy();
        expect(loops({ loops: "true" })).toBeFalsy();
    });

    test("plays once, in silence", () => {
        playback.start(false);
        pass();

        expect([player.isAtEnd, sounds, rest]).toEqual([true, 0, undefined]);
        expect(drawn).toBeGreaterThan(10);

        player.seek(0);
        playback.start(false);
        expect(next).toBeUndefined();
    });

    test("starts again after a rest, until the reader takes over", () => {
        playback.start(true);
        pass();
        expect(player.isAtEnd).toBe(true);

        rest!();
        expect(player.progress).toBe(0);
        pass(600);
        playback.takeOver();
        pass();

        expect([player.isAtEnd, rest]).toEqual([true, undefined]);
    });

    test("may start once more with another algorithm", () => {
        playback.start(false);
        pass();
        playback.renew();
        playback.start(false);
        pass(200);

        expect(player.isPlaying).toBe(true);
    });

    test("does nothing without moves", () => {
        player = new CubePlayer({ alg: "" });
        playback.start(true);

        expect([next, playback.isLooping]).toEqual([undefined, false]);
    });
});

test("each layer that a reader turns sounds once", () => {
    playback.takeOver();
    player.play();
    playback.run();
    pass();

    expect(sounds).toBe(3);
});

test("a cube out of sight rests on a whole move, and goes on when it is back", () => {
    playback.start(true);
    pass(700);
    playback.rest();
    pass();

    expect(Number.isInteger(player.progress)).toBe(true);
    playback.replay();
    pass(200);
    expect(player.isPlaying).toBe(true);
});
