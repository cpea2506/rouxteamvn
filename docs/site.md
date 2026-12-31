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
| `bun run build`   | Lets SvelteKit draw every address and write it as a file ([`vite.config.ts`](../vite.config.ts))                       |
| `bun run deploy`  | Checks that the build holds the newest lessons, then puts it online                                                    |

## A page file

All pages share one route, `src/routes/[...address=address]`. SvelteKit draws it for every address while the site is
built, with the lesson that [`+page.server.ts`](../src/routes/[...address=address]/+page.server.ts) finds for it. The
file holds the whole lesson, its title, its description and links to the scripts it needs, so it can be read before any
script has run and without one. Cubes further down are drawn once somebody gets there.

When the scripts are ready, they take over the drawn page as it is. Nothing may move at that moment. The layout
therefore comes from CSS alone, and what a reader chose before, such as the theme or the size of the text, is set by
the short script in [`app.html`](../src/app.html) before anything is drawn.

A link in a lesson to a place that is gone shows up as `prerender_missing_id` in the build. A link to a page that does
not exist stops it.

## Addresses

Each page has one file per language. Vietnamese, in which the lessons are written, is at the root, and every translation
is under its own code, such as `/en/`. A link opens in the language that the reader chose last, or in that of their
browser, for which the short script in [`app.html`](../src/app.html) goes to the other address before anything is drawn.
A page without a translation, a search engine and a link on the site or in Studio stay with the address.

An address is made from the names in the menu, in its own language
([`addresses.ts`](../src/lib/addresses.ts)), so it changes when a new name is published. Nothing forwards the old one.
Links, reports, favourites and statistics keep the path a page got when it was made, which never changes, and are not
affected. `addresses.json` tells Studio where every page is now.

A page without a translation shows the original at the translated address, and names the original as the one to be
found.

## In the browser

- SvelteKit opens links to other lessons without loading the site again, and fetches the next one as soon as a pointer
  rests on its link. [`router.svelte.ts`](../src/lib/router.svelte.ts) turns pages into addresses and back.
- [`present.ts`](../src/lib/content/present.ts) turns the stored blocks into the ones that are shown, and
  [`Blocks.svelte`](../src/lib/Blocks.svelte) picks the component for each.
- [`reading.ts`](../src/lib/reading.ts) tells which part of a lesson is being read. The outline beside the text marks
  it, and in a window without room for one a bar over the text names it, with arrows to the parts around it. Besides the
  headings it lists each line in the look "label" that leads to a dozen cubes or more.
- A heading, and a line that introduces cubes, has a button that copies its address
  ([`CopyLink.svelte`](../src/lib/CopyLink.svelte)). Studio hides it.
- [`service-worker`](../src/service-worker/index.ts) keeps the pages somebody has opened, so they also work without
  internet.
- A list of several cases is one row each, which opens to the whole cube ([`Figure.svelte`](../src/lib/Figure.svelte)).
  The styles alone decide on it, so nothing moves when the scripts arrive.
- The lesson and the heading read last are kept in the browser
  ([`last-place.ts`](../src/lib/last-place.ts)), and the part "Continue reading" leads back there.
- Lessons name the usual colours. For a reader who changed one, [`color-words.ts`](../src/lib/color-words.ts) puts the
  nearest word in its place as the text is shown, so authors keep writing `trắng` and `white`. Search, link
  previews and Studio keep the usual words.
- An edge or a corner that a text names, such as `UL` or `UBL`, has the colour of each face under its letter. A mouse on
  it or a press shows the place on a small cube. [`spots.ts`](../src/lib/cube/spots.ts) finds the names, so authors only
  write them. A heading, a link and the title of a cube show such a name as plain text, and everybody can turn this off
  in the settings.
- A set of moves, such as `<R, U, M, r>`, shows as one key for each move, which plays on the same small cube with only
  the turning layers in colour. Anything else between the brackets stays as it is written.
  [`notation.ts`](../src/lib/cube/notation.ts) finds the sets.
- Favourites, learned algorithms and settings stay in the browser. A reader can take the marks to another device in a
  link, whose last part never reaches a server.

## Checks

`bun run verify` plays every algorithm on its cube and prints a `WARN` line where it does not solve the case.
`bun run test` needs no browser. `bun run check:browser` opens the built site and Studio in one, and does what people do
most.
