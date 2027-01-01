/**
 * FN-135 Firestore payload and saved-report parsing.
 * Writes go to `fn135_records`. Employee Profile still reads the employees array.
 */

import { createEmptyResult, type EmpResult, type FollowUpCode } from '../components/trainer/fn135Data';

export interface Fn135EmployeeRow {
  name: string;
  id: string;
  department: string;
  shift: string;
  passed: boolean | undefined;
  comments: string;
  hasSignature: boolean;
}

export interface Fn135FirestorePayload {
  recordId: string;
  createdAt: string;
  trainerName: string;
  trainerId: string;
  documentNumber: string;
  partNumber: string;
  description: string;
  processes: string[];
  hireDate: string;
  trainingStartDate: string;
  trainingDate: string;
  followUpCode: string;
  followUpClosed: boolean;
  result: EmpResult | null;
  trainerSig: string;
  traineeSig: string;
  employees: Fn135EmployeeRow[];
  trainerHasSignature: boolean;
}

export interface Fn135SubmitInput {
  trainer: Record<string, string>;
  topic: { type: string; documentNumber: string; description: string; partNumber: string };
  processes?: string[];
  employees: Record<string, string>[];
  results: { passed: boolean; comments: string }[];
  trainerSignature: string;
  operatorSignatures: string[];
  report?: {
    hireDate?: string;
    trainingStartDate?: string;
    trainingDate?: string;
    followUpCode?: string;
    followUpLabel?: string;
    followUpMeaning?: string;
    result?: EmpResult | null;
    items?: unknown;
    performance?: EmpResult['performance'];
    recordId?: string;
    traineeName?: string;
    traineeId?: string;
    trainerName?: string;
    trainerId?: string;
    partNumber?: string;
    description?: string;
    documents?: string;
    processes?: string[];
    trainerSig?: string;
    traineeSig?: string;
  };
}

export interface Fn135SavedRecord {
  id: string;
  recordId: string;
  createdAt: string;
  trainerName: string;
  trainerId: string;
  documentNumber: string;
  partNumber: string;
  description: string;
  processes: string[];
  hireDate: string;
  trainingStartDate: string;
  trainingDate: string;
  followUpCode: string;
  followUpClosed: boolean;
  followUpClosedAt: string;
  followUpClosedNote: string;
  pdfUrl: string;
  trainerSig: string;
  traineeSig: string;
  traineeName: string;
  traineeId: string;
  result: EmpResult;
}

export interface Fn135ReportView {
  recordId: string;
  traineeName: string;
  traineeId: string;
  trainerName: string;
  trainerId: string;
  hireDate: string;
  trainingStartDate: string;
  trainingDate: string;
  partNumber: string;
  description: string;
  documents: string;
  processes: string[];
  result: EmpResult;
  trainerSig: string;
  traineeSig: string;
}

function asString(value: unknown): string {
  if (value == null) return '';
  return String(value);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function newFn135RecordId(now = Date.now(), suffix = Math.random().toString(36).slice(2, 6).toUpperCase()): string {
  return `FN135-${now}-${suffix}`;
}

/** Build the Firestore document Live writes, without the server timestamp. */
export function buildFn135FirestoreRecord(
  data: Fn135SubmitInput,
  recordId: string,
  createdAt = new Date().toISOString(),
): Fn135FirestorePayload {
  const report = data.report || {};
  const followUpCode = String(report.followUpCode || '');
  return {
    recordId,
    createdAt,
    trainerName: `${data.trainer.first_name} ${data.trainer.last_name}`,
    trainerId: data.trainer.employee_number,
    documentNumber: data.topic.documentNumber,
    partNumber: data.topic.partNumber,
    description: data.topic.description || '',
    processes: data.processes || [],
    hireDate: String(report.hireDate || ''),
    trainingStartDate: String(report.trainingStartDate || ''),
    trainingDate: String(report.trainingDate || new Date().toISOString().slice(0, 10)),
    followUpCode,
    followUpClosed: followUpCode !== 'NI',
    result: report.result || null,
    trainerSig: data.trainerSignature || '',
    traineeSig: data.operatorSignatures?.[0] || '',
    employees: data.employees.map((employee, index) => ({
      name: `${employee.first_name} ${employee.last_name}`,
      id: employee.employee_number,
      department: employee.department,
      shift: employee.shift,
      passed: data.results[index]?.passed,
      comments: data.results[index]?.comments,
      hasSignature: !!data.operatorSignatures[index],
    })),
    trainerHasSignature: !!data.trainerSignature,
  };
}

export function withoutSignatureImages(record: Fn135FirestorePayload): Fn135FirestorePayload {
  return { ...record, trainerSig: '', traineeSig: '' };
}

function parseResult(resultValue: unknown, comments: unknown): EmpResult {
  const empty = createEmptyResult();
  let parsed: Record<string, unknown> | null = asRecord(resultValue);
  if (!parsed && typeof comments === 'string' && comments.trim().startsWith('{')) {
    try {
      parsed = asRecord(JSON.parse(comments));
    } catch {
      parsed = null;
    }
  }
  if (!parsed) return empty;

  const followUp = asRecord(parsed.followUp) ?? {};
  const performance = asRecord(parsed.performance) ?? {};
  return {
    checklist: Array.isArray(parsed.checklist) ? parsed.checklist as EmpResult['checklist'] : empty.checklist,
    followUp: {
      passed: typeof followUp.passed === 'boolean' ? followUp.passed : null,
      notes: asString(followUp.notes),
      checklist: Array.isArray(followUp.checklist) ? followUp.checklist as EmpResult['checklist'] : empty.followUp.checklist,
    },
    followUpCode: (asString(parsed.followUpCode) || '') as FollowUpCode,
    performance: {
      attitude: (asString(performance.attitude) || '') as EmpResult['performance']['attitude'],
      teachable: (asString(performance.teachable) || '') as EmpResult['performance']['teachable'],
      competent: (asString(performance.competent) || '') as EmpResult['performance']['competent'],
      fiveS: (asString(performance.fiveS) || '') as EmpResult['performance']['fiveS'],
      language: (asString(performance.language) || '') as EmpResult['performance']['language'],
    },
    overallPassed: typeof parsed.overallPassed === 'boolean' ? parsed.overallPassed : null,
  };
}

export function parseFn135SavedRecord(id: string, data: Record<string, unknown>): Fn135SavedRecord {
  const employee = (Array.isArray(data.employees) ? data.employees : [])[0];
  const employeeRecord = asRecord(employee) ?? {};
  const result = parseResult(data.result, employeeRecord.comments);
  const followUpCode = asString(data.followUpCode) || result.followUpCode || '';
  let comments: Record<string, unknown> = {};
  try {
    if (typeof employeeRecord.comments === 'string' && employeeRecord.comments.trim().startsWith('{')) {
      comments = asRecord(JSON.parse(employeeRecord.comments)) ?? {};
    }
  } catch {
    comments = {};
  }
  const hireDate = asString(data.hireDate) || asString(comments.hireDate);
  const trainingStartDate = asString(data.trainingStartDate) || asString(comments.trainingStartDate);
  const createdAt = asString(data.createdAt);
  const trainingDate = asString(data.trainingDate) || createdAt || trainingStartDate;

  return {
    id,
    recordId: asString(data.recordId),
    createdAt,
    trainerName: asString(data.trainerName),
    trainerId: asString(data.trainerId),
    documentNumber: asString(data.documentNumber),
    partNumber: asString(data.partNumber),
    description: asString(data.description),
    processes: Array.isArray(data.processes) ? data.processes.map(asString) : [],
    hireDate,
    trainingStartDate,
    trainingDate,
    followUpCode,
    followUpClosed: data.followUpClosed === true || followUpCode !== 'NI',
    followUpClosedAt: asString(data.followUpClosedAt),
    followUpClosedNote: asString(data.followUpClosedNote),
    pdfUrl: asString(data.pdfUrl),
    trainerSig: asString(data.trainerSig),
    traineeSig: asString(data.traineeSig) || asString(employeeRecord.traineeSig),
    traineeName: asString(employeeRecord.name),
    traineeId: asString(employeeRecord.id),
    result: { ...result, followUpCode: followUpCode as FollowUpCode },
  };
}

export function toFn135ReportView(record: Fn135SavedRecord): Fn135ReportView {
  return {
    recordId: record.recordId,
    traineeName: record.traineeName,
    traineeId: record.traineeId,
    trainerName: record.trainerName,
    trainerId: record.trainerId,
    hireDate: record.hireDate,
    trainingStartDate: record.trainingStartDate,
    trainingDate: record.trainingDate || record.createdAt || record.trainingStartDate,
    partNumber: record.partNumber,
    description: record.description,
    documents: record.documentNumber,
    processes: record.processes,
    result: record.result,
    trainerSig: record.trainerSig,
    traineeSig: record.traineeSig,
  };
}

export function needsFollowUp(record: Pick<Fn135SavedRecord, 'followUpCode' | 'followUpClosed'>): boolean {
  return record.followUpCode === 'NI' && !record.followUpClosed;
}
