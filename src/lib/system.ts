/** Whether shortcuts are written and pressed the way Apple does it, which only the browser knows. */
export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
