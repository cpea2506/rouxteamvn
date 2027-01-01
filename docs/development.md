# Working on the code

[Run it](../README.md#run-it) in the README starts the site with made-up lessons.
[`CONTRIBUTING.md`](../CONTRIBUTING.md) tells what to change where, and what has to pass before a pull request.

## Commands

### Every day

| Command           | What it does                                                                     |
| ----------------- | -------------------------------------------------------------------------------- |
| `bun run dev`     | Shows the site at http://localhost:3000, and each change to the code at once     |
| `bun run studio`  | Opens Studio at http://localhost:3100 and the site at 3000, so stop `dev` before |
| `bun run sample`  | Replaces the lessons on this computer with made-up ones                          |
| `bun run content` | Turns the lessons into the data of the site                                      |
| `bun run build`   | Writes the finished site to `dist/`                                              |
| `bun run preview` | Shows `dist/` at http://localhost:4173, the way Cloudflare does                  |
| `bun run format`  | Formats every file                                                               |
| `bun run hooks`   | Lets Git check each commit for secrets, lint and format                          |

### Checks

| Command                 | What it does                                                                 |
| ----------------------- | ---------------------------------------------------------------------------- |
| `bun run ci`            | Runs all of the checks below but the last, and builds the site and Studio    |
| `bun run check:tracked` | Looks for secrets and lessons that are about to enter Git                    |
| `bun run lint`          | Looks for faults in the code without running it                              |
| `bun run check`         | Checks the types of the site, its service worker and Studio                  |
| `bun run test`          | Runs the tests, which need no browser                                        |
| `bun run verify`        | Checks every cube and text of the lessons                                    |
| `bun run check:browser` | Tries the site in `dist/` and Studio in an installed Chrome, Edge or Firefox |

### With access to the Cloudflare account

| Command                 | What it does                                            |
| ----------------------- | ------------------------------------------------------- |
| `bun run pull`          | Fetches the real lessons                                |
| `bun run accounts`      | Copies the accounts made in the local Studio to the web |
| `bun run deploy`        | Puts the built site online                              |
| `bun run deploy:studio` | Builds Studio and puts it online                        |

[`hosting.md`](hosting.md) tells how they are set up.

## Lessons on this computer

| Where                   | What it holds                                  | Made by                             |
| ----------------------- | ---------------------------------------------- | ----------------------------------- |
| `content/published/`    | The published lessons, settings and pictures   | `sample`, `pull` or a local Publish |
| `content/studio.sqlite` | Drafts, revisions and accounts of local Studio | The first `bun run studio`          |
| `src/content/`          | What the site is built from                    | `content` or a local Publish        |

Git ignores all three. Each of the commands that fill `content/published/` replaces what was there. Studio starts from
it only once, so a lesson that is fetched later does not show up in a `studio.sqlite` that exists already.

To try Studio beside one that is open, or without touching its drafts, give it a file and ports of its own. Publishing
there still replaces `content/published/`.

```sh
STUDIO_FILE="$(mktemp -d)/studio.sqlite" PORT=3190 SITE_PORT=3090 bun run studio
```

## Folders

| Folder                | What it holds                                              |
| --------------------- | ---------------------------------------------------------- |
| `src/routes/`         | The pages of the site, in SvelteKit                        |
| `src/lib/`            | What they are made of, one Svelte component per file       |
| `src/lib/cube/`       | The cube, which knows nothing about the page               |
| `src/lib/content/`    | What a lesson is made of                                   |
| `src/lib/solving/`    | Scrambles and shortest solutions for practice              |
| `src/lib/widgets/`    | Parts of a page with a form in Studio, such as practice    |
| `src/styles/`         | Colours, sizes, motion and everything two components share |
| `src/service-worker/` | Keeps opened pages for reading offline                     |
| `src/studio/`         | The lesson editor, with its server in `server/`            |
| `studio/`             | The pages of the editor, an app of its own in SvelteKit    |
| `scripts/`            | Building, checking and publishing                          |
| `migrations/`         | The tables of the database                                 |
| `static/`             | Files that are served as they are, such as the icons       |
| `tests/`              | Tests without a browser                                    |
| `docs/`               | These documents and their screenshots                      |
