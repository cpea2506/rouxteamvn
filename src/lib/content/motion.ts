// Works out how the blocks of a page arrive, the same for readers and for the preview in Studio.

export const MOTION_KINDS = ["none", "fade", "move", "zoom"] as const;
export type MotionKind = (typeof MOTION_KINDS)[number];

/** Where a block that moves comes from. */
export const MOTION_SIDES = ["below", "above", "left", "right"] as const;
export type MotionSide = (typeof MOTION_SIDES)[number];

export const MOTION_PACES = ["soft", "even", "spring"] as const;
export type MotionPace = (typeof MOTION_PACES)[number];

export interface Motion {
    kind: MotionKind;
    side: MotionSide;
    pace: MotionPace;
    /** Milliseconds that one block takes. */
    duration: number;
    /** Milliseconds before the first block. */
    delay: number;
    /** Milliseconds between the first block and the second, where the later ones follow faster. */
    gap: number;
    /** Plays again each time the reader comes back to it. */
    repeats: boolean;
    /** Counts a number on a line of its own up from 0. */
    counts: boolean;
}

/** The bounds of each number and where it starts. */
export const MOTION_NUMBERS = {
    duration: { min: 100, max: 2000, step: 50, start: 550 },
    delay: { min: 0, max: 2000, step: 50, start: 0 },
    gap: { min: 0, max: 500, step: 10, start: 120 },
} as const;

export const STILL: Motion = {
    kind: "none",
    side: "below",
    pace: "soft",
    duration: MOTION_NUMBERS.duration.start,
    delay: MOTION_NUMBERS.delay.start,
    gap: MOTION_NUMBERS.gap.start,
    repeats: false,
    counts: false,
};

/** Pixels a block moves, few enough that its text can be followed. */
const DISTANCE = 16;
/** A cube or a picture is large, so it takes longer and grows instead of moving. */
const PICTURE_SHARE = 1.25;
/** Milliseconds of the fade that takes the place of a movement for readers who asked for less of it. */
const CALM_MS = 250;

const OFFSETS: Record<MotionSide, string> = {
    below: `0, ${DISTANCE}px`,
    above: `0, -${DISTANCE}px`,
    left: `-${DISTANCE}px, 0`,
    right: `${DISTANCE}px, 0`,
};

function awayOf({ kind, side }: Motion, isPicture: boolean): string | undefined {
    if (kind === "zoom" || (kind === "move" && isPicture && side === "below")) {
        return `scale(${isPicture ? 0.96 : 0.92})`;
    }

    return kind === "move" ? `translate(${OFFSETS[side]})` : undefined;
}

export interface Arrival {
    frames: Record<string, string | number>[];
    timing: { duration: number; delay: number; fill: "backwards" };
    /** Kept apart from the timing, since only the browser knows the curve. */
    pace: MotionPace;
}

/** Returns how one block arrives by its place among the others, or nothing when it is simply there. */
export function arrivalOf(motion: Motion, at: number, isPicture: boolean, isCalm: boolean): Arrival | undefined {
    const { kind, pace, duration, delay, gap } = motion;

    if (kind === "none") {
        return undefined;
    }

    if (isCalm) {
        return {
            frames: [{ opacity: 0 }, { opacity: 1 }],
            timing: { duration: Math.min(duration, CALM_MS), delay: 0, fill: "backwards" },
            pace: "even",
        };
    }

    const away = awayOf(motion, isPicture);

    return {
        frames: away
            ? [
                  { opacity: 0, transform: away },
                  { opacity: 1, transform: "none" },
              ]
            : [{ opacity: 0 }, { opacity: 1 }],
        timing: {
            duration: Math.round(duration * (isPicture ? PICTURE_SHARE : 1)),
            // The gaps shrink, so the blocks arrive as one wave.
            delay: Math.round(delay + gap * Math.log2(at + 1)),
            fill: "backwards",
        },
        pace,
    };
}
