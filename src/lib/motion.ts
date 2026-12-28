// Lets the blocks inside columns arrive once a reader gets to them.
import { isCalm } from "./calm.ts";
import { arrivalOf, type Motion, type MotionPace } from "./content/motion.ts";

/** Blocks that show what the text around them is about. */
const PICTURES = ".gallery, .photo, .picture";

/** Names the curves of the styles, which an animation by code cannot use by name. */
const CURVES: Record<MotionPace, string | undefined> = { soft: "--ease", even: undefined, spring: "--spring" };

/** Returns a curve that the styles define, for an animation by code. */
export const curveOf = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name);

/** Returns how long something glides to its place, in milliseconds. */
export const glideTime = (): number => Number.parseFloat(curveOf("--slow")) * 1000;

const STIFFNESS = 0.55;

/** Resists more the further something is pulled past its end, and never gives way by more than a size. */
export const rubberband = (overshoot: number, size: number): number =>
    (overshoot * size * STIFFNESS) / (size + STIFFNESS * Math.abs(overshoot));

/** Tells whether the reader already sees a text, which must not go and come back. */
const isRead = (block: Element): boolean =>
    document.documentElement.dataset.first !== undefined &&
    !block.matches(PICTURES) &&
    block.getBoundingClientRect().top < innerHeight;

interface Piece {
    block: Element;
    animation: Animation;
    /** Place in the wave, counted over the columns and down inside each. */
    at: number;
}

/**
 * Hides the blocks of the columns in a row, and shows each one as it comes into sight. Returns how to
 * stop, which leaves every block where it belongs.
 */
export function playArrival(row: Element, motion: Motion): () => void {
    const calm = isCalm();

    const pieces = [...row.children].flatMap((column, i) =>
        [...column.children].flatMap((block, j): Piece[] => {
            const arrival = arrivalOf(motion, i + j, block.matches(PICTURES), calm);

            // The picture of a step that is not chosen comes and goes with its step.
            if (!arrival || !block.checkVisibility() || isRead(block)) {
                return [];
            }

            const curve = CURVES[arrival.pace];
            const easing = curve ? curveOf(curve) : "ease-in-out";
            const animation = block.animate(arrival.frames, { ...arrival.timing, easing });

            animation.pause();

            return [{ block, animation, at: i + j }];
        }),
    );

    const observer = new IntersectionObserver((entries) => {
        const seen = pieces.filter(({ block }) =>
            entries.some(({ target, isIntersecting }) => target === block && isIntersecting),
        );

        // Counted from the first one in sight, or the end of a long list would keep the reader waiting.
        const first = Math.min(...seen.map(({ at }) => at));

        for (const { block, animation, at } of seen) {
            const arrival = arrivalOf(motion, at - first, block.matches(PICTURES), calm);

            animation.effect?.updateTiming({ delay: arrival?.timing.delay ?? 0 });
            animation.play();

            if (!motion.repeats) {
                observer.unobserve(block);
            }
        }

        for (const { target, isIntersecting } of entries) {
            const piece = pieces.find(({ block }) => block === target);

            if (motion.repeats && !isIntersecting && piece?.animation.playState === "finished") {
                piece.animation.currentTime = 0;
                piece.animation.pause();
            }
        }
    });

    pieces.forEach(({ block }) => observer.observe(block));

    // Paper shows everything, also what was never in sight.
    const stop = () => {
        observer.disconnect();
        pieces.forEach(({ animation }) => animation.cancel());
    };

    addEventListener("beforeprint", stop);

    return () => {
        removeEventListener("beforeprint", stop);
        stop();
    };
}
