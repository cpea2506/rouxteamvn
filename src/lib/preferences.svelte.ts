import { stickers } from "./cube/colors.svelte.ts";
import { styleOf } from "./cube/styles.ts";
import type { Setting } from "./fields.ts";
import { changedFrom, colorsOf, preferencesIn, type Preferences } from "./preferences.ts";
import { setSound, sound } from "./sound.svelte.ts";
import { readSaved, save } from "./storage.ts";
import { setTheme, theme } from "./theme.svelte.ts";

const STORAGE_KEY = "preferences";

export function savedIn(key: string): unknown {
    try {
        return JSON.parse(readSaved(key) ?? "{}");
    } catch {
        return {};
    }
}

/** What one person set for themselves, which this browser keeps. */
export class Chosen<All extends Preferences> {
    readonly usual: All;

    /** Without the theme and the sound, which are kept under names of their own. */
    protected kept: All;

    readonly all = $derived.by<All>(() => ({ ...this.kept, theme: theme.mode, sound: sound.isOn }));

    readonly isUsual = $derived.by(() => !Object.keys(changedFrom(this.usual, this.all)).length);

    private readonly form: { [Name in keyof All]: Setting<string> };

    constructor(form: { [Name in keyof All]: Setting<string> }) {
        this.form = form;
        this.usual = preferencesIn<All>(form, {});
        this.kept = $state.raw(preferencesIn<All>(form, savedIn(STORAGE_KEY)));
        this.apply();
    }

    /** Makes a choice count at once, here and in every page opened later. */
    change(next: object): void {
        const old = this.all;
        const all = preferencesIn<All>(this.form, next);

        this.kept = all;
        save(STORAGE_KEY, JSON.stringify({ ...changedFrom(this.usual, all), theme: undefined, sound: undefined }));
        this.apply();

        if (all.theme !== old.theme) {
            setTheme(all.theme);
        }

        if (all.sound !== old.sound) {
            void setSound(all.sound);
        }
    }

    reset(names: readonly (keyof All)[]): void {
        this.change({ ...this.all, ...Object.fromEntries(names.map((name) => [name, this.usual[name]])) });
    }

    protected apply(): void {
        const { motion, contrast, textSize, volume, cubeStyle, cubeFinish, cubeView, places } = this.kept;

        if (typeof document !== "undefined") {
            Object.assign(document.documentElement.dataset, {
                motion,
                contrast,
                text: textSize,
                places: places ? "" : "off",
            });
        }

        sound.volume = volume / 100;
        stickers.own = colorsOf(this.kept);
        stickers.ownStyle = styleOf(cubeStyle, cubeFinish);
        stickers.ownView = cubeView;
        stickers.ownPlaces = places;
    }
}
