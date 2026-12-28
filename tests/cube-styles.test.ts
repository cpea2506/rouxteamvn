// Checks the shapes that the stickers of real cubes have, and that the pointer meets what is drawn.
import { describe, expect, test } from "bun:test";
import { stickerOutlines, stickerPlace, sub } from "../src/lib/cube/geometry.ts";
import { stickerAt } from "../src/lib/cube/hit.ts";
import { CUBE_SIZES, rotateAngle, slotsOf, solvedFacelets, type Vec3 } from "../src/lib/cube/model.ts";
import { CubePlayer } from "../src/lib/cube/player.ts";
import { CUBE_FINISHES, CUBE_STYLES, CUBE_STYLE_NAMES, styleOf, type CubeStyleName } from "../src/lib/cube/styles.ts";

const STRAIGHT = { yaw: 0, pitch: 0 };

/** Distance to the middle along the longer side, in pieces. */
const reach = (point: Vec3, centre: Vec3, size: number) => (Math.max(...sub(point, centre).map(Math.abs)) * size) / 3;

const rounded = (points: Vec3[]) => points.map((point) => point.map((at) => Math.round(at * 1e6) + 0));

describe("cube styles", () => {
    test("the classic one draws plain squares, as before there was a choice", () => {
        const outlines = stickerOutlines(3, CUBE_STYLES.classic);

        slotsOf(3).forEach(({ position, normal }, i) => {
            const { centre, half } = stickerPlace(position, normal, 3);

            expect(outlines[i]).toHaveLength(4);
            expect(outlines[i]?.every((point) => Math.abs(reach(point, centre, 3) - half) < 1e-9)).toBe(true);
        });
    });

    test("no sticker reaches past its own piece", () => {
        for (const size of CUBE_SIZES) {
            for (const style of CUBE_STYLE_NAMES.flatMap((name) => CUBE_FINISHES.map((each) => styleOf(name, each)))) {
                const outlines = stickerOutlines(size, style);

                slotsOf(size).forEach(({ position, normal }, i) => {
                    const { centre } = stickerPlace(position, normal, size);

                    for (const point of outlines[i] ?? []) {
                        expect(reach(point, centre, size)).toBeLessThan(0.5);
                    }
                });
            }
        }
    });

    test("a torn sticker keeps its damage through every move, so nothing jumps when a turn ends", () => {
        const player = new CubePlayer({ alg: "R U2 M' f x" });

        const at = (progress: number) => {
            player.seek(progress);

            return stickerOutlines(3, CUBE_STYLES.worn, player.frame(true).origins);
        };

        player.moves.forEach((move, i) => {
            const before = at(i);
            const after = new Set(at(i + 1).map((outline) => JSON.stringify(rounded(outline))));

            // The end of the turn as it is animated has to be the next state as it is drawn.
            slotsOf(3).forEach(({ position }, slot) => {
                const isTurning = move.layers.includes(position[move.axis]);
                const angle = isTurning ? move.turns * (Math.PI / 2) : 0;
                const end = (before[slot] ?? []).map((point) => rotateAngle(point, move.axis, angle));

                expect(after).toContain(JSON.stringify(rounded(end)));
            });
        });
    });

    test("every look comes with and without stickers, unless it is about the stickers", () => {
        const bare = CUBE_STYLE_NAMES.filter((name) => styleOf(name, "stickerless").body);

        expect(bare).toEqual(CUBE_STYLE_NAMES.filter((name) => name !== "frame" && name !== "worn"));
        expect(CUBE_STYLE_NAMES.some((name) => styleOf(name, "stickers").body)).toBe(false);
    });

    test("a cube tells where its stickers came from only when it is asked", () => {
        expect(new CubePlayer({ alg: "R" }).frame().origins).toBeUndefined();
    });

    test("a click meets the middle of a sticker in every style, and nothing where a corner is taken off", () => {
        const frame = { state: solvedFacelets() };

        const slotAt = (name: CubeStyleName, x: number, y: number) =>
            stickerAt(STRAIGHT, 400, frame, CUBE_STYLES[name], x, y);

        for (const name of CUBE_STYLE_NAMES) {
            expect(slotsOf(3)[slotAt(name, 190, 200) ?? -1]?.position).toEqual([0, 0, 1]);
        }

        // A point inside the square of the centre, close to its corner.
        expect(slotAt("classic", 225, 225)).toBeDefined();
        expect(slotAt("centre", 225, 225)).toBeUndefined();
    });
});
