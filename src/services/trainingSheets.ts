/**
 * trainingSheets.ts — Read training data from Google Sheets CSV + POST to GAS + Firestore
 */
import { db } from './firebaseConfig';
import { collection, addDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { parseMasterDocs, type MasterDoc } from '../lib/fn135MasterDocs';
import {
  buildFn135FirestoreRecord,
  newFn135RecordId,
  withoutSignatureImages,
  type Fn135SubmitInput,
} from '../lib/fn135Record';

const TRAINING_SHEET_ID = '1lebYzX9dI7cs6L8yk43pwmvXGXSBIU359uqiePcO5BQ';

/**
 * Live FN-135 Apps Script web app. Not a secret; override with VITE_TRAINING_GAS_URL.
 * Documented default matches the URL the Live bundle sets when the form mounts.
 */
export const DEFAULT_FN135_GAS_URL =
  'https://script.google.com/macros/s/AKfycbwU0-wAwrl-iKYc01iYx281XwEoHbZ0W3qPhJrEmU4CMtriDOEECyf0U7FYjtQndlHx/exec';

let GAS_URL = '';

export function setGasUrl(url: string) { GAS_URL = url; }

export function fn135GasUrl(): string {
  return GAS_URL || import.meta.env.VITE_TRAINING_GAS_URL || DEFAULT_FN135_GAS_URL;
}

function parseCSV(csv: string): Record<string, string>[] {
  const lines = csv.split('\n').filter(l => l.trim());
  if (lines.length < 2) return [];

  const parseRow = (line: string): string[] => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') { current += '"'; i++; }
        else if (ch === '"') { inQuotes = false; }
        else { current += ch; }
      } else {
        if (ch === '"') { inQuotes = true; }
        else if (ch === ',') { cells.push(current.trim()); current = ''; }
        else if (ch !== '\r') { current += ch; }
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const headers = parseRow(lines[0]);
  return lines.slice(1).map(line => {
    const cells = parseRow(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => { obj[h] = cells[i] || ''; });
    return obj;
  });
}

async function fetchSheetCSV(sheet: string, range?: string): Promise<Record<string, string>[]> {
  const rangeParam = range ? `&range=${range}` : '';
  const url = `https://docs.google.com/spreadsheets/d/${TRAINING_SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheet)}${rangeParam}&_t=${Date.now()}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${sheet}`);
  const csv = await res.text();
  return parseCSV(csv);
}

export async function fetchEmployees() {
  return fetchSheetCSV('Employee');
}

export async function fetchActiveWI() {
  const data = await fetchSheetCSV('FN199_WI');
  return data.filter(r => (r['STATUS'] || '').toLowerCase() === 'active');
}

export async function fetchActiveQL() {
  const data = await fetchSheetCSV('FN203_QL');
  return data.filter(r => (r['Status'] || '').toLowerCase() === 'active');
}

export async function fetchActiveIC() {
  const data = await fetchSheetCSV('FN310_IC');
  return data.filter(r => (r['STATUS'] || '').toLowerCase() === 'active');
}

export async function fetchPartDescriptions(): Promise<{ part: string; desc: string }[]> {
  try {
    const rows = await fetchSheetCSV('DB');
    const parts: { part: string; desc: string }[] = [];
    const seen: Record<string, boolean> = {};
    for (const row of rows) {
      const keys = Object.keys(row);
      const partKey = keys.find(key => key.trim().toLowerCase().startsWith('part#')) || keys[0];
      const descKey = keys.find(key => key.trim().toLowerCase().startsWith('desc')) || keys[1];
      const part = (row[partKey] || '').trim();
      const desc = (descKey && row[descKey] || '').trim();
      if (part && !seen[part]) {
        seen[part] = true;
        parts.push({ part, desc });
      }
    }
    if (parts.length) return parts;
  } catch { /* fall through to Apps Script */ }

  const gasUrl = fn135GasUrl();
  if (!gasUrl) return [];
  try {
    const res = await fetch(gasUrl + '?action=parts');
    return res.ok ? await res.json() : [];
  } catch { return []; }
}

/** MasterDocs sheet tab first, then the hosted /masterDocs.json fallback. */
export async function fetchMasterDocs(): Promise<MasterDoc[]> {
  try {
    const fromSheet = parseMasterDocs(await fetchSheetCSV('MasterDocs'));
    if (fromSheet.length > 0) return fromSheet;
  } catch { /* use the static fallback */ }

  try {
    const res = await fetch(`/masterDocs.json?t=${Date.now()}`);
    if (!res.ok) return [];
    const data: unknown = await res.json();
    if (Array.isArray(data) && data.length && data[0] && typeof data[0] === 'object' && 'docId' in data[0]) {
      return data as MasterDoc[];
    }
    if (Array.isArray(data)) return parseMasterDocs(data);
  } catch { /* no master docs */ }
  return [];
}

export type TrainingSubmission = Fn135SubmitInput;

export async function submitTrainingLog(data: TrainingSubmission): Promise<{ success: boolean; recordId?: string; pdfUrl?: string; error?: string }> {
  try {
    const recordId = newFn135RecordId();
    const record = {
      ...buildFn135FirestoreRecord(data, recordId),
      timestamp: serverTimestamp(),
    };

    let saved;
    try {
      saved = await addDoc(collection(db, 'fn135_records'), record);
    } catch {
      saved = await addDoc(collection(db, 'fn135_records'), {
        ...withoutSignatureImages(buildFn135FirestoreRecord(data, recordId)),
        timestamp: serverTimestamp(),
      });
    }

    const gasUrl = fn135GasUrl();
    if (gasUrl) {
      try {
        const res = await fetch(gasUrl, {
          method: 'POST',
          body: JSON.stringify({ action: 'save_training', recordId, ...data }),
        });
        const gasResult = await res.json();
        if (gasResult?.pdfUrl || gasResult?.recordId) {
          await updateDoc(doc(db, 'fn135_records', saved.id), {
            pdfUrl: gasResult.pdfUrl || '',
            sheetRecordId: gasResult.recordId || recordId,
          });
        }
        if (gasResult?.success !== false) {
          return { success: true, recordId, pdfUrl: gasResult.pdfUrl || '' };
        }
      } catch { /* GAS failed, but Firestore saved */ }
    }

    return { success: true, recordId };
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Unknown error';
    return { success: false, error: message };
  }
}
