// Makes up readers for Studio on this computer, where nobody is counted.
import { DEVICES, type Device, type Readers, type Share, type Span } from "../../src/studio/shared/lessons.ts";

const COUNTRIES = { VN: 78, US: 8, AU: 4, JP: 3, DE: 3, TW: 2, SG: 2 };
const BROWSERS = { Chrome: 52, Safari: 27, Edge: 9, Firefox: 7, "Samsung Internet": 5 };
const SOURCES = { "": 46, "google.com": 28, "facebook.com": 15, "youtube.com": 8, "speedsolving.com": 3 };
const LANGUAGES = { vi: 83, en: 17 };
const DEVICE_SHARES: Record<Device, number> = { phone: 66, computer: 29, tablet: 5 };
const MISSING = { "trang-cu": 9, "bai-viet-cu": 6, "old-page": 4 };
const DAY = 86_400_000;

/** Returns numbers that look random and are the same each time, from 0 to 1. */
function dice(seed: number): () => number {
    let state = seed;

    return () => {
        state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;

        return state / 2_147_483_648;
    };
}

const byCount = (shares: Share[]): Share[] => shares.sort((one, other) => other.count - one.count);

/** Splits a number the way the shares say, give or take a little. */
const split = (total: number, shares: Record<string, number>, roll: () => number): Share[] =>
    byCount(
        Object.entries(shares).map(([name, share]) => ({
            name,
            count: Math.round((total * share * (0.8 + roll() * 0.4)) / 100),
        })),
    ).filter(({ count }) => count > 0);

export function sampleReaders(paths: string[], span: Span, now = Date.now()): Readers {
    const roll = dice(span);

    const days = Array.from({ length: span }, (_, i) => {
        const time = now - (span - 1 - i) * DAY;
        const isWeekend = [0, 6].includes(new Date(time).getUTCDay());
        const readers = Math.round((isWeekend ? 46 : 30) * (0.7 + roll() * 0.6));

        return {
            day: new Date(time).toISOString().slice(0, 10),
            readers,
            opens: Math.round(readers * (3 + roll() * 2)),
        };
    });

    const readers = days.reduce((total, day) => total + day.readers, 0);
    const opens = days.reduce((total, day) => total + day.opens, 0);
    const weights = paths.map((_, i) => (0.5 + roll()) / (i + 2));
    const whole = weights.reduce((total, weight) => total + weight, 0);

    const pages = paths
        .map((path, i) => {
            const seen = Math.round((opens * (weights[i] ?? 0)) / whole);

            return {
                path,
                opens: seen,
                readers: Math.min(readers, Math.ceil(seen * (0.5 + roll() * 0.3))),
                countries: split(seen, COUNTRIES, roll),
                devices: split(seen, DEVICE_SHARES, roll),
            };
        })
        .sort((one, other) => other.readers - one.readers);

    return {
        isSample: true,
        online: 4,
        readers,
        opens,
        offline: Math.round(opens * 0.06),
        days,
        pages,
        countries: split(opens, COUNTRIES, roll),
        devices: split(opens, DEVICE_SHARES, roll).filter(({ name }) => DEVICES.some((device) => device === name)),
        browsers: split(opens, BROWSERS, roll),
        languages: split(opens, LANGUAGES, roll),
        sources: split(opens, SOURCES, roll),
        missing: split(span, MISSING, roll),
    };
}
