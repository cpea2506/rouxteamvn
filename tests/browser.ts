// Stands in for a browser, which the modules of Studio ask questions while they load.
import { sveltePlugin } from "../scripts/svelte-plugin.ts";

const BROWSER = {
    window: { addEventListener: () => undefined },
    document: { documentElement: { style: {}, dataset: {} }, baseURI: "http://localhost/" },
    location: new URL("http://localhost/"),
    getSelection: () => null,
};

export async function startBrowser(): Promise<void> {
    await Bun.plugin(sveltePlugin());
    Object.defineProperty(globalThis, "navigator", { value: { language: "vi", userAgent: "" }, configurable: true });
    Object.assign(globalThis, BROWSER);
}

/** Takes it away again, since every test file shares it and the others expect to run without one. */
export function stopBrowser(): void {
    for (const name of Object.keys(BROWSER)) {
        Reflect.deleteProperty(globalThis, name);
    }
}
