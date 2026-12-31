const NUMBER = String.raw`-?(?:\d+(?:\.\d*)?|\.\d+)`;
const SUM = new RegExp(String.raw`^\s*${NUMBER}(?:\s*[-+*/]\s*${NUMBER})*\s*$`);
const PART = new RegExp(String.raw`([-+*/]?)\s*(${NUMBER})`, "g");

/** Works out a sum such as "45 + 90 / 2", or returns NaN where the text is none. */
export function resultOf(text: string): number {
    const plain = text.replaceAll(",", ".");

    if (!SUM.test(plain)) {
        return NaN;
    }

    let total = 0;
    // Waits to be added, since a product or a quotient comes before a sum.
    let last = 0;

    for (const [, sign, digits] of plain.matchAll(PART)) {
        const number = Number(digits);

        if (sign === "*") {
            last *= number;
        } else if (sign === "/") {
            last /= number;
        } else {
            total += last;
            last = sign === "-" ? -number : number;
        }
    }

    return total + last;
}
