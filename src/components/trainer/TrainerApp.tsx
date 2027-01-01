import { useState, useEffect, useMemo } from 'react';
import {
  fetchEmployees,
  fetchActiveWI,
  fetchActiveQL,
  fetchActiveIC,
  fetchPartDescriptions,
  fetchMasterDocs,
  submitTrainingLog,
  setGasUrl,
  fn135GasUrl,
} from '../../services/trainingSheets';
import SignaturePad from './SignaturePad';
import ChecklistForm from './ChecklistForm';
import Fn135Report from './Fn135Report';
import { CHECKLIST_ITEMS, FN135_PROCESSES, FOLLOW_UP_CODES, createEmptyResult, todayIsoDate, toDateInputValue, type EmpResult } from './fn135Data';
import {
  collectPartNumbers,
  formatGroupedDoc,
  groupMasterDocs,
  matchDocsForPart,
  partDescriptionFor,
  type MasterDoc,
} from '../../lib/fn135MasterDocs';
import type { Fn135ReportView } from '../../lib/fn135Record';

type Emp = Record<string, string>;
type SheetDoc = Record<string, string>;
type Step = 'login' | 'results' | 'signatures' | 'review' | 'done';

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--border)', fontSize: '0.85rem' }}>
      <span style={{ color: 'var(--text-muted)' }}>{label}</span><span>{value}</span>
    </div>
  );
}

export default function TrainerApp() {
  const [step, setStep] = useState<Step>('login');
  const [employees, setEmployees] = useState<Emp[]>([]);
  const [wiList, setWiList] = useState<SheetDoc[]>([]);
  const [qlList, setQlList] = useState<SheetDoc[]>([]);
  const [icList, setIcList] = useState<SheetDoc[]>([]);
  const [masterParts, setMasterParts] = useState<{ part: string; desc: string }[]>([]);
  const [masterDocs, setMasterDocs] = useState<MasterDoc[]>([]);
  const [partNumber, setPartNumber] = useState('');
  const [loading, setLoading] = useState(true);

  const [trainer, setTrainer] = useState<Emp | null>(null);
  const [selectedEmp, setSelectedEmp] = useState<Emp | null>(null);
  const [results, setResults] = useState<EmpResult[]>([]);
  const [selectedProcesses, setSelectedProcesses] = useState<string[]>([]);

  const [trainerSig, setTrainerSig] = useState('');
  const [opSigs, setOpSigs] = useState<string[]>(['']);

  const [empSearch, setEmpSearch] = useState('');
  const [trainerSearch, setTrainerSearch] = useState('');
  const [partSearch, setPartSearch] = useState('');
  const [typedDescription, setTypedDescription] = useState('');
  const [typedDocuments, setTypedDocuments] = useState('');
  const [hireDate, setHireDate] = useState('');
  const [trainingStartDate, setTrainingStartDate] = useState(todayIsoDate);
  const [trainedKeys, setTrainedKeys] = useState<Set<string>>(new Set());

  const [submitting, setSubmitting] = useState(false);
  const [recordId, setRecordId] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [savedReport, setSavedReport] = useState<Fn135ReportView | null>(null);

  useEffect(() => {
    setGasUrl(fn135GasUrl());
    Promise.all([
      fetchEmployees(),
      fetchActiveWI(),
      fetchActiveQL(),
      fetchActiveIC(),
      fetchPartDescriptions(),
      fetchMasterDocs(),
    ])
      .then(([emps, wi, ql, ic, parts, docs]) => {
        setEmployees(emps);
        setWiList(wi);
        setQlList(ql);
        setIcList(ic);
        setMasterParts(parts);
        setMasterDocs(docs);
        setLoading(false);
      })
      .catch(err => { console.error(err); setLoading(false); });
  }, []);

  const allPartNumbers = useMemo(
    () => collectPartNumbers(wiList, qlList, icList, masterParts, masterDocs),
    [wiList, qlList, icList, masterParts, masterDocs],
  );

  const matchedParts = useMemo(() => {
    if (!partSearch) return [];
    const query = partSearch.toLowerCase();
    return allPartNumbers.filter(part => part.toLowerCase().includes(query));
  }, [allPartNumbers, partSearch]);

  const description = partDescriptionFor(partNumber || matchedParts[0] || '', masterParts, masterDocs, typedDescription);

  const matchedDocs = useMemo(
    () => matchDocsForPart(partNumber, masterDocs, wiList, qlList),
    [partNumber, masterDocs, wiList, qlList],
  );
  const groupedDocs = useMemo(() => groupMasterDocs(matchedDocs), [matchedDocs]);
  const trainedCount = groupedDocs.filter(doc => trainedKeys.has(doc.key)).length;

  const documentNumber = groupedDocs.map(formatGroupedDoc).filter(Boolean).join('; ') || typedDocuments.trim();

  const choosePart = (part: string) => {
    setPartSearch(part);
    setPartNumber(part);
    setTrainedKeys(new Set());
    setTypedDocuments('');
    setTypedDescription('');
  };

  const toggleTrained = (key: string) => {
    setTrainedKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const startChecklist = () => {
    setResults([createEmptyResult()]);
    setOpSigs(['']);
    setStep('results');
  };

  const buildReport = (id: string): Fn135ReportView => {
    const result = results[0] || createEmptyResult();
    return {
      recordId: id,
      traineeName: `${selectedEmp?.first_name || ''} ${selectedEmp?.last_name || ''}`.trim(),
      traineeId: String(selectedEmp?.employee_number || ''),
      trainerName: `${trainer?.first_name || ''} ${trainer?.last_name || ''}`.trim(),
      trainerId: String(trainer?.employee_number || ''),
      hireDate,
      trainingStartDate: trainingStartDate || todayIsoDate(),
      trainingDate: todayIsoDate(),
      partNumber,
      description,
      documents: documentNumber,
      processes: selectedProcesses,
      result,
      trainerSig,
      traineeSig: opSigs[0] || '',
    };
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    const report = buildReport('');
    setSavedReport(report);
    setReportOpen(true);
    const followUp = FOLLOW_UP_CODES.find(item => item.code === report.result.followUpCode);
    const response = await submitTrainingLog({
      trainer: trainer!,
      topic: {
        type: 'FN135',
        documentNumber,
        description,
        partNumber,
      },
      processes: selectedProcesses,
      employees: [selectedEmp!],
      results: results.map(result => ({
        passed: result.checklist.every(cell => cell.passed === true),
        comments: JSON.stringify({
          checklist: result.checklist,
          followUp: result.followUp,
          followUpCode: result.followUpCode,
          performance: result.performance,
          hireDate,
          trainingStartDate,
          typeOfTraining: 'Production Process',
        }),
      })),
      trainerSignature: trainerSig,
      operatorSignatures: opSigs,
      report: {
        ...report,
        items: CHECKLIST_ITEMS.map((item, index) => ({
          text: item.text,
          hint: item.hint,
          initial: report.result.checklist[index] || { passed: null, notes: '' },
          followUp: report.result.followUp.checklist?.[index] || { passed: null, notes: '' },
        })),
        followUpCode: report.result.followUpCode,
        followUpLabel: followUp?.label || '',
        followUpMeaning: followUp?.meaning || '',
        performance: report.result.performance,
        hireDate,
        trainingStartDate,
        trainingDate: report.trainingDate,
        result: report.result,
      },
    });
    setSubmitting(false);
    if (response.success) {
      const id = response.recordId || '';
      setRecordId(id);
      setPdfUrl(response.pdfUrl || '');
      setSavedReport(prev => prev ? { ...prev, recordId: id } : { ...report, recordId: id });
      setStep('done');
    } else {
      setReportOpen(false);
      alert('Error: ' + (response.error || 'Unknown error'));
    }
  };

  const resetApp = () => {
    setStep('login');
    setSelectedEmp(null);
    setResults([]);
    setSelectedProcesses([]);
    setTrainerSig('');
    setOpSigs(['']);
    setRecordId('');
    setPartNumber('');
    setPartSearch('');
    setEmpSearch('');
    setTrainedKeys(new Set());
    setTypedDocuments('');
    setTypedDescription('');
    setHireDate('');
    setTrainingStartDate(todayIsoDate());
    setReportOpen(false);
    setSavedReport(null);
    setPdfUrl('');
  };

  const S = {
    card: { background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 12, padding: 20, marginBottom: 16 } as const,
    btn: { padding: '12px 24px', border: 'none', borderRadius: 8, fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', minHeight: 48 } as const,
    input: { width: '100%', padding: 12, background: 'rgba(255,255,255,0.04)', border: '1.5px solid var(--border)', borderRadius: 8, color: 'var(--text-primary)', fontSize: '0.9rem', fontFamily: 'inherit', minHeight: 48, boxSizing: 'border-box' as const },
  };

  const isStandalone = window.location.pathname.replace(/\/$/, '') === '/FN135';
  const wrapStyle = isStandalone ? { maxWidth: 800, margin: '0 auto', padding: 24 } : {};

  if (loading) {
    return (
      <div style={{ ...wrapStyle, textAlign: 'center', padding: 60, color: 'var(--text-muted)' }}>
        <div style={{ fontSize: '2rem', marginBottom: 8 }}>⏳</div>Loading training data...
      </div>
    );
  }

  if (step === 'login') {
    return (
      <div style={{ maxWidth: 560, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', margin: '30px 0 20px' }}>
          <div style={{ fontSize: '2.5rem' }}>📋</div>
          <h1 style={{ fontSize: '1.4rem' }}>FN-135 Training Record</h1>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Ramko Injection Inc.</p>
          <a href="/FN135/reports" style={{ display: 'inline-block', marginTop: 10, color: '#93c5fd', fontSize: '0.85rem', fontWeight: 700 }}>
            Past Reports & Follow-up
          </a>
        </div>
        <div style={{
          fontSize: '0.75rem', lineHeight: 1.45, color: '#fca5a5', marginBottom: 12, padding: '10px 12px',
          border: '1px solid rgba(248,113,113,0.35)', borderRadius: 8, background: 'rgba(239,68,68,0.08)',
        }}>
          NOTE: Trainee must demonstrate ability in each area being trained and must be competent before moving forward to a different process on the same part#.
        </div>
        <div style={S.card}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Type of training</label>
              <div style={{ ...S.input, minHeight: 44, display: 'flex', alignItems: 'center' }}>Production Process</div>
            </div>
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Training Start Date</label>
              <input type="date" value={trainingStartDate} onChange={e => setTrainingStartDate(e.target.value)} style={{ ...S.input, minHeight: 44 }} />
            </div>
          </div>

          <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Trainer</label>
          <input placeholder="🔍 Search trainer..." value={trainerSearch} onChange={e => setTrainerSearch(e.target.value)} style={{ ...S.input, marginBottom: 6 }} />
          <select
            style={S.input}
            onChange={e => setTrainer(employees.find(emp => String(emp.employee_number) === e.target.value) || null)}
            value={trainer?.employee_number || ''}
          >
            <option value="">— Choose Trainer —</option>
            {employees
              .filter(emp => {
                const dept = (emp.department || '').toLowerCase();
                if (!(dept.includes('trainer') || dept.includes('breaker') || dept.includes('operator'))) return false;
                if (!trainerSearch) return true;
                const query = trainerSearch.toLowerCase();
                return `${emp.first_name} ${emp.last_name}`.toLowerCase().includes(query) || String(emp.employee_number || '').includes(query);
              })
              .map((emp, index) => (
                <option key={index} value={emp.employee_number}>#{emp.employee_number} — {emp.first_name} {emp.last_name} — {emp.department}</option>
              ))}
          </select>

          <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block', marginBottom: 6, marginTop: 16 }}>Part Number</label>
          <input
            placeholder="🔍 Search part number..."
            value={partSearch}
            onChange={e => {
              setPartSearch(e.target.value);
              setPartNumber('');
              setTrainedKeys(new Set());
              setTypedDocuments('');
              setTypedDescription('');
            }}
            style={S.input}
          />

          {partSearch && !partNumber && (
            <div style={{ maxHeight: 200, overflowY: 'auto', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 8, marginTop: 4 }}>
              {matchedParts.slice(0, 50).map(part => (
                <div
                  key={part}
                  onClick={() => choosePart(part)}
                  style={{ padding: '10px 12px', borderBottom: '1px solid var(--border)', cursor: 'pointer', display: 'flex', flexDirection: 'column' }}
                >
                  <span style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)' }}>{part}</span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    {masterParts.find(item => item.part === part)?.desc || 'No description'}
                  </span>
                </div>
              ))}
              {matchedParts.length === 0 && (
                <div onClick={() => choosePart(partSearch)} style={{ padding: '10px 12px', cursor: 'pointer', color: 'var(--blue)' }}>
                  + Use custom part "{partSearch}"
                </div>
              )}
              {matchedParts.length > 0 && !matchedParts.includes(partSearch) && (
                <div onClick={() => choosePart(partSearch)} style={{ padding: '10px 12px', cursor: 'pointer', color: 'var(--blue)', borderTop: '1px solid var(--border)' }}>
                  + Use exact text "{partSearch}"
                </div>
              )}
            </div>
          )}

          {partNumber && (
            <div style={{ marginTop: 8, padding: 12, background: 'rgba(59,130,246,0.06)', borderRadius: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                <div style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Description</div>
                  {description ? (
                    <div style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.88rem', marginTop: 2 }}>{description}</div>
                  ) : (
                    <input
                      placeholder="Part description"
                      value={typedDescription}
                      onChange={e => setTypedDescription(e.target.value)}
                      style={{ ...S.input, minHeight: 40, marginTop: 4, padding: 8, fontSize: '0.85rem' }}
                    />
                  )}
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: 6 }}>
                    {groupedDocs.length} documents{groupedDocs.length > 0 ? ` · trained ${trainedCount}/${groupedDocs.length}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPartNumber('');
                    setTrainedKeys(new Set());
                    setTypedDocuments('');
                    setTypedDescription('');
                  }}
                  style={{ background: 'transparent', border: '1px solid var(--border)', borderRadius: 4, padding: '4px 8px', fontSize: '0.7rem', color: 'var(--text-muted)', cursor: 'pointer' }}
                >
                  Change
                </button>
              </div>
              {groupedDocs.length === 0 ? (
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 6 }}>No matching documents — type the document number</div>
                  <input
                    placeholder="e.g. WI-246a,b,c,d · Rev D"
                    value={typedDocuments}
                    onChange={e => setTypedDocuments(e.target.value)}
                    style={{ ...S.input, minHeight: 44, padding: 10, fontSize: '0.88rem' }}
                  />
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {groupedDocs.map(doc => {
                    const trained = trainedKeys.has(doc.key);
                    return (
                      <div
                        key={doc.key}
                        onClick={() => toggleTrained(doc.key)}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px',
                          background: trained ? 'rgba(0,212,170,0.08)' : 'rgba(255,255,255,0.04)',
                          border: `1px solid ${trained ? 'rgba(0,212,170,0.35)' : 'var(--border)'}`,
                          borderRadius: 8, cursor: 'pointer',
                        }}
                      >
                        <div style={{
                          width: 22, height: 22, borderRadius: 4, flexShrink: 0,
                          background: trained ? 'var(--green)' : 'transparent',
                          border: `2px solid ${trained ? 'var(--green)' : 'var(--border)'}`,
                          color: '#0a0f1e', fontSize: '0.7rem', fontWeight: 800,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}>{trained ? '✓' : ''}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.3 }}>{formatGroupedDoc(doc)}</div>
                          {doc.title && doc.title !== doc.displayId && (
                            <div style={{ fontSize: '0.8rem', marginTop: 2, color: 'var(--text-muted)', lineHeight: 1.3 }}>{doc.title}</div>
                          )}
                        </div>
                        <div style={{ flexShrink: 0, fontWeight: 700, fontSize: '0.8rem', color: trained ? 'var(--green)' : 'var(--text-muted)' }}>Trained</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block', marginBottom: 6, marginTop: 16 }}>Trainee Name</label>
          <input placeholder="Search trainee..." value={empSearch} onChange={e => setEmpSearch(e.target.value)} style={{ ...S.input, marginBottom: 6 }} />
          <select
            style={S.input}
            value={selectedEmp?.employee_number || ''}
            onChange={e => {
              const emp = employees.find(item => String(item.employee_number) === e.target.value) || null;
              setSelectedEmp(emp);
              setHireDate(toDateInputValue(emp?.hire_date || ''));
            }}
          >
            <option value="">— Choose Trainee —</option>
            {employees
              .filter(emp => {
                const dept = (emp.department || '').toLowerCase();
                if (!(dept.includes('operator') || dept.includes('breaker') || dept.includes('trainer'))) return false;
                if (!empSearch) return true;
                const query = empSearch.toLowerCase();
                return `${emp.first_name} ${emp.last_name}`.toLowerCase().includes(query) || String(emp.employee_number || '').includes(query);
              })
              .map((emp, index) => (
                <option key={index} value={emp.employee_number}>#{emp.employee_number} — {emp.first_name} {emp.last_name} — {emp.department}</option>
              ))}
          </select>

          {selectedEmp && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
              <div>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>ID#</label>
                <div style={{ ...S.input, minHeight: 44, display: 'flex', alignItems: 'center' }}>{selectedEmp.employee_number}</div>
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>Date of Hire</label>
                <input type="date" value={hireDate} onChange={e => setHireDate(e.target.value)} style={{ ...S.input, minHeight: 44 }} />
              </div>
            </div>
          )}

          <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block', marginBottom: 8, marginTop: 16 }}>Document # (If Applicable)</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {FN135_PROCESSES.map(process => {
              const checked = selectedProcesses.includes(process);
              return (
                <div
                  key={process}
                  onClick={() => setSelectedProcesses(prev => checked ? prev.filter(item => item !== process) : [...prev, process])}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 6, cursor: 'pointer', fontSize: '0.8rem',
                    background: checked ? 'rgba(59,130,246,0.1)' : 'rgba(255,255,255,0.03)',
                    border: `1.5px solid ${checked ? 'var(--blue)' : 'var(--border)'}`,
                  }}
                >
                  <div style={{
                    width: 18, height: 18, borderRadius: 4, flexShrink: 0,
                    border: `2px solid ${checked ? 'var(--blue)' : 'var(--border)'}`,
                    background: checked ? 'var(--blue)' : 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#fff', fontSize: '0.65rem', fontWeight: 700,
                  }}>{checked ? '✓' : ''}</div>
                  {process}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!trainer || !partNumber || !selectedEmp || !selectedProcesses.length}
            onClick={startChecklist}
            style={{ ...S.btn, width: '100%', marginTop: 16, background: 'var(--blue)', color: '#fff', opacity: (trainer && partNumber && selectedEmp && selectedProcesses.length) ? 1 : 0.4 }}
          >
            Continue →
          </button>
        </div>
      </div>
    );
  }

  if (step === 'results') {
    return (
      <div>
        <h2 style={{ color: 'var(--blue)', marginBottom: 12 }}>✅ {selectedEmp?.first_name} {selectedEmp?.last_name}</h2>
        <div style={S.card}>
          <ChecklistForm
            empName={`${selectedEmp?.first_name} ${selectedEmp?.last_name}`}
            empId={selectedEmp?.employee_number || ''}
            partNumber={partNumber}
            partDescription={description}
            result={results[0]}
            onChange={result => setResults(prev => prev.map((old, index) => index === 0 ? result : old))}
          />
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
          <button type="button" onClick={() => setStep('login')} style={{ ...S.btn, background: 'rgba(255,255,255,0.05)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}>← Back</button>
          <button type="button" onClick={() => setStep('signatures')} style={{ ...S.btn, flex: 1, background: 'var(--blue)', color: '#fff' }}>Signatures →</button>
        </div>
      </div>
    );
  }

  if (step === 'signatures') {
    return (
      <div>
        <h2 style={{ color: 'var(--blue)', marginBottom: 12 }}>✍️ Signatures</h2>
        <div style={S.card}>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6, display: 'block' }}>
            Trainer: {trainer?.first_name} {trainer?.last_name}
          </label>
          <SignaturePad canvasId="trainer_sig" onSignatureChange={setTrainerSig} />
        </div>
        <div style={S.card}>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6, display: 'block' }}>
            Trainee Signature — {selectedEmp?.first_name} {selectedEmp?.last_name}
          </label>
          <SignaturePad canvasId="op_sig_0" onSignatureChange={sig => setOpSigs([sig])} />
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
          <button type="button" onClick={() => setStep('results')} style={{ ...S.btn, background: 'rgba(255,255,255,0.05)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}>← Back</button>
          <button type="button" onClick={() => setStep('review')} style={{ ...S.btn, flex: 1, background: 'var(--blue)', color: '#fff' }}>Review →</button>
        </div>
      </div>
    );
  }

  if (step === 'review') {
    const result = results[0];
    const passCount = result?.checklist.filter(cell => cell.passed === true).length || 0;
    const total = result?.checklist.length || 9;
    const followUpLabel = result?.followUpCode === 'NF' ? 'NF — No follow-up needed'
      : result?.followUpCode === 'NI' ? 'NI — Follow-up required'
      : result?.followUpCode === 'SI' ? 'SI — Significant improvement'
      : 'Not selected';
    return (
      <div>
        <h2 style={{ color: 'var(--blue)', marginBottom: 12 }}>📝 Review & Submit</h2>
        <div style={S.card}>
          <ReviewRow label="Type of training" value="Production Process" />
          <ReviewRow label="Trainer" value={`${trainer?.first_name} ${trainer?.last_name}`} />
          <ReviewRow label="Trainee Name" value={`${selectedEmp?.first_name} ${selectedEmp?.last_name}`} />
          <ReviewRow label="ID#" value={String(selectedEmp?.employee_number || '')} />
          <ReviewRow label="Date of Hire" value={hireDate || '—'} />
          <ReviewRow label="Training Start Date" value={trainingStartDate || '—'} />
          <ReviewRow label="Part#" value={partNumber} />
          <ReviewRow label="Description" value={description || '—'} />
          <ReviewRow label="Document#" value={documentNumber || '—'} />
          <div style={{ padding: '8px 0 12px', borderBottom: '1px solid var(--border)' }}>
            {groupedDocs.length > 0 ? groupedDocs.map(doc => (
              <div key={doc.key} style={{ fontSize: '0.82rem', marginBottom: 6 }}>
                {formatGroupedDoc(doc)}{trainedKeys.has(doc.key) ? ' ✓' : ''}
              </div>
            )) : (
              <div style={{ fontSize: '0.82rem', color: typedDocuments.trim() ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                {typedDocuments.trim() || 'No documents'}
              </div>
            )}
          </div>
          <ReviewRow label="Document # (If Applicable)" value={selectedProcesses.join(', ')} />
          <ReviewRow label="Initial Results" value={`${passCount}/${total} passed`} />
          <ReviewRow label="Follow-up" value={followUpLabel} />
          <ReviewRow label="Trainer Sig" value={trainerSig ? 'Yes' : 'No'} />
          <ReviewRow label="Trainee Sig" value={opSigs[0] ? 'Yes' : 'No'} />
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
          <button type="button" onClick={() => setStep('signatures')} style={{ ...S.btn, background: 'rgba(255,255,255,0.05)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}>← Back</button>
          <button type="button" disabled={submitting} onClick={() => void handleSubmit()} style={{ ...S.btn, flex: 1, background: 'var(--green)', color: '#fff' }}>
            {submitting ? '⏳ Saving...' : '💾 Submit Training Record'}
          </button>
        </div>
      </div>
    );
  }

  if (step === 'done') {
    return (
      <div style={{ textAlign: 'center', padding: '40px 20px' }}>
        {reportOpen && savedReport && (
          <Fn135Report data={savedReport} pdfUrl={pdfUrl} onClose={() => setReportOpen(false)} />
        )}
        <div style={{ fontSize: '4rem', marginBottom: 16 }}>✅</div>
        <h1>Training Record Saved!</h1>
        <div style={{ fontSize: '0.85rem', color: 'var(--blue)', margin: '8px 0 24px', fontFamily: 'monospace' }}>{recordId}</div>
        <p style={{ color: 'var(--text-muted)', marginBottom: 24 }}>{selectedEmp?.first_name} {selectedEmp?.last_name} recorded</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {savedReport && (
            <button type="button" onClick={() => setReportOpen(true)} style={{ ...S.btn, background: '#0f172a', color: '#fff', width: '100%' }}>
              Open Training Report
            </button>
          )}
          {pdfUrl && (
            <a href={pdfUrl} target="_blank" rel="noreferrer" style={{ ...S.btn, background: '#0f766e', color: '#fff', width: '100%', textDecoration: 'none', display: 'block', boxSizing: 'border-box' }}>
              Open PDF
            </a>
          )}
          <a href="/FN135/reports" style={{ ...S.btn, background: '#ea580c', color: '#fff', width: '100%', textDecoration: 'none', display: 'block', boxSizing: 'border-box' }}>
            Past Reports & Follow-up
          </a>
          <button type="button" onClick={resetApp} style={{ ...S.btn, background: 'var(--blue)', color: '#fff', width: '100%' }}>
            New Training Record
          </button>
        </div>
      </div>
    );
  }

  return null;
}
