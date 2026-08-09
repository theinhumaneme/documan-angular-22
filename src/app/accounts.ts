import { Injectable, computed, inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { HttpClient, httpResource } from '@angular/common/http';
import { Observable, filter, firstValueFrom } from 'rxjs';
import {
  API,
  Account,
  EMPTY_PAGE,
  MAX_PAGE_SIZE,
  Page,
  ROLE_RANK,
  RoleName,
  UserResponse,
  toAccount,
} from './api';
import { Auth } from './auth';
import { problemText } from './library/library-api';

/**
 * Accounts and who is signed in.
 *
 * Two jobs that belong together because they answer the same question from
 * different ends: the directory says which accounts exist and what each may
 * do, and the session says which of them is reading. Splitting them would mean
 * both halves knowing how a permission is stored.
 *
 * **The session half now comes from the server.** Clerk says whether someone is
 * signed in; `/user/me` says who they are here — their row, their role, and
 * what they may post. Both are needed and neither substitutes for the other: a
 * token proves the university knows you, not that this application does, and
 * the role that gates the interface is a column in Postgres rather than a claim.
 * Signing in is Clerk's, and `user` is the response to `/user/me`, which
 * provisions the row on its first call. Every screen still asks `signedIn()`,
 * `user()`, `canPost()` or `isAdmin()` and none of them learned anything.
 *
 * Identity only. Creating an account and editing your own name or email are
 * Clerk's job, so there are no screens for them and nothing here to write them
 * with. Starred files are the server's, read through `Community`, not held here.
 *
 * **The directory half comes from the server too.** `all` reads `/user/all`,
 * and `setRole`, `setPermissions` and `remove` write through the role,
 * permission and delete endpoints. Nothing is held in the browser any more: the
 * seeded list of six is gone, and with it the console that edited accounts the
 * server had never heard of.
 *
 * Reads are `httpResource`, writes are promises that re-read afterwards — the
 * same split `Community` uses, for the same reason. Nothing is optimistic,
 * because the server decides whether a promotion is allowed and a row edited
 * here before it agreed is a second opinion that can only drift.
 */

/** Granted by a moderator or admin, never by the holder. */
export type Permissions = Pick<Account, 'canPost' | 'canComment' | 'verified'>;

// There is no session key and no seeded directory any more. Which account is
// reading is Clerk's to remember, and which accounts exist is the server's.

@Injectable({ providedIn: 'root' })
export class Accounts {
  private readonly auth = inject(Auth);
  private readonly http = inject(HttpClient);

  /**
   * The directory, for the user-management console.
   *
   * Read only when a moderator is looking, because that is the only screen that
   * asks and the endpoint is not something an anonymous reader should pull.
   * One page of up to a hundred — the ceiling the rest of the app uses; paging
   * controls belong here the day a college outgrows it.
   */
  private readonly directory = httpResource<Page<UserResponse>>(
    () =>
      this.isModerator() ? { url: `${API}/user/all`, params: { size: MAX_PAGE_SIZE } } : undefined,
    { defaultValue: EMPTY_PAGE },
  );

  readonly all = computed(() => this.directory.value().content.map(toAccount));

  /**
   * The roles the server knows, by name. `setRole` needs the id behind a name,
   * and hardcoding it here is what made `maintainer` outrank `admin` on the
   * server — ids are seed order, not authority.
   */
  private readonly roleRows = httpResource<{ id: number; name: string }[]>(
    () => (this.isModerator() ? { url: `${API}/role/all` } : undefined),
    { defaultValue: [] },
  );

  /**
   * Who is reading, as the server knows them.
   *
   * Requested only once Clerk says someone is signed in, because the endpoint
   * is a 401 otherwise and asking anyway would put a failed request in the
   * console on every visit by a reader who never signs in — which is most of
   * them, since the library and the blog are open.
   *
   * The first call is also what creates the row: the server provisions from the
   * token's claims when it has never seen that person before.
   */
  private readonly me = httpResource<UserResponse>(() =>
    this.auth.signedIn() ? { url: `${API}/user/me` } : undefined,
  );

  /**
   * The signed-in account, or null. The single source of identity.
   *
   * Null while `/user/me` is still in flight, so a screen renders as it does for
   * a signed-out reader for the moment that takes rather than flickering through
   * a half-built one. `signedIn` is deliberately the same shape: it is false
   * until the server has answered, so no control is offered before the
   * permissions behind it are known.
   */
  readonly user = computed(() => {
    const response = this.me.value();
    return response === undefined ? null : toAccount(response);
  });

  readonly signedIn = computed(() => this.user() !== null);

  /**
   * Resolves once the identity question has an answer, rather than a default.
   *
   * Route guards need this. `signedIn()` is derived from `/user/me`, which is a
   * request — so for the first moment of any page load it is false because
   * nothing has come back yet, not because the reader is signed out. A guard
   * reading it synchronously on a direct navigation therefore threw signed-in
   * readers at the login page, and every guarded route was unreachable by URL,
   * bookmark or refresh. The header filled in a moment later, which made the
   * result look like a rendering glitch rather than the guard being wrong.
   *
   * Two ways to be settled: Clerk says nobody is signed in, so there is nothing
   * to ask; or the request has finished, whatever it returned.
   */
  async settled(): Promise<void> {
    if (!this.auth.signedIn()) return;
    if (this.answered()) return;
    await firstValueFrom(this.answered$.pipe(filter(Boolean)));
  }

  /**
   * Has `/user/me` produced an outcome — a body or an error?
   *
   * Deliberately not `!isLoading()`. A resource that has not started yet is also
   * not loading, so waiting on that flag can return the instant the guard asks,
   * before the request exists, and the guard is wrong again in a way that only
   * shows up under timing. A value or an error is unambiguous.
   */
  private readonly answered = computed(
    () => this.me.value() !== undefined || this.me.error() !== undefined,
  );

  /** Created here because `toObservable` needs an injection context. */
  private readonly answered$ = toObservable(this.answered);

  /**
   * Signed in with Clerk but not yet answered for by the server — the window in
   * which a token exists and the row behind it is still being fetched or made.
   * The header reads this so it can say something rather than appearing to have
   * signed the reader out.
   */
  readonly loading = computed(() => this.auth.signedIn() && this.me.isLoading());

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

  private atLeast(role: RoleName): boolean {
    const current = this.user();
    return current !== null && ROLE_RANK[current.role] >= ROLE_RANK[role];
  }

  /**
   * Look an account up by id.
   *
   * Only ever answers from the console's directory, which is loaded for a
   * moderator and empty for everyone else. A screen that needs an author's name
   * should read `authorUsername` off the post or comment, which the server sends
   * precisely so that naming an author does not require the directory.
   */
  byId(id: number): Account | undefined {
    return this.all().find((a) => a.id === id);
  }

  byUsername(username: string): Account | undefined {
    const wanted = username.toLowerCase();
    return this.all().find((a) => a.username.toLowerCase() === wanted);
  }

  /** Re-read the directory after a change. */
  reload(): void {
    this.directory.reload();
  }

  /**
   * Signing out is here because every screen already holds `Accounts`, and
   * because ending a session is a fact about identity rather than about
   * credentials. Signing *in* is not: the login and registration screens take
   * `Auth` directly, so that passwords and verification codes have exactly one
   * module they can be seen from.
   */
  signOut(): Promise<void> {
    return this.auth.signOut();
  }

  /* --- Writes -----------------------------------------------------------
   *
   * Each returns null on success or a message to show, the shape the console
   * already expected, so the screens did not have to learn that these now cross
   * the network. Each re-reads the directory rather than patching it in place:
   * the server owns these rows, and a list edited locally is a second opinion
   * about them that can only drift.
   */

  /**
   * File yourself against a department, year and semester, and accept the terms.
   *
   * Sent once registration has produced a session, because the server takes the
   * reader from the token rather than from the request. The row is created by
   * the same call — `/user/me/profile` provisions before it updates — so this
   * works as the very first thing a new account ever does.
   */
  async completeProfile(profile: {
    departmentId: number;
    yearId: number;
    semesterId: number;
    acceptedTermsOfService: boolean;
  }): Promise<string | null> {
    const failure = await this.write(
      this.http.put<UserResponse>(`${API}/user/me/profile`, profile),
      'Could not save your details.',
    );
    this.me.reload();
    return failure;
  }

  /** Grant or withdraw what an account may do. Moderators and admins only. */
  async setPermissions(id: number, grants: Partial<Permissions>): Promise<string | null> {
    return this.write(
      this.http.put<UserResponse>(`${API}/user/permissions`, grants, { params: { userId: id } }),
      'Could not change that permission.',
    );
  }

  /**
   * Change an account's role.
   *
   * An admin cannot demote themselves: the console is the only way back, and
   * a directory that can be left without an admin cannot be repaired from
   * inside the app.
   *
   * The server has two endpoints rather than one because it refuses a change
   * that does not move in the direction claimed — so which one to call is
   * decided here, from the ranks, and a request that would be a sideways move
   * is not sent at all.
   */
  async setRole(id: number, role: RoleName): Promise<string | null> {
    const target = this.all().find((a) => a.id === id);
    if (!target) return 'That account is no longer listed.';
    if (id === this.user()?.id && ROLE_RANK[role] < ROLE_RANK[this.user()!.role]) {
      return 'You cannot reduce your own role. Ask another admin.';
    }
    if (ROLE_RANK[role] === ROLE_RANK[target.role]) return null;

    const roleId = this.roleRows.value().find((r) => r.name.toLowerCase() === role)?.id;
    if (roleId === undefined) return `The server does not have a '${role}' role.`;

    const direction = ROLE_RANK[role] > ROLE_RANK[target.role] ? 'promote' : 'demote';
    return this.write(
      this.http.put<UserResponse>(
        `${API}/role/${direction}`,
        {},
        { params: { userId: id, roleId } },
      ),
      'Could not change that role.',
    );
  }

  /** Remove an account. */
  async remove(id: number): Promise<string | null> {
    if (id === this.user()?.id) return 'You cannot delete the account you are signed in as.';
    return this.write(
      this.http.delete<void>(`${API}/user`, { params: { userId: id } }),
      'Could not delete that account.',
    );
  }

  private async write(request: Observable<unknown>, fallback: string): Promise<string | null> {
    try {
      await firstValueFrom(request);
      this.directory.reload();
      return null;
    } catch (e) {
      return problemText(e, fallback);
    }
  }
}
