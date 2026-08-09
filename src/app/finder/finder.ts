import { Component, computed, inject, input, signal } from '@angular/core';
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
import { Select } from 'primeng/select';
import { Paginator } from 'primeng/paginator';
import {
  API,
  EMPTY_PAGE,
  EMPTY_SEARCH,
  FILE_KINDS,
  FILE_TYPES,
  FileHit,
  FileKind,
  MAX_PAGE_SIZE,
  Page,
  SEARCH_SORTS,
  SearchCriteria,
  SearchResponse,
  SearchSort,
  Subject,
  activeFilterCount,
  extensionOf,
  formatSize,
  parseKind,
  parsePage,
  parseSort,
  searchRequestParams,
} from '../api';
import { Catalog, Segment, bySlug } from '../catalog';

/**
 * Results per page.
 *
 * Twenty rather than the thirty asked for before, because the paginator is now
 * real: every match is reachable, so a page is a page rather than the only
 * window onto the results.
 */
const PAGE_SIZE = 20;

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
    Select,
    Paginator,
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

  /* The search parameters. Query parameters rather than component state, so a
   * filter change is a navigation and a result set is a link. Bound as inputs
   * by `withComponentInputBinding`, the same way the address segments are. */
  readonly q = input<string>();
  readonly type = input<string>();
  readonly kind = input<string>();
  readonly sort = input<string>();
  readonly page = input<string>();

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

  /**
   * A segment in the URL that names nothing, or null.
   *
   * The address owns the root namespace, so anything that is not a declared
   * route arrives here as a department code — `/CSX` from a typo, `/register`
   * from a link to a page that has since gone. Without this the unresolved
   * segment simply reads as unset, and the page is indistinguishable from home:
   * the reader is told nothing, and a dead link looks like it worked.
   *
   * Only asked once the catalogue has arrived. Before that every code is
   * unknown, and saying so would flash on each cold load.
   */
  protected readonly unknownAddress = computed(() => {
    if (this.catalogLoading() || this.catalogUnavailable()) return null;
    if (this.dept() && !this.department()) return this.dept()!;
    if (this.yr() && !this.year()) return this.yr()!;
    if (this.sem() && !this.semester()) return this.sem()!;
    return null;
  });

  protected readonly query = computed(() => this.q()?.trim() ?? '');

  /** Everything the reader has asked for, read off the URL. */
  protected readonly criteria = computed<SearchCriteria>(() => ({
    q: this.query(),
    type: this.type() ?? null,
    kind: parseKind(this.kind()),
    sort: parseSort(this.sort()),
    page: parsePage(this.page()),
    departmentId: this.department()?.id,
    yearId: this.year()?.id,
    semesterId: this.semester()?.id,
  }));

  /**
   * How many filters are set, for the badge on the toggle.
   *
   * The address is excluded: it is already spelled out in the locator directly
   * above, and counting it here would state the same fact twice in two
   * different notations.
   */
  protected readonly filterCount = computed(() => activeFilterCount(this.criteria()));

  /**
   * Searching means a query *or* a filter.
   *
   * "Every PDF in CSE III" is a real question with no words in it. Gating the
   * file-type filter behind having typed something would make it unaskable,
   * and Meilisearch is happy to apply filters to an empty query.
   */
  protected readonly searching = computed(() => this.query().length > 0 || this.filterCount() > 0);

  /** Open/closed is not a fact about the results, so it stays out of the URL. */
  protected readonly filtersOpen = signal(false);

  protected readonly sortOptions = SEARCH_SORTS;
  protected readonly kindOptions = FILE_KINDS;
  protected readonly typeOptions = FILE_TYPES;
  /* The address, as the panel's selects want it. Same three lists the buttons
   * above are built from — the panel is a second view of one state, not a
   * second state. */
  protected readonly catalogDepartments = this.catalog.departments;
  protected readonly catalogYears = this.catalog.years;
  protected readonly catalogSemesters = this.catalog.semesters;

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
      return {
        url: `${API}/search/files`,
        params: searchRequestParams(this.criteria(), PAGE_SIZE),
      };
    },
    { defaultValue: EMPTY_SEARCH },
  );

  /** Search is optional in the backend, so losing it must not lose browsing. */
  protected readonly searchDown = computed(() => !!this.hits.error());

  protected readonly pageSize = PAGE_SIZE;
  /** Exact, so the paginator is not built on a guess. See `SearchResponse`. */
  protected readonly totalHits = computed(() => this.hits.value().totalHits);
  /** PrimeNG's paginator counts rows from zero; the URL counts pages from one. */
  protected readonly firstRow = computed(() => (this.criteria().page - 1) * PAGE_SIZE);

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
    this.goToAddress(field, event.value);
  }

  /** The same move from inside the filter panel, where the control is a select. */
  protected pickInPanel(field: Field, code: string | null): void {
    this.goToAddress(field, code);
  }

  private goToAddress(field: Field, code: string | null): void {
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
    // The filters survive a change of address: narrowing to PDFs and then
    // switching department is one question asked of somewhere else, not a new
    // question. The page does not survive it — see `setParams`.
    this.router.navigate(target, { queryParams: this.searchParams({}) });
  }

  /**
   * Search submits rather than running per keystroke: the query becomes part
   * of the URL, so it has to be a considered value that can be shared, and
   * Meilisearch is not asked a question per letter typed.
   */
  protected runSearch(event: Event, value: string): void {
    event.preventDefault();
    this.setParams({ q: value.trim() || null });
  }

  /* --- The filters ------------------------------------------------------
   *
   * Each writes straight to the URL. They apply on change rather than on a
   * submit, because unlike the text box a filter is one click on a considered
   * value: there is nothing half-finished to protect. */

  protected setType(type: string | null): void {
    this.setParams({ type });
  }

  protected setKind(kind: FileKind): void {
    this.setParams({ kind: kind === 'any' ? null : kind });
  }

  protected setSort(sort: SearchSort): void {
    this.setParams({ sort: sort === 'relevance' ? null : sort });
  }

  protected goToPage(first: number): void {
    const page = Math.floor(first / PAGE_SIZE) + 1;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: page > 1 ? page : null },
      queryParamsHandling: 'merge',
    });
  }

  protected clearFilters(): void {
    this.setParams({ type: null, kind: null, sort: null });
  }

  /**
   * Write search parameters, and go back to the first page.
   *
   * Every filter change resets the page. Narrowing to PDFs while on page three
   * would otherwise land on page three of a result set that no longer has
   * three pages, which reads as the filter having found nothing.
   */
  private setParams(changes: Record<string, string | null>): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { ...changes, page: null },
      queryParamsHandling: 'merge',
    });
  }

  /**
   * The current search as query parameters, for a navigation that replaces
   * them wholesale rather than merging. A default is written as absent, so two
   * routes to the same results produce the same URL.
   */
  private searchParams(changes: Record<string, string | null>): Record<string, string> {
    const criteria = this.criteria();
    const current: Record<string, string | null> = {
      q: criteria.q || null,
      type: criteria.type,
      kind: criteria.kind === 'any' ? null : criteria.kind,
      sort: criteria.sort === 'relevance' ? null : criteria.sort,
      ...changes,
    };
    return Object.fromEntries(
      Object.entries(current).filter(([, value]) => value !== null),
    ) as Record<string, string>;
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
