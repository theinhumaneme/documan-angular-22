import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API, FileItem, Folder, Subject } from '../api';

/**
 * What the subject form collects, in the shape both endpoints take.
 *
 * The address is part of it because the server's update requires every field —
 * so a subject filed at the wrong address is corrected by editing it, not by
 * deleting and recreating it.
 */
export interface SubjectDraft {
  name: string;
  code: string;
  lab: boolean;
  theory: boolean;
  departmentId: number;
  yearId: number;
  semesterId: number;
}

/**
 * Every write library management makes.
 *
 * Promises rather than signals, because each of these is a command with a
 * result the caller acts on — the screen refreshes its own resources once the
 * command lands. `httpResource` is for state the screen reads; this is for
 * things it does.
 *
 * Nothing here is optimistic. A move that failed but had already been drawn as
 * done is worse than a short wait, because the next thing the reader does is
 * navigate away and the file is not where they left it.
 */
@Injectable({ providedIn: 'root' })
export class LibraryApi {
  private readonly http = inject(HttpClient);

  /* --- Subjects ------------------------------------------------------- */

  /**
   * `defaultFolders` decides which of the unit structure the subject starts
   * with, and it is only offered on creation. Nothing stops a maintainer adding
   * a folder later, so the alternative — provisioning all seven every time —
   * would leave most subjects carrying empty folders nobody files into.
   */
  createSubject(request: SubjectDraft & { defaultFolders: string[] }): Promise<Subject> {
    return firstValueFrom(this.http.post<Subject>(`${API}/subject`, request));
  }

  /**
   * The whole record, address included, because the server's update takes every
   * field. That makes moving a subject to another department, year or semester
   * the same operation as renaming it, rather than a separate endpoint.
   */
  updateSubject(subjectId: number, request: SubjectDraft): Promise<Subject> {
    return firstValueFrom(
      this.http.put<Subject>(`${API}/subject`, request, { params: { subjectId } }),
    );
  }

  /**
   * The server clears the subject's folders first, then deletes it. A subject
   * that still holds files is refused by the file foreign key — deleting
   * uploaded material as a side effect of removing a subject is not something
   * to do quietly.
   */
  deleteSubject(subjectId: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${API}/subject`, { params: { subjectId } }));
  }

  /* --- Folders -------------------------------------------------------- */

  createFolder(subjectId: number, name: string): Promise<Folder> {
    return firstValueFrom(
      this.http.post<Folder>(`${API}/folder`, { name }, { params: { subjectId } }),
    );
  }

  /** Only a custom folder; the server refuses a default one with 409. */
  renameFolder(folderId: number, name: string): Promise<Folder> {
    return firstValueFrom(
      this.http.put<Folder>(`${API}/folder`, { name }, { params: { folderId } }),
    );
  }

  /** Refused with 409 while the folder still holds files, which is deliberate. */
  deleteFolder(folderId: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${API}/folder`, { params: { folderId } }));
  }

  /* --- Files ---------------------------------------------------------- */

  renameFile(fileId: number, name: string): Promise<FileItem> {
    return firstValueFrom(
      this.http.patch<FileItem>(`${API}/file/rename`, { name }, { params: { fileId } }),
    );
  }

  /**
   * One request for the whole selection, and one transaction on the server, so
   * a move of twenty files cannot half-happen.
   *
   * The destination is always a folder, and the subject follows from it — which
   * is what makes moving a file to another subject the same operation as filing
   * it within one.
   */
  moveFiles(fileIds: number[], folderId: number): Promise<FileItem[]> {
    return firstValueFrom(this.http.patch<FileItem[]>(`${API}/file/move`, { fileIds, folderId }));
  }

  /** Removes the stored object and the row together. */
  deleteFile(objectName: string): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${API}/file`, { params: { objectUID: objectName } }),
    );
  }

  /** A folder, not a subject: the folder already says which subject this belongs to. */
  upload(file: File, folderId: number): Promise<FileItem> {
    const body = new FormData();
    body.append('file', file);
    body.append('folderId', String(folderId));
    return firstValueFrom(this.http.post<FileItem>(`${API}/file`, body));
  }
}

/**
 * The message an RFC 9457 problem document carries, or a usable fallback.
 *
 * The server's `detail` is written for a reader — "Folder 'unit-3' still holds
 * files; move them out before deleting it" — so showing it beats replacing it
 * with something generic. It is only ever a sentence about this request, never
 * a stack trace.
 */
export function problemText(error: unknown, fallback: string): string {
  const detail = (error as { error?: { detail?: unknown } })?.error?.detail;
  return typeof detail === 'string' && detail.length > 0 ? detail : fallback;
}
