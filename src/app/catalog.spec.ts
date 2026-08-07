import { describe, expect, it } from 'vitest';
import { bySlug, departmentCode } from './catalog';
import {
  FileItem,
  ROLE_RANK,
  extensionOf,
  formatSize,
  groupFiles,
  scoreOf,
  voteOf,
} from './api';

describe('departmentCode', () => {
  it('uses the code students actually say, not the initials', () => {
    expect(departmentCode('Mechanical Engineering')).toBe('MECH');
    expect(departmentCode('Civil Engineering')).toBe('CIVIL');
    expect(departmentCode('Electrical Engineering')).toBe('EEE');
  });

  it('falls back to initials for a department added later', () => {
    expect(departmentCode('Aerospace Engineering')).toBe('AE');
    expect(departmentCode('Artificial Intelligence and Data Science')).toBe('AIDS');
  });
});

describe('bySlug', () => {
  const segments = [{ id: 3, code: 'III', name: 'Year III' }];

  it('matches regardless of the case typed in the URL', () => {
    expect(bySlug(segments, 'iii')?.id).toBe(3);
  });

  it('returns undefined for a missing or unknown segment', () => {
    expect(bySlug(segments, null)).toBeUndefined();
    expect(bySlug(segments, 'IX')).toBeUndefined();
  });
});

describe('formatSize', () => {
  it('reports sizes a person can read', () => {
    expect(formatSize(512)).toBe('512 B');
    expect(formatSize(1264)).toBe('1.2 KB');
    expect(formatSize(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatSize(120 * 1024 * 1024)).toBe('120 MB');
  });
});

describe('extensionOf', () => {
  it('reads the extension, and copes without one', () => {
    expect(extensionOf('Unit 3 - Network Theorems.PDF')).toBe('pdf');
    expect(extensionOf('lab-manual')).toBe('file');
  });
});

describe('groupFiles', () => {
  /** Only the fields the grouping reads; the rest of FileItem is irrelevant. */
  const named = (id: number, name: string) => ({ id, name }) as FileItem;
  const theory = { hasLab: false };
  const withLab = { hasLab: true };

  it('reads the unit out of the name, however it is punctuated', () => {
    const groups = groupFiles(
      [
        named(1, 'Unit 3 — Deadlocks handwritten notes.pdf'),
        named(2, 'UNIT-1 Process Management.pdf'),
        named(3, 'unit : 2 CPU scheduling.pdf'),
        named(4, 'Unit4 memory.pdf'),
      ],
      theory,
    );
    expect(groups.map((g) => g.label)).toEqual(['Unit 1', 'Unit 2', 'Unit 3', 'Unit 4']);
  });

  it('puts coursefiles first, before unit 1', () => {
    const groups = groupFiles(
      [named(1, 'Unit 1 notes.pdf'), named(2, 'CSE coursefile R20.pdf')],
      theory,
    );
    expect(groups.map((g) => g.label)).toEqual(['Coursefiles', 'Unit 1']);
  });

  it('puts anything unrecognised in Other files, last', () => {
    const groups = groupFiles(
      [named(1, 'Previous question papers 2019-2024.pdf'), named(2, 'Unit 2 notes.pdf')],
      theory,
    );
    expect(groups.map((g) => g.label)).toEqual(['Unit 2', 'Other files']);
    expect(groups[1].files.map((f) => f.id)).toEqual([1]);
  });

  it('does not invent a unit from a year or a longer run of digits', () => {
    const groups = groupFiles(
      [named(1, 'Unit 20 syllabus.pdf'), named(2, 'unittest guide.pdf')],
      theory,
    );
    expect(groups.map((g) => g.label)).toEqual(['Other files']);
  });

  it('only offers a Lab group to a subject that has a lab', () => {
    const files = [named(1, 'OS Lab Manual R20.docx')];
    expect(groupFiles(files, withLab).map((g) => g.label)).toEqual(['Lab']);
    // No lab on this subject, so the same file is just an unrecognised one.
    expect(groupFiles(files, theory).map((g) => g.label)).toEqual(['Other files']);
  });

  it('sends lab material to Lab rather than to its unit, as Flask did', () => {
    const files = [named(1, 'Unit 2 lab record format.pdf')];
    expect(groupFiles(files, withLab).map((g) => g.label)).toEqual(['Lab']);
    expect(groupFiles(files, theory).map((g) => g.label)).toEqual(['Unit 2']);
  });

  it('orders the groups coursefiles, units, lab, other', () => {
    const groups = groupFiles(
      [
        named(1, 'Loose scan.pdf'),
        named(2, 'Unit 2 notes.pdf'),
        named(3, 'Lab manual.pdf'),
        named(4, 'Coursefile.pdf'),
        named(5, 'Unit 1 notes.pdf'),
      ],
      withLab,
    );
    expect(groups.map((g) => g.label)).toEqual([
      'Coursefiles',
      'Unit 1',
      'Unit 2',
      'Lab',
      'Other files',
    ]);
  });

  it('reports no groups for no files', () => {
    expect(groupFiles([], withLab)).toEqual([]);
  });
});


describe('ROLE_RANK', () => {
  it('ranks a maintainer above a regular and below a moderator', () => {
    expect(ROLE_RANK.regular).toBeLessThan(ROLE_RANK.maintainer);
    expect(ROLE_RANK.maintainer).toBeLessThan(ROLE_RANK.moderator);
    expect(ROLE_RANK.moderator).toBeLessThan(ROLE_RANK.admin);
  });

  it('lets everyone above a maintainer upload, which is what the gate reads', () => {
    const canUpload = (role: keyof typeof ROLE_RANK) => ROLE_RANK[role] >= ROLE_RANK.maintainer;
    expect(canUpload('regular')).toBe(false);
    expect(canUpload('maintainer')).toBe(true);
    expect(canUpload('moderator')).toBe(true);
    expect(canUpload('admin')).toBe(true);
  });
});

describe('voteOf and scoreOf', () => {
  const item = { upvotedBy: [1, 2, 4], downvotedBy: [5] };

  it('reports which way an account voted, if at all', () => {
    expect(voteOf(item, 1)).toBe('up');
    expect(voteOf(item, 5)).toBe('down');
    expect(voteOf(item, 3)).toBeNull();
  });

  it('scores the difference, not the total', () => {
    expect(scoreOf(item)).toBe(2);
    expect(scoreOf({ upvotedBy: [], downvotedBy: [1, 2] })).toBe(-2);
    expect(scoreOf({ upvotedBy: [], downvotedBy: [] })).toBe(0);
  });
});
