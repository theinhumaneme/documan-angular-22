import { Injectable, computed, inject } from '@angular/core';
import { HttpClient, httpResource } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API, Department, Semester, Year } from '../api';
import { Accounts } from '../accounts';

/**
 * One grant of part of the library to a maintainer.
 *
 * `year` is null when the grant covers the whole department, and `semester` is
 * null when it covers a whole year. A semester is never granted without its
 * year — the server refuses that, because it would mean "this semester of every
 * year", which is not a thing anyone delegates.
 */
export interface MaintainerScope {
  id: number;
  userId: number;
  department: Department;
  year: Year | null;
  semester: Semester | null;
  dateCreated: string;
}

/**
 * What the signed-in maintainer is allowed to touch, and what an administrator
 * may grant.
 *
 * Only a maintainer is scoped. Moderators and administrators outrank them and
 * see the whole library, so `unrestricted` short-circuits every check rather
 * than requiring a grant per department for the people who look after all of
 * them.
 *
 * This shapes the interface only. The store it consults is a browser one and
 * the endpoints behind it have no authentication, so it decides what to offer,
 * not what is permitted — the same caveat the route guards carry.
 */
@Injectable({ providedIn: 'root' })
export class Scopes {
  private readonly http = inject(HttpClient);
  private readonly accounts = inject(Accounts);

  /** Above a maintainer, the whole library is in scope. */
  readonly unrestricted = computed(() => this.accounts.isModerator());

  private readonly mine = httpResource<MaintainerScope[]>(
    () => {
      const me = this.accounts.user();
      if (me === null || this.unrestricted()) return undefined;
      return { url: `${API}/maintainer-scope`, params: { userId: me.id } };
    },
    { defaultValue: [] },
  );

  readonly grants = this.mine.value;
  readonly loading = this.mine.isLoading;

  /**
   * The departments on offer. Unrestricted readers get all of them; a
   * maintainer gets only those they hold a grant in.
   */
  departmentsFor<T extends { id: number }>(all: T[]): T[] {
    if (this.unrestricted()) return all;
    const ids = new Set(this.grants().map((g) => g.department.id));
    return all.filter((d) => ids.has(d.id));
  }

  /**
   * The years on offer inside a department.
   *
   * A whole-department grant has a null year, which means every year — so one
   * such grant makes the filter a no-op rather than matching nothing.
   */
  yearsFor<T extends { id: number }>(all: T[], departmentId: number | null): T[] {
    if (this.unrestricted() || departmentId === null) return all;
    const here = this.grants().filter((g) => g.department.id === departmentId);
    if (here.some((g) => g.year === null)) return all;
    const ids = new Set(here.map((g) => g.year!.id));
    return all.filter((y) => ids.has(y.id));
  }

  semestersFor<T extends { id: number }>(
    all: T[],
    departmentId: number | null,
    yearId: number | null,
  ): T[] {
    if (this.unrestricted() || departmentId === null || yearId === null) return all;
    const here = this.grants().filter(
      (g) => g.department.id === departmentId && (g.year === null || g.year.id === yearId),
    );
    if (here.some((g) => g.year === null || g.semester === null)) return all;
    const ids = new Set(here.map((g) => g.semester!.id));
    return all.filter((s) => ids.has(s.id));
  }

  /** Whether the signed-in reader may change what is filed at an address. */
  mayEdit(departmentId: number | null, yearId: number | null, semesterId: number | null): boolean {
    if (this.unrestricted()) return true;
    if (departmentId === null || yearId === null || semesterId === null) return false;
    return this.grants().some(
      (g) =>
        g.department.id === departmentId &&
        (g.year === null || g.year.id === yearId) &&
        (g.semester === null || g.semester.id === semesterId),
    );
  }

  /* --- Administering grants ------------------------------------------- */

  forUser(userId: number): Promise<MaintainerScope[]> {
    return firstValueFrom(
      this.http.get<MaintainerScope[]>(`${API}/maintainer-scope`, { params: { userId } }),
    );
  }

  /** Omit the year to grant a whole department, the semester for a whole year. */
  grant(request: {
    userId: number;
    departmentId: number;
    yearId?: number;
    semesterId?: number;
  }): Promise<MaintainerScope> {
    return firstValueFrom(this.http.post<MaintainerScope>(`${API}/maintainer-scope`, request));
  }

  revoke(scopeId: number): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${API}/maintainer-scope`, { params: { scopeId } }),
    );
  }

  /** Re-reads the signed-in reader's own grants after an administrator changes them. */
  reload(): void {
    this.mine.reload();
  }
}
