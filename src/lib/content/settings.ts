import type { Localized } from "../types.ts";

export interface LabelledLink {
    label: Localized<string>;
    /** A page of this site as `/path#anchor`, or the address of another one. */
    href: string;
}

export interface SiteContent {
    /** Links at the end of the list of lessons. */
    menu: LabelledLink[];
    /** Links at the end of every page. */
    links: LabelledLink[];
}

/** What belongs to the whole site and to no page of it. */
export interface Settings {
    site: SiteContent;
}

export type SettingName = keyof Settings;

export const SETTING_NAMES = ["site"] as const satisfies readonly SettingName[];

export const isSettingName = (name: string): name is SettingName => SETTING_NAMES.some((each) => each === name);
