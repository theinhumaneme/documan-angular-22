import { describe, expect, it } from 'vitest';
import { bySlug, departmentCode } from './catalog';
import {
  FileItem,
  ROLE_RANK,
  SearchCriteria,
  extensionOf,
  formatSize,
  groupFiles,
  parseKind,
  parsePage,
  parseSort,
  scoreOf,
  searchRequestParams,
  sortItems,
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

describe('sortItems', () => {
  /** Only the three fields the ordering reads. */
  const item = (id: number, day: string, up: number, down = 0) => ({
    id,
    dateCreated: `2026-03-${day}T09:00:00Z`,
    upvoteCount: up,
    downvoteCount: down,
  });

  const ids = <T extends { id: number }>(items: T[]) => items.map((i) => i.id);

  it('puts the newest first when ordering by recent', () => {
    const items = [item(1, '02', 0), item(2, '09', 0), item(3, '05', 0)];
    expect(ids(sortItems(items, 'recent'))).toEqual([2, 3, 1]);
  });

  it('ranks by net score, not raw upvotes, so the order matches the number shown', () => {
    // 12 upvotes and 11 down is +1: below a quiet +3, however loud the thread.
    const items = [item(1, '01', 12, 11), item(2, '01', 3, 0), item(3, '01', 0, 4)];
    expect(ids(sortItems(items, 'top'))).toEqual([2, 1, 3]);
  });

  it('breaks a tie on score with the newer item', () => {
    const items = [item(1, '02', 5), item(2, '08', 5), item(3, '04', 5)];
    expect(ids(sortItems(items, 'top'))).toEqual([2, 3, 1]);
  });

  it("leaves the caller's list alone", () => {
    const items = [item(1, '02', 0), item(2, '09', 0)];
    sortItems(items, 'recent');
    expect(ids(items)).toEqual([1, 2]);
  });

  it('copes with nothing to sort', () => {
    expect(sortItems([], 'top')).toEqual([]);
  });
});

describe('search criteria', () => {
  const criteria = (over: Partial<SearchCriteria> = {}): SearchCriteria => ({
    q: 'deadlocks',
    type: null,
    kind: 'any',
    sort: 'relevance',
    page: 1,
    ...over,
  });

  describe('parsePage', () => {
    it('reads a page number', () => {
      expect(parsePage('3')).toBe(3);
    });

    it('falls back to the first page rather than producing a negative offset', () => {
      // '0' and '-2' would each page backwards off the front of the results.
      for (const bad of [undefined, '', '0', '-2', 'two', '1.5', 'NaN']) {
        expect(parsePage(bad)).toBe(1);
      }
    });
  });

  describe('parseSort', () => {
    it('reads the four orders', () => {
      expect(parseSort('newest')).toBe('newest');
      expect(parseSort('largest')).toBe('largest');
      expect(parseSort('starred')).toBe('starred');
      expect(parseSort('relevance')).toBe('relevance');
    });

    it('falls back to relevance for anything it does not know', () => {
      expect(parseSort(undefined)).toBe('relevance');
      expect(parseSort('oldest')).toBe('relevance');
    });
  });

  describe('parseKind', () => {
    it('reads lab and theory, and treats anything else as either', () => {
      expect(parseKind('lab')).toBe('lab');
      expect(parseKind('theory')).toBe('theory');
      expect(parseKind(undefined)).toBe('any');
      expect(parseKind('practical')).toBe('any');
    });
  });

  describe('searchRequestParams', () => {
    it('maps each sort to the attribute the index is sorted on', () => {
      expect(searchRequestParams(criteria({ sort: 'newest' }), 20)['sort']).toBe(
        'dateCreated:desc',
      );
      expect(searchRequestParams(criteria({ sort: 'largest' }), 20)['sort']).toBe('size:desc');
      expect(searchRequestParams(criteria({ sort: 'starred' }), 20)['sort']).toBe(
        'favouriteCount:desc',
      );
    });

    it('omits every default rather than spelling it out', () => {
      // Relevance, page 1, no type and either kind are all "no opinion", and the
      // server already means that when the parameter is absent.
      const params = searchRequestParams(criteria(), 20);
      expect(Object.keys(params).sort()).toEqual(['q', 'size']);
    });

    it('turns kind into the flag the API takes, and asks for neither when either will do', () => {
      expect(searchRequestParams(criteria({ kind: 'lab' }), 20)['lab']).toBe(true);
      expect(searchRequestParams(criteria({ kind: 'theory' }), 20)['theory']).toBe(true);
      const either = searchRequestParams(criteria({ kind: 'any' }), 20);
      expect('lab' in either).toBe(false);
      expect('theory' in either).toBe(false);
    });

    it('counts pages from one for the reader and from zero on the wire', () => {
      expect(searchRequestParams(criteria({ page: 3 }), 20)['page']).toBe(2);
      expect('page' in searchRequestParams(criteria({ page: 1 }), 20)).toBe(false);
    });

    it('carries the address and the file type when they are set', () => {
      const params = searchRequestParams(
        criteria({ type: 'pdf', departmentId: 1, yearId: 3, semesterId: 2 }),
        20,
      );
      expect(params).toMatchObject({
        extension: 'pdf',
        departmentId: 1,
        yearId: 3,
        semesterId: 2,
      });
    });

    it('drops an empty query, so filters alone are a valid search', () => {
      const params = searchRequestParams(criteria({ q: '  ', type: 'pdf' }), 20);
      expect('q' in params).toBe(false);
      expect(params['extension']).toBe('pdf');
    });
  });
});

describe('scoreOf', () => {
  // Which way *you* voted is no longer readable from the item: the server sends
  // tallies, and the reader's own vote comes from Community.myVoteOnPost.
  it('scores the difference, not the total', () => {
    expect(scoreOf({ upvoteCount: 3, downvoteCount: 1 })).toBe(2);
    expect(scoreOf({ upvoteCount: 0, downvoteCount: 2 })).toBe(-2);
    expect(scoreOf({ upvoteCount: 0, downvoteCount: 0 })).toBe(0);
  });
});
