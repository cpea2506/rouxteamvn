import { expect, test } from "bun:test";
import { policyOf } from "../scripts/policy.ts";

test("lets in the scripts written in the template and no other", () => {
    const rules = policyOf('<script>go()</script><script type="module" src="/a.js"></script>');

    // Worked out with `openssl dgst -sha256 -binary | base64`.
    expect(rules["script-src"]).toEqual(["self", "sha256-5KYv+PUboo5h+0+YAtGRPbwv5d/QxzHslP4YGnUaxRw="]);
});

test("lets a page ask only its own server and the one it is given", () => {
    expect(policyOf("", ["https://roux.test"])["connect-src"]).toEqual(["self", "https://roux.test"]);
});
