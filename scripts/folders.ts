// Names the folders that the builds write, as the tool of Cloudflare expects them.
import { fileURLToPath } from "node:url";

/** A folder of its own, because the site is deployed from the root of the project. */
export const STUDIO = fileURLToPath(new URL("../dist-studio", import.meta.url));
export const STUDIO_OUTPUT = `${STUDIO}/.cloudflare/output/v1`;
export const STUDIO_WORKER = `${STUDIO_OUTPUT}/workers/default`;
export const STUDIO_ASSETS = `${STUDIO_WORKER}/assets`;
