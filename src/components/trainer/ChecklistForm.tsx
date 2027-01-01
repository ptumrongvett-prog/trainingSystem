import { CHECKLIST_ITEMS, FOLLOW_UP_CODES, type ChecklistCell, type EmpResult } from './fn135Data';

interface Props {
  empName: string;
  empId: string;
  partNumber: string;
  partDescription: string;
  result: EmpResult;
  onChange: (r: EmpResult) => void;
}

const S = {
  section: { marginBottom: 22 } as const,
  sectionTitle: { fontSize: '0.85rem', fontWeight: 700, color: 'var(--blue)', marginBottom: 10, borderBottom: '1px solid var(--border)', paddingBottom: 6 } as const,
  select: { width: '100%', padding: '8px 10px', background: 'rgba(255,255,255,0.04)', border: '1.5px solid var(--border)', borderRadius: 6, color: 'var(--text-primary)', fontSize: '0.82rem', fontFamily: 'inherit', minHeight: 40, boxSizing: 'border-box' as const },
  notes: { width: '100%', padding: 8, background: 'rgba(255,255,255,0.04)', border: '1.5px solid var(--border)', borderRadius: 6, color: 'var(--text-primary)', fontSize: '0.78rem', fontFamily: 'inherit', minHeight: 36, boxSizing: 'border-box' as const },
};

function PassFailButton({ label, active, kind, onClick }: { label: string; active: boolean; kind: 'pass' | 'fail'; onClick: () => void }) {
  const color = kind === 'pass' ? 'var(--green)' : '#ef4444';
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        padding: '6px 12px', minHeight: 36, minWidth: 64, borderRadius: 6,
        fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
        border: `1.5px solid ${active ? color : 'var(--border)'}`,
        background: active ? (kind === 'pass' ? 'rgba(0,212,170,0.18)' : 'rgba(239,68,68,0.18)') : 'transparent',
        color: active ? color : 'var(--text-muted)',
      }}
    >
      {label}
    </button>
  );
}

function ResultRow({
  label, cell, onPass, onFail, onNotes,
}: {
  label: string;
  cell: ChecklistCell;
  onPass: () => void;
  onFail: () => void;
  onNotes: (notes: string) => void;
}) {
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: 4 }}>{label}</div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <PassFailButton label="Pass" kind="pass" active={cell.passed === true} onClick={onPass} />
        <PassFailButton label="Fail" kind="fail" active={cell.passed === false} onClick={onFail} />
        <input placeholder="Notes" value={cell.notes} onChange={e => onNotes(e.target.value)} style={S.notes} />
      </div>
    </div>
  );
}

export default function ChecklistForm({ empName, empId, partNumber, partDescription, result, onChange }: Props) {
  const setChecklist = (index: number, patch: Partial<ChecklistCell>) => {
    onChange({
      ...result,
      checklist: result.checklist.map((cell, i) => i === index ? { ...cell, ...patch } : cell),
    });
  };

  const setFollowUp = (index: number, patch: Partial<ChecklistCell>) => {
    const checklist = [...(result.followUp.checklist || [])];
    while (checklist.length < CHECKLIST_ITEMS.length) checklist.push({ passed: null, notes: '' });
    checklist[index] = { ...checklist[index], ...patch };
    onChange({ ...result, followUp: { ...result.followUp, checklist } });
  };

  const setPerf = (key: string, val: string) => {
    onChange({ ...result, performance: { ...result.performance, [key]: val } });
  };

  const selected = FOLLOW_UP_CODES.find(item => item.code === result.followUpCode);
  const selectedColor = result.followUpCode === 'NI' ? '#f59e0b' : result.followUpCode === 'NF' ? 'var(--green)' : result.followUpCode === 'SI' ? 'var(--blue)' : 'var(--border)';

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Trainee Name</div>
        <div style={{ fontSize: '1rem', fontWeight: 700 }}>{empName}</div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>ID# {empId}</div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>
          Part# {partNumber}{partDescription ? ` — ${partDescription}` : ''}
        </div>
      </div>

      <div style={S.section}>
        <div style={S.sectionTitle}>Follow-up for this trainee / part</div>
        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 10 }}>
          Does {empName} need follow-up on part {partNumber}?
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {FOLLOW_UP_CODES.map(item => {
            const active = result.followUpCode === item.code;
            const border = item.code === 'NI' ? '#f59e0b' : item.code === 'NF' ? 'var(--green)' : 'var(--blue)';
            return (
              <div
                key={item.code}
                onClick={() => onChange({ ...result, followUpCode: active ? '' : item.code })}
                style={{
                  padding: '10px 12px', borderRadius: 8, cursor: 'pointer',
                  border: `1.5px solid ${active ? border : 'var(--border)'}`,
                  background: active ? 'rgba(59,130,246,0.08)' : 'rgba(255,255,255,0.03)',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>{item.code} — {item.label}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>{item.meaning}</div>
              </div>
            );
          })}
        </div>
        {selected && (
          <div style={{
            marginTop: 10, padding: '10px 12px', borderRadius: 8, border: `1px solid ${selectedColor}`,
            color: selected.code === 'NI' ? '#fbbf24' : selected.code === 'NF' ? 'var(--green)' : 'var(--blue)',
            fontSize: '0.82rem', fontWeight: 600, lineHeight: 1.4,
          }}>
            {empName} on {partNumber}: {selected.action} ({selected.code})
          </div>
        )}
      </div>

      <div style={S.section}>
        <div style={S.sectionTitle}>Initial Results</div>
        {CHECKLIST_ITEMS.map((item, index) => {
          const initial = result.checklist[index] || { passed: null, notes: '' };
          const followUp = result.followUp.checklist?.[index] || { passed: null, notes: '' };
          return (
            <div key={item.text} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <div style={{
                  width: 24, height: 24, borderRadius: '50%', background: 'var(--blue)', color: '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '0.7rem', fontWeight: 700, flexShrink: 0, marginTop: 2,
                }}>{index + 1}</div>
                <div>
                  <div style={{ fontSize: '0.82rem', lineHeight: 1.4 }}>{item.text}</div>
                  <div style={{ fontSize: '0.75rem', color: '#f87171', marginTop: 4, fontStyle: 'italic' }}>{item.hint}</div>
                </div>
              </div>
              <ResultRow
                label="Initial Results"
                cell={initial}
                onPass={() => setChecklist(index, { passed: true })}
                onFail={() => setChecklist(index, { passed: false })}
                onNotes={notes => setChecklist(index, { notes })}
              />
              <ResultRow
                label="4 Hour Observational Follow-Up"
                cell={followUp}
                onPass={() => setFollowUp(index, { passed: true })}
                onFail={() => setFollowUp(index, { passed: false })}
                onNotes={notes => setFollowUp(index, { notes })}
              />
            </div>
          );
        })}
      </div>

      <div style={S.section}>
        <div style={S.sectionTitle}>Competence and Approach</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4, display: 'block' }}>Overall Attitude</label>
            <select style={S.select} value={result.performance.attitude} onChange={e => setPerf('attitude', e.target.value)}>
              <option value="">—</option><option>Good</option><option>Fair</option><option>Poor</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4, display: 'block' }}>Teachable</label>
            <select style={S.select} value={result.performance.teachable} onChange={e => setPerf('teachable', e.target.value)}>
              <option value="">—</option><option>Yes</option><option>No</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4, display: 'block' }}>Competent</label>
            <select style={S.select} value={result.performance.competent} onChange={e => setPerf('competent', e.target.value)}>
              <option value="">—</option><option>Yes</option><option>No</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4, display: 'block' }}>5S</label>
            <select style={S.select} value={result.performance.fiveS} onChange={e => setPerf('fiveS', e.target.value)}>
              <option value="">—</option><option>Good</option><option>Fair</option><option>Poor</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4, display: 'block' }}>Primary Language</label>
            <select style={S.select} value={result.performance.language} onChange={e => setPerf('language', e.target.value)}>
              <option value="">—</option><option>English</option><option>Spanish</option>
            </select>
          </div>
        </div>
      </div>

      <div style={{
        fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.5, padding: 10,
        background: 'rgba(255,255,255,0.03)', borderRadius: 8,
      }}>
        <div style={{ fontWeight: 700, marginBottom: 4, color: 'var(--text-primary)' }}>Legend</div>
        <div>X in Passed box / X in Failed box</div>
        {FOLLOW_UP_CODES.map(item => (
          <div key={item.code}>{item.code} — {item.label}: {item.meaning}</div>
        ))}
      </div>
    </div>
  );
}
