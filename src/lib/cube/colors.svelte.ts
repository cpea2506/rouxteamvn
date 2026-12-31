import type { ViewMode } from "../content/types.ts";
import { STICKER_COLORS, type StickerColors } from "./renderer.ts";
import type { Face } from "./model.ts";
import { CUBE_STYLES, type CubeStyle } from "./styles.ts";

const FACES = Object.keys(STICKER_COLORS) as Face[];

/** The colours, the style and the view every cube is drawn in. Others are shown only to the person who chose them. */
class Stickers {
    /** What the person chose. */
    own = $state.raw<StickerColors>(STICKER_COLORS);
    ownStyle = $state.raw<CubeStyle>(CUBE_STYLES.classic);
    ownView = $state.raw<ViewMode>("back");
    /** Whether texts show what is meant by the names of edges and corners. */
    ownPlaces = $state(true);
    /** Set where a cube is shown as readers will see it. */
    isUsual = $state(false);
    /** Set in Studio, where an author has to see the words that are saved. */
    keepsWords = false;
    readonly colors = $derived(this.isUsual ? STICKER_COLORS : this.own);
    /** Faces in another colour than the one that lessons name. */
    readonly changed = $derived(FACES.filter((face) => this.colors[face] !== STICKER_COLORS[face]));
    readonly style = $derived<CubeStyle>(this.isUsual ? CUBE_STYLES.classic : this.ownStyle);
    readonly hasPlaces = $derived(this.isUsual || this.ownPlaces);
    /** Where no other view was chosen on the cube itself. */
    readonly view = $derived<ViewMode>(this.isUsual ? "back" : this.ownView);
}

export const stickers = new Stickers();
