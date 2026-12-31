// Lists what each person can set for themselves, on the site and in Studio. No lesson holds any of it.
import type { ViewMode } from "./content/types.ts";
import type { Face } from "./cube/model.ts";
import { STICKER_COLORS, type StickerColors } from "./cube/renderer.ts";
import { CUBE_FINISHES, CUBE_STYLE_NAMES, hasFinish, type CubeFinish, type CubeStyleName } from "./cube/styles.ts";
import { choice, toggle, valueIn, type Setting } from "./fields.ts";
import type { ThemeMode } from "./theme.svelte.ts";

/** The colour of one face, by the letter that cubers call it. */
type FaceColors = Record<`face${Face}`, string>;

export interface Preferences extends FaceColors {
    theme: ThemeMode;
    cubeStyle: CubeStyleName;
    cubeFinish: CubeFinish;
    cubeView: ViewMode;
    places: boolean;
    sound: boolean;
    volume: number;
    motion: "auto" | "calm";
    contrast: "auto" | "more";
    textSize: "usual" | "large" | "largest";
}

const face = (letter: Face): Setting => ({ type: "color", label: `face${letter}`, start: STICKER_COLORS[letter] });

const VIEW_NAMES = { back: "viewBack", "see-through": "viewSeeThrough", cube: "viewFront" } as const;

/** The form of the settings, which also says what each one is until somebody chooses. */
export const PREFERENCES: { [Name in keyof Preferences]: Setting } = {
    theme: choice("theme", ["auto", "light", "dark"], (mode) => `theme-${mode}`),
    textSize: choice("textSize", ["usual", "large", "largest"], (size) => `text-${size}`),
    contrast: choice("contrast", ["auto", "more"], (contrast) => `contrast-${contrast}`),
    motion: { ...choice("motion", ["auto", "calm"], (motion) => `calm-${motion}`), help: "calmHelp" },

    cubeStyle: choice("cubeStyle", CUBE_STYLE_NAMES, (style) => `cube-${style}`),
    cubeFinish: {
        ...choice("cubeFinish", CUBE_FINISHES, (finish) => `cube-${finish}`),
        only: ({ cubeStyle }) => (hasFinish(cubeStyle as CubeStyleName) ? undefined : "stickers"),
    },
    cubeView: choice("views", ["back", "see-through", "cube"], (view) => VIEW_NAMES[view]),
    places: toggle("places", true),
    faceU: face("U"),
    faceD: face("D"),
    faceF: face("F"),
    faceB: face("B"),
    faceL: face("L"),
    faceR: face("R"),

    sound: toggle("soundOn"),
    volume: {
        type: "number",
        label: "volume",
        min: 10,
        max: 100,
        step: 5,
        start: 100,
        unit: "percent",
        isIdle: ({ sound }) => !sound,
    },
};

export const FACES = ["faceU", "faceD", "faceF", "faceB", "faceL", "faceR"] as const;

/** Reads what was saved, and takes the usual choice for all that is missing or not known. */
export const preferencesIn = <All extends Preferences>(
    form: { [Name in keyof All]: Setting<string> },
    saved: unknown,
) =>
    Object.fromEntries(
        Object.entries<Setting<string>>(form).map(([name, setting]) => [
            name,
            valueIn(setting, (saved as Record<string, unknown> | null | undefined)?.[name]),
        ]),
    ) as unknown as All;

/** Leaves out what was never changed, so better usual choices still reach everybody else. */
export const changedFrom = <All extends Preferences>(usual: All, preferences: Partial<All>): Partial<All> =>
    Object.fromEntries(
        Object.entries(preferences).filter(([name, value]) => value !== usual[name as keyof All]),
    ) as Partial<All>;

export const colorsOf = ({ faceU, faceD, faceL, faceR, faceF, faceB }: FaceColors): StickerColors => ({
    U: faceU,
    D: faceD,
    L: faceL,
    R: faceR,
    F: faceF,
    B: faceB,
});
