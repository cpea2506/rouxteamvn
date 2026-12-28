import { readFileSync } from "node:fs";
import type { PageBundle } from "../src/lib/content/translations.ts";
import type { Page, SiteIndex } from "../src/lib/content/types.ts";
import { SOURCE } from "../src/lib/types.ts";
import { stemOf } from "./content/app-data.ts";

const APP = new URL("../src/content/app/", import.meta.url);
const read = <T>(file: string) => JSON.parse(readFileSync(new URL(file, APP), "utf8")) as T;

// The JSON is typed by shape only, so the cast to the page types lives here once.
const { titles } = read<SiteIndex>("index.json");

export const bundles = Object.keys(titles[SOURCE]).map((path) => read<PageBundle>(`pages/${stemOf(path)}.json`));

export const pages: Record<string, Page> = Object.fromEntries(bundles.map(({ page }) => [page.path, page]));
