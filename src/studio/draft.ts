import { parseAlgText, playedAlg } from "../lib/content/algtext.ts";
import { buildFigure, cubeSpec, readAlgs, setupOf, writeAlgs } from "../lib/content/case.ts";
import { PLAIN_ARROW, isSameEnd, writeArrows } from "../lib/content/arrows.ts";
import type {
    Arrow,
    ArrowEnd,
    ArrowStyle,
    CubeFields,
    CubeFrame,
    CubeSnapshot,
    FigureData,
    ViewMode,
} from "../lib/content/types.ts";
import {
    outerLayer,
    permutationOf,
    slotsOf,
    solvedFacelets,
    type CubeSize,
    type Facelet,
    type Facelets,
} from "../lib/cube/model.ts";
import { isMove, parseAlg, straight } from "../lib/cube/notation.ts";
import { isSolvedBy } from "../lib/cube/solved.ts";
import type { Check } from "../lib/cube/right.ts";
import { STICKER_NAMES, slotOf, slotsOfPiece } from "../lib/cube/stickers.ts";
import { DEFAULT_VIEW, MAX_PITCH } from "../lib/cube/view.ts";
import type { CubeBlock } from "./shared/lessons.ts";

export interface DraftAlg {
    /** What the card shows, which may hold a remark beside the moves. */
    text: string;
    alg: string;
    recommended: boolean;
    /** What the step is called, which is only shown for parts of one solution. */
    name: string;
}

export interface CubeDraft {
    size: CubeSize;
    title: string;
    /** Every way to solve the case. Without a scramble the first one decides where the cube starts. */
    algs: DraftAlg[];
    /** Whether the algorithms are parts of one solution, played in order. */
    isStepped: boolean;
    startsSolved: boolean;
    /** Grey stickers by their place on a solved cube. */
    hidden: number[];
    camera: { yaw: number; pitch: number };
    /** Moves from the solved cube to the start, which win over the algorithms. */
    scramble: string;
    showsScramble: boolean;
    /** Stickers that fade, named the way the grey ones are, so they stay with their pieces. */
    faded: number[];
    /** What makes a piece fade by itself, at the start and again after each step. */
    dims: Check[];
    /** Arrows between places at the start, whatever pieces are there. */
    arrows: Arrow[];
    /** How the still picture is drawn that readers get, or null for a cube they can turn and play. */
    still: ViewMode | null;
    /** Whether the cube plays by itself once a reader sees it. */
    plays: boolean;
    /** Whether it then starts over until the reader takes over. */
    loops: boolean;
    /** What stands around the cube, or null for the whole card. */
    frame: CubeFrame | null;
}

/** What a click on the cube changes about a sticker. */
export type Mark = "grey" | "fade";
export type Tool = Mark | "arrow";

/** How much of the cube one click is about. */
export const SCOPES = ["sticker", "piece", "layer", "colour"] as const;
export type Scope = (typeof SCOPES)[number];

export const MAX_TITLE = 120;
export const MAX_ALG = 160;
/** Cubes with fewer coloured stickers show nothing, and `verify` rejects them. */
const MIN_COLOURED = 2;

const SOLVED = { 3: solvedFacelets(3), 4: solvedFacelets(4) };

/** A word of two letters or more, one of which stands for no move. */
const WORD = /(?=\S*\p{L}{2})\S*[^\P{L}RLUDFBMESrludfbxyzw]/u;

/** Tells words from moves with a mistake, which have two moves in a row. */
function isWords(text: string, size: CubeSize): boolean {
    const tokens = text.split(/[\s()[\]]+/).filter(Boolean);
    const isRow = tokens.some((token, i) => i && isMove(token, size) && isMove(tokens[i - 1]!, size));

    return !isRow && WORD.test(text);
}

/** Returns the moves of a line, which are empty for words, or nothing where one has a mistake. */
export const movesOf = (text: string, size: CubeSize): string | undefined =>
    text ? (parseAlgText(text, size) ?? (isWords(text, size) ? "" : undefined)) : "";

/** Writes moves the way the lessons do, where two layers of a 3x3 are `r` and never `Rw`. */
export function tidyAlg(text: string, size: CubeSize): string {
    const plain = text
        .replaceAll("|", " ")
        .replace(/^[*\s]+/, "")
        .replace(/\s+/g, " ")
        .trim();

    if (movesOf(plain, size) === "") {
        return plain;
    }

    const tidy = straight(plain).replaceAll("=", " ").replace(/\s+/g, " ").trim();

    return size === 3 ? tidy.replace(/([RLUDFB])w/g, (_, face: string) => face.toLowerCase()) : tidy;
}

/** Returns the first part of a text that is no move, if there is one. */
export const strayMove = (text: string, size: CubeSize): string | undefined =>
    tidyAlg(text, size)
        .split(/[\s()[\]]+/)
        .find((token) => token && !isMove(token, size));

/** Leaves out the sign that stands between two names. */
export const tidyName = (name: string): string => name.replaceAll("|", " ").trim();

/** Returns the moves the cube plays. */
export const mainAlg = ({ algs, isStepped }: CubeDraft): string => playedAlg(algs, isStepped);

/** Returns which sticker sits in each slot after some moves, by its place before the setup. */
function stickersAt(draft: CubeDraft, movesDone: number): number[] {
    const alg = mainAlg(draft);
    const { size, scramble, startsSolved } = draft;
    const setup = setupOf({ size, scramble, start: startsSolved ? "solved" : "" }, alg);
    const moves = [...parseAlg(setup, size), ...parseAlg(alg, size).slice(0, movesDone)];

    return moves.reduce(
        (stickers, move) => {
            const next = [...stickers];

            for (const [from, to] of permutationOf(move, size)) {
                next[to] = stickers[from] ?? to;
            }

            return next;
        },
        slotsOf(size).map((_, slot) => slot),
    );
}

const colourOf = ({ size }: Pick<CubeDraft, "size">, sticker: number): Facelet => SOLVED[size][sticker] ?? null;

export const startOf = (draft: CubeDraft): Facelets =>
    stickersAt(draft, 0).map((sticker) => (draft.hidden.includes(sticker) ? null : colourOf(draft, sticker)));

/** Where cubes start, as text to compare. A cube that changes has new fields, so none is ever out of date. */
const starts = new WeakMap<CubeFields, string>();

function startTextOf(fields: CubeFields): string {
    let start = starts.get(fields);

    if (start === undefined) {
        const draft = draftOf(fields);

        try {
            const { yaw, pitch } = draft.camera;
            // The same case from another side may have a name of its own.
            const side = [Math.floor(yaw / 90), Math.sign(pitch)];

            start = isSolvedBy(startOf(draft), "") ? "" : JSON.stringify([startOf(draft), draft.faded, side]);
        } catch {
            start = "";
        }

        starts.set(fields, start);
    }

    return start;
}

/** Returns the name of another cube that starts exactly like this one, so that one of the names is wrong. */
export function twinOf(cube: CubeBlock, others: readonly CubeBlock[]): string | undefined {
    const name = draftOf(cube.fields).title.trim();
    const start = startTextOf(cube.fields);

    if (!name || !start) {
        return undefined;
    }

    return others
        .filter(({ id, fields }) => id !== cube.id && startTextOf(fields) === start)
        .map(({ fields }) => draftOf(fields).title.trim())
        .find((other) => other && other !== name);
}

/** Returns the numbers of the algorithms that do not solve the cube, or of the last step. */
export function unsolvedAlgs(draft: CubeDraft): number[] {
    const { algs, isStepped } = draft;
    const start = startOf(draft);

    if (isStepped) {
        return isSolvedBy(start, mainAlg(draft)) ? [] : [algs.length];
    }

    return algs.flatMap(({ alg }, i) => (!alg || isSolvedBy(start, alg) ? [] : [i + 1]));
}

export type Problem = "alg" | "title" | "grey" | "view";

export function problemOf(draft: CubeDraft): Problem | undefined {
    const { yaw, pitch } = draft.camera;

    try {
        if (draft.algs.some(({ text, alg }) => text.length > MAX_ALG || !parseAlg(alg, draft.size))) {
            return "alg";
        }

        parseAlg(draft.scramble, draft.size);
    } catch {
        return "alg";
    }

    if (draft.title.length > MAX_TITLE) {
        return "title";
    }

    const faded = fadedPlaces(draft);

    if (startOf(draft).filter((facelet, slot) => facelet && !faded.includes(slot)).length < MIN_COLOURED) {
        return "grey";
    }

    if (![yaw, pitch].every(Number.isFinite) || Math.abs(pitch) > MAX_PITCH) {
        return "view";
    }

    return undefined;
}

const FIELDS = { grey: "hidden", fade: "faded" } as const satisfies Record<Mark, keyof CubeDraft>;

/** The mark each one takes away, since a sticker is either grey or faded. */
const RIVALS = { grey: "faded", fade: "hidden" } as const satisfies Record<Mark, keyof CubeDraft>;

/** Returns the slots that a click on one of them is about, as the cube is after some moves. */
export function reachOf(draft: CubeDraft, scope: Scope, slot: number, movesDone: number): number[] {
    const slots = slotsOf(draft.size);

    switch (scope) {
        case "sticker":
            return [slot];
        case "piece":
            return slotsOfPiece(slot, draft.size);
        case "layer": {
            const { position, normal } = slots[slot]!;
            const isInner = (c: number) => Math.abs(c) !== outerLayer(draft.size);
            const middles = ([0, 1, 2] as const).filter((axis) => !normal[axis] && isInner(position[axis]));
            const [middle] = middles;

            // An edge is in one middle layer only, so it alone can stand for M, E or S.
            if (middle !== undefined && middles.length === 1) {
                return slots.flatMap((each, i) => (isInner(each.position[middle]) ? [i] : []));
            }

            const axis = normal.findIndex(Boolean);

            return slots.flatMap((each, i) => (each.position[axis] === position[axis] ? [i] : []));
        }
        case "colour": {
            const colours = stickersAt(draft, movesDone).map((sticker) => colourOf(draft, sticker));

            return colours[slot] ? colours.flatMap((colour, i) => (colour === colours[slot] ? [i] : [])) : [slot];
        }
    }
}

export const markedBy = (draft: CubeDraft, tool: Mark): number[] => draft[FIELDS[tool]];

/** Gives a mark to these stickers and no others. */
export const marking = (draft: CubeDraft, tool: Mark, stickers: number[]): Partial<CubeDraft> => ({
    [FIELDS[tool]]: stickers,
    [RIVALS[tool]]: draft[RIVALS[tool]].filter((sticker) => !stickers.includes(sticker)),
});

/** Marks everything a click is about, or takes the mark away where the clicked sticker has it. */
export function toggled(
    draft: CubeDraft,
    tool: Mark,
    scope: Scope,
    slot: number,
    movesDone: number,
): Partial<CubeDraft> {
    const at = stickersAt(draft, movesDone);
    const reached = reachOf(draft, scope, slot, movesDone).map((each) => at[each] ?? each);
    const before = markedBy(draft, tool);
    const others = before.filter((sticker) => !reached.includes(sticker));

    return marking(draft, tool, before.includes(at[slot] ?? slot) ? others : [...others, ...reached]);
}

/** Marks every sticker that is not marked yet, and no other. */
export const inverted = (draft: CubeDraft, tool: Mark): Partial<CubeDraft> =>
    marking(
        draft,
        tool,
        slotsOf(draft.size).flatMap((_, sticker) => (markedBy(draft, tool).includes(sticker) ? [] : [sticker])),
    );

/** Returns where the sticker in a slot after some moves was at the start. */
export const placeAtStart = (draft: CubeDraft, slot: number, movesDone: number): number =>
    stickersAt(draft, 0).indexOf(stickersAt(draft, movesDone)[slot] ?? slot);

/** Returns how the next arrow looks, which is like the last one. */
export function nextStyle({ arrows }: CubeDraft): ArrowStyle {
    const { color, bend, heads, tip } = arrows.at(-1) ?? PLAIN_ARROW;

    return { color, bend, heads, tip };
}

/** Returns the arrow between two places, or -1. */
export const arrowBetween = ({ arrows }: CubeDraft, from: ArrowEnd, to: ArrowEnd): number =>
    arrows.findIndex((arrow) => isSameEnd(arrow.from, from) && isSameEnd(arrow.to, to));

/** Draws an arrow, unless there is one between the two places already. */
export const pointed = (draft: CubeDraft, from: ArrowEnd, to: ArrowEnd): Partial<CubeDraft> =>
    arrowBetween(draft, from, to) < 0 ? { arrows: [...draft.arrows, { ...nextStyle(draft), from, to }] } : {};

/** Draws an arrow from the top to the front, where its ends can then be chosen without a pointer. */
export function anyArrow(draft: CubeDraft): Partial<CubeDraft> {
    const facing = (axis: 1 | 2) =>
        slotsOf(draft.size).flatMap(({ normal }, slot) => (normal[axis] === 1 ? [slot] : []));

    const ends = facing(1).flatMap((from) => facing(2).map((to) => ({ from, to })));
    const free = ends.find(({ from, to }) => arrowBetween(draft, from, to) < 0);

    return free ? pointed(draft, free.from, free.to) : {};
}

/** Returns the places the faded stickers have at the start. */
export function fadedPlaces(draft: CubeDraft): number[] {
    const start = stickersAt(draft, 0);

    return draft.faded.map((sticker) => start.indexOf(sticker)).sort((a, b) => a - b);
}

const withMarks = (draft: CubeDraft, { faded = [] }: Pick<CubeSnapshot, "faded">): CubeDraft => {
    const start = stickersAt(draft, 0);

    return { ...draft, faded: faded.map((slot) => start[slot] ?? slot) };
};

const isReadable = (alg: string, size: CubeSize): boolean => {
    try {
        return Boolean(parseAlg(alg, size));
    } catch {
        return false;
    }
};

/** Names a sticker by the layers it is in, where all inner ones count as the middle. */
const regionsOf = (size: CubeSize): string[] =>
    slotsOf(size).map(({ position, normal }) =>
        [...position.map((c) => (Math.abs(c) === outerLayer(size) ? Math.sign(c) : 0)), ...normal].join(),
    );

/** Returns the same marks on the other kind of cube. */
function carriedOver(stickers: number[], from: CubeSize, to: CubeSize): number[] {
    const regions = regionsOf(from);
    const unmarked = new Set(regions.filter((_, sticker) => !stickers.includes(sticker)));

    return regionsOf(to).flatMap((region, sticker) => (unmarked.has(region) ? [] : [sticker]));
}

/** Changes the kind of cube, and keeps what means the same on the other one. */
export function resized(draft: CubeDraft, size: CubeSize): Partial<CubeDraft> {
    const carried = (stickers: number[]) => carriedOver(stickers, draft.size, size);

    return {
        size,
        algs: draft.algs.filter(({ alg }) => isReadable(alg, size)),
        scramble: isReadable(draft.scramble, size) ? draft.scramble : "",
        hidden: carried(draft.hidden),
        faded: carried(draft.faded),
        dims: size === 3 ? draft.dims : [],
        arrows: [],
    };
}

const namesOf = (slots: number[], size: CubeSize): string =>
    slots
        .toSorted((a, b) => a - b)
        .map((slot) => STICKER_NAMES[size][slot])
        .join(" ");

export function fieldsOf(draft: CubeDraft): CubeFields {
    const { yaw, pitch } = draft.camera;
    const isStepped = draft.isStepped && draft.algs.length > 1;
    const names = isStepped ? draft.algs.map(({ name }) => tidyName(name)) : [];

    const fields = {
        size: draft.size === 3 ? "" : String(draft.size),
        title: draft.title.trim(),
        alg: writeAlgs(draft.algs, draft.size),
        steps: isStepped ? "true" : "",
        names: names.some(Boolean) ? names.join(" | ") : "",
        scramble: draft.scramble.trim(),
        hidesScramble: draft.scramble.trim() && !draft.showsScramble ? "true" : "",
        start: draft.startsSolved && !draft.scramble.trim() ? "solved" : "",
        hide: namesOf(draft.hidden, draft.size),
        view: [yaw, pitch].join(),
        faded: fadedPlaces(draft).join(),
        dims: draft.dims.join(" "),
        arrows: writeArrows(draft.arrows, draft.size),
        still: draft.still ?? "",
        plays: draft.plays && draft.algs.length ? "true" : "",
        loops: draft.plays && draft.loops && draft.algs.length ? "true" : "",
        frame: draft.frame ?? "",
    };

    return Object.fromEntries(Object.entries(fields).filter(([, value]) => value));
}

/** Reads what is kept of a cube, as the panel edits it. */
export function draftOf(fields: CubeFields): CubeDraft {
    const spec = cubeSpec(fields);
    const { size = 3, hide = [], dims = [], arrows = [], still = null, frame = null } = spec;

    const [yaw = DEFAULT_VIEW.yaw, pitch = DEFAULT_VIEW.pitch] = fields.view?.split(",").map(Number) ?? [];

    const draft: CubeDraft = {
        size,
        title: fields.title ?? "",
        algs: readAlgs(fields.alg ?? "", size).map(({ text, alg, recommended }, i) => ({
            text,
            alg,
            recommended,
            name: spec.names?.[i] ?? "",
        })),
        isStepped: fields.steps === "true",
        startsSolved: fields.start === "solved",
        hidden: [...new Set(hide.map((name) => slotOf(name, size)))],
        camera: { yaw, pitch },
        scramble: fields.scramble ?? "",
        showsScramble: fields.hidesScramble !== "true",
        faded: [],
        dims,
        arrows,
        still,
        plays: fields.plays === "true",
        loops: fields.loops === "true",
        frame,
    };

    return withMarks(draft, spec);
}

/** Builds a cube as the site will, so the editor never shows anything else. */
export const figureOf = ({ id, fields }: Pick<CubeBlock, "id" | "fields">): FigureData =>
    buildFigure(id, cubeSpec(fields));

/** Angles that show a corner of the cube, which cubers tell apart faster than words. */
export const CORNERS = [
    { corner: "UFL", name: "frontLeft", yaw: 45, pitch: 33.5 },
    { corner: "UFR", name: "frontRight", yaw: 315, pitch: 33.5 },
    { corner: "DFL", name: "below", yaw: 45, pitch: -33.5 },
    { corner: "UBL", name: "behind", yaw: 135, pitch: 33.5 },
] as const;

/** Tells whether a cube is seen from exactly this angle, whichever way round it was turned there. */
export const isSeenFrom = ({ yaw, pitch }: CubeDraft["camera"], angle: { yaw: number; pitch: number }): boolean =>
    (yaw - angle.yaw) % 360 === 0 && pitch === angle.pitch;

/** Degrees around a corner within which a cube turned by hand was meant to show that corner. */
const PULL = 5;

/** Returns the corner that an angle almost shows, since a hand never lands on the same degree twice. */
export function cornerNear({ yaw, pitch }: CubeDraft["camera"]): CubeDraft["camera"] | undefined {
    const found = CORNERS.find((corner) => {
        const around = Math.abs(((yaw - corner.yaw + 540) % 360) - 180);

        return around <= PULL && Math.abs(pitch - corner.pitch) <= PULL;
    });

    return found && !isSeenFrom({ yaw, pitch }, found) ? { yaw: found.yaw, pitch: found.pitch } : undefined;
}

/** Makes a cube that looks like the one before it in the lesson, or shows every colour as the first. */
export const newCube = (id: string, before?: CubeDraft, frame: CubeDraft["frame"] = null): Omit<CubeBlock, "type"> => ({
    id,
    fields: fieldsOf({
        size: before?.size ?? 3,
        title: "",
        algs: [],
        isStepped: false,
        startsSolved: false,
        hidden: before?.hidden ?? [],
        camera: before?.camera ?? DEFAULT_VIEW,
        scramble: "",
        showsScramble: true,
        faded: before?.faded ?? [],
        dims: before?.dims ?? [],
        arrows: [],
        still: null,
        plays: false,
        loops: false,
        frame,
    }),
    titles: {},
});
