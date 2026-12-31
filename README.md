# Roux Team VN

A Vietnamese and English guide to the Roux method for solving a 3x3 cube fast, with a cube to play in
place of every picture.

<img src="docs/lesson.png" width="420" alt="A lesson with two cubes, one of them in the middle of a move">

## What is interesting here

- **A cube without a 3D library.** Hundreds of 3x3 and 4x4 cubes on one page, drawn on plain 2D canvases.
  [`docs/cube.md`](docs/cube.md) explains the moves, the drawing and the touch.
- **An editor that shows the real page.** Lessons are written in Studio, on the same components readers
  see. Two people can change one lesson at once. [`docs/studio.md`](docs/studio.md) explains how.

    ![Studio with a cube selected and its settings on the right](docs/studio.png)

- **Code draws, the database decides.** No lesson, text or colour of the guide is in the code.
- **Little to download.** Every page is finished HTML, which reads without a script. A reader gets only the
  page being read, and pages already opened work offline. [`docs/site.md`](docs/site.md) follows a lesson from the
  database to its page.

## Run it

It needs [Bun](https://bun.sh), which also runs SvelteKit and Vite here.

```sh
bun install --frozen-lockfile
bun run sample   # made-up lessons, since the real ones are not in Git
bun run content  # turns the lessons into the data of the site
bun run dev      # http://localhost:3000
```

| Command                 | What it does                                                    |
| ----------------------- | --------------------------------------------------------------- |
| `bun run studio`        | Opens the lesson editor at http://localhost:3100, with the site |
| `bun run build`         | Writes the finished site to `dist/`                             |
| `bun run preview`       | Shows `dist/` at http://localhost:4173                          |
| `bun run pull`          | Fetches the real lessons, with access to the Cloudflare account |
| `bun run accounts`      | Copies the accounts made in the local Studio to the web         |
| `bun run ci`            | Runs every check and the build                                  |
| `bun run check:browser` | Tries the built site and Studio in a real browser               |

## Where things are

| Folder                    | What it holds                                              |
| ------------------------- | ---------------------------------------------------------- |
| `src/routes/`             | The pages of the site, in SvelteKit                        |
| `src/lib/`                | What they are made of, one Svelte component per file       |
| `src/lib/cube/`           | The cube, which knows nothing about the page               |
| `src/lib/content/`        | What a lesson is made of                                   |
| `src/styles/`             | Colours, sizes, motion and everything two components share |
| `src/studio/`             | The lesson editor, with its server in `server/`            |
| `studio/`                 | Its pages, an app of its own in SvelteKit                  |
| `scripts/`                | Building, checking and publishing                          |
| `migrations/`             | The tables of the database                                 |
| `tests/`                  | Tests without a browser                                    |
| `content/`, `src/content` | Lessons on this computer, which Git ignores                |

The lessons are in a Cloudflare D1 database. [`docs/hosting.md`](docs/hosting.md) tells how the site, the
editor and the backup are set up.

## Help

Found a mistake in a lesson? Use the link at the end of its page.
For code, read [`CONTRIBUTING.md`](CONTRIBUTING.md). For a security problem, read
[`SECURITY.md`](SECURITY.md).

## License

The code is MIT licensed, see [`LICENSE`](LICENSE). The guide's text, algorithms and pictures belong to
Roux Team VN and the authors of [the original site](https://sites.google.com/view/rouxmethodvn/), which
is kept as an archive. See [`NOTICE`](NOTICE).

The address of the site is left out of this repository on purpose.
