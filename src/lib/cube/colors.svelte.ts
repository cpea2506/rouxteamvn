import { STICKER_COLORS, type StickerColors } from "./renderer.ts";

/** The colours every cube is drawn in. Others are shown only to the person who chose them. */
class Stickers {
    /** What the person chose. */
    own = $state.raw<StickerColors>(STICKER_COLORS);
    /** Set where a cube is shown as readers will see it. */
    isUsual = $state(false);
    readonly colors = $derived(this.isUsual ? STICKER_COLORS : this.own);
}

export const stickers = new Stickers();
