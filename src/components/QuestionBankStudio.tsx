import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { generateDocId } from '../lib/firebase';
import type {
  BloomLevel,
  CoCode,
  DifficultyLevel,
  MarkSplitItem,
  Question,
  QuestionStatus,
  QuestionType,
  Subject,
  UserProfile,
  UserRole,
} from '../types/qapgs';

interface QuestionBankStudioProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  subjects: Subject[];
  questions: Question[];
  onSaveQuestion: (
    q: Omit<Question, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeleteQuestion: (questionId: string) => Promise<void>;
  onReviewQuestion: (
    q: Question,
    decision: 'Approved' | 'Rejected',
    remarks: string
  ) => Promise<void>;
  onBulkImportQuestions: (
    items: Array<Omit<Question, 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
}

const QUESTION_TYPES: Array<{ value: QuestionType; label: string; defaultMarks: number }> = [
  { value: 'ShortAnswer', label: 'Short Answer (2M)', defaultMarks: 2 },
  { value: 'Paragraph', label: 'Paragraph (5M)', defaultMarks: 5 },
  { value: 'Essay', label: 'Essay / Long Answer (10M)', defaultMarks: 10 },
  { value: 'CaseStudy', label: 'Problem / Case Study', defaultMarks: 10 },
  { value: 'MCQ', label: 'MCQ (1M)', defaultMarks: 1 },
  { value: 'FillBlanks', label: 'Fill in the Blanks', defaultMarks: 1 },
  { value: 'TrueFalse', label: 'True / False', defaultMarks: 1 },
  { value: 'MatchFollowing', label: 'Match the Following', defaultMarks: 5 },
];

const BLOOMS: BloomLevel[] = [
  'Remember',
  'Understand',
  'Apply',
  'Analyze',
  'Evaluate',
  'Create',
];
const DIFFICULTIES: DifficultyLevel[] = ['Easy', 'Medium', 'Hard'];
const COS: CoCode[] = ['CO1', 'CO2', 'CO3', 'CO4', 'CO5'];

interface AiDraftQuestion {
  topic: string;
  questionText: string;
  mcqOptions: string[];
  correctOption: string;
  modelAnswer: string;
  markSplit: MarkSplitItem[];
  alternativeAnswers: string;
  reference: string;
  selected: boolean;
}

export function QuestionBankStudio({
  profile,
  effectiveRole,
  subjects,
  questions,
  onSaveQuestion,
  onDeleteQuestion,
  onReviewQuestion,
  onBulkImportQuestions,
}: QuestionBankStudioProps) {
  const isReviewer = effectiveRole === 'admin' || effectiveRole === 'hod';

  const [subjectFilter, setSubjectFilter] = useState<string>(subjects[0]?.id || 'ALL');
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const [selectedQuestionId, setSelectedQuestionId] = useState<string>(
    questions[0]?.id || ''
  );
  const [reviewRemark, setReviewRemark] = useState('');

  // Authoring Modal
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formSubjectId, setFormSubjectId] = useState<string>(subjects[0]?.id || '');
  const [formUnitNo, setFormUnitNo] = useState<number>(1);
  const [formTopic, setFormTopic] = useState('');
  const [formType, setFormType] = useState<QuestionType>('ShortAnswer');
  const [formMarks, setFormMarks] = useState<number>(2);
  const [formDifficulty, setFormDifficulty] = useState<DifficultyLevel>('Medium');
  const [formBloom, setFormBloom] = useState<BloomLevel>('Understand');
  const [formCo, setFormCo] = useState<CoCode>('CO1');
  const [formText, setFormText] = useState('');
  const [formMcqOptions, setFormMcqOptions] = useState<string[]>(['', '', '', '']);
  const [formCorrectOption, setFormCorrectOption] = useState('');
  const [formModelAnswer, setFormModelAnswer] = useState('');
  const [formMarkSplit, setFormMarkSplit] = useState<MarkSplitItem[]>([
    { point: 'Core concept & explanation', marks: 2 },
  ]);
  const [formAltAnswers, setFormAltAnswers] = useState('');
  const [formRef, setFormRef] = useState('');
  const [formEquation, setFormEquation] = useState('');
  const [formPairCode, setFormPairCode] = useState('');
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [duplicateAlert, setDuplicateAlert] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // AI Batch Generator Modal
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiSubjectId, setAiSubjectId] = useState<string>(subjects[0]?.id || '');
  const [aiUnitNo, setAiUnitNo] = useState<number>(1);
  const [aiType, setAiType] = useState<QuestionType>('ShortAnswer');
  const [aiMarks, setAiMarks] = useState<number>(2);
  const [aiDifficulty, setAiDifficulty] = useState<DifficultyLevel>('Medium');
  const [aiBloom, setAiBloom] = useState<BloomLevel>('Apply');
  const [aiCo, setAiCo] = useState<CoCode>('CO1');
  const [aiCount, setAiCount] = useState<number>(3);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiDrafts, setAiDrafts] = useState<AiDraftQuestion[]>([]);
  const [savingAiDrafts, setSavingAiDrafts] = useState(false);

  const filteredQuestions = questions.filter((q) => {
    if (subjectFilter !== 'ALL' && q.subjectId !== subjectFilter) return false;
    if (unitFilter !== 'ALL' && q.unitNo !== Number(unitFilter)) return false;
    if (typeFilter !== 'ALL' && q.questionType !== typeFilter) return false;
    if (statusFilter !== 'ALL' && q.status !== statusFilter) return false;
    if (
      search.trim() &&
      !q.questionText.toLowerCase().includes(search.toLowerCase()) &&
      !q.topic.toLowerCase().includes(search.toLowerCase()) &&
      !q.subjectCode.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const selectedQuestion =
    filteredQuestions.find((q) => q.id === selectedQuestionId) ||
    filteredQuestions[0] ||
    null;

  function openNewEditor(prefill?: Partial<Question>) {
    const subId = prefill?.subjectId || (subjectFilter !== 'ALL' ? subjectFilter : subjects[0]?.id || '');
    setEditingId(null);
    setFormSubjectId(subId);
    setFormUnitNo(prefill?.unitNo || 1);
    setFormTopic(prefill?.topic || '');
    setFormType(prefill?.questionType || 'ShortAnswer');
    setFormMarks(prefill?.marks || 2);
    setFormDifficulty(prefill?.difficulty || 'Medium');
    setFormBloom(prefill?.bloomLevel || 'Understand');
    setFormCo(prefill?.coCode || 'CO1');
    setFormText(prefill?.questionText || '');
    setFormMcqOptions(prefill?.mcqOptions || ['', '', '', '']);
    setFormCorrectOption(prefill?.correctOption || '');
    setFormModelAnswer(prefill?.modelAnswer || '');
    setFormMarkSplit(
      prefill?.markSplit && prefill.markSplit.length > 0
        ? prefill.markSplit
        : [{ point: 'Key concept', marks: prefill?.marks || 2 }]
    );
    setFormAltAnswers(prefill?.alternativeAnswers || '');
    setFormRef(prefill?.reference || '');
    setFormEquation(prefill?.equationLatex || '');
    setFormPairCode(prefill?.eitherOrPairCode || '');
    setAiNotice(null);
    setDuplicateAlert(null);
    setShowEditor(true);
  }

  function openEditEditor(q: Question) {
    setEditingId(q.id);
    setFormSubjectId(q.subjectId);
    setFormUnitNo(q.unitNo);
    setFormTopic(q.topic);
    setFormType(q.questionType);
    setFormMarks(q.marks);
    setFormDifficulty(q.difficulty);
    setFormBloom(q.bloomLevel);
    setFormCo(q.coCode);
    setFormText(q.questionText);
    setFormMcqOptions(
      q.mcqOptions && q.mcqOptions.length === 4 ? q.mcqOptions : ['', '', '', '']
    );
    setFormCorrectOption(q.correctOption || '');
    setFormModelAnswer(q.modelAnswer);
    setFormMarkSplit(
      q.markSplit.length > 0 ? q.markSplit : [{ point: 'Key concept', marks: q.marks }]
    );
    setFormAltAnswers(q.alternativeAnswers || '');
    setFormRef(q.reference || '');
    setFormEquation(q.equationLatex || '');
    setFormPairCode(q.eitherOrPairCode || '');
    setAiNotice(null);
    setDuplicateAlert(null);
    setShowEditor(true);
  }

  async function handleAiAnalyzeQuestion() {
    if (formText.trim().length < 5) {
      setAiNotice('Enter at least 5 characters of question text first.');
      return;
    }
    const sub = subjects.find((s) => s.id === formSubjectId);
    const existingForSub = questions
      .filter((q) => q.subjectId === formSubjectId && q.id !== editingId)
      .map((q) => ({ id: q.id, questionText: q.questionText }));

    setAiAnalyzing(true);
    setAiNotice(null);
    setDuplicateAlert(null);
    try {
      const res = await fetch('/api/ai/analyze-question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionText: formText,
          marks: formMarks,
          subjectName: sub ? `${sub.code} ${sub.name}` : 'Information Technology',
          courseOutcomes: sub?.courseOutcomes || [],
          existingQuestions: existingForSub,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI analysis failed');
      }
      if (BLOOMS.includes(data.bloomLevel)) setFormBloom(data.bloomLevel);
      if (DIFFICULTIES.includes(data.difficulty)) setFormDifficulty(data.difficulty);
      if (COS.includes(data.coCode)) setFormCo(data.coCode);
      if (!formModelAnswer.trim() && data.suggestedModelAnswer) {
        setFormModelAnswer(data.suggestedModelAnswer);
      }
      if (Array.isArray(data.suggestedMarkSplit) && data.suggestedMarkSplit.length > 0) {
        setFormMarkSplit(data.suggestedMarkSplit);
      }
      if (data.isNearDuplicate) {
        setDuplicateAlert(`Potential duplicate detected: ${data.duplicateReason}`);
      }
      setAiNotice(data.rationale || 'AI updated Bloom’s level, CO mapping, and model answer.');
    } catch (err) {
      setAiNotice(err instanceof Error ? err.message : 'Unable to reach AI service.');
    } finally {
      setAiAnalyzing(false);
    }
  }

  async function handleSaveForm(targetStatus: QuestionStatus) {
    const sub = subjects.find((s) => s.id === formSubjectId);
    if (!sub) return;
    if (formText.trim().length < 5 || !formTopic.trim()) return;
    if (targetStatus !== 'Draft' && formModelAnswer.trim().length < 5) {
      setAiNotice('Model Answer / Marking Scheme is required before submitting or approving.');
      return;
    }

    setSaving(true);
    try {
      const existing = editingId ? questions.find((q) => q.id === editingId) : null;
      const id = existing ? existing.id : generateDocId('q');
      const payload: Omit<Question, 'createdAt' | 'updatedAt'> = {
        id,
        subjectId: sub.id,
        subjectCode: sub.code,
        unitNo: Number(formUnitNo),
        topic: formTopic.trim(),
        questionType: formType,
        questionText: formText.trim(),
        ...(formType === 'MCQ'
          ? {
              mcqOptions: formMcqOptions.map((o) => o.trim()).filter(Boolean).slice(0, 4),
              correctOption: formCorrectOption.trim(),
            }
          : {}),
        marks: Number(formMarks),
        difficulty: formDifficulty,
        bloomLevel: formBloom,
        coCode: formCo,
        ...(formPairCode.trim() ? { eitherOrPairCode: formPairCode.trim() } : {}),
        modelAnswer: formModelAnswer.trim(),
        markSplit: formMarkSplit.filter((m) => m.point.trim().length > 0),
        ...(formAltAnswers.trim() ? { alternativeAnswers: formAltAnswers.trim() } : {}),
        ...(formRef.trim() ? { reference: formRef.trim() } : {}),
        ...(formEquation.trim() ? { equationLatex: formEquation.trim() } : {}),
        status: targetStatus,
        usageCount: existing ? existing.usageCount : 0,
        createdBy: existing ? existing.createdBy : profile.uid,
        createdByName: existing ? existing.createdByName : profile.displayName,
        ...(targetStatus === 'Approved' ? { reviewedBy: profile.uid } : {}),
      };
      await onSaveQuestion(payload, !existing);
      setSelectedQuestionId(id);
      setShowEditor(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleAiBatchGenerate(e: React.FormEvent) {
    e.preventDefault();
    const sub = subjects.find((s) => s.id === aiSubjectId);
    if (!sub) return;
    const unit = sub.units.find((u) => u.unitNo === aiUnitNo);
    const co = sub.courseOutcomes.find((c) => c.code === aiCo);

    setAiGenerating(true);
    setAiError(null);
    setAiDrafts([]);
    try {
      const res = await fetch('/api/ai/generate-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectCode: sub.code,
          subjectName: sub.name,
          programme: sub.programme,
          semester: sub.semester,
          unitNo: aiUnitNo,
          unitTitle: unit?.title || `Unit ${aiUnitNo}`,
          topics: unit?.topics || '',
          coCode: aiCo,
          coDescription: co?.description || '',
          questionType: aiType,
          marks: aiMarks,
          difficulty: aiDifficulty,
          bloomLevel: aiBloom,
          count: aiCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI generation failed');
      }
      const list = Array.isArray(data.questions) ? data.questions : [];
      setAiDrafts(
        list.map((item: Partial<AiDraftQuestion>) => ({
          topic: item.topic || unit?.title || 'Core Topic',
          questionText: item.questionText || '',
          mcqOptions: Array.isArray(item.mcqOptions) ? item.mcqOptions : [],
          correctOption: item.correctOption || '',
          modelAnswer: item.modelAnswer || '',
          markSplit: Array.isArray(item.markSplit) ? item.markSplit : [],
          alternativeAnswers: item.alternativeAnswers || '',
          reference: item.reference || '',
          selected: true,
        }))
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate questions.');
    } finally {
      setAiGenerating(false);
    }
  }

  async function handleCommitAiDrafts(status: 'Draft' | 'Submitted' | 'Approved') {
    const sub = subjects.find((s) => s.id === aiSubjectId);
    if (!sub) return;
    const chosen = aiDrafts.filter((d) => d.selected && d.questionText.trim().length >= 5);
    if (chosen.length === 0) return;

    setSavingAiDrafts(true);
    try {
      const items: Array<Omit<Question, 'createdAt' | 'updatedAt'>> = chosen.map((d) => ({
        id: generateDocId('qai'),
        subjectId: sub.id,
        subjectCode: sub.code,
        unitNo: aiUnitNo,
        topic: d.topic.slice(0, 150),
        questionType: aiType,
        questionText: d.questionText.slice(0, 3900),
        ...(aiType === 'MCQ'
          ? {
              mcqOptions: d.mcqOptions.slice(0, 4),
              correctOption: d.correctOption.slice(0, 180),
            }
          : {}),
        marks: Number(aiMarks),
        difficulty: aiDifficulty,
        bloomLevel: aiBloom,
        coCode: aiCo,
        modelAnswer: d.modelAnswer.slice(0, 5800),
        markSplit: d.markSplit.slice(0, 10),
        ...(d.alternativeAnswers ? { alternativeAnswers: d.alternativeAnswers.slice(0, 1400) } : {}),
        ...(d.reference ? { reference: d.reference.slice(0, 280) } : {}),
        status,
        usageCount: 0,
        createdBy: profile.uid,
        createdByName: profile.displayName,
        ...(status === 'Approved' ? { reviewedBy: profile.uid } : {}),
      }));
      await onBulkImportQuestions(items);
      setShowAiModal(false);
      setAiDrafts([]);
    } finally {
      setSavingAiDrafts(false);
    }
  }

  function handleCsvExport() {
    const header = [
      'SubjectCode',
      'Unit',
      'Topic',
      'Type',
      'Marks',
      'Difficulty',
      'BloomLevel',
      'CO',
      'QuestionText',
      'ModelAnswer',
      'Status',
    ];
    const rows = filteredQuestions.map((q) => [
      q.subjectCode,
      String(q.unitNo),
      q.topic,
      q.questionType,
      String(q.marks),
      q.difficulty,
      q.bloomLevel,
      q.coCode,
      `"${q.questionText.replace(/"/g, '""')}"`,
      `"${q.modelAnswer.replace(/"/g, '""')}"`,
      q.status,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Hindustan_IT_QuestionBank.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const targetSub =
      subjects.find((s) => s.id === subjectFilter) || subjects[0];
    if (!file || !targetSub) return;

    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return;

    const imported: Array<Omit<Question, 'createdAt' | 'updatedAt'>> = [];
    for (let i = 1; i < Math.min(lines.length, 31); i++) {
      const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
      if (cols.length < 6) continue;
      const unitNo = Math.min(Math.max(Number(cols[0]) || 1, 1), 5);
      const topic = cols[1] || 'Imported Topic';
      const qType: QuestionType = QUESTION_TYPES.some((t) => t.value === cols[2])
        ? (cols[2] as QuestionType)
        : 'ShortAnswer';
      const marks = Math.min(Math.max(Number(cols[3]) || 2, 1), 20);
      const diff: DifficultyLevel = DIFFICULTIES.includes(cols[4] as DifficultyLevel)
        ? (cols[4] as DifficultyLevel)
        : 'Medium';
      const bloom: BloomLevel = BLOOMS.includes(cols[5] as BloomLevel)
        ? (cols[5] as BloomLevel)
        : 'Understand';
      const co: CoCode = COS.includes(cols[6] as CoCode) ? (cols[6] as CoCode) : 'CO1';
      const qText = cols[7] || cols[1];
      const ans = cols[8] || 'Model answer pending update.';
      if (qText.length < 5) continue;

      imported.push({
        id: generateDocId('qcsv'),
        subjectId: targetSub.id,
        subjectCode: targetSub.code,
        unitNo,
        topic,
        questionType: qType,
        questionText: qText,
        marks,
        difficulty: diff,
        bloomLevel: bloom,
        coCode: co,
        modelAnswer: ans,
        markSplit: [{ point: 'Core evaluation points', marks }],
        status: 'Draft',
        usageCount: 0,
        createdBy: profile.uid,
        createdByName: profile.displayName,
      });
    }
    if (imported.length > 0) {
      await onBulkImportQuestions(imported);
    }
    e.target.value = '';
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Question Bank & Answer Key Studio
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Author CO-mapped questions paired with marking schemes, AI Bloom’s tagging, and HOD moderation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap">
            <FileSpreadsheet className="w-4 h-4" />
            <span>Import CSV</span>
            <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
          </label>
          <button
            type="button"
            onClick={handleCsvExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => openNewEditor()}
            disabled={subjects.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>Add Manual</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAiSubjectId(subjectFilter !== 'ALL' ? subjectFilter : subjects[0]?.id || '');
              setAiDrafts([]);
              setAiError(null);
              setShowAiModal(true);
            }}
            disabled={subjects.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>AI Generate Questions</span>
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search question text or topic..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">All Subjects</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} · {s.name}
            </option>
          ))}
        </select>
        <select
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">All Units</option>
          {[1, 2, 3, 4, 5].map((u) => (
            <option key={u} value={String(u)}>
              Unit {u}
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">All Types</option>
          {QUESTION_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="Draft">Draft</option>
          <option value="Submitted">Submitted</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

      {/* Master-Detail Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span>{filteredQuestions.length} questions matching filters</span>
            <span className="font-mono tabular-nums">
              {filteredQuestions.filter((q) => q.status === 'Approved').length} approved
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
            {filteredQuestions.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No questions found. Use “AI Generate Questions” or “Add Manual” to build this subject bank.
              </div>
            ) : (
              filteredQuestions.map((q) => {
                const active = selectedQuestion?.id === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setSelectedQuestionId(q.id);
                      setReviewRemark('');
                    }}
                    className={`w-full text-left p-4 transition-colors ${
                      active ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-mono">
                        {q.subjectCode} · U{q.unitNo} · {q.marks}M · {q.coCode} · {q.bloomLevel}
                      </span>
                      <StatusText status={q.status} />
                    </div>
                    <p className="text-sm font-medium text-slate-900 mt-1.5 line-clamp-2">
                      {q.questionText}
                    </p>
                    <p className="text-xs text-slate-500 mt-1.5">
                      {q.topic} · {q.difficulty} · Used {q.usageCount}x
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Inspector */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          {!selectedQuestion ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Select a question from the list to inspect its full prompt, model answer, and marking scheme.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono">
                    <span>{selectedQuestion.subjectCode}</span>
                    <span>·</span>
                    <span>Unit {selectedQuestion.unitNo}</span>
                    <span>·</span>
                    <span>{selectedQuestion.questionType}</span>
                    <span>·</span>
                    <span>{selectedQuestion.marks} Marks</span>
                    <span>·</span>
                    <span>{selectedQuestion.coCode}</span>
                    <span>·</span>
                    <span>{selectedQuestion.bloomLevel}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Topic: {selectedQuestion.topic} · By {selectedQuestion.createdByName}
                  </p>
                </div>
                <StatusText status={selectedQuestion.status} />
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-500 mb-1.5">
                  Question Prompt
                </h3>
                <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-wrap">
                  {selectedQuestion.questionText}
                </p>
                {selectedQuestion.equationLatex && (
                  <p className="mt-2 p-2.5 bg-slate-50 border border-slate-200 rounded font-mono text-xs text-slate-700">
                    {selectedQuestion.equationLatex}
                  </p>
                )}
                {selectedQuestion.mcqOptions && selectedQuestion.mcqOptions.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs text-slate-700">
                    {selectedQuestion.mcqOptions.map((opt, idx) => (
                      <li key={idx}>
                        <span className="font-mono font-semibold">
                          ({String.fromCharCode(65 + idx)})
                        </span>{' '}
                        {opt}
                        {selectedQuestion.correctOption === opt && (
                          <span className="ml-2 text-emerald-700 font-medium">
                            — Correct Answer
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-xs font-semibold text-slate-500 mb-1.5">
                  Model Answer & Examiner Key
                </h3>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {selectedQuestion.modelAnswer || 'No model answer added yet.'}
                </p>
                {selectedQuestion.markSplit.length > 0 && (
                  <div className="mt-3 border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {selectedQuestion.markSplit.map((ms, idx) => (
                      <div
                        key={idx}
                        className="px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <span className="text-slate-700">{ms.point}</span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {ms.marks}M
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {selectedQuestion.reference && (
                  <p className="text-xs text-slate-500 mt-2">
                    Reference: {selectedQuestion.reference}
                  </p>
                )}
              </div>

              {selectedQuestion.reviewRemarks && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                  <span className="font-semibold">Reviewer Remarks: </span>
                  {selectedQuestion.reviewRemarks}
                </div>
              )}

              {/* Actions */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(isReviewer ||
                    (selectedQuestion.createdBy === profile.uid &&
                      (selectedQuestion.status === 'Draft' ||
                        selectedQuestion.status === 'Rejected'))) && (
                    <button
                      type="button"
                      onClick={() => openEditEditor(selectedQuestion)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                    >
                      Edit Question & Key
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      openNewEditor({
                        ...selectedQuestion,
                        questionText: `${selectedQuestion.questionText} (Variant)`,
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Duplicate</span>
                  </button>

                  {selectedQuestion.createdBy === profile.uid &&
                    (selectedQuestion.status === 'Draft' ||
                      selectedQuestion.status === 'Rejected') && (
                      <button
                        type="button"
                        onClick={() =>
                          onSaveQuestion({ ...selectedQuestion, status: 'Submitted' }, false)
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit for Approval</span>
                      </button>
                    )}

                  {(isReviewer ||
                    (selectedQuestion.createdBy === profile.uid &&
                      (selectedQuestion.status === 'Draft' ||
                        selectedQuestion.status === 'Rejected'))) && (
                    <button
                      type="button"
                      onClick={() => onDeleteQuestion(selectedQuestion.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 ml-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                {isReviewer && selectedQuestion.status !== 'Approved' && (
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <input
                      type="text"
                      value={reviewRemark}
                      onChange={(e) => setReviewRemark(e.target.value)}
                      placeholder="Optional scrutiny remark (required if rejecting)..."
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onReviewQuestion(
                            selectedQuestion,
                            'Approved',
                            reviewRemark || 'Approved by HOD / Reviewer'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-600"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve Question</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onReviewQuestion(
                            selectedQuestion,
                            'Rejected',
                            reviewRemark || 'Please refine question clarity or marking scheme.'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject with Remarks</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Manual / AI-Assisted Question Editor Modal */}
      {showEditor && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full p-6 space-y-5 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingId ? 'Edit Question & Answer Key' : 'Author Question & Answer Key'}
              </h2>
              <button
                type="button"
                onClick={handleAiAnalyzeQuestion}
                disabled={aiAnalyzing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{aiAnalyzing ? 'Analyzing...' : 'AI Auto-Tag & Draft Key'}</span>
              </button>
            </div>

            {aiNotice && (
              <div className="p-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700">
                {aiNotice}
              </div>
            )}
            {duplicateAlert && (
              <div className="p-3 text-xs bg-amber-50 border border-amber-200 rounded-lg text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{duplicateAlert}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Subject
                </label>
                <select
                  value={formSubjectId}
                  onChange={(e) => setFormSubjectId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} · {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Unit Number
                </label>
                <select
                  value={formUnitNo}
                  onChange={(e) => setFormUnitNo(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {[1, 2, 3, 4, 5].map((u) => (
                    <option key={u} value={u}>
                      Unit {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Topic
                </label>
                <input
                  type="text"
                  value={formTopic}
                  onChange={(e) => setFormTopic(e.target.value)}
                  placeholder="e.g. BCNF Decomposition"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Question Type
                </label>
                <select
                  value={formType}
                  onChange={(e) => {
                    const t = e.target.value as QuestionType;
                    setFormType(t);
                    const found = QUESTION_TYPES.find((q) => q.value === t);
                    if (found) setFormMarks(found.defaultMarks);
                  }}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {QUESTION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Marks
                </label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={formMarks}
                  onChange={(e) => setFormMarks(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Difficulty
                </label>
                <select
                  value={formDifficulty}
                  onChange={(e) => setFormDifficulty(e.target.value as DifficultyLevel)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Bloom’s Level
                </label>
                <select
                  value={formBloom}
                  onChange={(e) => setFormBloom(e.target.value as BloomLevel)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {BLOOMS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Course Outcome
                </label>
                <select
                  value={formCo}
                  onChange={(e) => setFormCo(e.target.value as CoCode)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {COS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Question Text
              </label>
              <textarea
                rows={3}
                value={formText}
                onChange={(e) => setFormText(e.target.value)}
                placeholder="Write the complete academic question..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            {formType === 'MCQ' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                {formMcqOptions.map((opt, idx) => (
                  <div key={idx}>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Option {String.fromCharCode(65 + idx)}
                    </label>
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const next = [...formMcqOptions];
                        next[idx] = e.target.value;
                        setFormMcqOptions(next);
                      }}
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                ))}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Correct Option Text
                  </label>
                  <input
                    type="text"
                    value={formCorrectOption}
                    onChange={(e) => setFormCorrectOption(e.target.value)}
                    placeholder="Exact matching option text"
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Model Answer / Marking Key (required for submission)
              </label>
              <textarea
                rows={3}
                value={formModelAnswer}
                onChange={(e) => setFormModelAnswer(e.target.value)}
                placeholder="Provide expected examiner answer..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700">
                  Key Points & Mark Split
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setFormMarkSplit([...formMarkSplit, { point: '', marks: 1 }])
                  }
                  className="text-xs text-blue-900 font-medium hover:underline"
                >
                  + Add Point
                </button>
              </div>
              {formMarkSplit.map((ms, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={ms.point}
                    onChange={(e) => {
                      const next = [...formMarkSplit];
                      next[idx].point = e.target.value;
                      setFormMarkSplit(next);
                    }}
                    placeholder="Evaluation criterion (e.g. Diagram, Formula)"
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={ms.marks}
                    onChange={(e) => {
                      const next = [...formMarkSplit];
                      next[idx].marks = Number(e.target.value);
                      setFormMarkSplit(next);
                    }}
                    className="w-16 px-2 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Formula / Code Snippet (optional)
                </label>
                <input
                  type="text"
                  value={formEquation}
                  onChange={(e) => setFormEquation(e.target.value)}
                  placeholder="e.g. T(n) = 2T(n/2) + O(n)"
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Textbook Reference (optional)
                </label>
                <input
                  type="text"
                  value={formRef}
                  onChange={(e) => setFormRef(e.target.value)}
                  placeholder="Textbook & page/chapter"
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveForm('Draft')}
                className="px-4 py-2 text-sm font-medium text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveForm('Submitted')}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800"
              >
                Submit for Review
              </button>
              {isReviewer && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveForm('Approved')}
                  className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-600"
                >
                  Save & Approve
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AI Batch Question Generator Modal */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full p-6 space-y-5 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  AI Question & Marking Scheme Generator
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Uses syllabus topics and CO alignment to draft university-grade IT questions and keys.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAiModal(false)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>

            <form
              onSubmit={handleAiBatchGenerate}
              className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 border border-slate-200 rounded-lg"
            >
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Subject
                </label>
                <select
                  value={aiSubjectId}
                  onChange={(e) => setAiSubjectId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} · {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Unit
                </label>
                <select
                  value={aiUnitNo}
                  onChange={(e) => setAiUnitNo(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {[1, 2, 3, 4, 5].map((u) => (
                    <option key={u} value={u}>
                      Unit {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Count (1–5)
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={aiCount}
                  onChange={(e) => setAiCount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Type
                </label>
                <select
                  value={aiType}
                  onChange={(e) => {
                    const t = e.target.value as QuestionType;
                    setAiType(t);
                    const found = QUESTION_TYPES.find((q) => q.value === t);
                    if (found) setAiMarks(found.defaultMarks);
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {QUESTION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Marks
                </label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={aiMarks}
                  onChange={(e) => setAiMarks(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Bloom’s Target
                </label>
                <select
                  value={aiBloom}
                  onChange={(e) => setAiBloom(e.target.value as BloomLevel)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {BLOOMS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Difficulty & CO
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={aiDifficulty}
                    onChange={(e) => setAiDifficulty(e.target.value as DifficultyLevel)}
                    className="w-1/2 px-2 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <select
                    value={aiCo}
                    onChange={(e) => setAiCo(e.target.value as CoCode)}
                    className="w-1/2 px-2 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {COS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="col-span-2 sm:col-span-4 flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={aiGenerating}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{aiGenerating ? 'Drafting with AI...' : 'Generate Drafts'}</span>
                </button>
              </div>
            </form>

            {aiError && (
              <div className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
                {aiError}
              </div>
            )}

            {aiDrafts.length > 0 && (
              <div className="space-y-4">
                <p className="text-xs font-medium text-slate-600">
                  Review and select drafts to import into your Question Bank:
                </p>
                {aiDrafts.map((d, idx) => (
                  <div
                    key={idx}
                    className="p-4 border border-slate-200 rounded-lg space-y-2"
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={d.selected}
                        onChange={(e) => {
                          const next = [...aiDrafts];
                          next[idx].selected = e.target.checked;
                          setAiDrafts(next);
                        }}
                        className="mt-1"
                      />
                      <div className="flex-1 space-y-1.5">
                        <p className="text-xs font-mono text-slate-500">
                          {d.topic} · {aiMarks}M · {aiBloom} · {aiCo}
                        </p>
                        <p className="text-sm font-medium text-slate-900">
                          {d.questionText}
                        </p>
                        <p className="text-xs text-slate-600">
                          <span className="font-semibold">Model Answer: </span>
                          {d.modelAnswer}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}

                <div className="flex flex-wrap justify-end gap-2.5 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={savingAiDrafts}
                    onClick={() => handleCommitAiDrafts('Draft')}
                    className="px-4 py-2 text-sm font-medium text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Save Selected as Drafts
                  </button>
                  <button
                    type="button"
                    disabled={savingAiDrafts}
                    onClick={() => handleCommitAiDrafts('Submitted')}
                    className="px-4 py-2 text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800"
                  >
                    Save & Submit for Review
                  </button>
                  {isReviewer && (
                    <button
                      type="button"
                      disabled={savingAiDrafts}
                      onClick={() => handleCommitAiDrafts('Approved')}
                      className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-600"
                    >
                      Save & Approve
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatusText({ status }: { status: QuestionStatus }) {
  if (status === 'Approved') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Approved</span>
      </span>
    );
  }
  if (status === 'Rejected') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
        <XCircle className="w-3.5 h-3.5" />
        <span>Rejected</span>
      </span>
    );
  }
  if (status === 'Submitted') {
    return (
      <span className="text-xs font-medium text-amber-700">Submitted</span>
    );
  }
  return <span className="text-xs font-medium text-slate-500">Draft</span>;
}
