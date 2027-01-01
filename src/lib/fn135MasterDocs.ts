/**
 * FN-135 master document matching.
 * Live loads the MasterDocs sheet tab, then falls back to /masterDocs.json,
 * and merges FN199_WI / FN203_QL rows for the selected part.
 */

export interface MasterDoc {
  docId: string;
  status: string;
  title: string;
  customer: string;
  partNumber: string;
  partDescription: string;
  partNumber2: string;
  latestRev: string;
  docType: string;
  driveLink: string;
}

export interface GroupedMasterDoc {
  key: string;
  displayId: string;
  title: string;
  latestRev: string;
  pageNote: string;
  docs: MasterDoc[];
}

function asString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

export function splitPartNumbers(value: string | undefined): string[] {
  if (!value) return [];
  return value.split(',').map(part => part.trim()).filter(Boolean);
}

/** Match a selected part against a document part string, including THRU, slash ranges, and wildcards. */
export function partMatchesDocString(targetPart: string, docString: string): boolean {
  if (!targetPart || !docString) return false;
  if (targetPart === docString) return true;
  if (docString.includes(targetPart)) return true;

  const cleanDoc = docString.toUpperCase().trim();
  const cleanTarget = targetPart.toUpperCase().trim();
  const baseNumber = (value: string) => parseInt(value.match(/^\d+/)?.[0] || '0', 10);
  const targetBase = baseNumber(cleanTarget);

  if (cleanDoc.includes(' THRU ')) {
    const parts = cleanDoc.split(' THRU ');
    const startBase = baseNumber(parts[0]);
    const endBase = baseNumber(parts[1]);
    if (startBase > 0 && endBase > 0 && targetBase >= startBase && targetBase <= endBase) return true;
  }

  const slashMatch = cleanDoc.match(/^(\d+)\/(\d+)(.*)$/);
  if (slashMatch) {
    const startBaseStr = slashMatch[1];
    const startBase = parseInt(startBaseStr, 10);
    const endBaseStr = slashMatch[2];
    const prefixLen = startBaseStr.length - endBaseStr.length;
    const endBaseFull = prefixLen > 0 ? startBaseStr.substring(0, prefixLen) + endBaseStr : endBaseStr;
    const endBase = parseInt(endBaseFull, 10);
    if (startBase > 0 && endBase > 0 && targetBase >= startBase && targetBase <= endBase) return true;
  }

  if (cleanDoc.includes('*')) {
    const prefix = cleanDoc.split('*')[0].trim();
    if (cleanTarget.startsWith(prefix)) return true;
  }

  return false;
}

export function normalizeDocId(docId: string): string {
  return docId.trim().toUpperCase().replace(/^RL[-_]/, 'RI_').replace(/^RI[-]/, 'RI_');
}

function wiFamily(docId: string): { family: string; letter: string } | null {
  const match = docId.trim().match(/^(WI[-_]\d+)([a-z])$/i);
  if (!match) return null;
  return { family: match[1].toUpperCase().replace('_', '-'), letter: match[2].toLowerCase() };
}

function isIcDoc(doc: MasterDoc): boolean {
  const id = doc.docId.trim().toUpperCase();
  return (doc.docType || '').toUpperCase() === 'IC' || id.startsWith('IC');
}

export function parseMasterDocRow(row: Record<string, unknown>): MasterDoc | null {
  const docId = asString(row['Doc #'] ?? row.docId);
  if (!docId || docId === '#REF!') return null;
  return {
    docId,
    status: asString(row.Status ?? row.status),
    title: asString(row.Title ?? row.title),
    customer: asString(row.Customer ?? row.customer),
    partNumber: asString(row['Part Number'] ?? row.partNumber),
    partDescription: asString(row['Part Description'] ?? row.partDescription),
    partNumber2: asString(row['Part Number (2)'] ?? row.partNumber2),
    latestRev: asString(row['Latest Rev'] ?? row.latestRev),
    docType: asString(row['Doc Type'] ?? row.docType),
    driveLink: asString(row['Drive Link'] ?? row.driveLink),
  };
}

export function parseMasterDocs(rows: readonly unknown[]): MasterDoc[] {
  const docs: MasterDoc[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const parsed = parseMasterDocRow(row as Record<string, unknown>);
    if (!parsed) continue;
    if (parsed.status && parsed.status.toLowerCase() !== 'active') continue;
    docs.push(parsed);
  }
  return docs;
}

function sheetDoc(
  docId: string,
  title: string,
  customer: string,
  partNumber: string,
  partDescription: string,
  latestRev: string,
  docType: string,
): MasterDoc {
  return {
    docId,
    status: 'Active',
    title,
    customer,
    partNumber,
    partDescription,
    partNumber2: '',
    latestRev,
    docType,
    driveLink: '',
  };
}

function matchesSelectedPart(partNumber: string, doc: MasterDoc): boolean {
  const parts = [...splitPartNumbers(doc.partNumber), ...splitPartNumbers(doc.partNumber2)];
  return parts.some(part => partMatchesDocString(partNumber, part));
}

function sheetRowMatchesPart(partNumber: string, row: Record<string, string>): boolean {
  const keys = Object.keys(row).filter(key => key.toLowerCase().includes('part number') || key.toLowerCase() === 'part#');
  const parts = keys.flatMap(key => splitPartNumbers(row[key]));
  return parts.some(part => partMatchesDocString(partNumber, part));
}

/** Documents for one part: MasterDocs plus matching WI/QL rows, IC rows removed. */
export function matchDocsForPart(
  partNumber: string,
  masterDocs: readonly MasterDoc[],
  wiList: readonly Record<string, string>[],
  qlList: readonly Record<string, string>[],
): MasterDoc[] {
  if (!partNumber) return [];

  const fromMaster = masterDocs.filter(doc => matchesSelectedPart(partNumber, doc));
  const fromSheets = [
    ...wiList.filter(row => sheetRowMatchesPart(partNumber, row)).map(row => sheetDoc(
      row['WI#'] || '',
      row['Work Instruction Title'] || row['Part Description (1)'] || '',
      row.CUSTOMER || '',
      row['Part Number (1)'] || '',
      row['Part Description (1)'] || '',
      row['Latest Rev'] || '',
      'WI',
    )),
    ...qlList.filter(row => sheetRowMatchesPart(partNumber, row)).map(row => sheetDoc(
      row['Quality Alert #'] || '',
      row.Reason || row['Part Description'] || '',
      row.Customer || '',
      row['Part#'] || '',
      row['Part Description'] || '',
      row['Latest Rev'] || '',
      'QL',
    )),
  ].filter(doc => doc.docId && !/^IC[-_\s]|^IC\d/i.test(doc.docId));

  const merged = new Map<string, MasterDoc>();
  for (const doc of [...fromSheets, ...fromMaster]) {
    const key = normalizeDocId(doc.docId);
    const existing = merged.get(key);
    if (existing) {
      merged.set(key, {
        ...existing,
        driveLink: existing.driveLink || doc.driveLink,
        title: existing.title || doc.title || doc.partDescription,
        latestRev: existing.latestRev || doc.latestRev,
      });
      continue;
    }
    const master = masterDocs.find(item => normalizeDocId(item.docId) === key);
    merged.set(key, {
      ...doc,
      driveLink: doc.driveLink || master?.driveLink || '',
      title: master?.title || doc.title || doc.partDescription || doc.docId,
      latestRev: doc.latestRev || master?.latestRev || '',
    });
  }

  return [...merged.values()]
    .filter(doc => !isIcDoc(doc))
    .sort((a, b) => a.docId.localeCompare(b.docId));
}

export function groupMasterDocs(docs: readonly MasterDoc[]): GroupedMasterDoc[] {
  const groups = new Map<string, MasterDoc[]>();
  for (const doc of docs) {
    const family = wiFamily(doc.docId);
    const key = family ? family.family : normalizeDocId(doc.docId);
    const list = groups.get(key) ?? [];
    list.push(doc);
    groups.set(key, list);
  }

  return [...groups.entries()].map(([key, list]) => {
    list.sort((a, b) => a.docId.localeCompare(b.docId, undefined, { numeric: true }));
    const letters = [...new Set(list.map(doc => wiFamily(doc.docId)?.letter).filter((letter): letter is string => !!letter))].sort();
    const displayId = letters.length > 1 ? `${key}${letters.join(',')}` : list[0].docId;
    const primary = list.find(doc => wiFamily(doc.docId)?.letter === letters[0]) || list[0];
    const title = (primary.title || primary.partDescription || '').trim();
    const revs = [...new Set(list.map(doc => doc.latestRev).filter(Boolean))];
    return {
      key,
      displayId,
      title: title && title.toUpperCase() !== displayId.toUpperCase() ? title : displayId,
      latestRev: revs.length === 1 ? revs[0] : '',
      pageNote: '',
      docs: list,
    };
  }).sort((a, b) => a.displayId.localeCompare(b.displayId, undefined, { numeric: true }));
}

export function formatGroupedDoc(doc: GroupedMasterDoc): string {
  return doc.latestRev ? `${doc.displayId} · Rev ${doc.latestRev}` : doc.displayId;
}

export function collectPartNumbers(
  wiList: readonly Record<string, string>[],
  qlList: readonly Record<string, string>[],
  icList: readonly Record<string, string>[],
  masterParts: readonly { part: string; desc: string }[],
  masterDocs: readonly MasterDoc[],
): string[] {
  const fromSheet = (row: Record<string, string>) => {
    const keys = Object.keys(row).filter(key => key.toLowerCase().includes('part number') || key.toLowerCase() === 'part#');
    return keys.flatMap(key => splitPartNumbers(row[key]));
  };
  const fromMasterDocs = masterDocs.flatMap(doc =>
    [...splitPartNumbers(doc.partNumber), ...splitPartNumbers(doc.partNumber2)]
      .filter(part => part && !part.toLowerCase().startsWith('all ')),
  );
  return [...new Set([
    ...wiList.flatMap(fromSheet),
    ...qlList.flatMap(fromSheet),
    ...icList.flatMap(fromSheet),
    ...masterParts.map(part => part.part),
    ...fromMasterDocs,
  ])].sort();
}

export function partDescriptionFor(
  partNumber: string,
  masterParts: readonly { part: string; desc: string }[],
  masterDocs: readonly MasterDoc[],
  typedDescription: string,
): string {
  const part = partNumber.trim();
  if (!part) return typedDescription.trim();
  return masterParts.find(item => item.part === part)?.desc
    || masterParts.find(item => item.part.toLowerCase() === part.toLowerCase())?.desc
    || masterDocs.find(doc => splitPartNumbers(doc.partNumber).includes(part) || splitPartNumbers(doc.partNumber2).includes(part))?.partDescription
    || typedDescription.trim();
}
