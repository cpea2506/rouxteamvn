# Contributing

Thank you for helping. Small, focused changes are the easiest to review.

## Set up

```sh
bun install --frozen-lockfile
bun run hooks    # checks each commit for secrets, lint and format
bun run sample && bun run content
bun run dev      # http://localhost:3000
```

[`docs/development.md`](docs/development.md) lists every command and folder.

## Before you open a pull request

```sh
bun run format
bun run ci             # every check and the build
bun run check:browser  # plays a cube, searches and saves a draft in a real browser
```

Both have to pass. With the sample lessons they also print no `WARN` line.

Tests cover edge cases only, such as a limit, a refusal, a failure, old data or two people at once.

## What to change where

- **Code** lives in `src/` and `scripts/`. Follow the existing style, keep functions short and
  reuse what is already there before adding a helper.
- **Lessons** are not in this repository. They live in a database and are edited in Studio, see
  [`docs/studio.md`](docs/studio.md). To fix one, use the link at the end of the lesson or ask to become an editor.
  `bun run sample` gives you made-up lessons to work with. A new kind of block belongs in
  `scripts/content/sample.ts` as well, so the tests meet it.
- **Pages** are routes of SvelteKit, in `src/routes/` for the site and in `studio/src/routes/` for Studio.
- **Interface text** is in `src/lib/messages.ts`, and in `src/studio/messages.ts` for Studio. Every key needs a
  text in each language.

## Adding a language

1. Add its code to `LOCALES` in `src/lib/types.ts`.
2. Run `bun run check`. It lists every text that is missing, also in the tests and the sample lessons, which need a
   line in the new language as well. Nothing else has to change in the code.
3. Run `bun run ci`, then translate the lessons in Studio. What has no translation yet shows the original.

## Easy to break

- No lesson, cube id or solving method is named in code. A fact about one lesson is a setting of it in Studio.
- Code draws and the database decides. Page texts, links, colours and which lesson a page uses are set in Studio,
  never in code. Only the name, description and footer lines of the site are in `src/lib/identity.ts`.
- Every page is a list of blocks, the home page too. A new kind of part needs its data in
  `src/lib/content/widgets.ts`, its component in `src/lib/widgets/` and its fields in `src/studio/shared/forms.ts`,
  which the form and the checks both follow.
- A cube stores a scramble and moves, never a drawn position. Without a scramble it is solved.
- `verify` prints known `WARN` lines and still passes. New ones need a look.

## Interface

- The public lesson page is the standard. Anything Studio shows as well shares its source, a component in `src/lib`
  or a mixin in `src/styles/_mixins.scss`, and is never copied.
- What opens must close as smoothly and turn around halfway. Use the `away` and `here` mixins, not `@keyframes`,
  and `pressable` for buttons.
- Every action needs a 44px target on touch where there is room, and Escape closes what is on top.
- No unnecessary elements, nothing jumps, and a short word or notation beats a long label.
- An icon stands alone only when it is widely known or named nearby. A state, a rare action or a risky one gets a word.
- Name a button that has only an icon in `aria-label`, and add an empty `data-tip` to show that name. Never use `title`,
  which phones and keyboards do not show.
- Keep the words cubers use. The star is reserved for favourites, so recommended is a thumbs-up and learned is a tick.

## Content and licensing

The code is MIT licensed. The guide's text, algorithms and pictures belong to Roux Team VN and
the authors of the original site, so do not add material you do not have the right to share. See
[`NOTICE`](NOTICE).

## Comments

Comment only to explain why, never what or how. A function comment starts with a verb, and a
comment on a type, property or constant is a noun phrase. Do not use a colon or a semicolon in a
comment, and keep it to two lines.

## Commits

Use one short imperative line with no body, for example `Fix tap targets on narrow screens`.
Keep unrelated changes in separate commits.

## Reporting problems

For a mistake in a lesson, use the link at its end, which sends the report to Studio. For a wrong cube, open the
cube's name first, so that the report leads to it. For a fault in the code, open an issue. A security problem goes
to [`SECURITY.md`](SECURITY.md).
