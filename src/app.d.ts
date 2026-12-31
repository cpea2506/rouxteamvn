import type { Page } from "./lib/content/types.ts";

declare global {
    namespace App {
        interface PageData {
            /** The page at the address, which one that leads nowhere does not have. */
            lesson?: Page;
        }
    }
}
