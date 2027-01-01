/**
 * Saved FN-135 reports in Firestore `fn135_records`.
 * Follow-up close writes only the close fields on an existing record.
 */
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebaseConfig';
import { parseFn135SavedRecord, type Fn135SavedRecord } from '../lib/fn135Record';

export async function loadFn135Reports(): Promise<Fn135SavedRecord[]> {
  const records = collection(db, 'fn135_records');
  try {
    const snap = await getDocs(query(records, orderBy('createdAt', 'desc'), limit(500)));
    return snap.docs.map(item => parseFn135SavedRecord(item.id, item.data() as Record<string, unknown>));
  } catch {
    const snap = await getDocs(records);
    return snap.docs
      .map(item => parseFn135SavedRecord(item.id, item.data() as Record<string, unknown>))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }
}

export async function loadFn135ReportById(recordId: string): Promise<Fn135SavedRecord | null> {
  if (!recordId) return null;
  const snap = await getDocs(query(collection(db, 'fn135_records'), where('recordId', '==', recordId), limit(1)));
  if (snap.empty) return null;
  const item = snap.docs[0];
  return parseFn135SavedRecord(item.id, item.data() as Record<string, unknown>);
}

export async function closeFn135FollowUp(docId: string, note = ''): Promise<void> {
  await updateDoc(doc(db, 'fn135_records', docId), {
    followUpClosed: true,
    followUpClosedAt: new Date().toISOString(),
    followUpClosedNote: note,
  });
}
