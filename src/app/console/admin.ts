import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Account, ROLE_RANK, RoleName, formatDate } from '../api';
import { Accounts } from '../accounts';
import { problemText } from '../library/library-api';
import { Community } from '../community';
import { Catalog } from '../catalog';
import { MaintainerScope, Scopes } from '../library/scopes';

/**
 * The admin console: who exists and what each of them may do.
 *
 * Every control writes immediately. There is no Save, because a console with
 * one save button for twenty rows makes it impossible to tell which changes
 * are pending — and because each grant is a single fact, not part of a form.
 *
 * Deleting confirms in the row it will act on, for the same reason the blog
 * does: the row stays visible while the decision is made.
 *
 * Rows are a ledger rather than a table. Six columns of controls cannot be made
 * to work on a phone without rebuilding the table as cards at a breakpoint, and
 * a stack that simply reflows does the same job with none of that.
 */
@Component({
  selector: 'app-admin',
  imports: [RouterLink, ButtonDirective, Message],
  templateUrl: './admin.html',
  styleUrl: './console.css',
})
export class Admin {
  private readonly accounts = inject(Accounts);
  private readonly community = inject(Community);
  private readonly catalog = inject(Catalog);
  private readonly scopes = inject(Scopes);

  /* --- Granting part of the library ------------------------------------
   *
   * A grant narrows from left to right: a department, optionally a year in it,
   * optionally a semester in that year. Leaving the later ones unset is what
   * grants all of them, so the three levels the college delegates at are three
   * states of one form rather than three forms.
   *
   * Only one account's grants are open at a time. Twenty accounts each showing
   * a grant list and a form would bury the roles and permissions this console
   * exists for. */
  protected readonly departments = this.catalog.departments;
  protected readonly years = this.catalog.years;
  protected readonly semesters = this.catalog.semesters;

  protected readonly openScopes = signal<number | null>(null);
  protected readonly grants = signal<MaintainerScope[]>([]);
  protected readonly grantDepartment = signal<number | null>(null);
  protected readonly grantYear = signal<number | null>(null);
  protected readonly grantSemester = signal<number | null>(null);

  /** A semester cannot be granted without its year, so the picker is closed until there is one. */
  protected readonly semesterAvailable = computed(() => this.grantYear() !== null);

  protected async toggleScopes(user: Account): Promise<void> {
    if (this.openScopes() === user.id) {
      this.openScopes.set(null);
      return;
    }
    this.openScopes.set(user.id);
    this.grantDepartment.set(null);
    this.grantYear.set(null);
    this.grantSemester.set(null);
    await this.loadGrants(user.id);
  }

  private async loadGrants(userId: number): Promise<void> {
    this.error.set(null);
    try {
      this.grants.set(await this.scopes.forUser(userId));
    } catch {
      // The account directory is a browser stand-in, so an id here need not
      // exist on the server. Say so rather than showing an empty list, which
      // would read as "no grants".
      this.grants.set([]);
      this.error.set('Could not read grants for that account. It may not exist on the server yet.');
    }
  }

  protected async addGrant(user: Account): Promise<void> {
    const departmentId = this.grantDepartment();
    if (departmentId === null) {
      this.error.set('Choose at least a department to grant.');
      return;
    }
    this.error.set(null);
    try {
      await this.scopes.grant({
        userId: user.id,
        departmentId,
        yearId: this.grantYear() ?? undefined,
        semesterId: this.grantSemester() ?? undefined,
      });
      this.grantYear.set(null);
      this.grantSemester.set(null);
      await this.loadGrants(user.id);
      this.scopes.reload();
    } catch (e) {
      this.error.set(problemText(e, 'Could not grant that.'));
    }
  }

  protected async revokeGrant(user: Account, scope: MaintainerScope): Promise<void> {
    this.error.set(null);
    try {
      await this.scopes.revoke(scope.id);
      await this.loadGrants(user.id);
      this.scopes.reload();
    } catch (e) {
      this.error.set(problemText(e, 'Could not revoke that.'));
    }
  }

  /** Grants are only meaningful for someone who may upload. */
  protected canMaintain(user: Account): boolean {
    return ROLE_RANK[user.role] >= ROLE_RANK['maintainer'];
  }

  /** A native select hands back an event; the empty option means "all of them". */
  protected asId(event: Event): number | null {
    const value = (event.target as HTMLSelectElement).value;
    return value === '' ? null : Number(value);
  }

  /** "CSE · III · I", or "CSE · all years" — what the grant actually covers. */
  protected describe(scope: MaintainerScope): string {
    if (scope.year === null) return `${scope.department.name} — every year`;
    if (scope.semester === null) return `${scope.department.name} — year ${scope.year.value}`;
    return `${scope.department.name} — year ${scope.year.value}, semester ${scope.semester.name}`;
  }

  protected readonly formatDate = formatDate;
  protected readonly me = this.accounts.user;

  /** Admins first, then moderators, then everyone by username. */
  protected readonly users = computed(() =>
    [...this.accounts.all()].sort(
      (a, b) => rank(b) - rank(a) || a.username.localeCompare(b.username),
    ),
  );

  /** Listed in ascending authority, matching ROLE_RANK. */
  protected readonly roles: { label: string; value: RoleName }[] = [
    { label: 'Regular', value: 'regular' },
    { label: 'Maintainer', value: 'maintainer' },
    { label: 'Moderator', value: 'moderator' },
    { label: 'Admin', value: 'admin' },
  ];

  protected readonly error = signal<string | null>(null);
  protected readonly confirming = signal<number | null>(null);

  /* Native controls hand back a DOM event; these two read it so the template
   * does not have to cast, and so the cast lives in one place. */
  protected asRole(event: Event): RoleName {
    return (event.target as HTMLSelectElement).value as RoleName;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected postCount(user: Account): number {
    return this.community.postsBy(user.id).length;
  }

  protected commentCount(user: Account): number {
    return this.community.commentsBy(user.id).length;
  }

  protected setRole(user: Account, role: RoleName): void {
    this.error.set(this.accounts.setRole(user.id, role));
  }

  protected setCanPost(user: Account, canPost: boolean): void {
    this.accounts.setPermissions(user.id, { canPost });
  }

  protected setCanComment(user: Account, canComment: boolean): void {
    this.accounts.setPermissions(user.id, { canComment });
  }

  protected setVerified(user: Account, verified: boolean): void {
    this.accounts.setPermissions(user.id, { verified });
  }

  protected remove(user: Account): void {
    this.error.set(this.accounts.remove(user.id));
    this.confirming.set(null);
  }

  /** Your own row is marked so a role change is not made by accident. */
  protected isMe(user: Account): boolean {
    return user.id === this.me()?.id;
  }
}

function rank(user: Account): number {
  return ROLE_RANK[user.role];
}
