// Asks the database on the web, with the account that `bunx cf auth login` signed in.
import { setting } from "../studio-settings.ts";

/** Started without `bunx`, which on Cloudflare's build machines splits the query at its spaces. */
const CF = ["node", "node_modules/cf/bin/cf"];

type Value = string | number | null;

interface Answer {
    results: { rows: Value[][] };
}

export async function ask(sql: string): Promise<Value[][]> {
    const query = Bun.spawn([...CF, "d1", "raw", setting("STUDIO_DATABASE"), ...process.argv.slice(2), "--sql", sql], {
        stdin: "ignore",
        stdout: "pipe",
        stderr: "inherit",
    });

    const output = await new Response(query.stdout).text();

    if ((await query.exited) !== 0) {
        throw new Error("The database did not answer");
    }

    return (JSON.parse(output) as Answer[]).flatMap(({ results }) => results.rows);
}
