import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { accentIn } from "../src/lib/accent.ts";
import { HUES, hueOf, isReadable, shade } from "../src/lib/content/palette.ts";
import { isColor } from "../src/studio/shared/safe.ts";

const tokens = readFileSync(new URL("../src/styles/_tokens.scss", import.meta.url), "utf8");

/** The lightness of coloured text in the light and the dark theme, and the grounds it stands on. */
const THEMES = [...tokens.matchAll(/^\$\w+: \(([\s\S]*?)^\);/gm)].map(([, theme = ""]) => ({
    lightness: Number(/readable: ([\d.]+)/.exec(theme)?.[1]),
    grounds: ["bg", "wash"].map((name) => new RegExp(`\\b${name}: (#\\w{6})`).exec(theme)?.[1] ?? ""),
}));

const linear = (hex: string) =>
    [1, 3, 5]
        .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
        .map((each) => (each <= 0.04045 ? each / 12.92 : ((each + 0.055) / 1.055) ** 2.4)) as Three;

const luminance = (rgb: Three) => rgb.reduce((sum, each, i) => sum + each * [0.2126, 0.7152, 0.0722][i]!, 0);

type Three = [number, number, number];

const times = (matrix: Three[], [x, y, z]: Three) => matrix.map(([a, b, c]) => a * x + b * y + c * z) as Three;

/**
 * Returns the hue with another lightness, as the relative `oklch` of the styles does.
 * @see https://bottosson.github.io/posts/oklab/
 */
function withLightness(hue: string, lightness: number): Three {
    const cones = times(
        [
            [0.4122214708, 0.5363325363, 0.0514459929],
            [0.2119034982, 0.6806995451, 0.1073969566],
            [0.0883024619, 0.2817188376, 0.6299787005],
        ],
        linear(hue),
    ).map(Math.cbrt) as Three;

    const [, a, b] = times(
        [
            [0.2104542553, 0.793617785, -0.0040720468],
            [1.9779984951, -2.428592205, 0.4505937099],
            [0.0259040371, 0.7827717662, -0.808675766],
        ],
        cones,
    );

    const moved = times(
        [
            [1, 0.3963377774, 0.2158037573],
            [1, -0.1055613458, -0.0638541728],
            [1, -0.0894841775, -1.291485548],
        ],
        [lightness, a, b],
    ).map((each) => each ** 3) as Three;

    return times(
        [
            [4.0767416621, -3.3077115913, 0.2309699292],
            [-1.2684380046, 2.6097574011, -0.3413193965],
            [-0.0041960863, -0.7034186147, 1.707614701],
        ],
        moved,
    ).map((each) => Math.min(Math.max(each, 0), 1)) as Three;
}

function contrast(text: Three, ground: string): number {
    const [light, dark] = [luminance(text), luminance(linear(ground))].sort((a, b) => b - a) as [number, number];

    return (light + 0.05) / (dark + 0.05);
}

describe("colours", () => {
    test.each(Object.entries(HUES))("%s is readable in both themes", (_name, hue) => {
        expect(isReadable(hue)).toBe(true);
        expect(THEMES).toHaveLength(2);

        for (const { lightness, grounds } of THEMES) {
            const text = withLightness(hue, lightness);

            expect(Math.min(...grounds.map((ground) => contrast(text, ground)))).toBeGreaterThan(4.5);
        }
    });

    test("a colour from before hues had names follows its hue", () => {
        expect(hueOf("#FF0000")).toBe("red");
        expect(shade("#ff0000")).toBe(shade("red"));
    });

    test("a colour nobody can read is not drawn or offered", () => {
        expect([shade("#000000"), shade("#ffffff"), shade("nonsense"), shade("")]).toEqual([
            undefined,
            undefined,
            undefined,
            undefined,
        ]);
        expect(isReadable("#ffee00")).toBe(false);
    });

    test("a lesson without a colour takes the nearest one around it", () => {
        const chosen: Record<string, string> = { lse: "green", "lse/eo": "#689730" };
        const drawn = ["lse/eo/quick", "lse/ulur", "khac/subx"].map((path) => accentIn(path, (each) => chosen[each]));

        expect(drawn).toEqual([shade("#689730")!, shade("green")!, "var(--ink)"]);
    });

    test("only hues and hex colours are kept", () => {
        expect(["red", "#12ab34"].every(isColor)).toBe(true);
        expect(["toString", "url(x)", "red;", 3].some(isColor)).toBe(false);
    });
});
