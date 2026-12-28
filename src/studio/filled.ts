export type Values = Record<string, string | number>;

/**
 * Puts values into a text, and the names of controls where it says `{@name}`, so instructions follow a
 * control that is renamed. What nobody gives a value stays, since a writer may have to type it that way.
 */
export const filled = (text: string, values: Values = {}, nameOf: (key: string) => string | undefined): string =>
    text.replace(/\{(@?)([\w-]+)\}/g, (written, isName: string, key: string) =>
        String((isName ? nameOf(key) : values[key]) ?? written),
    );
