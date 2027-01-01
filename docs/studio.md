# How Studio works

Studio is the editor of the lessons. It opens a lesson as the page readers see, and what is typed there is
the page. The code is in [`src/studio/`](../src/studio), and none of it is part of the public site.

```mermaid
flowchart LR
    page[Page being edited] -->|toLesson| lesson[Lesson]
    lesson -->|save| merge{Changed by others?}
    merge -->|no| draft[New revision, the draft]
    merge -->|yes| join[Join both changes] --> draft
    draft -->|publish| published[Published revision]
    published -->|build| site[Public site]
```

## One look, two uses

The editor draws a cube, a table or a heading with the components of the public site, so a change of their
look reaches both. The author picks from tools, such as a colour or a size, and no lesson can hold a look
that the tools cannot make. The code never names a lesson either. A fact about one lesson is a
setting of that lesson.

Every page is made of the same blocks, so the home page is edited like a lesson. Its large numbers, buttons and
cubes are text styles and cube settings that any page can use. A part with a form is only for what those cannot
make, such as the practice page. A text can also hold a value that the site fills in, such as how many lessons
there are ([`values.ts`](../src/lib/content/values.ts)). Each page also stores which of the title, the lists and
the page links around its content are shown.

Blocks can stand in up to twelve columns, side by side, as rows or as numbered steps. Each column has a width, where
0 fits its content, and a place at the top, the middle or the bottom. Steps show the cube or picture of the one a
reader presses, beside the list or below the step on a phone. A heading that is one link looks like a title with
an arrow, and makes the whole card or row it stands in a link.

The name in the menu makes the address, in each language, and the panel shows it below the name. Readers find the page
there once the name is published, see [Addresses](site.md#addresses).

A page without content only groups the lessons under it. Its address, and every link to it, opens the first of them
that has some ([`site-index.ts`](../scripts/content/site-index.ts)). In Studio it opens as itself, to be written.

Columns can let their blocks arrive as a reader gets to them. The kinds of motion are frames in
[`content/motion.ts`](../src/lib/content/motion.ts), and the author sets the pace, the wave and what repeats. With less
motion asked for on the device, a block only fades.

The panel beside a lesson shows one thing at a time. Its path, such as `Lesson › Columns › Cube`, leads from what is
selected to all it stands in, and each has its settings on tabs. A new setting goes to the thing it changes, never to
what lies inside it.

Lessons and the rows of a list are dragged by [`drag.ts`](../src/studio/drag.ts), and the blocks of a lesson by
[`carry.ts`](../src/studio/carry.ts). Both follow the pointer or a finger through
[`hold.ts`](../src/studio/hold.ts), and each also has arrows or a menu for the keyboard. While a block is held, the
text has a real gap for it, and the lesson itself changes only once, at the drop. Escape puts back what is being
dragged. A switch, a slider, a menu and the moves of an algorithm also follow a pointer that is pressed and slid
([`slide.ts`](../src/lib/slide.ts)). Their thumb is plain at rest, and turns to glass while it is held or on its
way to what was clicked.

What a lesson cannot decide is not offered. The name of the site, its description and the lines of its footer stand in
[`identity.ts`](../src/lib/identity.ts), and Studio edits only the links around them.

[`tests/controls.test.ts`](../tests/controls.test.ts) uses the tools in long random orders and checks that every
page they leave can be saved, opened again and undone. A new tool belongs in its list.
[`tests/combinations.test.ts`](../tests/combinations.test.ts) puts the parts inside every kind of columns.

## Glass

Bars, menus, windows and drawers are frosted glass, since they float over a page. Lessons and cubes lie below them
and never are. What moves uses the springs of [`_springs.scss`](../src/styles/_springs.scss), starts from where it
is, and only fades when less motion is asked for. The mixins `glass`, `glass-bar` and `lifted` in
[`_mixins.scss`](../src/styles/_mixins.scss) draw it for the site and for Studio. It turns solid for somebody who
asks for less transparency or more contrast.

## The guide

`How to use` in the list of lessons shows every tool at work. Each page is a real editor on made-up content, where
nothing is saved, beside a list of what the tool can be set to. That list is read from
[`shared/forms.ts`](../src/studio/shared/forms.ts) and the types, so a new field or choice is in it without more
work. It leaves out what explains itself where it is used. What is wrapped in `forAdmins` shows only to administrators.
[`guide.ts`](../src/studio/guide.ts) holds the examples, when to use the tool, how, and what happens then, in chapters
that follow where the controls are. [`topics.ts`](../src/studio/topics.ts) names its pages, which links to them need
while the guide itself only loads once it is opened. [`guide-cases.ts`](../src/studio/guide-cases.ts) tells what may
surprise somebody. A test fails when a part has none of these, or when a control of the toolbar, the panel or the list
is not mentioned.

It opens on a first lesson, in six steps from an empty page to a cube that plays. The steps are in
[`first.ts`](../src/studio/first.ts), and each is ticked by what the lesson really holds, never by a press on
`Next`. The introduction in [`Intro.svelte`](../src/studio/Intro.svelte) points at the four main places. It comes up
only on the first visit of an account, never takes the focus, and can be seen again from that first page.

Instructions name a control as `{@key}`, with the key of its name in `src/studio/messages.ts`, so they follow when
the name changes. A test fails when there is no such name.

## Two languages

Before a lesson is published, the review lists translations that stayed the same while their Vietnamese was rewritten
([`changes.ts`](../src/studio/changes.ts)). It compares with the published copy, so nothing extra is stored.

## Settings

`Settings`, below the list of lessons, floats over the open lesson and holds what each person chooses for their own
Studio. The choices count at once and never reach the site or a lesson. Studio puts `studio-` before every name it
stores in the browser, since both can have the same address.

The choices in `FOLLOWING`, which are the look, the view and the colours of a cube and the group for editing, follow the
person to every computer. The database keeps them with the account, and for each setting the newest choice wins.
How Studio looks, sounds and reads, and the shortcuts, belong to the device and stay in the browser. A choice made
without a connection is sent later.

Readers have settings of their own, behind the gear in the top bar. The theme, text size, contrast, motion, cube view,
cube colours and sound are the same in both places, so [`lib/preferences.ts`](../src/lib/preferences.ts) lists them
once, with their names in `shared` of `src/lib/messages.ts`.
[`shared/preferences.ts`](../src/studio/shared/preferences.ts) adds what only Studio has. A new setting needs a line in
one of the two, its names, and a place in `CATEGORIES` or in
[`PreferencesWindow.svelte`](../src/lib/PreferencesWindow.svelte). Only what differs from the usual choice is stored.
[`shortcuts.ts`](../src/studio/shortcuts.ts) holds the keys, and the toolbar shows them as they are now.

Drafts save themselves ten seconds after the last change and before another page opens, which each person can turn off.
It never publishes, and it stays quiet about a part that is only half filled in. Studio only asks before somebody
leaves when that did not work or is turned off.

## Adding to it

| New                      | Where                                                                                                                                                |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Choice in a field        | Its list in `types.ts` or `widgets.ts`, its two names in `messages.ts` and its style                                                                 |
| Kind of motion           | Its name and frames in `content/motion.ts`, its two names in `messages.ts`                                                                           |
| Colour                   | `content/palette.ts`, its two names in `messages.ts`                                                                                                 |
| Setting of Studio        | `shared/preferences.ts` and its two names in `messages.ts`, with a help text unless it is plain                                                      |
| Shortcut                 | `shortcuts.ts`, what it does in `plugins.ts` or `Studio.svelte`, and `ShortcutList`                                                                  |
| Part with a form         | `content/widgets.ts`, a component in `src/lib/widgets/`, `shared/forms.ts`, `icons.ts`, and an entry in `topics.ts`, `guide.ts` and `guide-cases.ts` |
| Practice for another set | Nothing in code. The part takes any lesson, and its answers, words and hints are typed in                                                            |

| File                                                   | What it does                                   |
| ------------------------------------------------------ | ---------------------------------------------- |
| [`studio/src/routes/`](../studio/src/routes)           | The pages, and who may see them                |
| [`Studio.svelte`](../src/studio/Studio.svelte)         | The window around them and the open lesson     |
| [`session.svelte.ts`](../src/studio/session.svelte.ts) | What is open, and saving and publishing it     |
| [`client.ts`](../src/studio/client.ts)                 | What the browser asks the server               |
| [`shared/lessons.ts`](../src/studio/shared/lessons.ts) | What a lesson and an answer of the server hold |
| [`schema.ts`](../src/studio/schema.ts)                 | What a lesson may contain, for ProseMirror     |
| [`document.ts`](../src/studio/document.ts)             | Turns a stored lesson into a document and back |
| [`draft.ts`](../src/studio/draft.ts)                   | What the tools do to a cube                    |
| [`commands.ts`](../src/studio/commands.ts)             | What the toolbar does to text                  |
| [`blocks.ts`](../src/studio/blocks.ts)                 | Moving, copying and adding blocks              |
| [`shared/forms.ts`](../src/studio/shared/forms.ts)     | The fields of each part, for form and checks   |
| [`shared/merge.ts`](../src/studio/shared/merge.ts)     | Joins what two people changed                  |
| [`server/drafts.ts`](../src/studio/server/drafts.ts)   | Drafts and revisions, the same for every page  |
| [`server/rules.ts`](../src/studio/server/rules.ts)     | What the server refuses to store               |
| [`server/people.ts`](../src/studio/server/people.ts)   | Who may open Studio, and as what               |

## Revisions

A save adds a row to `revisions` and changes none. A lesson only points at two of them, the draft and the
published one. Publishing moves the second pointer, so a version that was once online is never lost. Of the drafts in
between, the newest 20 stay, and everything from the last day ([`drafts.ts`](../src/studio/server/drafts.ts)).

**Publish all** moves the pointers of the chosen drafts in one step and builds the site once, so new lessons may link to
each other. If somebody saved one of them since the list was opened, none goes online. The menu and footer are published
on their own.

## Two people, one lesson

A save says which revision it started from. If that is still the newest, it is stored. Otherwise the server
has three copies, the one both started from, mine and theirs, and joins them.

1. A value only one of them changed takes that change.
2. Lists, such as the blocks of a lesson, are first matched entry by entry. An entry is known by its id or
   its text, so moving a block and rewriting it elsewhere still fit together.
3. Text both changed in different ways is a clash. Nothing is stored, and the author chooses whose
   to keep.

The new revision is only added while the draft is still the one that was read. If somebody was faster, the
server starts again.

## Who is there

Every open tab tells the server where it is, every 3 seconds while somebody else is on the same page, every 10
seconds otherwise and every 45 seconds in the background. The answer names the others, their page and the block they
are in, and says whether they write, look on or are away. A tab that is not heard from for 25 seconds is dropped, or 100
seconds when it was away. This lives in the table `presence`, so it works between computers and needs no
service beside the database.

What others save shows up in the open lesson with the next answer, joined with what is being written. Letters do not
travel while they are typed, which would need a Durable Object with a WebSocket for each lesson.

## Pages of Studio itself

The guide, `To-do`, `Reader reports` and `Statistics` are pages beside the lessons, with an English address such as
`guide/columns`, which no lesson can take ([`src/lib/addresses.ts`](../src/lib/addresses.ts)).
[`addresses.ts`](../src/studio/addresses.ts) lists them, and [`StudioPage.svelte`](../src/studio/StudioPage.svelte) is
the frame around all but the guide. Each is a route in `studio/src/routes/`, while the lesson stays open behind it. The
session keeps a note that is half written, so it is still there afterwards. An address that leads nowhere says so. A
window is only for the settings, for `People`, which administrators open from the menu of their account, for the
preview, and for a question that has to be answered first.

## Reports from readers

The link at the end of a lesson opens a short form on the site, and so does any link or button that leads to the report
form. What a reader writes goes straight to Studio, with the page and the open cube, but without a name, an email or a
network address. `Reader reports`, a page below the list of lessons, shows how many are open. Every editor can mark one
as done, and administrators can delete one.

`/api/report` is the one request that Studio takes from somebody it does not know, so
[`server/reports.ts`](../src/studio/server/reports.ts) is strict about it. It takes a report only from the address of
the site, about a page that is online, with at most 2,000 characters. One network can send ten in a quarter of an
hour, and no more are taken while 500 are open.

## Statistics

`Statistics`, below the list of lessons, is open to every editor. Its `Lessons` tab counts the newest drafts each time
it opens, in [`server/stats.ts`](../src/studio/server/stats.ts), and keeps nothing.

The `Readers` tab tells who read the site. [`lib/visits.ts`](../src/lib/visits.ts) sends each opened page to
`/api/visits`, and [`server/visits.ts`](../src/studio/server/visits.ts) writes it to Analytics Engine, apart from the
lessons. A page opened without internet waits in the browser and counts on the day it is sent. `Online now` are the
readers who opened a page in the last five minutes. [`SECURITY.md`](../SECURITY.md) tells what is kept.

Studio on your own computer shows made-up numbers there and says so, and only the real site is counted.

## To-do

`To-do`, below the list of lessons, holds short notes that everybody in Studio sees, each with the name of who wrote
it and, if wanted, the lesson it is about. Everybody can add one and tick it off. Only its writer and administrators
can delete it. [`WaitingPage.svelte`](../src/studio/WaitingPage.svelte) draws this list and the one of reports.

## Names under a lesson

Under a shared link and in search results stands what `Description in shared links` of a lesson says. Left empty,
it is the first lines of the page.

Under its title, a lesson can say who created it, who maintains it and when it last changed. A page without a title
says it at the end. The names come from its revisions,
and each person sets their own name under `Settings`, `Account`. The settings of a lesson can name somebody else or
hide the lines. An email address never reaches the site, and somebody with no name is left out.

## Who may do what

People sign in with an email and a password, which an administrator sets first. The browser turns the password into a
proof with 600,000 rounds of PBKDF2 ([`shared/password.ts`](../src/studio/shared/password.ts)), so the server never
sees the password itself. The database keeps a salted SHA-256 of the proof. The slow part runs in the browser because
the free plan of Workers allows 10 ms for a request.

A session is a random key in a cookie that no script can read, and the database keeps only its fingerprint. With
"Remember me" it ends after 90 days without use, and otherwise when the browser closes or after a day. Signing out and
another password end it as well
([`server/sign-in.ts`](../src/studio/server/sign-in.ts)). A wrong password and an unknown address get the same answer.

The person must also be on the list under `People` and not be suspended. This is checked with every request, so
somebody suspended or deleted is out at once.

| Role          | In the database | May                                                                                                     |
| ------------- | --------------- | ------------------------------------------------------------------------------------------------------- |
| Editor        | `editor`        | Write, save drafts, delete a lesson of their own that was never online, set their own name and password |
| Administrator | `publisher`     | Also publish, order and delete lessons, edit the menu and footer links, and manage people               |

An administrator adds people, changes their role, name or address, resets their password, suspends and deletes them.
The lessons of somebody deleted stay. The last administrator cannot be deleted, suspended or made an editor, which one
statement in [`server/people.ts`](../src/studio/server/people.ts) decides, so two requests at once cannot get
around it.

When a session ends, the server answers 401 and Studio asks for the password over the open lesson, which keeps what
was written. Somebody suspended or deleted gets 403 and reads that at once, also with the text still there. Signing
out asks first when something is not saved.

The server trusts no lesson it is sent. It rebuilds every cube, allows only known kinds of blocks and
addresses, and refuses the rest.

## On your computer

`bun run studio` runs the same server code on `content/studio.sqlite`, with no sign-in and so no sign-out.
`bun run studio --sign-in` asks for the password as on the web. Accounts are made here and copied to the web with
`bun run accounts` ([`hosting.md`](hosting.md#adding-somebody)). The file starts with
the lessons in `content/published/`, and nothing in it reaches the public site. Publishing there replaces
`content/published/`, and `bun run pull` brings the real lessons back. Delete the file to start again.
