import { beforeEach, describe, expect, test } from "bun:test";
import { Playback } from "../src/lib/cube/playback.ts";
import { CubePlayer } from "../src/lib/cube/player.ts";

let now = 0;
let next: ((time: number) => void) | undefined;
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
    next = undefined;
    player = new CubePlayer({ alg: "R U R'" });
    playback = new Playback(
        { player: () => player, pace: () => 1, draw: () => undefined, sound: () => undefined },
        {
            draw: (run) => ((next = run), 1),
            stop: () => (next = undefined),
            wait: () => 0 as never,
            forget: () => undefined,
        },
    );
});

describe("a cube that plays by itself", () => {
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
