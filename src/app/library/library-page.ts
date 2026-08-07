import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { httpResource } from '@angular/common/http';
import { Select } from 'primeng/select';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import {
  API,
  EMPTY_PAGE,
  FileItem,
  Folder,
  MAX_PAGE_SIZE,
  Page,
  Subject,
  downloadUrl as objectDownloadUrl,
  extensionOf,
  formatDate,
  formatSize,
  orderFolders,
} from '../api';
import { Catalog } from '../catalog';
import { Accounts } from '../accounts';
import { Scopes } from './scopes';
import { LibraryApi, SubjectDraft, problemText } from './library-api';
import { ConfirmDialog } from './confirm-dialog';

/**
 * Everything this screen can be in the middle of.
 *
 * A closed set, so the template asks one question — "what is happening?" —
 * rather than six independent ones whose answers could all be yes.
 */
type Intent =
  | { kind: 'idle' }
  | { kind: 'renameFile'; fileId: number }
  | { kind: 'deleteFile'; fileId: number }
  | { kind: 'renameFolder'; folderId: number }
  | { kind: 'deleteFolder'; folderId: number }
  | { kind: 'move' }
  | { kind: 'subject'; mode: 'create' | 'edit' }
  | { kind: 'deleteSubject' };

/**
 * Library management: the screen the people who maintain the library work in.
 *
 * Navigates the way the rest of the app does — department, year, semester,
 * subject — and then one level further, into the folders inside a subject.
 * That last level is the only part that is new; everything above it is the
 * academic address the library already speaks in.
 *
 * Folders do not nest and do not move, so there is no tree here: a subject has
 * a flat list of folders, and files move between them. The whole navigation is
 * therefore two lists side by side rather than an expanding hierarchy, which is
 * also why a move needs no drag target more complicated than a folder name.
 *
 * Every file is in a folder — there is no subject root — so a subject with no
 * folders yet cannot hold anything, and the answer is to make one rather than
 * to offer a second place for files to hide.
 *
 * State lives in signals rather than the URL, unlike the finder. The finder's
 * address is worth sharing — a student sends someone a link to a subject. A
 * half-finished move with three files selected is not, and putting a selection
 * in the URL would mean every click of a checkbox pushed a history entry.
 */
@Component({
  selector: 'app-library-management',
  imports: [RouterLink, FormsModule, Select, ButtonDirective, Message, Skeleton, ConfirmDialog],
  templateUrl: './library-page.html',
  styleUrl: './library-page.css',
})
export class LibraryManagement {
  private readonly catalog = inject(Catalog);
  private readonly accounts = inject(Accounts);
  private readonly api = inject(LibraryApi);
  private readonly scopes = inject(Scopes);

  protected readonly isModerator = this.accounts.isModerator;
  /**
   * The address, narrowed to what this reader may change.
   *
   * A maintainer sees only the departments they hold a grant in, then only the
   * years granted inside the chosen one, then only the semesters inside that.
   * A whole-department grant leaves the year and semester lists untouched,
   * because it covers all of them.
   *
   * Filtered rather than disabled: an option that cannot be chosen is a
   * question about why, and the answer — "you were not granted it" — is not
   * something the screen can usefully say forty times over. Moderators and
   * administrators outrank a maintainer and see everything.
   */
  protected readonly departments = computed(() =>
    this.scopes.departmentsFor(this.catalog.departments()),
  );

  protected readonly years = computed(() =>
    this.scopes.yearsFor(this.catalog.years(), this.departmentId()),
  );

  protected readonly semesters = computed(() =>
    this.scopes.semestersFor(this.catalog.semesters(), this.departmentId(), this.yearId()),
  );

  /** True when the reader holds no grant at all — nothing to manage, and worth saying so. */
  protected readonly nothingGranted = computed(
    () => !this.scopes.unrestricted() && !this.scopes.loading() && this.departments().length === 0,
  );
  protected readonly catalogLoading = this.catalog.loading;

  protected readonly formatSize = formatSize;
  protected readonly formatDate = formatDate;
  protected readonly extensionOf = extensionOf;

  protected readonly departmentId = signal<number | null>(null);
  protected readonly yearId = signal<number | null>(null);
  protected readonly semesterId = signal<number | null>(null);
  protected readonly subjectId = signal<number | null>(null);
  /** null only until the folder list arrives; every file lives in a folder. */
  protected readonly folderId = signal<number | null>(null);

  protected readonly selected = signal<ReadonlySet<number>>(new Set());
  protected readonly problem = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);

  /**
   * The one thing being done right now.
   *
   * A single value rather than a flag per action, because these are mutually
   * exclusive in the reader's head and were not in the code: renaming a file,
   * confirming a delete, moving a selection and editing a subject each had
   * their own signal, so starting a second left the first on screen. You could
   * ask "delete this?", change your mind, rename something instead, and still
   * be looking at the delete question afterwards.
   *
   * Setting this is the only way to begin anything, and setting it discards
   * whatever was in progress. Abandoning an intent is therefore not a case that
   * has to be handled anywhere — it is what starting the next one means.
   */
  protected readonly intent = signal<Intent>({ kind: 'idle' });

  /** The text being typed into whichever rename is open. */
  protected readonly draftName = signal('');
  protected readonly moveSubjectId = signal<number | null>(null);
  protected readonly moveFolderId = signal<number | null>(null);

  /* --- The subject form ------------------------------------------------
   *
   * One form for both creating and editing, because the fields are the same
   * ones — the server's update takes the whole record, so an edit is a create
   * that already has an id. */
  protected readonly draftSubjectName = signal('');
  protected readonly draftSubjectCode = signal('');
  protected readonly draftTheory = signal(true);
  protected readonly draftLab = signal(false);

  /**
   * Which default folders a new subject starts with.
   *
   * Only offered on create. A folder can be added at any time afterwards, so
   * repeating the choice on every edit would imply that unchecking one deletes
   * it — which it must not, because folders hold files.
   */
  protected readonly draftFolders = signal<ReadonlySet<string>>(new Set());

  /** The offer, in the order the server assigns them. */
  protected readonly defaultFolderChoices = [
    { slug: 'coursefiles', label: 'Coursefiles' },
    { slug: 'unit-1', label: 'Unit 1' },
    { slug: 'unit-2', label: 'Unit 2' },
    { slug: 'unit-3', label: 'Unit 3' },
    { slug: 'unit-4', label: 'Unit 4' },
    { slug: 'unit-5', label: 'Unit 5' },
    { slug: 'lab', label: 'Lab' },
  ];

  protected readonly addressComplete = computed(
    () => this.departmentId() !== null && this.yearId() !== null && this.semesterId() !== null,
  );

  protected readonly subjects = httpResource<Page<Subject>>(
    () => {
      if (!this.addressComplete()) return undefined;
      return {
        url: `${API}/subject/semester`,
        params: {
          departmentId: this.departmentId()!,
          yearId: this.yearId()!,
          semesterId: this.semesterId()!,
          size: MAX_PAGE_SIZE,
          sort: 'code,asc',
        },
      };
    },
    { defaultValue: EMPTY_PAGE },
  );

  protected readonly subjectOptions = computed(() =>
    this.subjects.value().content.map((s) => ({ label: `${s.code} — ${s.name}`, value: s.id })),
  );

  protected readonly subject = computed(() =>
    this.subjects.value().content.find((s) => s.id === this.subjectId()),
  );

  private readonly foldersResource = httpResource<Folder[]>(
    () => {
      const id = this.subjectId();
      return id === null ? undefined : { url: `${API}/folder`, params: { subjectId: id } };
    },
    { defaultValue: [] },
  );

  /**
   * The folders on offer, in reading order. A subject that has lost its lab
   * keeps the folder on the server but is not shown it here.
   */
  protected readonly folders = computed(() =>
    orderFolders(this.foldersResource.value(), { hasLab: this.subject()?.lab === true }),
  );

  protected readonly foldersLoading = this.foldersResource.isLoading;

  protected readonly currentFolder = computed(() =>
    this.folders().find((f) => f.id === this.folderId()),
  );

  /**
   * The contents of the open folder.
   *
   * Asked for by folder rather than by subject-and-filter: a folder view means
   * "what is in here", and fetching the whole subject to discard most of it
   * would page over files the reader is not looking at.
   */
  protected readonly files = httpResource<Page<FileItem>>(
    () => {
      const folderId = this.folderId();
      if (folderId === null) return undefined;
      return {
        url: `${API}/file/folder`,
        params: { folderId, size: MAX_PAGE_SIZE, sort: 'name,asc' },
      };
    },
    { defaultValue: EMPTY_PAGE },
  );

  protected readonly rows = computed(() => this.files.value().content);
  protected readonly rowCount = computed(() => this.rows().length);
  protected readonly totalSize = computed(() =>
    formatSize(this.rows().reduce((sum, f) => sum + f.size, 0)),
  );
  protected readonly selectedCount = computed(() => this.selected().size);
  protected readonly allSelected = computed(
    () => this.rowCount() > 0 && this.selectedCount() === this.rowCount(),
  );

  /** The single selected file, when exactly one is — what the details pane shows. */
  protected readonly detail = computed(() => {
    const ids = this.selected();
    if (ids.size !== 1) return null;
    const [only] = [...ids];
    return this.rows().find((f) => f.id === only) ?? null;
  });

  /** Folders of whichever subject the move dialog is pointed at. */
  private readonly moveTargetFolders = httpResource<Folder[]>(
    () => {
      const id = this.moveSubjectId();
      return id === null ? undefined : { url: `${API}/folder`, params: { subjectId: id } };
    },
    { defaultValue: [] },
  );

  protected readonly moveFolderOptions = computed(() =>
    this.moveTargetFolders.value().map((f) => ({ label: f.name, value: f.id })),
  );

  /* --- Intent ---------------------------------------------------------- */

  /**
   * Begin something, discarding whatever was in progress.
   *
   * Also clears the last message. A success notice describes the action that
   * produced it; leaving it up while a different question is being asked makes
   * it look like the answer to that one.
   */
  protected begin(next: Intent): void {
    this.intent.set(next);
    this.problem.set(null);
    this.notice.set(null);
  }

  /** Abandon whatever is open without starting anything. */
  protected cancel(): void {
    this.intent.set({ kind: 'idle' });
  }

  protected isRenamingFile(id: number): boolean {
    const i = this.intent();
    return i.kind === 'renameFile' && i.fileId === id;
  }

  protected isDeletingFile(id: number): boolean {
    const i = this.intent();
    return i.kind === 'deleteFile' && i.fileId === id;
  }

  protected isRenamingFolder(id: number): boolean {
    const i = this.intent();
    return i.kind === 'renameFolder' && i.folderId === id;
  }

  protected isDeletingFolder(id: number): boolean {
    const i = this.intent();
    return i.kind === 'deleteFolder' && i.folderId === id;
  }

  protected readonly isMoving = computed(() => this.intent().kind === 'move');

  /**
   * The pending destructive action, described for the dialog.
   *
   * One computed rather than three dialogs: the question differs only in its
   * words, and naming the thing being deleted — and what else goes with it — is
   * the whole job.
   */
  protected readonly pendingDelete = computed(() => {
    const i = this.intent();
    if (i.kind === 'deleteFile') {
      const file = this.rows().find((f) => f.id === i.fileId);
      return (
        file && {
          title: 'Delete this file?',
          detail: `“${file.name}” will be removed from ${this.currentFolder()?.name ?? 'this folder'}, and the stored copy will be deleted.`,
          label: 'Delete file',
        }
      );
    }
    if (i.kind === 'deleteFolder') {
      const folder = this.folders().find((f) => f.id === i.folderId);
      return (
        folder && {
          title: 'Delete this folder?',
          detail: `“${folder.name}” will be removed from this subject. A folder holding files cannot be deleted.`,
          label: 'Delete folder',
        }
      );
    }
    if (i.kind === 'deleteSubject') {
      const subject = this.subject();
      return (
        subject && {
          title: 'Delete this subject?',
          detail: `${subject.code} — ${subject.name} and its folders will be removed. A subject holding files cannot be deleted.`,
          label: 'Delete subject',
        }
      );
    }
    return null;
  });

  /** Runs whichever delete the dialog is asking about. */
  protected confirmDelete(): void {
    const i = this.intent();
    if (i.kind === 'deleteFile') {
      const file = this.rows().find((f) => f.id === i.fileId);
      if (file) void this.removeFile(file);
    } else if (i.kind === 'deleteFolder') {
      const folder = this.folders().find((f) => f.id === i.folderId);
      if (folder) void this.removeFolder(folder);
    } else if (i.kind === 'deleteSubject') {
      void this.removeSubject();
    }
  }
  protected readonly isDeletingSubject = computed(() => this.intent().kind === 'deleteSubject');
  protected readonly subjectFormMode = computed(() => {
    const i = this.intent();
    return i.kind === 'subject' ? i.mode : null;
  });

  /* --- Viewing and downloading ---------------------------------------- */

  /**
   * View opens the object itself, which the browser renders inline — a PDF in
   * its viewer, an image on its own. That is what the public URL already does,
   * so viewing costs nothing and goes straight to Cloudflare's edge.
   */
  protected viewUrl(file: FileItem): string {
    return file.objectURL;
  }

  /** Why this goes through the API rather than the bucket: see api.ts. */
  protected downloadUrl(file: FileItem): string {
    return objectDownloadUrl(file.id);
  }

  /* --- Navigation ----------------------------------------------------- */

  protected setDepartment(id: number): void {
    this.departmentId.set(id);
    this.clearSubject();
  }

  protected setYear(id: number): void {
    this.yearId.set(id);
    this.clearSubject();
  }

  protected setSemester(id: number): void {
    this.semesterId.set(id);
    this.clearSubject();
  }

  protected setSubject(id: number): void {
    this.subjectId.set(id);
    this.folderId.set(null);
    this.clearSelection();
  }

  /**
   * Opens the first folder as soon as a subject's folders arrive.
   *
   * There is no root to fall back to, so a subject with folders should show one
   * rather than an empty pane inviting a click. A subject with none shows the
   * prompt to create one instead.
   */
  private readonly openFirstFolder = effect(() => {
    const folders = this.folders();
    if (this.folderId() === null && folders.length > 0) {
      this.folderId.set(folders[0].id);
    }
  });

  protected openFolder(id: number): void {
    this.folderId.set(id);
    this.clearSelection();
  }

  private clearSubject(): void {
    this.subjectId.set(null);
    this.folderId.set(null);
    this.clearSelection();
  }

  /**
   * Clears the selection and anything in progress. Navigating away from a
   * folder or a subject takes the thing an intent referred to off the screen,
   * so keeping the intent would leave a question about a row nobody can see.
   */
  private clearSelection(): void {
    this.selected.set(new Set());
    this.intent.set({ kind: 'idle' });
    this.notice.set(null);
    this.problem.set(null);
  }

  /* --- Selection ------------------------------------------------------ */

  protected isSelected(id: number): boolean {
    return this.selected().has(id);
  }

  protected toggle(id: number): void {
    const next = new Set(this.selected());
    if (!next.delete(id)) next.add(id);
    this.selected.set(next);
  }

  protected toggleAll(): void {
    this.selected.set(this.allSelected() ? new Set() : new Set(this.rows().map((f) => f.id)));
  }

  /* --- Commands ------------------------------------------------------- */

  /** Every command funnels through here so one place owns the busy flag and the error. */
  private async run(what: string, action: () => Promise<unknown>): Promise<boolean> {
    this.busy.set(true);
    this.problem.set(null);
    this.notice.set(null);
    try {
      await action();
      return true;
    } catch (error) {
      this.problem.set(problemText(error, `Could not ${what}.`));
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  /* --- Subjects ------------------------------------------------------- */

  protected openCreateSubject(): void {
    this.begin({ kind: 'subject', mode: 'create' });
    this.draftSubjectName.set('');
    this.draftSubjectCode.set('');
    this.draftTheory.set(true);
    this.draftLab.set(false);
    // The unit structure is what most subjects want; coursefiles and lab are
    // the two a maintainer genuinely decides about.
    this.draftFolders.set(new Set(['unit-1', 'unit-2', 'unit-3', 'unit-4', 'unit-5']));
  }

  protected openEditSubject(): void {
    const subject = this.subject();
    if (!subject) return;
    this.begin({ kind: 'subject', mode: 'edit' });
    this.draftSubjectName.set(subject.name);
    this.draftSubjectCode.set(subject.code);
    this.draftTheory.set(subject.theory);
    this.draftLab.set(subject.lab);
  }

  protected toggleDraftFolder(slug: string): void {
    const next = new Set(this.draftFolders());
    if (!next.delete(slug)) next.add(slug);
    this.draftFolders.set(next);
  }

  protected isDraftFolder(slug: string): boolean {
    return this.draftFolders().has(slug);
  }

  /**
   * The address comes from the pickers above, not from the form.
   *
   * That is what makes an edit able to move a subject: change the department,
   * year or semester, open the subject, and saving files it at the new address.
   * The server's update takes every field, so there is no separate move.
   */
  protected async commitSubject(): Promise<void> {
    const name = this.draftSubjectName().trim();
    const code = this.draftSubjectCode().trim();
    if (!name || !code || !this.addressComplete()) {
      this.problem.set('A subject needs a name, a code, and a complete address.');
      return;
    }
    const draft: SubjectDraft = {
      name,
      code,
      theory: this.draftTheory(),
      lab: this.draftLab(),
      departmentId: this.departmentId()!,
      yearId: this.yearId()!,
      semesterId: this.semesterId()!,
    };

    if (this.subjectFormMode() === 'create') {
      // Lab is dropped when the subject has none, so the form cannot ask for a
      // folder the server would refuse to provision.
      const folders = [...this.draftFolders()].filter((s) => s !== 'lab' || draft.lab);
      const created = await this.run('create that subject', () =>
        this.api.createSubject({ ...draft, defaultFolders: folders }),
      );
      if (created) {
        this.intent.set({ kind: 'idle' });
        this.notice.set(`Created ${code} — ${name}.`);
        this.subjects.reload();
      }
      return;
    }

    const id = this.subjectId();
    if (id === null) return;
    if (await this.run('save that subject', () => this.api.updateSubject(id, draft))) {
      this.intent.set({ kind: 'idle' });
      this.notice.set(`Saved ${code} — ${name}.`);
      this.subjects.reload();
    }
  }

  /** Refused by the server while the subject still holds files. */
  protected async removeSubject(): Promise<void> {
    const id = this.subjectId();
    if (id === null) return;
    if (await this.run('delete that subject', () => this.api.deleteSubject(id))) {
      this.intent.set({ kind: 'idle' });
      this.notice.set('Subject deleted.');
      this.subjectId.set(null);
      this.folderId.set(null);
      this.subjects.reload();
    }
  }

  /* --- Files and folders ---------------------------------------------- */

  protected startRenameFile(file: FileItem): void {
    this.begin({ kind: 'renameFile', fileId: file.id });
    this.draftName.set(file.name);
  }

  protected async commitRenameFile(file: FileItem): Promise<void> {
    const name = this.draftName().trim();
    if (!name || name === file.name) {
      this.intent.set({ kind: 'idle' });
      return;
    }
    if (await this.run('rename that file', () => this.api.renameFile(file.id, name))) {
      this.intent.set({ kind: 'idle' });
      this.notice.set(`Renamed to “${name}”.`);
      this.files.reload();
    }
  }

  protected startRenameFolder(folder: Folder): void {
    this.begin({ kind: 'renameFolder', folderId: folder.id });
    this.draftName.set(folder.name);
  }

  protected async commitRenameFolder(folder: Folder): Promise<void> {
    const name = this.draftName().trim();
    if (!name || name === folder.name) {
      this.intent.set({ kind: 'idle' });
      return;
    }
    if (await this.run('rename that folder', () => this.api.renameFolder(folder.id, name))) {
      this.intent.set({ kind: 'idle' });
      this.foldersResource.reload();
    }
  }

  protected async newFolder(name: string): Promise<void> {
    const subjectId = this.subjectId();
    if (subjectId === null || !name.trim()) return;
    if (await this.run('create that folder', () => this.api.createFolder(subjectId, name.trim()))) {
      this.notice.set(`Created “${name.trim()}”.`);
      this.foldersResource.reload();
    }
  }

  protected async removeFolder(folder: Folder): Promise<void> {
    if (await this.run('delete that folder', () => this.api.deleteFolder(folder.id))) {
      this.intent.set({ kind: 'idle' });
      if (this.folderId() === folder.id) this.folderId.set(null);
      this.notice.set(`Deleted “${folder.name}”.`);
      this.foldersResource.reload();
    }
  }

  protected async removeFile(file: FileItem): Promise<void> {
    if (await this.run('delete that file', () => this.api.deleteFile(file.objectName))) {
      this.intent.set({ kind: 'idle' });
      this.notice.set(`Deleted “${file.name}”.`);
      this.refreshAfterFileChange();
    }
  }

  protected openMove(): void {
    this.begin({ kind: 'move' });
    this.moveSubjectId.set(this.subjectId());
    this.moveFolderId.set(null);
  }

  protected async commitMove(): Promise<void> {
    const ids = [...this.selected()];
    const folderId = this.moveFolderId();
    if (ids.length === 0 || folderId === null) return;
    if (await this.run('move those files', () => this.api.moveFiles(ids, folderId))) {
      this.notice.set(`Moved ${ids.length} file${ids.length === 1 ? '' : 's'}.`);
      this.clearSelection();
      this.refreshAfterFileChange();
    }
  }

  protected async pickUpload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const chosen = [...(input.files ?? [])];
    const folderId = this.folderId();
    if (chosen.length === 0 || folderId === null) return;
    const ok = await this.run('upload', async () => {
      for (const file of chosen) {
        await this.api.upload(file, folderId);
      }
    });
    input.value = '';
    if (ok) {
      this.notice.set(`Uploaded ${chosen.length} file${chosen.length === 1 ? '' : 's'}.`);
      this.refreshAfterFileChange();
    }
  }

  /** A file changing folder changes two counts, so the folder list reloads too. */
  private refreshAfterFileChange(): void {
    this.files.reload();
    this.foldersResource.reload();
  }
}
