// Checks every cube of the lessons for what no reader could follow, whatever method it is about.
import { playedAlg } from "../src/lib/content/algtext.ts";
import type { FigureData } from "../src/lib/content/types.ts";
import { sizeOf } from "../src/lib/cube/model.ts";
import { cubeProblems } from "../src/lib/cube/pieces.ts";
import { snapshotFacelets } from "../src/lib/cube/snapshot.ts";
import { isSolvedBy } from "../src/lib/cube/solved.ts";
import { figuresIn } from "../src/lib/content/figures.ts";
import { pages } from "./site-pages.ts";

const MIN_STICKERS = 2;

const hardFailures: string[] = [];
const warnings: string[] = [];
const ids = new Set<string>();
let algCount = 0;

/** Returns how many ways of solving a cube leave a coloured sticker out of place. */
function unsolvedIn({ cube, algs, steps }: FigureData): number {
    const start = snapshotFacelets(cube);
    const ways = steps ? [playedAlg(algs, true)] : algs.map(({ alg }) => alg);

    return ways.filter((alg) => alg && !isSolvedBy(start, alg)).length;
}

for (const [path, page] of Object.entries(pages)) {
    const figures = figuresIn(page.blocks);
    let unsolved = 0;

    for (const figure of figures) {
        const start = snapshotFacelets(figure.cube);
        const known = start.filter((facelet) => facelet !== null).length;

        algCount += figure.algs.length;
        unsolved += unsolvedIn(figure);

        if (ids.has(figure.id)) {
            hardFailures.push(`${path} ${figure.id}: the id is used twice`);
        }

        ids.add(figure.id);

        if (known < MIN_STICKERS) {
            warnings.push(`${path} ${figure.id}: only ${known} stickers`);
        }

        if (sizeOf(start) === 3) {
            warnings.push(...cubeProblems(start).map((problem) => `${path} ${figure.id}: ${problem}`));
        }
    }

    // Many cases end before the cube is solved on purpose, so a lesson gets one line for them all.
    if (unsolved) {
        warnings.push(`${path}: ${unsolved} algorithms leave coloured stickers unsolved`);
    }
}

console.log(`${ids.size} figures, ${algCount} algorithms`);
console.log(`${warnings.length} warnings`);

for (const line of warnings) {
    console.log("  WARN", line);
}

console.log(hardFailures.length ? `${hardFailures.length} FAILED` : "figures ok");

for (const line of hardFailures) {
    console.log("  FAIL", line);
}

process.exit(hardFailures.length ? 1 : 0);
