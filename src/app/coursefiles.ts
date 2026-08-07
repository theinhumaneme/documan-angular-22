import { Injectable } from '@angular/core';
import { FileItem } from './api';
import { persisted } from './local';

/**
 * Coursefiles: the paperwork that frames a subject rather than teaching it.
 *
 * A coursefile is the compiled record for a subject — syllabus and lesson plan,
 * question bank, attainment sheet, sample scripts. Flask kept these in their own
 * `CourseFile` table, scoped by department *and* subject, with an
 * `is_coursefile` flag separating them from teaching material.
 *
 * Neither the table nor the flag survived the rewrite: the JPA `File` entity has
 * a name, a size, two dates and a subject, and nothing that marks a file as
 * paperwork. So these are held here, on the same terms as the rest of the
 * community layer, shaped as `FileItem` so they can be poured into the same list
 * the API returns and grouped by the same function. When a `type` column lands,
 * this file goes away and the group comes from the field.
 *
 * They are returned already named "Coursefile — …", which is what puts them in
 * the Coursefiles group. That keeps one grouping mechanism rather than a second
 * path that has to be kept in step with `groupFiles`.
 */

const KEY = 'documan.subject-coursefiles';

/**
 * Seeded against the two subjects that actually hold teaching material, so the
 * group is visible next to real units — and so a subject without paperwork is
 * still reachable, which is the case that has to look right too.
 *
 * Subject ids match the deployed catalogue: 6 is CSE/III/I/OS, 7 is DBMS.
 */
const SEED: Record<number, FileItem[]> = {
  6: [
    coursefile(9001, 6, 'Coursefile — syllabus and lesson plan.pdf', 512_400),
    coursefile(9002, 6, 'Coursefile — question bank and model papers.pdf', 1_284_900),
    coursefile(9003, 6, 'Coursefile — CO-PO attainment sheet.xlsx', 96_700),
  ],
  7: [
    coursefile(9004, 7, 'Coursefile — syllabus and lesson plan.pdf', 488_200),
    coursefile(9005, 7, 'Coursefile — question bank and model papers.pdf', 1_102_300),
  ],
};

function coursefile(id: number, subjectId: number, name: string, size: number): FileItem {
  return {
    id,
    name,
    objectName: `coursefile-${id}`,
    // No object store behind these, so the link is inert rather than broken.
    objectURL: '#',
    size,
    favouriteCount: 0,
    subjectId,
    // A stand-in id. These belong to no real subject, so nothing resolves it —
    // but every file carries a folder now, so it cannot be absent either.
    folderId: 0,
    dateCreated: '2026-01-06T09:00:00Z',
    dateModified: '2026-01-06T09:00:00Z',
  };
}

@Injectable({ providedIn: 'root' })
export class SubjectCoursefiles {
  private readonly store = persisted<Record<number, FileItem[]>>(KEY, SEED);

  /** A subject's paperwork, or nothing if none is filed. */
  forSubject(subjectId: number): FileItem[] {
    return this.store()[subjectId] ?? [];
  }
}
