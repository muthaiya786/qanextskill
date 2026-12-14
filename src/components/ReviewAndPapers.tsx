import { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Lock,
  Printer,
  Search,
  Send,
  XCircle,
} from 'lucide-react';
import { exportPaperToDocx } from '../lib/exportDocx';
import { buildPaperQrPayload, getDisplayPaperCode } from '../lib/qr';
import { EXAM_CYCLES, getExamCycleMeta } from '../lib/rbac';
import { QrCodeBadge } from './QrCodeBadge';
import type {
  AuditLog,
  Paper,
  PaperStatus,
  ProgrammeType,
  UserProfile,
  UserRole,
} from '../types/qapgs';

interface ReviewAndPapersProps {
  mode: 'review_approval' | 'paper_history';
  profile: UserProfile;
  effectiveRole: UserRole;
  papers: Paper[];
  auditLogs: AuditLog[];
  onReviewPaper: (
    paper: Paper,
    decision: 'Approved' | 'Rejected' | 'Finalized' | 'Printed' | 'Submitted',
    remarks: string
  ) => Promise<void>;
  onTrackDownload: (paper: Paper, formatLabel: string) => Promise<void>;
  onClonePaper: (paper: Paper) => Promise<void>;
}

export function ReviewAndPapers({
  mode,
  profile,
  effectiveRole,
  papers,
  auditLogs,
  onReviewPaper,
  onTrackDownload,
  onClonePaper,
}: ReviewAndPapersProps) {
  const isReviewer = effectiveRole === 'admin' || effectiveRole === 'hod';
  const isExamCell = effectiveRole === 'exam_cell';

  const [search, setSearch] = useState('');
  const [programmeFilter, setProgrammeFilter] = useState<'ALL' | ProgrammeType>('ALL');
  const [examFilter, setExamFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>(
    mode === 'review_approval' ? 'Submitted' : 'ALL'
  );
  const [selectedPaperId, setSelectedPaperId] = useState<string>(
    papers[0]?.id || ''
  );
  const [viewMode, setViewMode] = useState<'paper' | 'answer_key' | 'combined'>(
    'paper'
  );
  const [showWatermark, setShowWatermark] = useState(true);
  const [remarks, setRemarks] = useState('');
  const [exporting, setExporting] = useState(false);

  const visiblePapers = papers.filter((p) => {
    if (
      isExamCell &&
      p.status !== 'Approved' &&
      p.status !== 'Finalized' &&
      p.status !== 'Printed'
    ) {
      return false;
    }
    if (programmeFilter !== 'ALL' && p.programme !== programmeFilter) return false;
    if (examFilter !== 'ALL' && p.examType !== examFilter) return false;
    if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
    if (
      search.trim() &&
      !p.title.toLowerCase().includes(search.toLowerCase()) &&
      !p.subjectCode.toLowerCase().includes(search.toLowerCase()) &&
      !p.syllabusCode.toLowerCase().includes(search.toLowerCase()) &&
      !getDisplayPaperCode(p).toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const selectedPaper =
    visiblePapers.find((p) => p.id === selectedPaperId) ||
    visiblePapers[0] ||
    null;

  const paperLogs = selectedPaper
    ? auditLogs.filter((l) => l.entityId === selectedPaper.id)
    : [];

  async function handleDocxExport(exportType: 'question_paper' | 'answer_key' | 'combined') {
    if (!selectedPaper) return;
    setExporting(true);
    try {
      await exportPaperToDocx(selectedPaper, exportType);
      await onTrackDownload(selectedPaper, `DOCX (${exportType})`);
    } finally {
      setExporting(false);
    }
  }

  async function handlePrintPdf() {
    if (!selectedPaper) return;
    await onTrackDownload(selectedPaper, `PDF/Print (${viewMode})`);
    window.print();
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {mode === 'review_approval'
              ? 'Review & approval'
              : isExamCell
                ? 'Approved papers & print vault'
                : 'Paper history & export'}
          </h1>
          <p className="text-sm font-medium text-slate-600 mt-1">
            {mode === 'review_approval'
              ? 'Inspect submitted papers and answer keys, approve or return with remarks, and lock versions.'
              : isExamCell
                ? 'View approved papers only, download watermarked PDF/DOCX packs, and mark printed.'
                : 'Browse generated sets, clone previous papers, or export PDF and Word packs.'}
          </p>
        </div>

        {selectedPaper && (
          <button
            type="button"
            disabled={exporting}
            onClick={() =>
              handleDocxExport(
                viewMode === 'paper'
                  ? 'question_paper'
                  : viewMode === 'answer_key'
                    ? 'answer_key'
                    : 'combined'
              )
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-sm whitespace-nowrap disabled:opacity-60 shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>{exporting ? 'Exporting...' : 'Download DOCX'}</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subject, QR code, or title..."
            className="w-full pl-9 pr-3 py-2 text-sm font-medium border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={programmeFilter}
          onChange={(e) => setProgrammeFilter(e.target.value as 'ALL' | ProgrammeType)}
          className="px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">All programmes (UG &amp; PG)</option>
          <option value="UG">UG (Sem 1–6)</option>
          <option value="PG">PG (Sem 1–4)</option>
        </select>
        <select
          value={examFilter}
          onChange={(e) => setExamFilter(e.target.value)}
          className="px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">All exam types</option>
          {EXAM_CYCLES.map((c) => (
            <option key={c.type} value={c.type}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">All visible statuses</option>
          {!isExamCell && <option value="Draft">Draft</option>}
          {!isExamCell && <option value="Submitted">Submitted</option>}
          {!isExamCell && <option value="Rejected">Rejected</option>}
          <option value="Approved">Approved</option>
          <option value="Finalized">Finalized</option>
          <option value="Printed">Printed</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="no-print lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700 bg-slate-50/70">
            <span>{visiblePapers.length} paper(s)</span>
            <span className="font-mono text-blue-900">{mode === 'review_approval' ? 'Queue' : 'Repository'}</span>
          </div>
          <div className="divide-y divide-slate-200 max-h-[650px] overflow-y-auto">
            {visiblePapers.length === 0 ? (
              <div className="p-8 text-center text-sm font-semibold text-slate-600">
                No papers match this filter. Switch the status filter to “All visible statuses” to inspect all records.
              </div>
            ) : (
              visiblePapers.map((p) => {
                const active = selectedPaper?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedPaperId(p.id);
                      setRemarks('');
                    }}
                    className={`w-full text-left p-4 transition-colors ${
                      active ? 'bg-blue-50 border-l-0' : 'interactive-row'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-bold text-blue-900">
                        {p.subjectCode} · {p.programme} S{p.semester} · {getDisplayPaperCode(p)}
                      </span>
                      <PaperStatusText status={p.status} />
                    </div>
                    <p className="text-sm font-bold text-slate-900 mt-1">
                      {p.subjectName}
                    </p>
                    <p className="text-xs font-semibold text-slate-600 mt-1 tabular-nums">
                      {getExamCycleMeta(p.examType).label} · {p.maxMarks}M · v{p.version} · {p.downloadCount} exports
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Preview & Actions */}
        <div className="lg:col-span-8 space-y-5">
          {!selectedPaper ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm font-semibold text-slate-600">
              Select a paper from the list to inspect, review, print, or export.
            </div>
          ) : (
            <>
              <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'paper', label: 'Question paper' },
                        { id: 'answer_key', label: 'Answer key' },
                        { id: 'combined', label: 'Examiner pack' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setViewMode(m.id)}
                        className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors whitespace-nowrap ${
                          viewMode === m.id
                            ? 'bg-white text-blue-950 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showWatermark}
                        onChange={(e) => setShowWatermark(e.target.checked)}
                      />
                      <span>Confidential header</span>
                    </label>
                    <button
                      type="button"
                      onClick={handlePrintPdf}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print / PDF</span>
                    </button>
                  </div>
                </div>

                {selectedPaper.reviewRemarks && (
                  <div className="p-3.5 highlight-amber rounded-lg text-xs font-semibold">
                    <span className="font-bold">Scrutiny remarks: </span>
                    {selectedPaper.reviewRemarks}
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
                  {!isExamCell && (
                    <button
                      type="button"
                      onClick={() => onClonePaper(selectedPaper)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Clone to draft</span>
                    </button>
                  )}

                  {!isExamCell &&
                    selectedPaper.createdBy === profile.uid &&
                    (selectedPaper.status === 'Draft' ||
                      selectedPaper.status === 'Rejected') && (
                      <button
                        type="button"
                        onClick={() =>
                          onReviewPaper(
                            selectedPaper,
                            'Submitted',
                            'Submitted by faculty for HOD scrutiny'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit for approval</span>
                      </button>
                    )}

                  {isReviewer && selectedPaper.status !== 'Printed' && (
                    <div className="w-full pt-2 flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                        placeholder="Add approval note or rejection remarks..."
                        className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        {selectedPaper.status !== 'Approved' && (
                          <button
                            type="button"
                            onClick={() =>
                              onReviewPaper(
                                selectedPaper,
                                'Approved',
                                remarks || 'Approved by HOD for examination.'
                              )
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-600"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                        )}
                        {selectedPaper.status === 'Approved' && (
                          <button
                            type="button"
                            onClick={() =>
                              onReviewPaper(
                                selectedPaper,
                                'Finalized',
                                remarks || 'Locked and released to Exam Cell.'
                              )
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Finalize & lock</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onReviewPaper(
                              selectedPaper,
                              'Rejected',
                              remarks || 'Returned for question revision.'
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {(isExamCell || effectiveRole === 'admin') &&
                    (selectedPaper.status === 'Approved' ||
                      selectedPaper.status === 'Finalized') && (
                      <button
                        type="button"
                        onClick={() =>
                          onReviewPaper(
                            selectedPaper,
                            'Printed',
                            'Marked as printed and issued by Exam Cell'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-600 ml-auto"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Mark as printed / issued</span>
                      </button>
                    )}
                </div>
              </div>

              {/* Printable Sheet */}
              <div className="print-sheet bg-white border border-slate-200 rounded-xl p-8 space-y-6">
                {showWatermark && (
                  <div className="text-center text-xs font-mono tracking-widest text-slate-400 border-b border-dashed border-slate-200 pb-2">
                    CONFIDENTIAL · HINDUSTAN COLLEGE EXAMINATION CELL · {selectedPaper.status.toUpperCase()}
                  </div>
                )}

                <div className="border border-slate-300 rounded-lg p-5 text-center space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <QrCodeBadge
                      payload={
                        selectedPaper.qrPayload ||
                        buildPaperQrPayload(selectedPaper)
                      }
                      paperCode={getDisplayPaperCode(selectedPaper)}
                      size={56}
                    />
                    <div className="border border-slate-400 px-3 py-1.5 text-xs font-mono">
                      Reg. No: [ _ _ _ _ _ _ _ _ _ ]
                    </div>
                  </div>
                  <h2 className="text-base font-bold uppercase tracking-wide text-slate-900">
                    Hindustan College · Department {selectedPaper.deptCode}
                  </h2>
                  <p className="text-xs font-bold text-slate-800">
                    {getExamCycleMeta(selectedPaper.examType).label} — {selectedPaper.examMonthYear}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-left text-xs pt-2 border-t border-slate-200">
                    <p>
                      <span className="font-semibold">Course:</span> {selectedPaper.subjectCode} — {selectedPaper.subjectName}
                    </p>
                    <p>
                      <span className="font-semibold">Programme:</span> {selectedPaper.degree} ({selectedPaper.programme}) · Sem {selectedPaper.semester}
                    </p>
                    <p>
                      <span className="font-semibold">Duration:</span> {selectedPaper.duration}
                    </p>
                    <p>
                      <span className="font-semibold">Maximum Marks:</span> {selectedPaper.maxMarks}
                    </p>
                  </div>
                </div>

                {(viewMode === 'paper' || viewMode === 'combined') && (
                  <div className="space-y-6">
                    {selectedPaper.instructions.length > 0 && (
                      <div className="text-xs text-slate-700 space-y-1">
                        <p className="font-semibold text-slate-900">
                          Instructions to candidates:
                        </p>
                        <ul className="list-disc pl-5 space-y-0.5">
                          {selectedPaper.instructions.map((ins, i) => (
                            <li key={i}>{ins}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {selectedPaper.sections.map((sec) => (
                      <div key={sec.part} className="space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-300 pb-1">
                          <h3 className="text-sm font-bold text-slate-900">
                            PART {sec.part} — {sec.label}
                          </h3>
                          <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            ({sec.questionsToAnswer} × {sec.marksEach} = {sec.totalMarks} Marks)
                          </span>
                        </div>
                        <div className="space-y-3">
                          {sec.questions.map((q, idx) => (
                            <div key={idx} className="space-y-1">
                              {q.isOrAlternative && (
                                <p className="text-center text-xs font-semibold text-slate-600 py-0.5">
                                  (OR)
                                </p>
                              )}
                              <div className="flex items-start justify-between gap-4 text-sm text-slate-900">
                                <div className="leading-relaxed">
                                  <span className="font-mono font-semibold mr-2">
                                    {q.subLabel
                                      ? `${q.questionNo}(${q.subLabel})`
                                      : `${q.questionNo}.`}
                                  </span>
                                  <span>{q.questionText}</span>
                                  {q.equationLatex && (
                                    <div className="mt-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded font-mono text-xs text-slate-800">
                                      {q.equationLatex}
                                    </div>
                                  )}
                                  {q.diagramImage && (
                                    <div className="mt-2 border border-slate-200 rounded-lg p-2.5 bg-white inline-block">
                                      <img
                                        src={q.diagramImage}
                                        alt={q.diagramNote || `Question ${q.questionNo} diagram`}
                                        className="max-h-52 w-auto object-contain rounded"
                                      />
                                      {q.diagramNote && (
                                        <p className="text-[11px] text-slate-500 mt-1 text-center">
                                          {q.diagramNote}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                  {!q.diagramImage && q.diagramNote && (
                                    <p className="text-xs italic text-slate-500 mt-1">
                                      [Figure reference: {q.diagramNote}]
                                    </p>
                                  )}
                                  {q.mcqOptions && q.mcqOptions.length > 0 && (
                                    <p className="text-xs text-slate-700 mt-1 pl-6">
                                      {q.mcqOptions
                                        .map(
                                          (opt, oi) =>
                                            `(${String.fromCharCode(65 + oi)}) ${opt}`
                                        )
                                        .join('   ')}
                                    </p>
                                  )}
                                </div>
                                <span className="font-mono text-xs text-slate-500 whitespace-nowrap shrink-0">
                                  [{q.coCode} · {q.bloomLevel} · {q.marks}M]
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {(viewMode === 'answer_key' || viewMode === 'combined') && (
                  <div className="space-y-5 pt-4 border-t border-slate-300">
                    <h3 className="text-sm font-bold uppercase text-center text-slate-900">
                      Examiner Answer Key &amp; Marking Scheme · Code: {getDisplayPaperCode(selectedPaper)}
                    </h3>
                    {selectedPaper.sections.map((sec) => (
                      <div key={sec.part} className="space-y-3">
                        <h4 className="text-xs font-bold text-slate-900 border-b border-slate-200 pb-1">
                          PART {sec.part} — Key
                        </h4>
                        {sec.questions.map((q, idx) => (
                          <div key={idx} className="text-xs text-slate-700 space-y-1">
                            <p className="font-semibold text-slate-900">
                              {q.subLabel ? `${q.questionNo}(${q.subLabel})` : `${q.questionNo}.`} [{q.marks} Marks]
                            </p>
                            <p className="leading-relaxed">{q.modelAnswer}</p>
                            {q.markSplit.length > 0 && (
                              <ul className="list-disc pl-5 text-slate-600">
                                {q.markSplit.map((m, mi) => (
                                  <li key={mi}>
                                    {m.point} — <span className="font-mono font-semibold">{m.marks}M</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {!isExamCell && paperLogs.length > 0 && (
                <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Paper audit trail
                  </h3>
                  <div className="divide-y divide-slate-100">
                    {paperLogs.map((log) => (
                      <div
                        key={log.id}
                        className="py-2 flex items-center justify-between gap-4 text-xs"
                      >
                        <div>
                          <span className="font-medium text-slate-900">{log.action}</span>
                          <span className="text-slate-500"> · {log.remarks}</span>
                        </div>
                        <span className="font-mono text-slate-500 shrink-0">
                          {log.actorName} ({log.actorRole})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PaperStatusText({ status }: { status: PaperStatus }) {
  const color =
    status === 'Approved' || status === 'Finalized' || status === 'Printed'
      ? 'text-emerald-700'
      : status === 'Rejected'
        ? 'text-red-700'
        : status === 'Submitted' || status === 'Under Review'
          ? 'text-amber-800'
          : 'text-slate-600';
  return <span className={`font-bold ${color}`}>{status}</span>;
}
