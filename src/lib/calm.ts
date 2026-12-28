/** Tells whether to leave movement out, by a setting of the device or by the one that Studio has. */
export const isCalm = (): boolean =>
    document.documentElement.dataset.motion === "calm" || matchMedia("(prefers-reduced-motion: reduce)").matches;
