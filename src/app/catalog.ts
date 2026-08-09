import { Injectable, computed } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { API, Department, Semester, Year } from './api';

/**
 * Owns the academic address space: which departments, years and semesters
 * exist, and how the readable address in the URL — `CSE/III/I` — maps to the
 * numeric IDs the API wants.
 *
 * Everything else in the app talks in addresses. This is the only place that
 * knows they are backed by IDs, that departments are stored as long names, or
 * that the reference tables are three separate endpoints.
 */

/** One choice in the address, e.g. the department CSE or the year III. */
export interface Segment {
  id: number;
  /** What appears in the URL and on the button. Always uppercase. */
  code: string;
  /** The full name, for titles and screen readers. */
  name: string;
}

/** A complete academic address, resolved to what the API needs. */
export interface Address {
  department: Segment;
  year: Segment;
  semester: Segment;
}

/**
 * Short codes students actually say. Initials get four of six wrong
 * ("Mechanical Engineering" is MECH on campus, not ME), so the campus
 * vernacular wins and initials are only the fallback for departments added
 * later.
 */
const DEPARTMENT_CODES: Record<string, string> = {
  'Computer Science Engineering': 'CSE',
  'Electronics and Communication Engineering': 'ECE',
  'Information Technology': 'IT',
  'Mechanical Engineering': 'MECH',
  'Electrical Engineering': 'EEE',
  'Civil Engineering': 'CIVIL',
};

export function departmentCode(name: string): string {
  return (
    DEPARTMENT_CODES[name] ??
    name
      .split(/\s+/)
      .filter((word) => /^[A-Z]/.test(word))
      .map((word) => word[0])
      .join('')
      .toUpperCase()
  );
}

@Injectable({ providedIn: 'root' })
export class Catalog {
  private readonly departmentsResource = httpResource<Department[]>(() => `${API}/department/all`, {
    defaultValue: [],
  });
  private readonly yearsResource = httpResource<Year[]>(() => `${API}/year/all`, {
    defaultValue: [],
  });
  private readonly semestersResource = httpResource<Semester[]>(() => `${API}/semester/all`, {
    defaultValue: [],
  });

  readonly departments = computed<Segment[]>(() =>
    this.departmentsResource.value().map((d) => ({
      id: d.id,
      code: departmentCode(d.name),
      name: d.name,
    })),
  );

  readonly years = computed<Segment[]>(() =>
    this.yearsResource.value().map((y) => ({
      id: y.id,
      code: y.value.toUpperCase(),
      name: `Year ${y.value}`,
    })),
  );

  readonly semesters = computed<Segment[]>(() =>
    this.semestersResource.value().map((s) => ({
      id: s.id,
      code: s.name.toUpperCase(),
      name: `Semester ${s.name}`,
    })),
  );

  readonly loading = computed(
    () =>
      this.departmentsResource.isLoading() ||
      this.yearsResource.isLoading() ||
      this.semestersResource.isLoading(),
  );

  /** True when the reference data could not be loaded at all. */
  readonly unavailable = computed(
    () => !this.loading() && this.departments().length === 0 && this.years().length === 0,
  );

  /**
   * Turn URL segments into a resolved address. Returns null if any segment is
   * missing or names something that does not exist — callers treat that as
   * "address not found" rather than distinguishing the two cases.
   */
  resolve(
    departmentCode: string | null,
    yearCode: string | null,
    semesterCode: string | null,
  ): Address | null {
    const department = bySlug(this.departments(), departmentCode);
    const year = bySlug(this.years(), yearCode);
    const semester = bySlug(this.semesters(), semesterCode);
    return department && year && semester ? { department, year, semester } : null;
  }
}

/** Match one URL segment against a list of choices, case-insensitively. */
export function bySlug(segments: Segment[], code: string | null | undefined): Segment | undefined {
  if (!code) return undefined;
  const wanted = code.toUpperCase();
  return segments.find((segment) => segment.code === wanted);
}
