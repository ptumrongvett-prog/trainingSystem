import { useEffect, useMemo, useState } from 'react';
import { FOLLOW_UP_CODES } from './fn135Data';
import Fn135Report from './Fn135Report';
import { closeFn135FollowUp, loadFn135ReportById, loadFn135Reports } from '../../services/fn135Reports';
import { needsFollowUp, toFn135ReportView, type Fn135SavedRecord } from '../../lib/fn135Record';

type Filter = 'followup' | 'all' | 'closed';

function formatListDate(value: string): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value.slice(0, 10)
    : parsed.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function FollowUpBadge({ record }: { record: Fn135SavedRecord }) {
  const meta = FOLLOW_UP_CODES.find(item => item.code === record.followUpCode);
  if (!meta) return <span style={{ color: '#64748b', fontSize: 12 }}>—</span>;
  const open = needsFollowUp(record);
  const color = record.followUpCode === 'NI' ? (open ? '#ea580c' : '#0f766e') : record.followUpCode === 'NF' ? '#059669' : '#2563eb';
  const label = record.followUpCode === 'NI' && record.followUpClosed ? 'NI · Done' : meta.code;
  return (
    <span style={{
      display: 'inline-block', padding: '3px 8px', borderRadius: 999, fontSize: 11, fontWeight: 800,
      color, background: `${color}22`, border: `1px solid ${color}55`,
    }}>{label}</span>
  );
}

export default function Fn135ReportsPage({ embedded = false }: { embedded?: boolean }) {
  const [records, setRecords] = useState<Fn135SavedRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('followup');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<Fn135SavedRecord | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadFn135Reports()
      .then(async rows => {
        if (cancelled) return;
        setRecords(rows);
        const id = new URLSearchParams(window.location.search).get('id');
        if (!id) return;
        const match = rows.find(row => row.recordId === id || row.id === id) || await loadFn135ReportById(id);
        if (!cancelled && match) setOpen(match);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const openCount = records.filter(needsFollowUp).length;
  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return records.filter(record => {
      if (filter === 'followup' && !needsFollowUp(record)) return false;
      if (filter === 'closed' && !(record.followUpCode === 'NI' && record.followUpClosed)) return false;
      if (!query) return true;
      return [record.traineeName, record.traineeId, record.partNumber, record.description, record.documentNumber, record.trainerName, record.recordId, record.followUpCode]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [records, filter, search]);

  const markDone = async (record: Fn135SavedRecord) => {
    setSaving(true);
    try {
      await closeFn135FollowUp(record.id, note.trim());
      const updated = {
        ...record,
        followUpClosed: true,
        followUpClosedAt: new Date().toISOString(),
        followUpClosedNote: note.trim(),
      };
      setNote('');
      setRecords(prev => prev.map(row => row.id === record.id ? updated : row));
      setOpen(updated);
    } finally {
      setSaving(false);
    }
  };

  const btn = { padding: '10px 16px', minHeight: 42, border: 'none', borderRadius: 8, fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', fontFamily: 'inherit' } as const;
  const chip = (active: boolean) => ({
    padding: '8px 14px', minHeight: 40, borderRadius: 8, fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', fontFamily: 'inherit',
    border: active ? '1.5px solid #2563eb' : '1.5px solid var(--border)',
    background: active ? 'rgba(37,99,235,0.18)' : 'transparent',
    color: active ? '#93c5fd' : 'var(--text-muted)',
  });

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', marginBottom: 18, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: '1.35rem', margin: 0 }}>FN-135 Reports</h1>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '6px 0 0' }}>
            Open saved answers later. Follow up anyone marked NI.
          </p>
        </div>
        <a
          href="/FN135"
          target={embedded ? '_blank' : undefined}
          rel={embedded ? 'noopener' : undefined}
          style={{ ...btn, background: 'var(--blue)', color: '#fff', textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
        >
          New Training
        </a>
      </div>

      {openCount > 0 && (
        <div style={{ marginBottom: 16, padding: '12px 14px', borderRadius: 10, background: 'rgba(234,88,12,0.12)', border: '1px solid rgba(234,88,12,0.35)' }}>
          <div style={{ fontWeight: 800, color: '#fdba74' }}>{openCount} trainee{openCount === 1 ? '' : 's'} need follow-up</div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            Open the report, review Pass/Fail and notes, then mark follow-up done when complete.
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <button type="button" style={chip(filter === 'followup')} onClick={() => setFilter('followup')}>Needs Follow-up ({openCount})</button>
        <button type="button" style={chip(filter === 'all')} onClick={() => setFilter('all')}>All Records ({records.length})</button>
        <button type="button" style={chip(filter === 'closed')} onClick={() => setFilter('closed')}>Follow-up Done</button>
      </div>

      <input
        placeholder="Search name, ID, part, document..."
        value={search}
        onChange={e => setSearch(e.target.value)}
        style={{
          width: '100%', padding: 12, marginBottom: 14, minHeight: 46, boxSizing: 'border-box',
          background: 'rgba(255,255,255,0.04)', border: '1.5px solid var(--border)', borderRadius: 8,
          color: 'var(--text-primary)', fontSize: '0.9rem', fontFamily: 'inherit',
        }}
      />

      {loading ? (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>Loading reports...</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--border)' }}>
                {['Date', 'Trainee', 'Part#', 'Follow-up', 'Action', ''].map(header => (
                  <th key={header || 'open'} style={{ padding: '10px 8px', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map(record => {
                const meta = FOLLOW_UP_CODES.find(item => item.code === record.followUpCode);
                return (
                  <tr key={record.id} style={{ borderBottom: '1px solid var(--border)', background: needsFollowUp(record) ? 'rgba(234,88,12,0.06)' : 'transparent' }}>
                    <td style={{ padding: 8, whiteSpace: 'nowrap' }}>{formatListDate(record.createdAt || record.trainingStartDate)}</td>
                    <td style={{ padding: 8 }}>
                      <div style={{ fontWeight: 700 }}>{record.traineeName || '—'}</div>
                      <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>#{record.traineeId}</div>
                    </td>
                    <td style={{ padding: 8 }}>
                      <div style={{ fontWeight: 650 }}>{record.partNumber || '—'}</div>
                      <div style={{ color: 'var(--text-muted)', fontSize: 12, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{record.description}</div>
                    </td>
                    <td style={{ padding: 8 }}><FollowUpBadge record={record} /></td>
                    <td style={{ padding: 8, color: needsFollowUp(record) ? '#fdba74' : 'var(--text-muted)' }}>
                      {needsFollowUp(record) ? 'Follow-up required' : record.followUpClosed && record.followUpCode === 'NI' ? 'Follow-up done' : meta?.action || '—'}
                    </td>
                    <td style={{ padding: 8, textAlign: 'right' }}>
                      <button type="button" onClick={() => { setOpen(record); setNote(''); }} style={{ ...btn, background: '#0f172a', color: '#fff', minHeight: 38, padding: '8px 12px' }}>
                        Open Report
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {visible.length === 0 && (
            <div style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
              {filter === 'followup' ? 'No open follow-up records.' : 'No saved reports yet.'}
            </div>
          )}
        </div>
      )}

      {open && (
        <>
          <Fn135Report data={toFn135ReportView(open)} pdfUrl={open.pdfUrl} onClose={() => setOpen(null)} />
          {open.followUpCode === 'NI' && (
            <div style={{
              position: 'fixed', left: 16, right: 16, bottom: 16, zIndex: 95, maxWidth: 860, margin: '0 auto',
              background: '#0b1b3a', color: '#fff', borderRadius: 12, padding: 14, boxShadow: '0 12px 40px rgba(0,0,0,0.4)',
            }}>
              {needsFollowUp(open) ? (
                <>
                  <div style={{ fontWeight: 800, marginBottom: 6 }}>Follow-up required for {open.traineeName} on {open.partNumber}</div>
                  <div style={{ fontSize: 13, color: '#cbd5e1', marginBottom: 10 }}>
                    Review the answers above, complete the follow-up on the floor, then mark it done.
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <input
                      value={note}
                      onChange={e => setNote(e.target.value)}
                      placeholder="Follow-up note (optional)"
                      style={{ flex: 1, minWidth: 180, padding: 10, borderRadius: 8, border: '1px solid #334155', background: '#020617', color: '#fff' }}
                    />
                    <button type="button" disabled={saving} onClick={() => void markDone(open)} style={{ ...btn, background: '#ea580c', color: '#fff' }}>
                      {saving ? 'Saving...' : 'Mark Follow-up Done'}
                    </button>
                  </div>
                </>
              ) : (
                <div>
                  <div style={{ fontWeight: 800 }}>Follow-up marked done</div>
                  <div style={{ fontSize: 13, color: '#cbd5e1', marginTop: 4 }}>
                    {open.followUpClosedAt ? formatListDate(open.followUpClosedAt) : ''} {open.followUpClosedNote ? `— ${open.followUpClosedNote}` : ''}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
