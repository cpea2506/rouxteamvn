// Stands in for a browser, which the modules of Studio ask questions while they load.
import type { BunPlugin } from "bun";
import { compile, compileModule } from "svelte/compiler";

/** Stand in for the modules that Kit only has while an app runs. */
const KIT: Record<string, Record<string, unknown>> = {
    "$app/env": { browser: true },
    "$app/navigation": { goto: async () => undefined },
    "$app/paths": { resolve: (path: string) => `/${path}` },
    "$app/state": { page: { url: new URL("http://localhost/"), params: {}, data: {} } },
};

/** Compiles components and runes for tests, which look at what they do and not at their styles. */
const svelte: BunPlugin = {
    name: "svelte",
    setup(builder) {
        for (const [name, exports] of Object.entries(KIT)) {
            builder.module(name, () => ({ exports, loader: "object" }));
        }

        builder.onLoad({ filter: /\.svelte$/ }, async ({ path }) => {
            const source = (await Bun.file(path).text()).replace(/<style[\s\S]*<\/style>/, "");

            return { contents: compile(source, { generate: "server", filename: path }).js.code, loader: "ts" };
        });
        builder.onLoad({ filter: /\.svelte\.ts$/ }, async ({ path }) => {
            const source = new Bun.Transpiler({ loader: "ts" }).transformSync(await Bun.file(path).text());

            return { contents: compileModule(source, { generate: "server", filename: path }).js.code, loader: "js" };
        });
    },
};

const LISTENING = { addEventListener: () => undefined, removeEventListener: () => undefined };

const BROWSER = {
    ...LISTENING,
    window: LISTENING,
    document: { ...LISTENING, documentElement: { style: {}, dataset: {} } },
    location: new URL("http://localhost/"),
    getSelection: () => null,
};

const OWN = [...Object.keys(BROWSER), "navigator"];
const before = new Map(OWN.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));

export async function startBrowser(): Promise<void> {
    await Bun.plugin(svelte);
    Object.defineProperty(globalThis, "navigator", { value: { language: "vi", userAgent: "" }, configurable: true });
    Object.assign(globalThis, BROWSER);
}

/** Puts back what was there, since every test file shares it and may run after this one in any order. */
export function stopBrowser(): void {
    for (const [name, known] of before) {
        if (known) {
            Object.defineProperty(globalThis, name, known);
        } else {
            Reflect.deleteProperty(globalThis, name);
        }
    }
}
