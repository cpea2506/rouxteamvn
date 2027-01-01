import type { Addresses } from "../addresses.ts";
import type { Localized } from "../types.ts";
import type { Motion } from "./motion.ts";
import type { Hue } from "./palette.ts";
import type { Settings } from "./settings.ts";
import type { Widget } from "./widgets.ts";

/** What a review says about a part of a page, which has none of these anywhere else. */
export type Mark = "added" | "removed";

/** What the site knows about itself and can write into a text. */
export const SITE_VALUES = ["pages", "cubes", "cases", "updated"] as const;
export type SiteValue = (typeof SITE_VALUES)[number];

export interface Run {
    text: string;
    bold?: boolean;
    italic?: boolean;
    /** Name of a hue, or a colour of the writer's own. */
    color?: string;
    href?: string;
    /** Set for text that the site writes itself, such as how many pages it has. */
    value?: SiteValue;
    mark?: Mark;
}

export interface FigureAlg {
    /** What the card shows, which may hold a remark beside the moves. */
    text: string;
    /** Moves as the cube plays them. */
    alg: string;
    recommended: boolean;
    tags: string[];
    /** Name of a step, when the algorithms are parts of one solution. */
    name?: string;
    /** Sticker positions to fade once these moves are done, where a cube works that out by itself. */
    faded?: number[];
}

/** What is kept of a cube, which `cubeSpec` reads. */
export type CubeFields = Record<string, string>;

export interface CubeSnapshot {
    yaw: number;
    pitch: number;
    /** A face letter or "." for a grey sticker per slot, 54 on a 3x3 and 96 on a 4x4. */
    facelets: string;
    /** Sticker positions (indices of `facelets`) to fade, for what the lesson is not about. */
    faded?: number[];
    arrows?: Arrow[];
}

/** A place on the picture of a cube, in hundredths of half its width from the middle, to the right and down. */
export interface Spot {
    x: number;
    y: number;
}

/** A sticker by its place at the start, or a place beside the cube that stays there while it turns. */
export type ArrowEnd = number | Spot;

export const ARROW_WIDTHS = ["thin", "medium", "thick"] as const;
export type ArrowWidth = (typeof ARROW_WIDTHS)[number];

/** The ends of an arrow that have a head. */
export const ARROW_HEADS = ["end", "both"] as const;
type ArrowHeads = (typeof ARROW_HEADS)[number];

export const ARROW_TIPS = ["filled", "open"] as const;
type ArrowTip = (typeof ARROW_TIPS)[number];

/** Most an arrow can bend to either side, in hundredths of half its length. */
export const MAX_BEND = 100;

export interface ArrowStyle {
    hue: Hue;
    /** Above 0 it bends to the left of its direction, and below 0 to the right. */
    bend: number;
    width: ArrowWidth;
    heads: ArrowHeads;
    tip: ArrowTip;
}

export interface Arrow extends ArrowStyle {
    from: ArrowEnd;
    to: ArrowEnd;
}
/** The ways a cube is drawn. "back" adds the hidden faces in a smaller cube. */
export type ViewMode = "cube" | "back" | "see-through";

export interface FigureData {
    id: string;
    title: Run[];
    algs: FigureAlg[];
    cube: CubeSnapshot;
    /** Moves that build the case from a solved cube, when the page gives them. */
    scramble?: string;
    /** Set when the algorithms are parts of one solution, played one after another. */
    steps?: true;
    /** Set when the page shows the start as a still picture, drawn this way. */
    still?: ViewMode;
    /** Set when the cube starts to play once it is in sight. */
    plays?: true;
    /** Set when it then starts over until the reader takes over. */
    loops?: true;
    frame?: CubeFrame;
    /** Starts a new grid although a cube stands right before it. */
    newGrid?: true;
    mark?: Mark;
}

export type FigureBlock = { type: "figure" } & FigureData;

export const IMAGE_SIZES = ["small", "medium"] as const;
/** Width of a picture that should not fill the column. */
export type ImageSize = (typeof IMAGE_SIZES)[number];

/** What is left around a cube that is no card, either its ground with the views or nothing. */
export const CUBE_FRAMES = ["ground", "none"] as const;
export type CubeFrame = (typeof CUBE_FRAMES)[number];

/** How a paragraph is drawn when it is not plain text. */
export const LOOKS = ["label", "result", "moves", "note", "kicker", "lead", "caption", "big", "badge"] as const;
export type Look = (typeof LOOKS)[number];

/** Where a line of text or a picture stands when it does not start at the left. */
export const ALIGNS = ["center", "end"] as const;
export type Align = (typeof ALIGNS)[number];

export type HeadingLevel = 1 | 2 | 3 | 4;

/** Columns that stand below each other, where steps show the picture of the chosen one beside them. */
export const COLUMN_ORDERS = ["rows", "steps"] as const;
export type ColumnOrder = (typeof COLUMN_ORDERS)[number];

/** The ground of columns beside each other, where "stage" is the wide one of a cover. */
export const COLUMN_LOOKS = ["card", "stage", "lined"] as const;
export type ColumnLook = (typeof COLUMN_LOOKS)[number];

export const MAX_COLUMNS = 12;
/** Columns that fit beside each other, where more of them go on in rows of one width. */
export const MAX_BESIDE = 4;
/** Shares of the width that columns can have beside each other, where 0 is as wide as what is inside. */
export const COLUMN_WIDTHS = [0, 1, 2, 3] as const;
/** Where a column stands beside a taller one. */
export const PLACES = ["start", "center", "end"] as const;
export type Place = (typeof PLACES)[number];

export interface ColumnsStyle {
    /** Share of the width that each column gets. */
    widths: number[];
    order?: ColumnOrder;
    /** Kept while the columns stand below each other, where it does not show. */
    look?: ColumnLook;
    /** One for each column, unless all of them stand at the top. */
    places?: Place[];
    /** How what is inside arrives. */
    motion?: Motion;
}

/** Who a page is by, as far as their names are known. */
export interface Credits {
    creator: string;
    maintainer: string;
    /** The day of the last change, like `2026-12-24`, or empty. */
    updated: string;
}

/** What somebody chose about the credits of a page, where an empty name is the one from its history. */
export interface CreditsChoice {
    isShown: boolean;
    creator: string;
    maintainer: string;
}
/** What stands around the text of a page, and can be left out on any of them. */
export const PAGE_PARTS = ["title", "menu", "lists", "crumbs", "outline", "report", "pager", "rules"] as const;
export type PagePart = (typeof PAGE_PARTS)[number];

export const PAGE_WIDTHS = ["narrow", "medium"] as const;

export interface PageLayout {
    /** Width of a page without lists beside it, which otherwise is as wide as a page can be. */
    width?: (typeof PAGE_WIDTHS)[number];
    hides?: PagePart[];
}

export interface SubList {
    ordered: boolean;
    items: Run[][];
}

export interface List extends SubList {
    /** Number of the first item when it is not 1, such as a list that goes on after a picture. */
    start?: number;
    /** Lists inside this one, by the position of the item that holds them. */
    children?: Record<number, SubList>;
}

export type DisplayBlock =
    | { type: "heading"; level: HeadingLevel; id: string; runs: Run[]; align?: Align }
    | { type: "paragraph"; runs: Run[]; look?: Look; color?: string; align?: Align }
    | ({ type: "list" } & List)
    | { type: "image"; file: string; alt?: string; caption?: string; size?: ImageSize; align?: Align; mark?: Mark }
    | { type: "embed"; src: string; openUrl?: string; caption?: string; mark?: Mark }
    | FigureBlock
    /** Cubes that share a grid, also when there is only one. */
    | { type: "gallery"; id: string; figures: FigureData[] }
    | ({ type: "widget"; mark?: Mark } & Widget)
    | ({ type: "columns"; columns: { blocks: DisplayBlock[] }[]; mark?: Mark } & ColumnsStyle);

/** Longest description that search engines show whole. */
export const MAX_DESCRIPTION = 160;

export interface Page {
    path: string;
    /** Short name used in navigation. */
    title: string;
    /** Large heading from the original page banner, empty if it had none. */
    banner: string;
    /** What a shared link tells about the page, where nothing means its first lines. */
    description?: string;
    /** Colour of the lesson, where nothing means that of the lesson it is in. */
    color?: string;
    layout?: PageLayout;
    credits?: Credits;
    blocks: DisplayBlock[];
}

export interface NavNode {
    path: string;
    title: string;
    children: NavNode[];
}

export interface SearchEntry {
    id: string;
    kind: "page" | "section" | "alg";
    title: string;
    context: string;
    path: string;
    anchor: string;
    haystack: string;
}

/** What every page needs at once, so the pages themselves can load when they are opened. */
export interface SiteIndex {
    nav: NavNode[];
    /** Paths of the pages in the menu, in reading order. */
    order: string[];
    /** Pages without content, each with the first lesson under it that has some. */
    leads: Record<string, string>;
    /** Names of all pages, also of those that are not in the menu. A translation holds only its own. */
    titles: Localized<Record<string, string>>;
    /** Where each page is on the site, by its path. */
    addresses: Addresses;
    /** Colours chosen for lessons, by their paths. */
    colors: Record<string, string>;
    /** The page that shows what a reader marked, if there is one. */
    favourites?: string;
    settings: Settings;
    /** Ids of the cubes with an algorithm, which the progress count of a menu entry reads. */
    learnable: Record<string, string[]>;
}

export interface Site {
    pages: Record<string, Page>;
    nav: NavNode[];
    order: string[];
    search: SearchEntry[];
}
