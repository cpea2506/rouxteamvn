# Roux Team VN

A guide to the Roux method for solving a 3x3 cube fast, in Vietnamese and English. Wherever a lesson would need a
picture, it has a cube to turn and play instead.

![The home page, with a cube that plays a real solve step by step](docs/home.png)

## What a reader gets

- **Lessons by step.** They follow the method through FB, SB, CMLL and LSE, and go on to one-handed solving and
  advanced techniques.
- **Cubes that play.** Each one plays its algorithm at half, usual or double speed, or goes one move forward or back at a
  time. It can be turned by hand, seen from behind or looked through.
- **Several algorithms for a case**, with the recommended ones marked. A star keeps a favourite, and a tick marks what
  is learned. A link takes both to another device.
- **Practice.** One exercise asks which case a cube shows. Another gives a scramble whose shortest solution has the
  length the reader chose, and can show the easiest solutions of that length.
- **Search** for a lesson, a section or an algorithm, also by its moves, such as `R U R'`.
- **A look of their own.** Theme, text size, contrast, motion, turning sounds, and the style and colours of the cubes.
- **No account.** Marks and settings stay in the browser. Pages that were opened before also work offline, and a lesson
  prints as a sheet of cases.

![A lesson on a computer, with two cases open and one of them in the middle of a move](docs/lesson.png)

## Studio, the editor

Lessons are written in Studio, on the same components that readers see, so what is typed there is the page. Cubes,
columns, pictures, videos and exercises are added from the toolbar, and everything selected has its settings on the
right.

Drafts save themselves. An administrator reviews the changes and publishes them, which builds the site again. Two
people can write in one lesson at once. Studio joins what they changed, and asks when both rewrote the same text.
Readers send mistakes straight to it from the end of a lesson.

![Studio on a computer, with a cube selected and its settings on the right](docs/studio.png)

## How it works

```mermaid
flowchart LR
    studio[Studio] -->|publish| db[(Lessons in D1)]
    db -->|build| site[Finished pages]
    site --> reader([Reader])
```

- **The cube has no 3D library.** It draws 3x3 and 4x4 cubes on a plain 2D canvas, so one page can hold hundreds.
- **The site has no server of its own.** Every page is a finished HTML file, which reads without a script.
- **Code draws, the database decides.** No lesson, text or colour of the guide is in the code.

It is written in TypeScript and Svelte, with SvelteKit for the pages and ProseMirror for the text in Studio. Bun runs
everything, and Cloudflare hosts it.

## Run it

It needs [Bun](https://bun.sh) and no account.

```sh
bun install --frozen-lockfile
bun run sample   # made-up lessons, since the real ones are not in Git
bun run content  # turns the lessons into the data of the site
bun run dev      # http://localhost:3000
```

`bun run studio` opens the editor at http://localhost:3100 in place of the last line, together with the site.
[`docs/development.md`](docs/development.md) lists the other commands and what each folder holds.

## Read more

| Document                                     | What it explains                                                 |
| -------------------------------------------- | ---------------------------------------------------------------- |
| [`docs/development.md`](docs/development.md) | Commands, checks, folders and the lessons on your computer       |
| [`docs/cube.md`](docs/cube.md)               | The moves, the drawing and the touch of the cube                 |
| [`docs/site.md`](docs/site.md)               | How a lesson gets from the database to its page                  |
| [`docs/studio.md`](docs/studio.md)           | The editor, its roles, and how two people work on one lesson     |
| [`docs/hosting.md`](docs/hosting.md)         | Setting up the site, Studio and the backup on Cloudflare         |
| [`CONTRIBUTING.md`](CONTRIBUTING.md)         | What to change where, and what has to pass before a pull request |
| [`SECURITY.md`](SECURITY.md)                 | Reporting a security problem, and what is kept about readers     |

Found a mistake in a lesson? Use the link at the end of its page. The address of the site is left out of this
repository on purpose.

## License

The code is MIT licensed, see [`LICENSE`](LICENSE). The guide's text, algorithms and pictures belong to Roux Team VN
and the authors of [the original site](https://sites.google.com/view/rouxmethodvn/), which is kept as an archive. See
[`NOTICE`](NOTICE).
