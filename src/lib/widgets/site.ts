import { createContext } from "svelte";
import type { TrainerCase } from "../content/trainer.ts";
import type { FigureData } from "../content/types.ts";
import type { PracticeSet } from "../content/widgets.ts";

export interface SavedCubes {
    path: string;
    title: string;
    figures: FigureData[];
}

/** What the parts of a page ask the site, which the editor answers on its own. */
export interface WidgetSite {
    titleOf: (path: string) => string;
    casesOf: (set: PracticeSet) => Promise<TrainerCase[]>;
    /** Lists the cubes with these ids by the page they are on. */
    cubesOf: (ids: ReadonlySet<string>) => Promise<SavedCubes[]>;
    /** Whether readers can take their marks along in a link, which means nothing in the editor. */
    hasMarkLinks?: boolean;
}

export const [widgetSite, provideWidgetSite] = createContext<WidgetSite>();
