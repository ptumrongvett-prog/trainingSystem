import { describe, expect, it } from 'vitest';
import {
  collectPartNumbers,
  formatGroupedDoc,
  groupMasterDocs,
  matchDocsForPart,
  parseMasterDocs,
  partMatchesDocString,
  type MasterDoc,
} from './fn135MasterDocs';

const parkAssist: MasterDoc = {
  docId: 'RI_QA003',
  status: 'Active',
  title: 'Park Assist',
  customer: 'Tesla Motors',
  partNumber: '1045826-00-*',
  partDescription: 'Park Assist Retainer, S11',
  partNumber2: '',
  latestRev: 'B',
  docType: 'RI_QA',
  driveLink: 'https://example.com/qa',
};

describe('partMatchesDocString', () => {
  it('matches wildcards, THRU ranges, and slash ranges used on MasterDocs', () => {
    expect(partMatchesDocString('1045826-00-A', '1045826-00-*')).toBe(true);
    expect(partMatchesDocString('2045100', '2045100 THRU 2045199')).toBe(true);
    expect(partMatchesDocString('2045150', '2045100/199')).toBe(true);
    expect(partMatchesDocString('999', '1045826-00-*')).toBe(false);
  });
});

describe('parseMasterDocs', () => {
  it('keeps active rows and accepts either sheet headers or JSON keys', () => {
    const docs = parseMasterDocs([
      { 'Doc #': 'WI-246a', Status: 'Active', Title: 'Pack', 'Part Number': '111', 'Latest Rev': 'D' },
      { docId: 'WI-OLD', status: 'Obsolete', partNumber: '111' },
      { docId: '#REF!', status: 'Active' },
    ]);
    expect(docs).toHaveLength(1);
    expect(docs[0].docId).toBe('WI-246a');
  });
});

describe('matchDocsForPart', () => {
  it('merges MasterDocs with WI/QL rows and groups WI letter revisions', () => {
    const matched = matchDocsForPart(
      '1045826-00-A',
      [parkAssist],
      [{ STATUS: 'active', 'WI#': 'WI-246a', 'Part Number (1)': '1045826-00-A', 'Work Instruction Title': 'Pack A', 'Latest Rev': 'D' },
        { STATUS: 'active', 'WI#': 'WI-246b', 'Part Number (1)': '1045826-00-A', 'Work Instruction Title': 'Pack B', 'Latest Rev': 'D' }],
      [{ Status: 'active', 'Quality Alert #': 'QL-9', 'Part#': '1045826-00-*', Reason: 'Flash' }],
    );
    expect(matched.map(doc => doc.docId).sort()).toEqual(['QL-9', 'RI_QA003', 'WI-246a', 'WI-246b']);
    const grouped = groupMasterDocs(matched);
    const wi = grouped.find(doc => doc.key === 'WI-246');
    expect(wi?.displayId).toBe('WI-246a,b');
    expect(formatGroupedDoc(wi!)).toBe('WI-246a,b · Rev D');
  });
});

describe('collectPartNumbers', () => {
  it('includes MasterDocs part numbers and skips All-parts rows', () => {
    const parts = collectPartNumbers(
      [],
      [],
      [],
      [{ part: 'DB-1', desc: 'From DB' }],
      [parkAssist, { ...parkAssist, docId: 'ALL', partNumber: 'All Parts', partNumber2: '' }],
    );
    expect(parts).toContain('1045826-00-*');
    expect(parts).toContain('DB-1');
    expect(parts).not.toContain('All Parts');
  });
});
