import { createHash } from "node:crypto";
import type { Config } from "@sveltejs/kit/vite";

type Directives = NonNullable<NonNullable<Config["csp"]>["directives"]>;

/** Returns the rules on what a page may load, which stop a script that slipped into a lesson. */
export function policyOf(template: string, connect: string[] = []): Directives {
    // Kit adds its own scripts to the list, but not those that the template holds.
    const inline = [...template.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
        ([, code = ""]) => `sha256-${createHash("sha256").update(code).digest("base64")}` as const,
    );

    return {
        "default-src": ["self"],
        "script-src": ["self", ...inline],
        // Colours chosen for a lesson are written on its elements.
        "style-src": ["self", "unsafe-inline"],
        "img-src": ["self", "data:"],
        "connect-src": ["self", ...(connect as "https://studio.example.com"[])],
        "frame-src": ["https:"],
        "object-src": ["none"],
        "base-uri": ["self"],
        "form-action": ["self"],
    };
}
