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
 * Meilisearch's own envelope. `estimatedTotalHits` is estimated on purpose —
 * the engine trades an exact count for speed — so it is shown as an
 * approximation and never used to drive pagination.
 */
export interface SearchResponse<T> {
  hits: T[];
  query: string;
  page: number;
  size: number;
  estimatedTotalHits: number;
  processingTimeMs: number;
}

export const EMPTY_SEARCH: SearchResponse<never> = {
  hits: [],
  query: '',
  page: 0,
  size: 0,
  estimatedTotalHits: 0,
  processingTimeMs: 0,
};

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
 * They are not served today. The deployed API answers only the catalogue —
 * department, year, semester, subject, file and search — and returns
 * `404 "No such endpoint"` for `/post`, `/comment`, `/user` and `/role`. Until
 * that changes, `community.ts` is what stands behind these types.
 *
 * Two deliberate departures from the entities, both to make state readable:
 *
 *   Votes and favourites are held as arrays of account ids — `upvotedBy`
 *   rather than a bare count. The entity models them the same way
 *   (`upvotedUsers`), but marks them `@JsonIgnore`, so the wire form gives a
 *   caller no way to render a count or to know whether the reader has already
 *   voted. Both are needed to draw the control, so both are kept.
 *
 *   `authorId` is a plain id, not a nested user. The entity's `user` is
 *   `@JsonIgnore` too; naming the author by id lets one account lookup serve a
 *   whole page of posts.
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
 * documan-java21's SQL/role.sql seeds only regular, moderator and admin, so a
 * `maintainer` row has to be inserted there before this role can come from the
 * server rather than from the stand-in directory.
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
  /**
   * Files this account has starred, newest first.
   *
   * The whole file, not its id. The catalogue can only be asked for files by
   * subject — there is no `GET /file?fileId=` — so an id could not be turned
   * back into a name and a size to draw a row with. Keeping the record that was
   * starred also matches `User.favouriteFiles` on the server, which is a list
   * of File entities rather than a list of keys.
   */
  favouriteFiles: FileItem[];
}

export interface Post {
  id: number;
  title: string;
  /** The standfirst shown in the feed. Flask called this brief_description. */
  description: string;
  content: string;
  authorId: number;
  dateCreated: string;
  dateModified: string;
  /** An author or moderator can close a thread without deleting it. */
  commentsClosed: boolean;
  /**
   * Raised onto the Announcements page as well as the feed. An admin's call —
   * a notice about the library itself, not course material.
   *
   * Posts written before this field existed are held in the browser without it,
   * so read it as `announcement === true` rather than trusting it to be set.
   */
  announcement: boolean;
  upvotedBy: number[];
  downvotedBy: number[];
  favouritedBy: number[];
}

export interface Comment {
  id: number;
  postId: number;
  authorId: number;
  content: string;
  dateCreated: string;
  dateModified: string;
  upvotedBy: number[];
  downvotedBy: number[];
}

/** Which way an account has voted on something, if at all. */
export type Vote = 'up' | 'down' | null;

export function voteOf(item: { upvotedBy: number[]; downvotedBy: number[] }, userId: number): Vote {
  return item.upvotedBy.includes(userId) ? 'up' : item.downvotedBy.includes(userId) ? 'down' : null;
}

/** Net score. What the reader is actually shown next to the arrows. */
export function scoreOf(item: { upvotedBy: number[]; downvotedBy: number[] }): number {
  return item.upvotedBy.length - item.downvotedBy.length;
}
