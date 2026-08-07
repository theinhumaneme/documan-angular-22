# documan-angular-22

Angular 22 web client for [documan-java21](https://github.com/theinhumaneme/documan-java21), the
Documan REST API.

Documan is a digital library for engineering students: notes, coursefiles, lab manuals and question
banks, filed by department, year, semester and subject.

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
| `src/app/accounts.ts` | Accounts, roles and who is signed in — **the Entra seam** |
| `src/app/community.ts` | Posts, comments, votes and favourites |
| `src/app/local.ts` | A signal that survives a reload, for the stand-in only |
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
  `signedIn()`, `canPost()`, `canUpload()` or `isAdmin()` and never learns the source, so moving to
  Azure Entra is a change to this file: `signIn` becomes an MSAL redirect and `user` derives from the
  token's claims.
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

## What is real and what is a stand-in

The deployed API serves the catalogue only. These endpoints answer:

```
/department/all   /year/all   /semester/all   /subject/semester   /file/subject   /search/files
```

Everything else returns `404 {"detail":"No such endpoint"}` — including `/post`, `/comment`,
`/user`, `/role` and `POST /file`. The `documan-java21` submodule has controllers for most of them,
but that source is not what is deployed.

So the app is split in two:

| | Source |
| --- | --- |
| Library, search, subject files, unit grouping | The real API |
| Accounts, roles, blog, comments, votes, favourites | `accounts.ts` and `community.ts`, held in your browser |
| File upload | Neither — the form validates, then says nothing was sent |

Sign-in is deliberately a stand-in and the form says so above the password field. It accepts any
seeded username with any password, because checking a password would teach the habit of typing a real
one into a page that keeps it in plain text. Nothing in the browser is a security boundary: the role
checks shape the interface, they do not protect anything. Real enforcement belongs on the endpoints.

Upload is the one place that refuses to pretend. A mock upload would let a maintainer believe they
had shared material that nobody else can see, so the form does every check and then reports plainly
that the endpoint is not deployed.

### What the backend needs

- **An auth endpoint**, so identity stops being a `?userId=` query parameter that any caller can
  change. Until then `PUT /role/promote` would let anyone make themselves an admin.
- **Password hashing.** `UserService.createUser` stores `user.getPassword()` as given.
- **An author on posts and comments.** `Post.user` and `Comment.user` are `@JsonIgnore`.
- **Vote and favourite counts.** `upvotedBy`, `downvotedBy` and `favouritedUsers` are `@JsonIgnore`,
  so a vote can be cast but never read back — no count, and no way to know whether you already voted.
- **A `type` or `unit` column on `file`.** Flask stored `"UNIT - 1"` … `"UNIT - 5"` and `"Lab"`; the
  JPA entity dropped it, so `groupFiles` in `api.ts` reads the unit out of the file name instead.
  That heuristic is why an oddly named file lands in "Other files".
- **A `maintainer` role row.** `SQL/role.sql` seeds only regular, moderator and admin.
- **`POST /file`**, for uploads.

## Licence

GPL-3.0. See [LICENSE](LICENSE).
