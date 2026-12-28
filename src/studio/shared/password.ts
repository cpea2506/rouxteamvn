// Makes passwords, and turns one into a proof of it, so that the password itself never leaves the browser.

export const MIN_PASSWORD = 8;

/** Slows down whoever tries out passwords on a stolen database. Another number would lock everybody out. */
const ROUNDS = 600_000;
/** Without those that look alike, since some people type a password from another screen. */
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";

/** Words that people try first, once digits and signs are taken away. */
const COMMON = [
    "password",
    "passwort",
    "matkhau",
    "qwerty",
    "qwertyuiop",
    "iloveyou",
    "abcd",
    "abcdefgh",
    "qwertyui",
    "abcdefghij",
    "administrator",
];

/** Tells whether a password is easy to guess, such as only digits, a common word or the own name with a number. */
export function isWeak(email: string, password: string): boolean {
    const lettersOf = (text: string): string =>
        text
            .normalize("NFD")
            .toLowerCase()
            .replace(/đ/g, "d")
            .replace(/[^a-z]/g, "");

    const letters = lettersOf(password);
    const guesses = ["", ...COMMON, lettersOf(email.split("@")[0] ?? "")];

    return new Set(password).size < 5 || guesses.includes(letters);
}

export function base64Of(bytes: ArrayBuffer | Uint8Array): string {
    const letters = String.fromCharCode(...new Uint8Array(bytes as ArrayBuffer));

    return btoa(letters).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Works out the proof, which differs for the same password at another address. */
export async function proofOf(email: string, password: string): Promise<string> {
    const bytesOf = (text: string) => new TextEncoder().encode(text.normalize("NFC"));
    const key = await crypto.subtle.importKey("raw", bytesOf(password), "PBKDF2", false, ["deriveBits"]);
    const salt = bytesOf(`studio ${email.trim().toLowerCase()}`);

    return base64Of(
        await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ROUNDS }, key, 256),
    );
}

/** Makes a password in four groups, which nobody can guess and which is still easy to type. */
export function newPassword(): string {
    const letters = [...crypto.getRandomValues(new Uint32Array(16))].map((number) => LETTERS[number % LETTERS.length]);

    return [0, 4, 8, 12].map((at) => letters.slice(at, at + 4).join("")).join("-");
}
