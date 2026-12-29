import type { IconName } from "../lib/Icon.svelte";
import type { WidgetKind } from "../lib/content/widgets.ts";

/** What stands for each part in the menu that adds it and in the guide. */
export const PART_ICONS: Record<WidgetKind, IconName> = {
    buttons: "button",
    divider: "divider",
    practice: "cube",
    solving: "steps",
    favourites: "favourite",
    continue: "arrow-right",
};
