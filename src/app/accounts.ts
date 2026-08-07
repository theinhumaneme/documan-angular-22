import { Injectable, computed, inject } from '@angular/core';
import { Account, FileItem, ROLE_RANK, RoleName } from './api';
import { Catalog } from './catalog';
import { persisted } from './local';

/**
 * Accounts and who is signed in.
 *
 * Two jobs that belong together because they answer the same question from
 * different ends: the directory says which accounts exist and what each may
 * do, and the session says which of them is reading. Splitting them would mean
 * both halves knowing how a permission is stored.
 *
 * This is the one module Azure Entra replaces. Everything else in the app asks
 * `signedIn()`, `user()`, `canPost()` or `isAdmin()` and never learns where the
 * answer came from — so the switch is: `signIn` becomes an MSAL redirect,
 * `user` derives from the token's claims, and the directory below becomes
 * `GET /user`. No screen changes.
 *
 * Until then sign-in is deliberately a stand-in and says so on the form. Any
 * seeded username with any non-empty password is accepted, because the
 * alternative — checking a password against a stored one — would teach the
 * habit of typing a real password into a page that keeps it in plain text in
 * the browser. Nothing here is a security boundary; the role checks shape the
 * interface, they do not protect anything.
 */

/** What registration collects. The rest of an account is derived or granted. */
export interface Registration {
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  departmentId: number | null;
  yearId: number | null;
  semesterId: number | null;
  acceptedTerms: boolean;
}

/** What an account holder may change about themselves. */
export type AccountEdit = Pick<Account, 'firstName' | 'lastName' | 'email'> & {
  departmentId: number | null;
  yearId: number | null;
  semesterId: number | null;
};

/** Granted by a moderator or admin, never by the holder. */
export type Permissions = Pick<Account, 'canPost' | 'canComment' | 'verified'>;

const DIRECTORY_KEY = 'documan.accounts';
const SESSION_KEY = 'documan.session';

/**
 * The seeded directory. One account per role and per permission state, so that
 * every gate in the app can be seen from both sides without editing code: an
 * admin, a moderator, a maintainer, a regular who may write, and a regular who
 * may neither write nor comment.
 *
 * `theinhumaneme` matches the seed row in documan-java21's SQL/user.sql.
 */
const SEED: Account[] = [
  account(1, 'theinhumaneme', 'Kalyan', 'Mudumby', 'admin', { canPost: true, canComment: true }),
  account(2, 'meera.nair', 'Meera', 'Nair', 'moderator', { canPost: true, canComment: true }),
  account(3, 'arjun.rao', 'Arjun', 'Rao', 'regular', { canPost: true, canComment: true }),
  account(4, 'sana.qureshi', 'Sana', 'Qureshi', 'regular', { canPost: false, canComment: true }),
  account(5, 'dev.patel', 'Dev', 'Patel', 'regular', { canPost: false, canComment: false }),
  account(6, 'priya.iyer', 'Priya', 'Iyer', 'maintainer', { canPost: true, canComment: true }),
];

function account(
  id: number,
  username: string,
  firstName: string,
  lastName: string,
  role: RoleName,
  grants: { canPost: boolean; canComment: boolean },
): Account {
  return {
    id,
    username,
    firstName,
    lastName,
    email: `${username}@documan.dev`,
    role,
    department: null,
    year: null,
    semester: null,
    canPost: grants.canPost,
    canComment: grants.canComment,
    verified: true,
    acceptedTerms: true,
    dateCreated: '2026-01-04T09:00:00Z',
    favouriteFiles: [],
  };
}

@Injectable({ providedIn: 'root' })
export class Accounts {
  private readonly catalog = inject(Catalog);

  private readonly directory = persisted<Account[]>(DIRECTORY_KEY, SEED);
  private readonly currentId = persisted<number | null>(SESSION_KEY, null);

  /** Every account, for the user-management console. */
  readonly all = this.directory.asReadonly();

  /** The signed-in account, or null. The single source of identity. */
  readonly user = computed(() => this.directory().find((a) => a.id === this.currentId()) ?? null);

  readonly signedIn = computed(() => this.user() !== null);

  /**
   * Permissions, as the interface asks them. Each is false when nobody is
   * signed in, so a template can gate on the permission alone without also
   * testing `signedIn()` — and an unauthenticated reader is never offered a
   * control that would fail.
   */
  readonly canPost = computed(() => this.user()?.canPost === true);
  readonly canComment = computed(() => this.user()?.canComment === true);
  /** Uploading and filing material. Maintainers and everyone above them. */
  readonly canUpload = computed(() => this.atLeast('maintainer'));
  readonly isModerator = computed(() => this.atLeast('moderator'));
  readonly isAdmin = computed(() => this.atLeast('admin'));

  /** Usernames offered on the sign-in form while login is a stand-in. */
  readonly examples = computed(() =>
    this.directory().map((a) => ({ username: a.username, role: a.role })),
  );

  private atLeast(role: RoleName): boolean {
    const current = this.user();
    return current !== null && ROLE_RANK[current.role] >= ROLE_RANK[role];
  }

  /** Look an account up by id — how a post or comment names its author. */
  byId(id: number): Account | undefined {
    return this.directory().find((a) => a.id === id);
  }

  byUsername(username: string): Account | undefined {
    const wanted = username.toLowerCase();
    return this.directory().find((a) => a.username.toLowerCase() === wanted);
  }

  /**
   * Sign in. Returns null on success, or a message to show on the form.
   *
   * Callers get a message rather than an exception because every failure here
   * is something the reader can act on, and belongs next to the field.
   */
  signIn(username: string, password: string): string | null {
    if (!username.trim()) return 'Enter your username.';
    if (!password) return 'Enter your password.';
    const found = this.byUsername(username.trim());
    if (!found) return `No account called ${username.trim()}.`;
    this.currentId.set(found.id);
    return null;
  }

  signOut(): void {
    this.currentId.set(null);
  }

  /** Register and sign in. Returns null on success, or a message. */
  register(draft: Registration): string | null {
    const username = draft.username.trim();
    if (!username) return 'Choose a username.';
    if (!/^[a-z0-9._-]{3,}$/i.test(username)) {
      return 'Usernames are at least three characters, letters, numbers, dots, dashes or underscores.';
    }
    if (this.byUsername(username)) return `${username} is taken.`;
    if (!draft.email.trim()) return 'Enter your email address.';
    if (this.directory().some((a) => a.email.toLowerCase() === draft.email.trim().toLowerCase())) {
      return 'That email address already has an account.';
    }
    if (!draft.acceptedTerms) return 'Accept the terms to create an account.';

    const created: Account = {
      id: Math.max(0, ...this.directory().map((a) => a.id)) + 1,
      username,
      firstName: draft.firstName.trim(),
      lastName: draft.lastName.trim(),
      email: draft.email.trim(),
      role: 'regular',
      ...this.address(draft),
      // A new account reads and comments; writing posts is granted by a
      // moderator, which is how the Flask app worked.
      canPost: false,
      canComment: true,
      verified: false,
      acceptedTerms: true,
      dateCreated: new Date().toISOString(),
      favouriteFiles: [],
    };
    this.directory.update((list) => [...list, created]);
    this.currentId.set(created.id);
    return null;
  }

  /** Edit the signed-in account. Returns null on success, or a message. */
  updateSelf(edit: AccountEdit): string | null {
    const current = this.user();
    if (!current) return 'Sign in to change your account.';
    if (!edit.email.trim()) return 'Enter your email address.';
    if (
      this.directory().some(
        (a) => a.id !== current.id && a.email.toLowerCase() === edit.email.trim().toLowerCase(),
      )
    ) {
      return 'Another account already uses that email address.';
    }
    this.patch(current.id, {
      firstName: edit.firstName.trim(),
      lastName: edit.lastName.trim(),
      email: edit.email.trim(),
      ...this.address(edit),
    });
    return null;
  }

  /** Grant or withdraw what an account may do. Moderators and admins only. */
  setPermissions(id: number, grants: Partial<Permissions>): void {
    this.patch(id, grants);
  }

  /**
   * Change an account's role.
   *
   * An admin cannot demote themselves: the console is the only way back, and
   * a directory that can be left without an admin cannot be repaired from
   * inside the app.
   */
  setRole(id: number, role: RoleName): string | null {
    if (id === this.user()?.id && ROLE_RANK[role] < ROLE_RANK[this.user()!.role]) {
      return 'You cannot reduce your own role. Ask another admin.';
    }
    this.patch(id, { role });
    return null;
  }

  /** Remove an account. Signs it out first if it is the one reading. */
  remove(id: number): string | null {
    if (id === this.user()?.id) return 'You cannot delete the account you are signed in as.';
    this.directory.update((list) => list.filter((a) => a.id !== id));
    return null;
  }

  /**
   * Star or unstar a file. Favourites belong to the reader, so the account is
   * not a parameter — the same rule the rest of the app follows.
   *
   * The whole file is kept rather than its id, because nothing can turn an id
   * back into a name and a size: see `Account.favouriteFiles`.
   */
  toggleFavouriteFile(file: FileItem): void {
    const current = this.user();
    if (!current) return;
    const starred = current.favouriteFiles.some((f) => f.id === file.id);
    this.patch(current.id, {
      favouriteFiles: starred
        ? current.favouriteFiles.filter((f) => f.id !== file.id)
        : [file, ...current.favouriteFiles],
    });
  }

  hasFavouritedFile(fileId: number): boolean {
    return this.user()?.favouriteFiles.some((f) => f.id === fileId) === true;
  }

  private patch(id: number, changes: Partial<Account>): void {
    this.directory.update((list) => list.map((a) => (a.id === id ? { ...a, ...changes } : a)));
  }

  /**
   * Resolve the three catalogue ids an account is filed under. Stored as the
   * full objects rather than ids so a profile can name a department without
   * waiting on the catalogue to load.
   */
  private address(draft: {
    departmentId: number | null;
    yearId: number | null;
    semesterId: number | null;
  }): Pick<Account, 'department' | 'year' | 'semester'> {
    const department = this.catalog.departments().find((d) => d.id === draft.departmentId);
    const year = this.catalog.years().find((y) => y.id === draft.yearId);
    const semester = this.catalog.semesters().find((s) => s.id === draft.semesterId);
    return {
      department: department ? { id: department.id, name: department.name } : null,
      year: year ? { id: year.id, value: year.code } : null,
      semester: semester ? { id: semester.id, name: semester.code } : null,
    };
  }
}
