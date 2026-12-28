// Plays a cube over time, by itself or for a reader. The time comes from outside, so a test can run it.
import type { CubePlayer } from "./player.ts";
import { MAX_FRAME_MS } from "./spin.ts";

/** How long the solved case rests before it plays again. */
const LOOP_REST_MS = 1400;

/** Time as the browser keeps it. */
export interface Clock {
    /** Calls back with the time of the next picture on the screen. */
    draw: (run: (time: number) => void) => number;
    stop: (request: number) => void;
    wait: (run: () => void, ms: number) => ReturnType<typeof setTimeout>;
    forget: (timer: ReturnType<typeof setTimeout> | undefined) => void;
}

const BROWSER: Clock = {
    draw: (run) => requestAnimationFrame(run),
    stop: (request) => cancelAnimationFrame(request),
    wait: (run, ms) => setTimeout(run, ms),
    forget: (timer) => clearTimeout(timer),
};

interface Cube {
    player: () => CubePlayer;
    /** How many times faster than usual the layers turn. */
    pace: () => number;
    /** Draws the cube as it is now. */
    draw: () => void;
    /** Sounds a layer that turned. */
    sound: () => void;
}

export class Playback {
    private request = 0;
    private lastTime = 0;
    private timer: ReturnType<typeof setTimeout> | undefined;
    /** Set once it started by itself, which happens once for each algorithm. */
    private hasStarted = false;
    /** A cube that starts on its own stays silent until the reader takes over. */
    private isHeard = false;
    /** Whether it still plays on its own, over and over. */
    isLooping = false;

    constructor(
        private readonly cube: Cube,
        private readonly clock: Clock = BROWSER,
    ) {}

    /** Goes on with whatever the player has to do, one picture after the other. */
    run(): void {
        if (!this.request) {
            this.request = this.clock.draw(this.tick);
        }
    }

    private readonly tick = (time: number): void => {
        const player = this.cube.player();
        const delta = this.lastTime ? Math.min(time - this.lastTime, MAX_FRAME_MS) : 16;
        const before = player.progress;
        const isMoving = player.tick(delta * this.cube.pace());

        this.hear(before);

        if (!isMoving && this.isLooping && player.isAtEnd) {
            this.timer = this.clock.wait(() => this.replay(), LOOP_REST_MS);
        }

        this.cube.draw();
        this.lastTime = isMoving ? time : 0;
        this.request = isMoving ? this.clock.draw(this.tick) : 0;
    };

    /** Sounds halfway through a move, where the layer is fastest, in either direction. */
    hear(before: number): void {
        if (this.isHeard && Math.round(before) !== Math.round(this.cube.player().progress)) {
            this.cube.sound();
        }
    }

    /** Plays without being asked, once and silently, or over and over. */
    start(loops: boolean): void {
        const player = this.cube.player();

        if (this.hasStarted || !player.length) {
            return;
        }

        this.hasStarted = true;
        this.isHeard = false;
        this.isLooping = loops;
        player.play();
        this.run();
    }

    /** Lets another algorithm start by itself as well. */
    renew(): void {
        this.hasStarted = false;
    }

    /** Goes on with a cube that plays over and over, such as one that is in sight again. */
    replay(): void {
        if (this.isLooping) {
            this.cube.player().play();
            this.run();
        }
    }

    /** Leaves the cube to the reader, whom one that turns by itself would only disturb. */
    takeOver(): void {
        this.isHeard = true;
        this.stopLooping();
    }

    stopLooping(): void {
        this.isLooping = false;
        this.clock.forget(this.timer);
    }

    /** Rests while the cube is out of sight. */
    rest(): void {
        this.clock.forget(this.timer);
        this.cube.player().pause();
    }

    stop(): void {
        this.stopLooping();
        this.clock.stop(this.request);
    }
}
