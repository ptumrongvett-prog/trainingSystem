import { describe, expect, it } from 'vitest';
import { createEmptyResult } from '../components/trainer/fn135Data';
import {
  buildFn135FirestoreRecord,
  needsFollowUp,
  parseFn135SavedRecord,
  withoutSignatureImages,
  type Fn135SubmitInput,
} from './fn135Record';
import { standaloneFn135Path } from './authAccess';

const trainer = { first_name: 'Jose', last_name: 'Alvarez', employee_number: '1001' };
const trainee = {
  first_name: 'Maria',
  last_name: 'Carrera',
  employee_number: '6876',
  department: 'Operator',
  shift: '1',
};

function submission(overrides: Partial<Fn135SubmitInput> = {}): Fn135SubmitInput {
  const result = createEmptyResult();
  result.followUpCode = 'NI';
  result.checklist[0] = { passed: true, notes: 'ok' };
  return {
    trainer,
    topic: {
      type: 'FN135',
      documentNumber: 'WI-246a,b · Rev D',
      description: 'Park Assist Retainer',
      partNumber: '1045826-00-A',
    },
    processes: ['Packaging', 'Work Instructions'],
    employees: [trainee],
    results: [{ passed: false, comments: JSON.stringify({ checklist: result.checklist, followUpCode: 'NI' }) }],
    trainerSignature: 'data:image/png;base64,TRAINER',
    operatorSignatures: ['data:image/png;base64,TRAINEE'],
    report: {
      hireDate: '2024-03-01',
      trainingStartDate: '2026-11-20',
      trainingDate: '2026-11-23',
      followUpCode: 'NI',
      result,
    },
    ...overrides,
  };
}

describe('buildFn135FirestoreRecord', () => {
  it('writes the Live fn135_records shape, including signature data URLs', () => {
    const record = buildFn135FirestoreRecord(submission(), 'FN135-1-ABCD', '2026-11-23T18:00:00.000Z');
    expect(record).toMatchObject({
      recordId: 'FN135-1-ABCD',
      createdAt: '2026-11-23T18:00:00.000Z',
      trainerName: 'Jose Alvarez',
      trainerId: '1001',
      documentNumber: 'WI-246a,b · Rev D',
      partNumber: '1045826-00-A',
      description: 'Park Assist Retainer',
      processes: ['Packaging', 'Work Instructions'],
      hireDate: '2024-03-01',
      trainingStartDate: '2026-11-20',
      trainingDate: '2026-11-23',
      followUpCode: 'NI',
      followUpClosed: false,
      trainerSig: 'data:image/png;base64,TRAINER',
      traineeSig: 'data:image/png;base64,TRAINEE',
      trainerHasSignature: true,
    });
    expect(record.employees).toEqual([{
      name: 'Maria Carrera',
      id: '6876',
      department: 'Operator',
      shift: '1',
      passed: false,
      comments: expect.stringContaining('followUpCode'),
      hasSignature: true,
    }]);
    expect(record.result?.followUpCode).toBe('NI');
  });

  it('marks follow-up closed unless the code is NI', () => {
    const nf = submission({ report: { followUpCode: 'NF', result: createEmptyResult() } });
    expect(buildFn135FirestoreRecord(nf, 'FN135-2').followUpClosed).toBe(true);
    const blank = submission({ report: { followUpCode: '', result: createEmptyResult() } });
    expect(buildFn135FirestoreRecord(blank, 'FN135-3').followUpClosed).toBe(true);
  });

  it('can drop signature images for the Firestore retry path', () => {
    const record = withoutSignatureImages(buildFn135FirestoreRecord(submission(), 'FN135-4'));
    expect(record.trainerSig).toBe('');
    expect(record.traineeSig).toBe('');
    expect(record.trainerHasSignature).toBe(true);
  });
});

describe('parseFn135SavedRecord', () => {
  it('reads Live fields and falls back to comments JSON for older rows', () => {
    const parsed = parseFn135SavedRecord('doc-1', {
      recordId: 'FN135-OLD',
      createdAt: '2026-10-01T12:00:00.000Z',
      trainerName: 'Jose Alvarez',
      trainerId: '1001',
      documentNumber: 'WI-1',
      partNumber: '123',
      employees: [{
        name: 'Maria Carrera',
        id: '6876',
        comments: JSON.stringify({
          followUpCode: 'NI',
          hireDate: '2024-03-01',
          trainingStartDate: '2026-09-30',
          checklist: [{ passed: true, notes: '' }],
        }),
      }],
    });
    expect(parsed.followUpCode).toBe('NI');
    expect(parsed.followUpClosed).toBe(false);
    expect(parsed.hireDate).toBe('2024-03-01');
    expect(parsed.traineeId).toBe('6876');
    expect(needsFollowUp(parsed)).toBe(true);
  });

  it('treats an NI record as closed after followUpClosed is written', () => {
    const parsed = parseFn135SavedRecord('doc-2', {
      recordId: 'FN135-NEW',
      followUpCode: 'NI',
      followUpClosed: true,
      pdfUrl: 'https://example.com/fn135.pdf',
      trainerSig: 'data:image/png;base64,AAA',
      traineeSig: 'data:image/png;base64,BBB',
      employees: [{ name: 'Pat', id: '1' }],
    });
    expect(needsFollowUp(parsed)).toBe(false);
    expect(parsed.pdfUrl).toBe('https://example.com/fn135.pdf');
    expect(parsed.trainerSig.startsWith('data:image/png')).toBe(true);
  });
});

describe('standalone FN-135 routes', () => {
  it('keeps the Live form and reports paths public', () => {
    expect(standaloneFn135Path('/FN135')).toBe('/FN135');
    expect(standaloneFn135Path('/FN135/reports')).toBe('/FN135/reports');
    expect(standaloneFn135Path('/FN135/reports/')).toBe('/FN135/reports');
    expect(standaloneFn135Path('/')).toBeNull();
  });
});
