# Hosting

Everything runs on Cloudflare, in two Workers and one database.

```mermaid
flowchart LR
    editor([Editor]) -->|signs in| studio[Studio]
    studio --> db[(Lessons in D1)]
    studio -->|publish| build[Build of the site]
    db --> build
    build --> site[Public site]
    reader([Reader]) --> site
    db -->|every week| backup[(Private R2 bucket)]
```

No secret, id or address is in this repository. `.env` holds the ids and addresses on your computer, and Cloudflare
holds the secrets. The `cf` tool needs Node.js, and `bunx cf auth login` once.

## The site

The site is a Worker, `lesson`, that only serves the files in `dist/`, set up in `cloudflare.config.ts`. Import the
repository under Workers & Pages and set:

| Setting         | Value                                                              |
| --------------- | ------------------------------------------------------------------ |
| Build command   | `bun run pull && bun run ci`                                       |
| Build variables | `SITE_URL`, `STUDIO_URL` and `STUDIO_DATABASE`, as in `.env` below |
| Deploy command  | `bun run deploy`                                                   |
| Preview command | `bunx cf previews deploy ./dist`                                   |

The build token has to be allowed to read D1. A build that fails a check leaves the site as it was.

Link previews and the sitemap name the site by `SITE_URL`, and the form for readers sends to Studio at `STUDIO_URL`.
A build without them names your own computer, which is enough to try it, and `bun run deploy` refuses to put it online.
It also refuses a build whose lessons are not the ones that are published now.
To publish from your computer, run `bun run pull`, `bun run ci` and `bun run deploy`.

Studio takes reports from the public address of the site only, so they cannot be sent from a preview. The same goes for
the count of opened pages. Put a new Studio online before the site when both change, or the form has nowhere to send to.

## Studio

Studio is a second Worker, `studio`. Everybody can open its sign-in page, and only the people on the
list in Studio get further, with their email and password. Its settings are in `.env`:

```sh
STUDIO_ACCOUNT=   # id of the Cloudflare account
STUDIO_DATABASE=  # id of the database, from `bunx cf d1 list`
SITE_URL=         # address of the site, such as https://example.com/
STUDIO_URL=       # address of Studio, such as https://studio.example.com/
```

1. Create the tables with `bunx cf d1 migrations apply <id>`. Repeat this for each new file in `migrations/`.
2. Create the private bucket `rouxteamvn-backups` in R2.
3. Add yourself as an administrator, as described under [Adding somebody](#adding-somebody).
4. Run `bun run deploy:studio`, and again whenever the code of Studio changes. Apply new files in `migrations/` before
   it, since the code expects their tables, and the command stops when one is missing. `bun run build:studio` only
   builds it, without any id.
5. Add two secrets to the Worker in the dashboard:
    - `DEPLOY_HOOK`, a deploy hook made under Settings > Builds of the site.
    - `BACKUP_TOKEN`, an API token with the permission to edit D1 and no other. Exporting asks for it, but it can
      change the database as well, so keep it as safe as a password.

To put each push to `main` online by itself, connect the repository under Settings > Builds of the Worker as well:

| Setting         | Value                                |
| --------------- | ------------------------------------ |
| Build command   | `bun run sample && bun run ci`       |
| Build variables | The four settings above              |
| Deploy command  | `bun run deploy:studio`              |
| Preview builds  | Off, or a branch could reach lessons |

A new file in `migrations/` still has to be applied by hand first. Until then the build stops and the old Studio stays.

### Counting readers

`bun run deploy:studio` also connects Studio to Analytics Engine, where each opened page is one record in the data set
`visits`. Cloudflare makes the data set with the first record, so there is nothing to set up, and the `Readers` tab of
`Statistics` can show an error until then.

Records are kept for three months. The free plan takes 100,000 a day, and as many requests to all Workers together.
One network may send 60 times a minute, counted without the database.

### Adding somebody

1. Run `bun run studio`, open `People` and press `Add a person`. Studio makes a password.
2. Copy the message with the address of Studio, the email and the password. The password is shown only once.
3. Run `bun run accounts`. It lists the accounts that the web does not have yet, and copies them after you agree.
4. Send the message. Studio sends no email itself.

An administrator who is signed in on the web can also add people there, without step 3.

An account goes over only when its password was set later than the one on the web, so a password that somebody
changed since then stays. The list says when a copy also changes a role or ends a suspension. Suspending and
deleting never go over, so do both on the web. Somebody deleted there but still on the list of your computer is
offered again as a new account.

### When a password is lost

An administrator presses `Reset password` in the menu of the person and sends the new one. If nobody can sign in any
more, reset your own account in Studio on your computer and run `bun run accounts`. That also ends a suspension.

A reset signs the person out everywhere. Within 15 minutes, one network may try 10 times for the same email and 30 times
in all. An email can be tried 300 times from everywhere, so that nobody can easily lock somebody else out.

### Letting somebody go

Suspend the person or delete them under `People` on the web, which counts at once.

## Backup

Every Sunday night in Vietnam, Studio copies the whole database to the bucket as one file of SQL, named by
its day. The file holds the email addresses of the people in Studio and what their passwords are checked against, so
the bucket must stay private.

Studio shows the day of the last copy to administrators, under `Settings`, `Help`, and warns them when it is more
than 8 days old.

D1 can also go back to any minute of the last days by itself with `bunx cf d1 time-travel`, which is the
quicker way after a slip. The files are for what is found out later, or for a lost database.

Any SQLite program opens a file, so a single lesson can be copied out of it. To bring all of it back, make a
new database and run `bunx wrangler d1 execute <name> --remote --file <file>.sql`. D1 refuses statements over
100 KB, so take the rows of large pictures out first and add those pictures again.
