import { parseAlgText, playedAlg } from "./algtext.ts";
import { readArrows } from "./arrows.ts";
import { applyMoves, solvedFacelets, type CubeSize } from "../cube/model.ts";
import { invertAlg, parseAlg } from "../cube/notation.ts";
import { faceletString } from "../cube/snapshot.ts";
import { DEFAULT_VIEW } from "../cube/view.ts";
import { CHECKS, rightPlaces, type Check } from "../cube/right.ts";
import { slotOf } from "../cube/stickers.ts";
import {
    CUBE_FRAMES,
    type Arrow,
    type CubeFields,
    type CubeFrame,
    type FigureAlg,
    type FigureData,
    type Run,
    type ViewMode,
} from "./types.ts";

const VIEW_MODES = ["cube", "back", "see-through"] as const satisfies ViewMode[];

interface CaseSpec {
    /** Default 3. */
    size?: CubeSize;
    title?: string;
    /**
     * Moves of the case, or several ways separated by `|`. The start is the first way run backwards
     * from the solved cube.
     */
    alg?: string;
    /** Moves that lead from the solved cube to the start, whatever `alg` does. */
    scramble?: string;
    /** Keeps the scramble off the page, where it still makes the start. */
    hidesScramble?: boolean;
    /** Plays the ways of `alg` one after another, as parts of one solution. */
    steps?: boolean;
    /** Names of these parts, in their order. */
    names?: string[];
    /** Plays the cube once it is in sight. */
    plays?: boolean;
    /** Starts over after that, until the reader takes over. */
    loops?: boolean;
    /** Shows no card, where the title only names the cube for a screen reader. */
    frame?: CubeFrame;
    /** Shows the start as a still picture, drawn this way. */
    still?: ViewMode;
    /** "solved" plays `alg` from the solved cube instead of towards it. */
    start?: string;
    /** Stickers to grey, named by their place on a solved cube. */
    hide?: string[];
    view?: Partial<typeof DEFAULT_VIEW>;
    /** Sticker indices to fade. */
    faded?: number[];
    /** Fades the pieces that pass these checks, at the start and again after each step. */
    dims?: Check[];
    arrows?: Arrow[];
}

const FIELD_NAMES: readonly string[] = [
    "size",
    "title",
    "alg",
    "scramble",
    "hidesScramble",
    "steps",
    "names",
    "plays",
    "loops",
    "frame",
    "still",
    "start",
    "hide",
    "view",
    "faded",
    "dims",
    "arrows",
];

export const isCubeFields = (value: unknown): value is CubeFields =>
    typeof value === "object" &&
    value !== null &&
    Object.entries(value).every(([name, text]) => FIELD_NAMES.includes(name) && typeof text === "string");

const run = (text: string): Run[] => [{ text }];

/** Reads `*R U R' | U2 R = U R`, with a star for the best way and moves that differ from the text. */
export const readAlgs = (source: string, size: CubeSize = 3): FigureAlg[] =>
    source
        .split("|")
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
            const written = part.replace(/^\*\s*/, "");
            // The last sign counts, since words may hold one of their own, as in "=))".
            const [, text = written, moves] = /^(.*)\s=\s*([^=]*)$/.exec(written) ?? [];

            return {
                text: text.trim(),
                alg: moves ?? parseAlgText(text, size) ?? text,
                recommended: part.startsWith("*"),
            };
        });

export const writeAlgs = (algs: Pick<FigureAlg, "text" | "alg" | "recommended">[], size: CubeSize = 3): string =>
    algs
        .map(({ text, alg, recommended }) => {
            const isSame = (parseAlgText(text, size) ?? text) === alg;

            return `${recommended ? "*" : ""}${text}${isSame ? "" : ` = ${alg}`}`;
        })
        .join(" | ");

/** Returns the moves that lead from the solved cube to the start. */
export function setupOf({ start, scramble, size }: Pick<CaseSpec, "start" | "scramble" | "size">, alg: string): string {
    if (scramble) {
        return scramble;
    }

    return start === "solved" || !alg ? "" : invertAlg(alg, size);
}

function startOf(spec: CaseSpec, alg: string): string {
    const { size = 3 } = spec;
    const hidden = new Set(spec.hide?.map((name) => slotOf(name, size)));
    const base = solvedFacelets(size).map((facelet, i) => (hidden.has(i) ? null : facelet));

    return faceletString(applyMoves(base, parseAlg(setupOf(spec, alg), size)));
}

/** Reads the fields the editor keeps of a cube, which are all text. */
export function cubeSpec(fields: CubeFields): CaseSpec {
    const numbers = (value?: string) => value?.split(",").map(Number);
    const names = (value?: string) => value?.split(/\s+/).filter(Boolean);
    const [yaw, pitch] = numbers(fields.view) ?? [];
    const size = fields.size === "4" ? 4 : 3;

    return {
        size,
        title: fields.title,
        alg: fields.alg,
        scramble: fields.scramble,
        hidesScramble: fields.hidesScramble === "true",
        steps: fields.steps === "true",
        names: fields.names?.split("|").map((name) => name.trim()),
        plays: fields.plays === "true",
        loops: fields.loops === "true",
        frame: CUBE_FRAMES.find((frame) => frame === fields.frame),
        still: VIEW_MODES.find((mode) => mode === fields.still),
        start: fields.start,
        hide: names(fields.hide),
        faded: numbers(fields.faded),
        dims: fields.dims ? CHECKS.filter((check) => names(fields.dims)?.includes(check)) : undefined,
        arrows: fields.arrows ? readArrows(fields.arrows, size) : undefined,
        view: {
            ...(yaw !== undefined && !Number.isNaN(yaw) ? { yaw } : {}),
            ...(pitch !== undefined && !Number.isNaN(pitch) ? { pitch } : {}),
        },
    };
}

/** Lists what is faded after some moves, chosen by hand or because it is right by then. */
function fadedAfter({ size = 3, faded = [], dims = [] }: CaseSpec, setup: string, alg: string): number[] {
    const moves = parseAlg(alg, size);
    const state = applyMoves(applyMoves(solvedFacelets(size), parseAlg(setup, size)), moves);

    const chosen = applyMoves(
        state.map((_, slot) => (faded.includes(slot) ? "U" : null)),
        moves,
    );

    const right = new Set(rightPlaces(state, dims));

    return chosen.flatMap((mark, slot) => (mark || right.has(slot) ? [slot] : []));
}

/** Builds the cube a case describes, the same way on the site and in the editor. */
export function buildFigure(id: string, spec: CaseSpec): FigureData {
    const algs = readAlgs(spec.alg ?? "", spec.size).map((alg, i) => {
        const name = spec.steps && spec.names?.[i];

        return name ? { ...alg, name } : alg;
    });

    // Reads every way once, so a wrong move stops the build and not the reader's page.
    for (const { alg } of algs) {
        parseAlg(alg, spec.size);
    }

    const played = playedAlg(algs, spec.steps);
    const setup = setupOf(spec, played);

    return {
        id,
        title: spec.title ? run(spec.title) : [],
        algs: spec.dims?.length
            ? algs.map((alg, i) => ({
                  ...alg,
                  faded: fadedAfter(spec, setup, spec.steps ? playedAlg(algs.slice(0, i + 1), true) : alg.alg),
              }))
            : algs,
        ...(spec.scramble && !spec.hidesScramble ? { scramble: spec.scramble } : {}),
        ...(spec.steps ? { steps: true } : {}),
        ...(spec.still ? { still: spec.still } : {}),
        ...(spec.plays ? { plays: true } : {}),
        ...(spec.plays && spec.loops ? { loops: true } : {}),
        ...(spec.frame ? { frame: spec.frame } : {}),
        cube: {
            ...DEFAULT_VIEW,
            ...spec.view,
            facelets: startOf(spec, played),
            ...(spec.dims?.length ? { faded: fadedAfter(spec, setup, "") } : spec.faded ? { faded: spec.faded } : {}),
            ...(spec.arrows ? { arrows: spec.arrows } : {}),
        },
    };
}
