// Names the key combinations of Studio, which each person can change in their own browser.
export const SHORTCUTS = {
    save: "Mod-s",
    cube: "Mod-Alt-7",
    undo: "Mod-z",
    redo: "Mod-y",
    bold: "Mod-b",
    italic: "Mod-i",
    text: "Mod-Alt-0",
    h2: "Mod-Alt-1",
    h3: "Mod-Alt-2",
    h4: "Mod-Alt-3",
    moves: "Mod-Alt-4",
    result: "Mod-Alt-5",
    note: "Mod-Alt-6",
    up: "Alt-ArrowUp",
    down: "Alt-ArrowDown",
} as const;

export type Action = keyof typeof SHORTCUTS;
export type Shortcuts = Readonly<Record<Action, string>>;

export const ACTIONS = Object.keys(SHORTCUTS) as Action[];

/** Combinations that the text or every browser already answers in a way people count on. */
const TAKEN = new Set([
    ..."acvxwtnqrlpfgjhdoum".split("").map((letter) => `Mod-${letter}`),
    ..."123456789".split("").map((digit) => `Mod-${digit}`),
    ..."zvtnwrij".split("").map((letter) => `Mod-Shift-${letter}`),
    ...[
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Home",
        "End",
        "Backspace",
        "Delete",
        "Tab",
        "Enter",
    ].flatMap((key) => [`Mod-${key}`, `Mod-Shift-${key}`]),
    ...["ArrowLeft", "ArrowRight", "Home", "Tab", "F4", "Space"].map((key) => `Alt-${key}`),
    "Mod-0",
    "Mod-Space",
]);

const MODIFIERS = new Set(["Control", "Shift", "Alt", "AltGraph", "Meta"]);

type Press = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;

/** Tells whether only Ctrl, Alt or Shift went down so far, with the key itself still to come. */
export const isModifier = ({ key }: Press): boolean => MODIFIERS.has(key);

/** Returns the key itself, since Alt, Shift and some layouts type another sign with it. */
function keyOf({ key, code }: Press): string {
    const [, digit] = /^Digit(\d)$/.exec(code) ?? [];

    if (digit) {
        return digit;
    }

    if (/^[a-z]$/i.test(key)) {
        return key.toLowerCase();
    }

    return key === " " ? "Space" : (/^Key([A-Z])$/.exec(code)?.[1]?.toLowerCase() ?? key);
}

/** Names the combination that is pressed, or nothing for a key that only types. */
export function comboOf(event: Press, isMac = false): string | undefined {
    const { ctrlKey, metaKey, altKey, shiftKey } = event;
    const hasMain = isMac ? metaKey : ctrlKey;
    const hasOther = isMac ? ctrlKey : metaKey;

    if (isModifier(event) || hasOther || (!hasMain && !altKey)) {
        return undefined;
    }

    return [hasMain && "Mod", altKey && "Alt", shiftKey && "Shift", keyOf(event)].filter(Boolean).join("-");
}

const SIGNS: Record<string, string> = { ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };
const PC: Record<string, string> = { Mod: "Ctrl", ...SIGNS };
const MAC: Record<string, string> = { Mod: "⌘", Alt: "⌥", Shift: "⇧", ...SIGNS };

/** Returns the keys of a combination as they are printed on the keyboard. */
export const keysIn = (combo: string, isMac = false): string[] =>
    combo.split("-").map((key) => (isMac ? MAC : PC)[key] ?? (key.length === 1 ? key.toUpperCase() : key));

/** Tells why a combination cannot be used, by the action that has it or as taken by the browser. */
export const clashOf = (combo: string, action: Action, shortcuts: Shortcuts): Action | "taken" | undefined =>
    TAKEN.has(combo) ? "taken" : ACTIONS.find((each) => each !== action && shortcuts[each] === combo);

/** Reads what was saved, where a combination that is not valid any more is the usual one again. */
export function shortcutsFrom(saved: unknown): Shortcuts {
    const own = (saved ?? {}) as Partial<Record<Action, unknown>>;
    let next: Shortcuts = SHORTCUTS;

    for (const action of ACTIONS) {
        const combo = own[action];

        if (typeof combo === "string" && /^(Mod|Alt)-/.test(combo) && !clashOf(combo, action, next)) {
            next = { ...next, [action]: combo };
        }
    }

    return next;
}

/** What a key that cannot be changed does, where people differ in what they expect. */
export const habits = { selectsPage: false };

let current: Shortcuts = SHORTCUTS;
let isMac = false;

/** Makes the keyboard follow other combinations from now on. */
export function bindShortcuts(next: Shortcuts, onMac: boolean): void {
    current = next;
    isMac = onMac;
}

/** Returns what somebody means by the keys they press. */
export function actionOf(event: Press): Action | undefined {
    const combo = comboOf(event, isMac);

    return combo ? ACTIONS.find((action) => current[action] === combo) : undefined;
}
