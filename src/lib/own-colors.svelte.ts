// Names the colours that a reader chose for the stickers, for the texts that name the usual ones.
import { nearestWord, withStickers, type OwnColors } from "./color-words.ts";
import { HUES, type Hue } from "./content/palette.ts";
import { stickers } from "./cube/colors.svelte.ts";
import { STICKER_COLORS } from "./cube/renderer.ts";
import type { Face } from "./cube/model.ts";
import { t } from "./i18n.svelte.ts";

const USUAL = Object.entries(STICKER_COLORS) as [Face, string][];
/** Hues with a short name that no usual sticker has. */
const OTHERS = ["purple", "pink", "brown", "grey", "teal", "sky"] as const satisfies readonly Hue[];

const own = $derived.by((): OwnColors => {
    const words = [
        ...USUAL.map(([face, color]) => [color, t(`color${face}`)] as const),
        ["#000000", t("colorBlack")] as const,
        ...OTHERS.map((hue) => [HUES[hue], t(`hue-${hue}`).toLowerCase()] as const),
    ];

    return Object.fromEntries(
        stickers.changed.map((face) => {
            const usual = t(`color${face}`);
            const sticker = stickers.colors[face];

            return [usual, { word: stickers.keepsWords ? usual : nearestWord(sticker, words), sticker }];
        }),
    );
});

/** Returns what stands for each colour that was changed, by the word that lessons use. */
export const ownColors = (): OwnColors => own;

/** Returns a text with the reader's own colours, for where no sticker can stand beside a word. */
export const inOwnColors = (text: string): string =>
    withStickers(text, ownColors())
        .map((piece) => piece.text)
        .join("");
