import { readSaved, save } from "./storage.ts";

const STORAGE_KEY = "pace";

const PACES = [1, 0.5, 2] as const;

const saved = Number(readSaved(STORAGE_KEY));

/** How fast cubes turn for this reader, as a multiple of the usual speed. */
export const pace = $state<{ value: number }>({ value: PACES.find((each) => each === saved) ?? 1 });

/** Goes on to the next speed, which every cube takes at once. */
export function changePace(): void {
    const at = PACES.findIndex((each) => each === pace.value);

    pace.value = PACES[(at + 1) % PACES.length] ?? 1;
    save(STORAGE_KEY, String(pace.value));
}
