# documan-angular-21

Angular 21 web client for [documan-java21](https://github.com/theinhumaneme/documan-java21), the
Documan REST API.

Documan is a digital library for engineering students: notes, coursefiles, lab manuals and question
banks, filed by department, year, semester and subject.

> The directory is `documan-angular-21`, matching `@angular/core: ^21.2.0`. The GitHub repository is still named `documan-angular-22` — one version ahead, as `documan-java21` is for Java 25 — so the remote URL and the directory differ on purpose. Trust `package.json` and `pom.xml` over any name.

## The idea

Every subject in Documan has an address — `CSE / III / I / OS` — the way a book on a shelf has a
call number. That address is the interface and the URL at the same time:

| URL | Page |
| --- | --- |
| `/` | Pick a department |
| `/CSE` | Department chosen, pick a year |
| `/CSE/III` | Pick a semester |
| `/CSE/III/I` | The subjects filed there |
| `/CSE/III/I/OS` | One subject's files, grouped by unit |

Every prefix is a real, shareable page, and the browser's back button walks the address backwards.

The legacy Flask app reached a file in nine steps through nested accordions. This one takes three
taps and a link you can paste into a group chat.

Because the address occupies the root namespace, every other route is declared above `:dept` in
`app.routes.ts` — `/blog`, `/login`, `/account`, `/upload`, `/admin` and the rest. Adding a section
below that line makes it a department code instead of a page.

A subject's files are grouped the way the syllabus divides them: coursefiles first, then the units in
order, then Lab for a subject that has one, then anything left over.

## Running it

```bash
npm install
npm start          # http://localhost:4200
```

`npm start` proxies `/api` to `http://localhost:8080` (see `proxy.conf.json`), so run the
documan-java21 service alongside it. Point the proxy elsewhere to develop against a deployed API.

```bash
npm run build      # production bundle in dist/documan
npm test           # unit tests
```

## Structure

| File | Responsibility |
| --- | --- |
| `src/styles.css` | Design tokens, page furniture, shared type and form styles |
| `src/app/theme.ts` | The PrimeNG preset: every component's colour, radius and type |
| `src/app/api.ts` | API shapes, formatting, and grouping a subject's files by unit |
| `src/app/catalog.ts` | The address space: reference data, and slug ⇄ ID resolution |
| `src/app/accounts.ts` | Accounts, roles and who is signed in, read from `/user/me` |
| `src/app/community.ts` | Posts, comments, votes and favourites |
| `src/app/local.ts` | A signal that survives a reload, for interface state rather than data |
| `src/app/finder/` | Build an address, list the subjects at it |
| `src/app/subject/` | One subject's files, grouped by unit |
| `src/app/account/` | Log in, register, account, public profile |
| `src/app/blog/` | Feed, post and thread, editor, favourites |
| `src/app/console/` | Admin users, moderation queue, upload |
| `src/app/pages/` | Announcements, privacy and terms, 404 and 403 |

Three modules own the knowledge nothing else should have to hold:

- `catalog.ts` is the only place that knows addresses are backed by numeric IDs, that departments are
  stored as long names (`Mechanical Engineering` → `MECH`), or that the reference tables are three
  separate endpoints.
- `accounts.ts` is the only place that knows where identity comes from. Every screen asks
  `signedIn()`, `canPost()`, `canUpload()` or `isAdmin()` and never learns the source, which is what
  made the move to Clerk a change to one file: `auth.ts` wraps the headless SDK, `accounts.ts`
  derives the reader's row from `/user/me`, and no screen noticed.
- `community.ts` is the only place that knows how posts and comments are stored. Identity is never a
  parameter — it reads the author from the session, the way the real endpoints will read it from a
  token rather than from today's `?userId=` query parameter.

State is Angular signals and `httpResource`; components come from PrimeNG, driven entirely by the
preset in `theme.ts`. No state library and no CSS framework.

Roles run `regular` → `maintainer` → `moderator` → `admin`, ascending, so a gate asks "at least a
maintainer" rather than listing roles. Maintainers upload and file material; moderators look after
what people write. Uploading is therefore open to maintainers and everyone above them.

## Design

Direction is **cyanotype** — Prussian ink on blueprint paper, drawn from the engineering-drawing
world the subject matter lives in.

- **Ink** `#10243E`, **paper** `#EDF0F5`, **wash** `#DCE3ED`, **slate** `#5A6B84`, **signal** `#EDA200`
- **Rajdhani** for the address and subject codes, **IBM Plex Sans** for reading, **IBM Plex Mono**
  for data
- Amber is reserved for one job: marking the address. Nothing else uses it.
- One animation: the address snapping into place as you build it.

Responsive to 390px, keyboard focus is always visible, and `prefers-reduced-motion` is respected.

## Where the data comes from

Everything. The API serves the catalogue, search, the blog, accounts and roles,
and the client holds none of it — `accounts.ts` and `community.ts` read and write
through HTTP, and a reload gets whatever the server says.

This was not always true. An earlier revision of this README described accounts,
the blog and roles as a browser-held stand-in, with sign-in accepting any
password and upload refusing to pretend. That was accurate then and is not now.

Sign-in is Clerk. The client never sees a password: it hands credentials to
Clerk's headless SDK, gets a session token back, and attaches it to every API
call through `bearerInterceptor`. The publishable key that identifies the Clerk
instance is compiled into the bundle at build time, so **one image per Clerk
instance** — moving between a development and a production instance means
rebuilding, not reconfiguring.

The role checks in this application still shape the interface and protect
nothing, which is the normal division of labour rather than a gap: the guards in
`app.routes.ts` decide what to offer, and the API decides what to allow. Both
sides have to agree — `ROLE_RANK` here and `RoleName` there are the same ordering
written twice — because a control the interface offers and the service refuses is
worse than either alone.

### What the backend still owes the client

Four of the entries that used to sit here have been paid off, and one of them was
dangerously wrong to leave: it said `PUT /role/promote` "would let anyone make
themselves an admin". That endpoint is now administrators-only, identity comes
from a verified Clerk token rather than `?userId=`, posts and comments carry
their author, vote and favourite counts are denormalised and readable, and
`POST /file` exists. See the API's
[Security model](../documan-java21/README.md#security-model).

What is still outstanding is schema, not security:

- **A `type` or `unit` column on `file`.** Flask stored `"UNIT - 1"` … `"UNIT - 5"`
  and `"Lab"`; the JPA entity dropped it, so `groupFiles` in `api.ts` reads the
  unit out of the file name instead. That heuristic is why an oddly named file
  lands in "Other files" — the client is guessing at something the database used
  to know.
- **A `maintainer` role row.** `SQL/role.sql` now seeds all four, but a database
  seeded from an older copy of that script has only three, and the maintainer tier
  is unreachable until the row exists.

## Licence

MIT. See [LICENSE](LICENSE). Same licence as the API, so the two can be distributed together.
