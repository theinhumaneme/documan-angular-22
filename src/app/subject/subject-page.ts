import { Component, computed, inject, input } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { DataView } from 'primeng/dataview';
import { Tag } from 'primeng/tag';
import { ButtonDirective } from 'primeng/button';
import { Skeleton } from 'primeng/skeleton';
import {
  API,
  EMPTY_PAGE,
  FileItem,
  MAX_PAGE_SIZE,
  Page,
  Subject,
  downloadUrl as objectDownloadUrl,
  extensionOf,
  formatSize,
  groupFiles,
} from '../api';
import { Catalog } from '../catalog';
import { Accounts } from '../accounts';
import { SubjectCoursefiles } from '../coursefiles';

/**
 * One subject's shelf: everything filed under `/CSE/III/I/OS`.
 *
 * The API has no lookup by subject code, so the subject is found by re-reading
 * the semester's page and matching the code from the URL. That is the same
 * request the finder just made and the server caches it, so the cost is a
 * cache hit in exchange for a page that works when the link is pasted cold.
 */
@Component({
  selector: 'app-subject-page',
  imports: [RouterLink, Tag, ButtonDirective, Skeleton],
  templateUrl: './subject-page.html',
  styleUrl: './subject-page.css',
})
export class SubjectPage {
  private readonly catalog = inject(Catalog);
  private readonly accounts = inject(Accounts);
  private readonly coursefiles = inject(SubjectCoursefiles);

  readonly dept = input<string>();
  readonly yr = input<string>();
  readonly sem = input<string>();
  readonly code = input<string>();

  protected readonly address = computed(() =>
    this.catalog.resolve(this.dept() ?? null, this.yr() ?? null, this.sem() ?? null),
  );

  private readonly siblings = httpResource<Page<Subject>>(
    () => {
      const address = this.address();
      if (!address) return undefined;
      return {
        url: `${API}/subject/semester`,
        params: {
          departmentId: address.department.id,
          yearId: address.year.id,
          semesterId: address.semester.id,
          size: MAX_PAGE_SIZE,
        },
      };
    },
    { defaultValue: EMPTY_PAGE },
  );

  protected readonly subject = computed(() => {
    const wanted = this.code()?.toUpperCase();
    return this.siblings
      .value()
      .content.find((candidate) => candidate.code.toUpperCase() === wanted);
  });

  protected readonly files = httpResource<Page<FileItem>>(
    () => {
      const subject = this.subject();
      if (!subject) return undefined;
      return {
        url: `${API}/file/subject`,
        params: {
          subjectId: subject.id,
          // ponytail: one page of up to 100 files, sorted newest first. Add
          // paging controls if a subject ever holds more than that.
          size: MAX_PAGE_SIZE,
          sort: 'dateCreated,desc',
        },
      };
    },
    { defaultValue: EMPTY_PAGE },
  );

  /**
   * Everything filed against this subject: what the API returns, plus the
   * coursefile paperwork, which has no column to live in on the server yet.
   *
   * Concatenated before grouping rather than handled separately, so there is one
   * grouping rule instead of a second path to keep in step with it.
   */
  private readonly allFiles = computed(() => {
    const subject = this.subject();
    return [
      ...this.files.value().content,
      ...(subject ? this.coursefiles.forSubject(subject.id) : []),
    ];
  });

  protected readonly fileCount = computed(() => this.allFiles().length);

  protected readonly totalSize = computed(() =>
    formatSize(this.allFiles().reduce((sum, file) => sum + file.size, 0)),
  );

  /**
   * The files under coursefile, unit and lab headings, the way the syllabus
   * divides them. Lab only appears when the subject has one, which is why
   * `Subject.lab` is passed in rather than guessed at from the file names.
   *
   * Sorted by name inside each group rather than by date: within one unit a
   * reader is looking for a particular document, and "Unit 3 part 2" belongs
   * after "Unit 3 part 1" whatever order they were uploaded in. The request
   * still asks for newest-first, which decides the order inside "Other files".
   */
  protected readonly groups = computed(() =>
    groupFiles(this.allFiles(), { hasLab: this.subject()?.lab === true }).map((group) => ({
      ...group,
      files: [...group.files].sort((a, b) => a.name.localeCompare(b.name)),
    })),
  );

  /**
   * Reading and keeping are two different intentions, so they are two controls.
   *
   * View is the object URL, which the browser renders inline — a PDF in its
   * viewer, an image on its own. Download goes through the API, because an
   * anchor pointed at the bucket cannot save a file: see `downloadUrl` in
   * api.ts. One link doing both is what was here before, and it only ever did
   * the first.
   */
  protected viewUrl(file: FileItem): string {
    return file.objectURL;
  }

  protected downloadUrl(file: FileItem): string {
    // Coursefiles are seeded in the browser with no object behind them and no
    // row for the API to sign, so both links stay inert rather than 404.
    return this.hasObject(file) ? objectDownloadUrl(file.id) : '#';
  }

  /** False for the local coursefile stand-ins, which carry `objectURL: '#'`. */
  protected hasObject(file: FileItem): boolean {
    return file.objectURL !== '#';
  }

  /** Starring needs an account, and the control says so rather than vanishing. */
  protected readonly signedIn = this.accounts.signedIn;

  protected starred(file: FileItem): boolean {
    return this.accounts.hasFavouritedFile(file.id);
  }

  protected toggleStar(file: FileItem): void {
    this.accounts.toggleFavouriteFile(file);
  }

  protected readonly loadingSubject = computed(
    () => this.catalog.loading() || this.siblings.isLoading(),
  );

  /** True once we know the subject is genuinely not at this address. */
  protected readonly missing = computed(() => !this.loadingSubject() && !this.subject());

  protected readonly backLink = computed(() => {
    const address = this.address();
    return address
      ? ['/', address.department.code, address.year.code, address.semester.code]
      : ['/'];
  });

  protected readonly extensionOf = extensionOf;
  protected readonly formatSize = formatSize;
}
