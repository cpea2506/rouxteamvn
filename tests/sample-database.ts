// Opens databases that hold the sample lessons, for tests that change them as they like.
import { openLocal, type LocalDatabase, type Seed } from "../scripts/content/local-database.ts";
import { sampleLessons, samplePictures, sampleSettings } from "../scripts/content/sample.ts";

export const sampleSeed = (): Seed => ({ lessons: sampleLessons, settings: sampleSettings, pictures: samplePictures });

/** Opens a database in memory, so nothing is left to clear away. */
export const openSample = (owner: string): LocalDatabase => openLocal(":memory:", owner, sampleSeed);
