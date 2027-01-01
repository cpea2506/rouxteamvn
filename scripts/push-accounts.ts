// Copies the accounts made in Studio on this computer to the database on the web, after asking.
import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import type { Role } from "../src/studio/shared/lessons.ts";
import { accountsIn, changesOf, newerThan, sqlFor } from "./content/accounts.ts";
import { ask } from "./content/web-database.ts";

const FILE = `${import.meta.dir}/../content/studio.sqlite`;

if (!existsSync(FILE)) {
    throw new Error("There are no accounts yet. Run `bun run studio` and add somebody under People");
}

const db = new Database(FILE, { readonly: true });
const accounts = accountsIn(db);

db.close();

const there = new Map(
    (await ask("SELECT email, role, password_set, is_off FROM people")).map(([email, role, set, isOff]) => [
        String(email),
        { role: role as Role, set: Number(set), isOff: Boolean(isOff) },
    ]),
);

const news = newerThan(accounts, there);

if (!news.length) {
    console.log("Every account of this computer is on the web already");
    process.exit();
}

for (const account of news) {
    console.log(`${account.email}: ${changesOf(account, there.get(account.email))}`);
}

if (confirm("Copy to the database on the web?")) {
    await ask(sqlFor(news));
    console.log("Done. They can sign in now");
}
