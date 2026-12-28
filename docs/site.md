# How a lesson becomes a page

The site has no server of its own. Every page is a finished file, made from the lessons in the database each time
somebody publishes one.

```mermaid
flowchart LR
    db[(Published lessons in D1)] -->|bun run pull| files[content/published]
    files -->|bun run content| data[src/content]
    data -->|bun run build| dist[dist]
    dist -->|bun run deploy| site[Public site]
```

| Step              | What it does                                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `bun run pull`    | Copies the published revisions, the settings and the pictures out of the database                                      |
| `bun run content` | Turns them into the pages, the menu, the search and small pictures ([`build-content.ts`](../scripts/build-content.ts)) |
| `bun run build`   | Bundles the scripts, then writes one HTML file for each page ([`build-pages.ts`](../scripts/build-pages.ts))           |
| `bun run deploy`  | Checks that the build holds the newest lessons, then puts it online                                                    |

## A page file

A page is drawn while the site is built, by the same components that run in the browser
([`server.ts`](../src/server.ts)). The file holds the text of the whole lesson, its title, its description and links
to the scripts it needs, so it can be read before any script has run and without one. The end of a long lesson is
plain text in the file, and its cubes are drawn once somebody gets there.

When the scripts are ready, [`main.ts`](../src/main.ts) replaces the drawn page with a living one. Nothing may move at
that moment. The layout therefore comes from CSS alone, and what a reader chose before, such as the theme or the size
of the text, is set by the short script in `index.html` before anything is drawn.

The file is in Vietnamese, the language in which the lessons are written. The browser puts a translation in its place.

## In the browser

- [`router.svelte.ts`](../src/lib/router.svelte.ts) opens links to other lessons without loading the site again, and each
  lesson is a small file of its own ([`site.ts`](../src/lib/site.ts)).
- [`present.ts`](../src/lib/content/present.ts) turns the stored blocks into the ones that are shown, and
  [`Blocks.svelte`](../src/lib/Blocks.svelte) picks the component for each.
- [`reading.ts`](../src/lib/reading.ts) tells which part of a lesson is being read. The outline beside the text marks it,
  and in a window without room for one a bar over the text names it, with arrows to the parts around it.
- [`offline.ts`](../src/offline.ts) keeps the pages somebody has opened, so they also work without internet.
- Favourites, learned algorithms and settings stay in the browser. A reader can take the marks to another device in a
  link, whose last part never reaches a server.

## Checks

`bun run verify` plays every algorithm on its cube and prints a `WARN` line where it does not solve the case.
`bun run test` needs no browser. `bun run check:browser` opens the built site and Studio in one, and does what people do
most.
