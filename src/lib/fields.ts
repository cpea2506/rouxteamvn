// The controls that a value can be set with, on the site and in Studio.
import { HUES, type Hue } from "./content/palette.ts";
import type { SharedKey } from "./messages.ts";

/** One of a few choices, where `Key` names the texts that they are called by. */
interface Choice<Key extends string = SharedKey> {
    type: "choice";
    options: readonly { value: string; label: Key }[];
    /** Chosen until somebody chooses, which is the first one when nothing else is named. */
    start?: string;
}

export interface Amount {
    type: "number";
    min: number;
    max: number;
    step: number;
    start: number;
    unit?: "seconds" | "percent" | "turns";
}

export type Control<Key extends string = SharedKey> =
    | { type: "toggle"; start?: boolean }
    | { type: "hue"; start: Hue }
    /** Any colour at all, as #rrggbb. */
    | { type: "color"; start: string }
    | Choice<Key>
    | Amount;

/** A control with its name, in a form made of nothing else. */
export type Setting<Key extends string = SharedKey> = Control<Key> & {
    label: Key;
    /** Says more than the name can. */
    help?: Key;
    /** Tells whether the setting makes sense beside what else is chosen. */
    when?: (content: Record<string, unknown>) => boolean;
    /** Tells whether the setting changes nothing beside what else is chosen. It stays in sight, so nothing moves. */
    isIdle?: (content: Record<string, unknown>) => boolean;
    /** Returns the one choice that goes with what else is chosen. The others stay in sight, so nothing moves. */
    only?: (content: Record<string, unknown>) => string | undefined;
};

export const toggle = <Key extends string>(label: Key, start = false) => ({ type: "toggle", label, start }) as const;

export const choice = <Value extends string, Key extends string>(
    label: Key,
    values: readonly Value[],
    nameOf: (value: Value) => Key,
): Choice<Key> & { label: Key } => ({
    type: "choice",
    label,
    options: values.map((value) => ({ value, label: nameOf(value) })),
});

/** Takes only what the colour picker of a browser gives. */
const isColor = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/.test(value);

/** Returns a value that the control can show, which is the one it starts with for anything unknown. */
export function valueIn(control: Control<string>, value: unknown): unknown {
    switch (control.type) {
        case "choice": {
            const { options, start } = control;

            return options.find((option) => option.value === value)?.value ?? start ?? options[0]?.value ?? "";
        }
        case "number":
            return typeof value === "number" && Number.isFinite(value)
                ? Math.min(control.max, Math.max(control.min, value))
                : control.start;
        case "hue":
            return typeof value === "string" && Object.hasOwn(HUES, value) ? value : control.start;
        case "color":
            return isColor(value) ? value : control.start;
        case "toggle":
            return typeof value === "boolean" ? value : Boolean(control.start);
    }
}
