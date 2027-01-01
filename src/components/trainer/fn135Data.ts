/** FN-135 Training Record checklist, follow-up codes, and form defaults. */

export interface ChecklistItem {
  text: string;
  hint: string;
}

export const CHECKLIST_ITEMS: ChecklistItem[] = [
  {
    text: 'Have the trainee perform the task to demonstrate they have internalized the work instructions.',
    hint: 'They need to know the process.',
  },
  {
    text: 'Have the trainee show you the way they are confirming the labels are correct.',
    hint: 'They need to use proper traceability.',
  },
  {
    text: 'Have the trainee demonstrate they are using the correct packaging.',
    hint: 'They need to know packaging requirements and where to find them.',
  },
  {
    text: 'Have the trainee show you how they are maintaining 5S.',
    hint: 'They need to understand where everything goes, how to clean the area, keep it clean, and maintain safety protocol.',
  },
  {
    text: 'Have the trainee show you the quality requirements for the part such as the quality alerts, criteria, print as applicable.',
    hint: 'They need to understand documented quality requirements.',
  },
  {
    text: 'Have the trainee show where the limit samples are and how to know it has been approved.',
    hint: 'They need to know physical quality aids.',
  },
  {
    text: 'Have the trainee show you what paperwork is their responsibility to complete.',
    hint: 'They need to know their production paperwork.',
  },
  {
    text: 'Have the trainee demonstrate how to enter in scrap, call a technician, enter in daily requirements with the computer. The trainee must also be trained on RI-95 and understand the requirements outlined in the document.',
    hint: 'They need to know the use of the computer, and understand the RI-95 requirements.',
  },
  {
    text: 'Have the trainee demonstrate they are familiar with the team (QC, Technician, Material Handler, etc).',
    hint: 'They need to know who they can go to for questions and help.',
  },
];

export const FOLLOW_UP_CODES = [
  {
    code: 'NF',
    label: 'No Follow-up',
    meaning: 'Trainee is competent in the duties. No additional follow-up is required for this part.',
    action: 'No follow-up needed',
  },
  {
    code: 'NI',
    label: 'Needs Improvement',
    meaning: 'Trainee still has points to develop. Follow-up is required for this part.',
    action: 'Follow-up required',
  },
  {
    code: 'SI',
    label: 'Significant Improvement',
    meaning: 'Trainee showed clear, significant improvement in the area covered by this training.',
    action: 'Improvement recorded',
  },
] as const;

export type FollowUpCode = (typeof FOLLOW_UP_CODES)[number]['code'] | '';

export const FN135_PROCESSES = [
  'Scanning',
  'Machine Operator',
  'Packaging',
  'Assembly',
  'Coordination Board',
  'Documentation',
  'Quality Alert',
  'Work Instructions',
  'Inspection Criteria',
] as const;

export interface ChecklistCell {
  passed: boolean | null;
  notes: string;
}

export interface EmpResult {
  checklist: ChecklistCell[];
  followUp: { passed: boolean | null; notes: string; checklist?: ChecklistCell[] };
  followUpCode: FollowUpCode;
  performance: {
    attitude: '' | 'Good' | 'Fair' | 'Poor';
    teachable: '' | 'Yes' | 'No';
    competent: '' | 'Yes' | 'No';
    fiveS: '' | 'Good' | 'Fair' | 'Poor';
    language: '' | 'English' | 'Spanish';
  };
  overallPassed: boolean | null;
}

export function emptyChecklist(): ChecklistCell[] {
  return CHECKLIST_ITEMS.map(() => ({ passed: null, notes: '' }));
}

export function createEmptyResult(): EmpResult {
  return {
    checklist: emptyChecklist(),
    followUp: { passed: null, notes: '', checklist: emptyChecklist() },
    followUpCode: '',
    performance: { attitude: '', teachable: '', competent: '', fiveS: '', language: '' },
    overallPassed: null,
  };
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Normalize a hire-date or sheet date into yyyy-mm-dd when possible. */
export function toDateInputValue(value: unknown): string {
  if (!value) return '';
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
}

export function formatReportDate(value: unknown): string {
  if (!value) return '';
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    const [year, month, day] = text.slice(0, 10).split('-');
    return `${month}/${day}/${year}`;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return text;
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${month}/${day}/${parsed.getFullYear()}`;
}
