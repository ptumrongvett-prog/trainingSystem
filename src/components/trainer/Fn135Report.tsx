import { CHECKLIST_ITEMS, FOLLOW_UP_CODES, formatReportDate } from './fn135Data';
import type { Fn135ReportView } from '../../lib/fn135Record';

interface Props {
  data: Fn135ReportView;
  pdfUrl?: string;
  onClose: () => void;
}

function passLabel(value: boolean | null): string {
  return value === true ? 'Pass' : value === false ? 'Fail' : '—';
}

function passColor(value: boolean | null): string {
  return value === true ? '#047857' : value === false ? '#b91c1c' : '#64748b';
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ fontSize: 10, color: '#64748b', letterSpacing: 0.4, textTransform: 'uppercase' }}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 2, lineHeight: 1.35 }}>{value || '—'}</div>
    </div>
  );
}

function printReport() {
  const paper = document.querySelector('.fn135-report-paper');
  if (!paper) {
    window.print();
    return;
  }
  const popup = window.open('', '_blank', 'width=900,height=700');
  if (!popup) {
    window.print();
    return;
  }
  popup.document.open();
  popup.document.write(`<!doctype html><html><head><title>FN-135 Training Record</title>
      <style>
        html, body { margin: 0; background: #fff; }
        body { font-family: Segoe UI, Arial, sans-serif; color: #0f172a; }
        @page { size: letter; margin: 0.45in; }
        * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        img { display: block; max-width: 100%; }
      </style></head><body>${paper.outerHTML}</body></html>`);
  popup.document.close();
  const trigger = () => {
    try { popup.focus(); popup.print(); } catch { /* popup print can fail */ }
  };
  const images = Array.from(popup.document.images);
  if (!images.length) {
    setTimeout(trigger, 200);
    return;
  }
  let remaining = images.length;
  const done = () => { remaining -= 1; if (remaining <= 0) setTimeout(trigger, 150); };
  images.forEach(image => {
    if (image.complete) done();
    else { image.onload = done; image.onerror = done; }
  });
}

export default function Fn135Report({ data, pdfUrl, onClose }: Props) {
  const result = data.result;
  const followUp = FOLLOW_UP_CODES.find(item => item.code === result.followUpCode);
  const passCount = result.checklist.filter(cell => cell.passed === true).length;
  const total = result.checklist.length || CHECKLIST_ITEMS.length;

  return (
    <div className="fn135-report-overlay">
      <style>{`
        .fn135-report-overlay {
          position: fixed; inset: 0; z-index: 90;
          background: rgba(4, 8, 18, 0.82);
          overflow: auto; padding: 24px 16px 48px;
        }
        .fn135-report-toolbar {
          position: sticky; top: 0; z-index: 2;
          max-width: 860px; margin: 0 auto 16px;
          display: flex; gap: 8px; justify-content: flex-end;
        }
        .fn135-report-paper {
          max-width: 860px; margin: 0 auto;
          background: #fff; color: #0f172a;
          border-radius: 12px; overflow: hidden;
          box-shadow: 0 24px 80px rgba(0,0,0,0.45);
        }
        .fn135-report-btn {
          padding: 10px 16px; min-height: 42px; border-radius: 8px; border: none;
          font-weight: 700; font-size: 0.85rem; cursor: pointer; font-family: inherit;
        }
        @page { size: letter; margin: 0.45in; }
        @media print {
          .fn135-report-overlay { position: static; background: #fff; padding: 0; overflow: visible; }
          .fn135-report-toolbar { display: none !important; }
          .fn135-report-paper { box-shadow: none; border-radius: 0; max-width: none; }
          .fn135-report-paper img { display: block !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>
      <div className="fn135-report-toolbar">
        {pdfUrl ? (
          <a
            className="fn135-report-btn"
            href={pdfUrl}
            target="_blank"
            rel="noreferrer"
            style={{ background: '#0f766e', color: '#fff', textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
          >
            Open PDF
          </a>
        ) : null}
        <button className="fn135-report-btn" onClick={printReport} style={{ background: '#2563eb', color: '#fff' }}>
          Print / Save PDF
        </button>
        <button className="fn135-report-btn" onClick={onClose} style={{ background: '#fff', color: '#0f172a' }}>
          Close
        </button>
      </div>
      <div className="fn135-report-paper">
        <div style={{ height: 6, background: 'linear-gradient(90deg, #fbbf24, #f59e0b 40%, #0b1b3a)' }} />
        <div style={{ background: '#0b1b3a', color: '#fff', padding: '22px 28px', display: 'flex', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <div style={{ fontSize: 11, letterSpacing: 1.6, color: '#fbbf24', fontWeight: 700 }}>RAMKO INJECTION INC.</div>
            <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>FN-135 Training Record</div>
            <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 4 }}>Production Process — complete summary</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 10, color: '#94a3b8' }}>Record ID</div>
            <div style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12 }}>{data.recordId || 'Pending save'}</div>
            <div style={{ marginTop: 8, fontSize: 12, fontWeight: 700, color: passCount === total ? '#34d399' : '#fbbf24' }}>
              Initial: {passCount}/{total} Pass
            </div>
          </div>
        </div>
        <div style={{ padding: '22px 28px 8px', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
          <Field label="Trainee Name" value={data.traineeName} />
          <Field label="ID#" value={data.traineeId} />
          <Field label="Date of Hire" value={formatReportDate(data.hireDate)} />
          <Field label="Trainer" value={`${data.trainerName} (#${data.trainerId})`} />
          <Field label="Training Start Date" value={formatReportDate(data.trainingStartDate || data.trainingDate)} />
          <Field label="Training Date" value={formatReportDate(data.trainingDate || data.trainingStartDate)} />
          <Field label="Type of training" value="Production Process" />
          <Field label="Part#" value={data.partNumber} />
          <div style={{ gridColumn: 'span 2' }}>
            <Field label="Description" value={data.description} />
          </div>
        </div>
        <div style={{ padding: '8px 28px 16px' }}>
          <Field label="Document # (If Applicable)" value={data.processes.join(', ')} />
          <div style={{ marginTop: 10 }}>
            <Field label="Documents" value={data.documents} />
          </div>
        </div>
        {followUp && (
          <div style={{
            margin: '0 28px 16px', padding: '12px 14px', borderRadius: 8,
            background: result.followUpCode === 'NI' ? '#fff7ed' : result.followUpCode === 'NF' ? '#ecfdf5' : '#eff6ff',
            border: '1px solid #e2e8f0',
          }}>
            <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase', letterSpacing: 0.4 }}>Follow-up for this trainee / part</div>
            <div style={{ fontWeight: 800, marginTop: 4 }}>{followUp.code} — {followUp.label}</div>
            <div style={{ fontSize: 12, color: '#334155', marginTop: 4 }}>{followUp.meaning}</div>
          </div>
        )}
        <div style={{ padding: '0 28px 8px', fontSize: 12, fontWeight: 800, color: '#0b1b3a' }}>
          Initial Results and 4 Hour Observational Follow-Up
        </div>
        <div style={{ padding: '0 28px 20px' }}>
          {CHECKLIST_ITEMS.map((item, index) => {
            const initial = result.checklist[index] || { passed: null, notes: '' };
            const later = result.followUp.checklist?.[index] || { passed: null, notes: '' };
            return (
              <div key={item.text} style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 12, marginBottom: 8 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <div style={{
                    width: 22, height: 22, borderRadius: '50%', background: '#0b1b3a', color: '#fff',
                    fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  }}>{index + 1}</div>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 650, lineHeight: 1.4 }}>{item.text}</div>
                    <div style={{ fontSize: 11, color: '#b91c1c', fontStyle: 'italic', marginTop: 3 }}>{item.hint}</div>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
                  <div>
                    <div style={{ fontSize: 10, color: '#64748b' }}>Initial Results</div>
                    <div style={{ fontWeight: 800, color: passColor(initial.passed) }}>{passLabel(initial.passed)}</div>
                    {initial.notes ? <div style={{ fontSize: 12, marginTop: 2 }}>Note: {initial.notes}</div> : null}
                  </div>
                  <div>
                    <div style={{ fontSize: 10, color: '#64748b' }}>4 Hour Follow-Up</div>
                    <div style={{ fontWeight: 800, color: passColor(later.passed) }}>{passLabel(later.passed)}</div>
                    {later.notes ? <div style={{ fontSize: 12, marginTop: 2 }}>Note: {later.notes}</div> : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ padding: '0 28px 20px' }}>
          <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 8 }}>Competence and Approach</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, border: '1px solid #e2e8f0', borderRadius: 8, padding: 12 }}>
            <Field label="Overall Attitude" value={result.performance.attitude} />
            <Field label="Teachable" value={result.performance.teachable} />
            <Field label="Competent" value={result.performance.competent} />
            <Field label="5S" value={result.performance.fiveS} />
            <Field label="Primary Language" value={result.performance.language} />
          </div>
        </div>
        <div style={{ padding: '0 28px 24px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div>
            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>Trainer Signature</div>
            {data.trainerSig ? (
              <img src={data.trainerSig} alt="Trainer signature" style={{ width: '100%', height: 90, objectFit: 'contain', background: '#000', borderRadius: 8, display: 'block' }} />
            ) : <div style={{ height: 90, background: '#f1f5f9', borderRadius: 8 }} />}
          </div>
          <div>
            <div style={{ fontSize: 11, color: '#64748b', marginBottom: 6 }}>Trainee Signature</div>
            {data.traineeSig ? (
              <img src={data.traineeSig} alt="Trainee signature" style={{ width: '100%', height: 90, objectFit: 'contain', background: '#000', borderRadius: 8, display: 'block' }} />
            ) : <div style={{ height: 90, background: '#f1f5f9', borderRadius: 8 }} />}
          </div>
        </div>
      </div>
    </div>
  );
}
