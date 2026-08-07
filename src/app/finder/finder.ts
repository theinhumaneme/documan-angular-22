import { Component, computed, inject, input } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SelectButton, SelectButtonChangeEvent } from 'primeng/selectbutton';
import { DataView } from 'primeng/dataview';
import { Card } from 'primeng/card';
import { Tag } from 'primeng/tag';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { IconField } from 'primeng/iconfield';
import { InputIcon } from 'primeng/inputicon';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import {
  API,
  EMPTY_PAGE,
  EMPTY_SEARCH,
  FileHit,
  MAX_PAGE_SIZE,
  Page,
  SearchResponse,
  Subject,
  extensionOf,
  formatSize,
} from '../api';
import { Catalog, Segment, bySlug } from '../catalog';

/** One choice as PrimeNG's SelectButton wants it. */
interface Choice extends Segment {
  disabled: boolean;
}

type Field = 'dept' | 'year' | 'sem';

/**
 * The finder: build an academic address, get what is filed at it.
 *
 * The address is held entirely in the URL — `/CSE`, `/CSE/III`, `/CSE/III/I`
 * are each valid and each shareable. There is no local selection state to keep
 * in step with the route, so the SelectButtons read their value from the route
 * and write back by navigating, and the back button walks the address
 * backwards for free.
 *
 * A query joins the address as `?q=`, and the same three parts become the
 * search facets: searching from `/CSE/III` looks only inside third-year CSE.
 * Browsing lists subjects; searching lists files, because a query is asked
 * about a document, not a course.
 */
@Component({
  selector: 'app-finder',
  imports: [
    RouterLink,
    FormsModule,
    SelectButton,
    DataView,
    Card,
    Tag,
    ButtonDirective,
    InputText,
    IconField,
    InputIcon,
    Message,
    Skeleton,
  ],
  templateUrl: './finder.html',
  styleUrl: './finder.css',
})
export class Finder {
  private readonly catalog = inject(Catalog);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly dept = input<string>();
  readonly yr = input<string>();
  readonly sem = input<string>();
  readonly q = input<string>();

  protected readonly catalogLoading = this.catalog.loading;
  protected readonly catalogUnavailable = this.catalog.unavailable;

  // A part of the address only counts as set if the parts before it are. A
  // hand-typed `/CSE/IX/I` names a year that does not exist, so the semester
  // after it is meaningless and is shown — and treated — as unset.
  protected readonly department = computed(() => bySlug(this.catalog.departments(), this.dept()));
  protected readonly year = computed(() =>
    this.department() ? bySlug(this.catalog.years(), this.yr()) : undefined,
  );
  protected readonly semester = computed(() =>
    this.year() ? bySlug(this.catalog.semesters(), this.sem()) : undefined,
  );

  protected readonly complete = computed(
    () => !!this.department() && !!this.year() && !!this.semester(),
  );

  protected readonly query = computed(() => this.q()?.trim() ?? '');
  protected readonly searching = computed(() => this.query().length > 0);

  /**
   * The three parts of the address, in the order they must be chosen. A part
   * is unreachable until the parts before it are set, which SelectButton
   * renders by disabling every option rather than hiding the row — the choices
   * are real, they are just not available yet.
   */
  protected readonly fields = computed(() => [
    {
      key: 'dept' as Field,
      label: 'Department',
      value: this.department()?.code,
      choices: choices(this.catalog.departments(), false),
    },
    {
      key: 'year' as Field,
      label: 'Year',
      value: this.year()?.code,
      choices: choices(this.catalog.years(), !this.department()),
    },
    {
      key: 'sem' as Field,
      label: 'Semester',
      value: this.semester()?.code,
      choices: choices(this.catalog.semesters(), !this.year()),
    },
  ]);

  protected readonly subjects = httpResource<Page<Subject>>(
    () => {
      const department = this.department();
      const year = this.year();
      const semester = this.semester();
      if (this.searching() || !department || !year || !semester) return undefined;
      return {
        url: `${API}/subject/semester`,
        params: {
          departmentId: department.id,
          yearId: year.id,
          semesterId: semester.id,
          // ponytail: one page only. A semester holds a dozen subjects, not a
          // hundred; add paging controls if a curriculum ever outgrows this.
          size: MAX_PAGE_SIZE,
          sort: 'code,asc',
        },
      };
    },
    { defaultValue: EMPTY_PAGE },
  );

  /**
   * File search, narrowed by whichever parts of the address are set. Omitted
   * facets mean "anywhere", so searching from `/` searches the whole library.
   */
  protected readonly hits = httpResource<SearchResponse<FileHit>>(
    () => {
      if (!this.searching()) return undefined;
      const params: Record<string, string | number> = { q: this.query(), size: 30 };
      const department = this.department();
      const year = this.year();
      const semester = this.semester();
      if (department) params['departmentId'] = department.id;
      if (year) params['yearId'] = year.id;
      if (semester) params['semesterId'] = semester.id;
      return { url: `${API}/search/files`, params };
    },
    { defaultValue: EMPTY_SEARCH },
  );

  /** Search is optional in the backend, so losing it must not lose browsing. */
  protected readonly searchDown = computed(() => !!this.hits.error());

  protected readonly scopeLabel = computed(() => {
    const parts = [this.department()?.code, this.year()?.code, this.semester()?.code].filter(
      Boolean,
    );
    return parts.length ? parts.join(' · ') : 'the whole library';
  });

  /**
   * Choosing a part of the address navigates. Later parts are kept where they
   * still make sense, so switching department at `/CSE/III/I` lands on
   * `/ECE/III/I` rather than starting over, and the running query survives.
   */
  protected pick(field: Field, event: SelectButtonChangeEvent): void {
    const code: string | null = event.value;
    if (!code) return;
    const dept = this.department()?.code;
    const year = this.year()?.code;
    const sem = this.semester()?.code;
    const target =
      field === 'dept'
        ? path(code, year, sem)
        : field === 'year'
          ? path(dept, code, sem)
          : path(dept, year, code);
    this.router.navigate(target, { queryParams: this.searching() ? { q: this.query() } : {} });
  }

  /**
   * Search submits rather than running per keystroke: the query becomes part
   * of the URL, so it has to be a considered value that can be shared, and
   * Meilisearch is not asked a question per letter typed.
   */
  protected runSearch(event: Event, value: string): void {
    event.preventDefault();
    const q = value.trim();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: q || null },
      queryParamsHandling: 'merge',
    });
  }

  protected subjectLink(subject: Subject): string[] {
    return ['/', this.department()!.code, this.year()!.code, this.semester()!.code, subject.code];
  }

  /** A hit knows its own address, which need not be the one being browsed. */
  protected hitLink(hit: FileHit): string[] {
    const department = this.catalog.departments().find((d) => d.id === hit.departmentId);
    return ['/', department?.code ?? '', hit.yearValue, hit.semesterName, hit.subjectCode];
  }

  protected readonly extensionOf = extensionOf;
  protected readonly formatSize = formatSize;
  protected readonly placeholders = [1, 2, 3, 4, 5, 6];
}

function choices(segments: Segment[], disabled: boolean): Choice[] {
  return segments.map((segment) => ({ ...segment, disabled }));
}

/** An address path, truncated at the first part that is not set. */
function path(...segments: (string | undefined)[]): string[] {
  const gap = segments.indexOf(undefined);
  return ['/', ...(gap === -1 ? segments : segments.slice(0, gap))] as string[];
}
