/**
 * The Documan REST API (documan-java21, release-preview: Java 25 / Spring
 * Boot 4.1).
 *
 * Two conventions matter to everything below. Identifiers are query
 * parameters, never path segments. And every collection endpoint returns a
 * `Page`, while the three reference lookups return plain arrays — so the
 * envelope is not something callers can assume either way.
 *
 * Errors are RFC 9457 problem documents. Nothing here parses them: the client
 * only ever needs to know that a request failed, and `httpResource.error()`
 * already says that.
 */

/** Dev requests go through the proxy in `proxy.conf.json` to avoid CORS. */
export const API = '/api/v1';

/** The largest page the API will serve. */
export const MAX_PAGE_SIZE = 100;

/** The envelope around every paginated collection. */
export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export const EMPTY_PAGE: Page<never> = {
  content: [],
  page: 0,
  size: 0,
  totalElements: 0,
  totalPages: 0,
  first: true,
  last: true,
};

export interface Department {
  id: number;
  name: string;
}

/** The year's Roman numeral lives in `value`, not `name` — column is `year`. */
export interface Year {
  id: number;
  value: string;
}

export interface Semester {
  id: number;
  name: string;
}

export interface Subject {
  id: number;
  name: string;
  code: string;
  lab: boolean;
  theory: boolean;
  department: Department;
  year: Year;
  semester: Semester;
}

export interface FileItem {
  id: number;
  name: string;
  objectName: string;
  /** Public R2 URL. Used directly as the download href. */
  objectURL: string;
  size: number;
  favouriteCount: number;
  subjectId: number;
  /** The folder it is filed under. Every file has one — there is no subject root. */
  folderId: number;
  dateCreated: string;
  dateModified: string;
}

/**
 * A folder inside one subject. Flat — there is no parent, so folders never nest
 * and never move; files move between them.
 *
 * `slug` is stable and unique within the subject, which is what a readable URL
 * uses. `name` is what a reader sees and can be changed, but only for a folder
 * the server did not create: `isDefault` marks the ones a subject was set up
 * with, and those are structural.
 */
export interface Folder {
  id: number;
  name: string;
  slug: string;
  isDefault: boolean;
  subjectId: number;
  fileCount: number;
  dateCreated: string;
  dateModified: string;
}

/** The order the default folders are read in. Anything absent is a custom folder. */
const FOLDER_ORDER = ['coursefiles', 'unit-1', 'unit-2', 'unit-3', 'unit-4', 'unit-5', 'lab'];

/**
 * Folders in reading order: coursefiles, then the units ascending, then lab,
 * then whatever a maintainer has added, alphabetically.
 *
 * Sorted here rather than by the server, which returns them by id and says so.
 * The order is a presentation rule — it is the order a student meets the course
 * in — and a stored `position` column would have to be maintained on every
 * insert to express something the slug already implies.
 *
 * `lab` is dropped for a subject that no longer has one. The folder and its
 * files still exist and the server still returns them, because switching
 * `is_lab` off is a metadata edit and must not destroy uploaded material; this
 * only stops offering it as somewhere to file new work.
 */
export function orderFolders(folders: Folder[], options: { hasLab: boolean }): Folder[] {
  const rank = (folder: Folder) => {
    const index = FOLDER_ORDER.indexOf(folder.slug);
    return index === -1 ? FOLDER_ORDER.length : index;
  };
  return folders
    .filter((folder) => options.hasLab || folder.slug !== 'lab')
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/**
 * A file as Meilisearch holds it: flattened, with the subject and address
 * denormalised onto the document so a hit can be rendered without a second
 * request.
 *
 * Note `objectUrl` — the search document spells it differently from
 * `FileItem.objectURL`. That is the API's inconsistency, not a typo here.
 */
export interface FileHit {
  id: number;
  name: string;
  extension: string;
  objectName: string;
  objectUrl: string;
  size: number;
  subjectId: number;
  subjectName: string;
  subjectCode: string;
  departmentId: number;
  departmentName: string;
  yearId: number;
  yearValue: string;
  semesterId: number;
  semesterName: string;
  /** Epoch seconds, so Meilisearch can sort and range over it numerically. */
  dateCreated: number;
}

/**
 * Meilisearch's own envelope.
 *
 * The count is exact. The query is issued in the engine's paged mode, which
 * counts the matches rather than estimating them, so `totalHits` and
 * `totalPages` can be paginated on. `estimatedTotalHits` predates that and now
 * carries the same number; it is kept only so nothing reading it breaks.
 */
export interface SearchResponse<T> {
  hits: T[];
  query: string;
  page: number;
  size: number;
  /** Deprecated. Now carries the same exact number as `totalHits`. */
  estimatedTotalHits: number;
  /** Exact: the query is issued in Meilisearch's paged mode, which counts. */
  totalHits: number;
  totalPages: number;
  processingTimeMs: number;
}

export const EMPTY_SEARCH: SearchResponse<never> = {
  hits: [],
  query: '',
  page: 0,
  size: 0,
  estimatedTotalHits: 0,
  totalHits: 0,
  totalPages: 0,
  processingTimeMs: 0,
};

/* --- What a reader has asked search for -------------------------------------
 *
 * All of it lives in the URL: the address is the path, everything below is a
 * query parameter. So a filter control navigates rather than setting local
 * state, the back button walks filters backwards, and a result set is a link
 * that can be pasted into a group chat.
 *
 * A default is never written to the URL and never sent to the server. "Sorted
 * by relevance, page one, any file type, either kind" is what absence already
 * means at both ends, and spelling it out would give the same results two
 * different addresses.
 */

/** The orders offered, mapped below onto the index's sortable attributes. */
export type SearchSort = 'relevance' | 'newest' | 'largest' | 'starred';

export const SEARCH_SORTS: { label: string; value: SearchSort }[] = [
  { label: 'Relevance', value: 'relevance' },
  { label: 'Newest', value: 'newest' },
  { label: 'Largest', value: 'largest' },
  { label: 'Most starred', value: 'starred' },
];

/**
 * Whether the file's subject is a lab or a theory subject.
 *
 * One control with three states rather than two checkboxes: a subject can be
 * both, so a pair of independent boxes would let a reader ask for "lab but not
 * theory", which the API has no way to express.
 */
export type FileKind = 'any' | 'lab' | 'theory';

export const FILE_KINDS: { label: string; value: FileKind }[] = [
  { label: 'Any', value: 'any' },
  { label: 'Lab', value: 'lab' },
  { label: 'Theory', value: 'theory' },
];

/**
 * The file types offered.
 *
 * A fixed list rather than the types actually present, because the counts that
 * would make a live list worth having — "pdf 24, docx 3" — are a facet
 * distribution the API does not return yet. Deriving the list from the hits on
 * screen was the other option and is worse: the choices would change as you
 * paged.
 */
export const FILE_TYPES = ['pdf', 'docx', 'pptx', 'xlsx', 'jpg', 'png', 'txt'];

export interface SearchCriteria {
  q: string;
  /** A file extension, lower case, or null for any. */
  type: string | null;
  kind: FileKind;
  sort: SearchSort;
  /** 1-based, the way a reader counts pages. */
  page: number;
  departmentId?: number;
  yearId?: number;
  semesterId?: number;
}

/** Which sortable attribute each order asks for. Relevance asks for none. */
const SORT_ATTRIBUTE: Record<Exclude<SearchSort, 'relevance'>, string> = {
  newest: 'dateCreated:desc',
  largest: 'size:desc',
  starred: 'favouriteCount:desc',
};

export function parseSort(raw: string | null | undefined): SearchSort {
  return SEARCH_SORTS.some((s) => s.value === raw) ? (raw as SearchSort) : 'relevance';
}

export function parseKind(raw: string | null | undefined): FileKind {
  return raw === 'lab' || raw === 'theory' ? raw : 'any';
}

/**
 * The page a reader is on, counting from one.
 *
 * Anything that is not a whole number above zero is the first page. A hand-
 * edited `?page=0` or `?page=-2` would otherwise page backwards off the front
 * of the results.
 */
export function parsePage(raw: string | null | undefined): number {
  const page = Number(raw);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

/**
 * The criteria as query parameters for `GET /search/files`.
 *
 * Pages count from one here and from zero on the wire, following Spring. That
 * conversion happens on this line and nowhere else.
 */
export function searchRequestParams(
  criteria: SearchCriteria,
  size: number,
): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = { size };
  const q = criteria.q.trim();
  if (q) params['q'] = q;
  if (criteria.departmentId !== undefined) params['departmentId'] = criteria.departmentId;
  if (criteria.yearId !== undefined) params['yearId'] = criteria.yearId;
  if (criteria.semesterId !== undefined) params['semesterId'] = criteria.semesterId;
  if (criteria.type) params['extension'] = criteria.type;
  if (criteria.kind !== 'any') params[criteria.kind] = true;
  if (criteria.sort !== 'relevance') params['sort'] = SORT_ATTRIBUTE[criteria.sort];
  if (criteria.page > 1) params['page'] = criteria.page - 1;
  return params;
}

/** How many of the filters a reader has set, not counting the address. */
export function activeFilterCount(criteria: SearchCriteria): number {
  return (
    (criteria.type ? 1 : 0) +
    (criteria.kind !== 'any' ? 1 : 0) +
    (criteria.sort !== 'relevance' ? 1 : 0)
  );
}

/** "1264 → 1.2 KB". Bytes are what the API gives us; nobody reads bytes. */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let size = bytes / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit++;
  }
  return `${size.toFixed(size < 10 ? 1 : 0)} ${units[unit]}`;
}

/**
 * Where a file is saved from, as opposed to read at.
 *
 * Viewing is just `FileItem.objectURL` — the public R2 URL, which the browser
 * renders inline and which costs nothing because it goes straight to
 * Cloudflare's edge. Saving cannot be done from the object URL: a link's
 * `download` attribute is ignored cross-origin, and the bucket is a different
 * origin, so an anchor pointed at the object opens the file instead of keeping
 * it. Fetching the bytes to save a blob is blocked too — the bucket sends no
 * CORS header.
 *
 * So a download goes through the API, which redirects to a signed URL carrying
 * `Content-Disposition: attachment`. The redirect also restores the name the
 * reader knows the file by: the object key is a random prefix plus a
 * lower-cased, sanitised form of it, so a download that did work from the
 * bucket would save `bb99c22a..._coalp-assignment-4.pdf`.
 */
export function downloadUrl(fileId: number): string {
  return `${API}/file/download?fileId=${fileId}`;
}

/** The extension a student would recognise, for the file-type chip. */
export function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot > 0 ? filename.slice(dot + 1).toLowerCase() : 'file';
}

/** A subject's files under one heading — "Unit 3", "Lab", "Coursefiles". */
export interface FileGroup {
  label: string;
  files: FileItem[];
}

/**
 * Split a subject's files the way the syllabus divides it.
 *
 * The Flask app stored this. `File.type` held one of `"UNIT - 1"` … `"UNIT - 5"`
 * or `"Lab"`, and the course page rendered an accordion per value. The column
 * did not survive the rewrite — the JPA `File` entity has a name, a size, two
 * dates and a subject, and nothing that says which part of the course a file
 * belongs to — so the only place that survives is inside the name, and that is
 * what this reads.
 *
 * Four kinds of group, in the order a student meets them:
 *
 *   Coursefiles first. The syllabus and the regulations frame everything else,
 *   so they are read before unit 1, not after unit 5.
 *
 *   Then the units, ascending.
 *
 *   Then Lab, and only for a subject that has one — `hasLab` comes from
 *   `Subject.lab`. A theory-only subject has no lab, so a file whose name
 *   happens to say "manual" belongs to its unit rather than to a section that
 *   should not exist. Lab wins over a unit number when the subject does have a
 *   lab, matching Flask, where a file was a lab file *or* a unit file and never
 *   both.
 *
 *   Then anything left, under "Other files".
 *
 * ponytail: a heuristic over the file name. It reads "Unit 3 — Deadlocks.pdf"
 * and "OS Lab Manual R20.docx" correctly, and puts a badly named file in "Other
 * files" rather than guessing. That bucket is the visible cost, and it beats the
 * flat list it replaces. The fix is a `type` column on `file` exposed on the
 * response; when that lands, group on the field and delete the regexes.
 *
 * Empty groups are dropped: a subject with nothing in unit 4 should not show an
 * empty unit 4, which reads as missing material rather than as a heading that
 * does not apply.
 */
export function groupFiles(files: FileItem[], options: { hasLab: boolean }): FileGroup[] {
  const units = new Map<number, FileItem[]>();
  const coursefiles: FileItem[] = [];
  const lab: FileItem[] = [];
  const other: FileItem[] = [];

  for (const file of files) {
    if (/\bcourse\s*-?\s*files?\b/i.test(file.name)) {
      coursefiles.push(file);
      continue;
    }
    if (options.hasLab && LAB.test(file.name)) {
      lab.push(file);
      continue;
    }
    const unit = unitOf(file.name);
    if (unit === null) {
      other.push(file);
      continue;
    }
    const bucket = units.get(unit) ?? [];
    bucket.push(file);
    units.set(unit, bucket);
  }

  const groups: FileGroup[] = [];
  if (coursefiles.length) groups.push({ label: 'Coursefiles', files: coursefiles });
  for (const [unit, items] of [...units.entries()].sort(([a], [b]) => a - b)) {
    groups.push({ label: `Unit ${unit}`, files: items });
  }
  if (lab.length) groups.push({ label: 'Lab', files: lab });
  if (other.length) groups.push({ label: 'Other files', files: other });
  return groups;
}

/** Words that mark lab material, checked only when the subject has a lab. */
const LAB = /\blabs?\b|\bmanual\b|\bexperiments?\b|\brecord\b|\bpractical\b/i;

/**
 * The unit a file name claims, or null.
 *
 * Matches "Unit 3", "UNIT-3", "unit — 3" and "Unit3". Bounded to a single digit
 * because a longer run is almost always a year or a page number that happens to
 * follow the word, and a wrong unit is worse than "Other files".
 */
function unitOf(name: string): number | null {
  const match = /\bunit\s*[-–—:.]?\s*([1-9])(?![0-9])/i.exec(name);
  return match ? Number(match[1]) : null;
}

/** "12 January 2026". Posts and comments are dated, not timestamped. */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/* --- The community shapes ---------------------------------------------
 *
 * Accounts, posts and comments. These mirror the JPA entities in
 * documan-java21 (`User`, `Post`, `Comment`, `Role`) so that the day the
 * endpoints ship, the types above the wire do not have to change.
 *
 * Posts and comments are served: `community.ts` reads and writes them over
 * `/post` and `/comment`. The signed-in account is too — `accounts.ts` reads it
 * from `/user/me` with the Clerk token attached. What is still held in the
 * browser is the *directory*: the seeded list the admin console lists and edits,
 * which `/user/all` and the role endpoints replace.
 */

export type RoleName = 'regular' | 'maintainer' | 'moderator' | 'admin';

/**
 * Ascending authority, so a check can ask "at least a maintainer" rather than
 * listing every role that qualifies.
 *
 * A maintainer looks after the library — they upload and file material. A
 * moderator looks after what people write. Maintaining is the narrower job, so
 * it sits lower, and everyone above a maintainer can upload as well; the
 * alternative, two unranked side-by-side roles, would mean every gate naming
 * both and a moderator being unable to file a syllabus.
 *
 * These four and their order have to match `RoleName` in documan-java21, which
 * is what the server ranks a promotion against. Rank is not the role's id in
 * either place: `maintainer` was seeded last, so by id it would outrank admin.
 */
export const ROLE_RANK: Record<RoleName, number> = {
  regular: 0,
  maintainer: 1,
  moderator: 2,
  admin: 3,
};

export interface Account {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  role: RoleName;
  /** Null while the account has not been filed against an address yet. */
  department: Department | null;
  year: Year | null;
  semester: Semester | null;
  /** Granted by a moderator. Reading never needs either. */
  canPost: boolean;
  canComment: boolean;
  verified: boolean;
  acceptedTerms: boolean;
  dateCreated: string;
}

/**
 * An account exactly as `UserResponse` sends it, which is not the shape the
 * screens want.
 *
 * Two differences, both the server being right and the client being convenient.
 * The role arrives as the row — `{ id, name }` — because that is what it is on
 * the server, while every gate in this app compares role *names*; and the terms
 * flag is spelled out in full. Rather than teach both spellings to every screen,
 * `toAccount` below is the one place the wire shape is read.
 */
export interface UserResponse {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  role: { id: number; name: string };
  department: Department | null;
  year: Year | null;
  semester: Semester | null;
  canPost: boolean;
  canComment: boolean;
  verified: boolean;
  acceptedTermsOfService: boolean;
  dateCreated: string;
}

/**
 * The wire shape to the one the screens read.
 *
 * An unrecognised role name falls back to `regular` rather than throwing. The
 * names are seeded by documan-java21's `SQL/role.sql` and mirrored by
 * `ROLE_RANK` above, so a mismatch means the two have drifted — and the safe
 * reading of a role this client does not understand is the one that grants
 * nothing, not a blank screen.
 */
export function toAccount(response: UserResponse): Account {
  const role = response.role.name.toLowerCase();
  return {
    id: response.id,
    username: response.username,
    firstName: response.firstName,
    lastName: response.lastName,
    email: response.email,
    role: role in ROLE_RANK ? (role as RoleName) : 'regular',
    department: response.department,
    year: response.year,
    semester: response.semester,
    canPost: response.canPost,
    canComment: response.canComment,
    verified: response.verified,
    acceptedTerms: response.acceptedTermsOfService,
    dateCreated: response.dateCreated,
  };
}

/**
 * A post, exactly as `PostResponse` sends it.
 *
 * Votes and favourites arrive as tallies, not as the membership arrays the
 * browser stand-in used to hold. The server keeps denormalised counters and has
 * no reason to ship every voter's id to every reader; whether *you* voted comes
 * from your own lists instead — see `Community.myVote`.
 */
export interface Post {
  id: number;
  title: string;
  /** The standfirst shown in the feed. Flask called this brief_description. */
  description: string;
  content: string;
  upvoteCount: number;
  downvoteCount: number;
  favouriteCount: number;
  /** An author or moderator can close a thread without deleting it. */
  commentsClosed: boolean;
  /**
   * Raised onto the Announcements page as well as the feed. An admin's call —
   * a notice about the library itself, not course material.
   */
  announcement: boolean;
  authorId: number;
  /** Denormalised by the server, so a feed row needs no second request. */
  authorUsername: string;
  dateCreated: string;
  dateModified: string;
}

export interface Comment {
  id: number;
  content: string;
  upvoteCount: number;
  downvoteCount: number;
  postId: number;
  authorId: number;
  authorUsername: string;
  dateCreated: string;
  dateModified: string;
}

/** Which way an account has voted on something, if at all. */
export type Vote = 'up' | 'down' | null;

/** Net score. What the reader is actually shown next to the arrows. */
export function scoreOf(item: { upvoteCount: number; downvoteCount: number }): number {
  return item.upvoteCount - item.downvoteCount;
}

/** How a reader has asked for a list of posts or comments to be ordered. */
export type SortOrder = 'recent' | 'top';

/** The choice as the screens offer it. One list, so the words never diverge. */
export const SORT_OPTIONS: { label: string; value: SortOrder }[] = [
  { label: 'Recent', value: 'recent' },
  { label: 'Most upvoted', value: 'top' },
];

/**
 * Order posts or comments. One function for both: they are voted on and dated
 * identically, and a second copy would be the place the two orders drift apart.
 *
 * `top` ranks by net score rather than by raw upvotes, because the score is the
 * number printed beside the arrows — ordering by a figure the reader cannot see
 * would put a contested +1 above a quiet +3 with nothing on screen to explain
 * it. That is also why this is done here rather than with `sort=upvoteCount` on
 * the request: the server has columns for the two tallies but none for their
 * difference, and the page is already in memory.
 *
 * Ties on score fall back to the newer item, so the order is total and a list
 * does not reshuffle between renders.
 *
 * Returns a new array; the caller's list is left alone, which matters because
 * every caller is sorting a signal's value.
 */
export function sortItems<
  T extends { dateCreated: string; upvoteCount: number; downvoteCount: number },
>(items: readonly T[], order: SortOrder): T[] {
  const newestFirst = (a: T, b: T) => b.dateCreated.localeCompare(a.dateCreated);
  return [...items].sort(
    order === 'recent' ? newestFirst : (a, b) => scoreOf(b) - scoreOf(a) || newestFirst(a, b),
  );
}
