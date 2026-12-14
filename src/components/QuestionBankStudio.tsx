import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  ImagePlus,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { generateDocId } from '../lib/firebase';
import { compressDiagramImage } from '../lib/qr';
import { computeTextSimilarity, normalizeQuestionText } from '../lib/rbac';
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
  allBankQuestions: Question[];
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
  { value: 'DiagramBased', label: 'Diagram / Architecture (5M)', defaultMarks: 5 },
  { value: 'ProofDerivation', label: 'Derivation / Proof (5M)', defaultMarks: 5 },
  { value: 'Comprehension', label: 'Comprehension / Grammar (5M)', defaultMarks: 5 },
  { value: 'Problem', label: 'Numerical / Lab Problem (10–25M)', defaultMarks: 10 },
  { value: 'CaseStudy', label: 'Case Study (10M)', defaultMarks: 10 },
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
const MATH_SYMBOLS = ['∫', '∑', '∏', '√', '∞', 'λ', 'Θ', 'Ω', '≤', '≥', '≠', '∈', '→'];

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
  duplicateMatch?: string | null;
}

export function QuestionBankStudio({
  profile,
  effectiveRole,
  subjects,
  questions,
  allBankQuestions,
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
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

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
  const [formDiagramNote, setFormDiagramNote] = useState('');
  const [formDiagramImage, setFormDiagramImage] = useState('');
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

  function findCrossDeptMatch(text: string, ignoreId?: string | null): Question | null {
    const norm = normalizeQuestionText(text);
    if (!norm) return null;
    for (const existing of allBankQuestions) {
      if (ignoreId && existing.id === ignoreId) continue;
      const exNorm = existing.normalizedText || normalizeQuestionText(existing.questionText);
      if (exNorm === norm) return existing;
    }
    return null;
  }

  function findCrossDeptSimilarity(text: string, ignoreId?: string | null): { match: Question; score: number } | null {
    let best: { match: Question; score: number } | null = null;
    for (const existing of allBankQuestions) {
      if (ignoreId && existing.id === ignoreId) continue;
      const score = computeTextSimilarity(text, existing.questionText);
      if (score >= 0.8 && (!best || score > best.score)) {
        best = { match: existing, score };
      }
    }
    return best;
  }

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
    setFormDiagramNote(prefill?.diagramNote || '');
    setFormDiagramImage(prefill?.diagramImage || '');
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
    setFormDiagramNote(q.diagramNote || '');
    setFormDiagramImage(q.diagramImage || '');
    setFormPairCode(q.eitherOrPairCode || '');
    setAiNotice(null);
    setDuplicateAlert(null);
    setShowEditor(true);
  }

  async function handleDiagramUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressDiagramImage(file);
      setFormDiagramImage(dataUrl);
      setAiNotice(null);
    } catch (err) {
      setAiNotice(err instanceof Error ? err.message : 'Unable to process diagram image.');
    }
    e.target.value = '';
  }

  async function handleAiAnalyzeQuestion() {
    if (formText.trim().length < 5) {
      setAiNotice('Enter at least 5 characters of question text before running AI tagging.');
      return;
    }

    const exact = findCrossDeptMatch(formText, editingId);
    if (exact) {
      setDuplicateAlert(
        `Duplicate question blocked: matches existing question in ${exact.deptCode} (${exact.subjectCode}). Rephrase the prompt to make it unique.`
      );
      return;
    }

    const sub = subjects.find((s) => s.id === formSubjectId);
    const existingSample = allBankQuestions
      .filter((q) => q.id !== editingId)
      .slice(0, 40)
      .map((q) => ({
        id: q.id,
        deptCode: q.deptCode,
        subjectCode: q.subjectCode,
        questionText: q.questionText,
      }));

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
          subjectName: sub ? `${sub.code} ${sub.name}` : 'Academic Course',
          courseOutcomes: sub?.courseOutcomes || [],
          existingQuestions: existingSample,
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
        setDuplicateAlert(`Semantic duplicate warning: ${data.duplicateReason}`);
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
    if (formText.trim().length < 5) {
      setAiNotice('Question text must be at least 5 characters.');
      return;
    }
    if (!formTopic.trim()) {
      setAiNotice('Enter a topic name before saving.');
      return;
    }
    if (targetStatus !== 'Draft' && formModelAnswer.trim().length < 5) {
      setAiNotice('Add a Model Answer / Marking Scheme before submitting or approving.');
      return;
    }

    // Cross-department uniqueness enforcement
    const exactMatch = findCrossDeptMatch(formText, editingId);
    if (exactMatch) {
      setDuplicateAlert(
        `Rejected: this question matches an existing entry in ${exactMatch.deptCode} (${exactMatch.subjectCode} · "${exactMatch.topic}"). Edit the wording so every department stays unique.`
      );
      return;
    }

    const nearMatch = findCrossDeptSimilarity(formText, editingId);
    if (nearMatch && !duplicateAlert) {
      setDuplicateAlert(
        `High similarity (${Math.round(nearMatch.score * 100)}%) with ${nearMatch.match.deptCode} (${nearMatch.match.subjectCode}): "${nearMatch.match.questionText.slice(0, 90)}...". Review wording or click Save again if genuinely distinct.`
      );
      return;
    }

    setSaving(true);
    try {
      const existing = editingId ? questions.find((q) => q.id === editingId) : null;
      const id = existing ? existing.id : generateDocId('q');
      const payload: Omit<Question, 'createdAt' | 'updatedAt'> = {
        id,
        deptCode: sub.deptCode,
        subjectId: sub.id,
        subjectCode: sub.code,
        unitNo: Number(formUnitNo),
        topic: formTopic.trim(),
        questionType: formType,
        questionText: formText.trim(),
        normalizedText: normalizeQuestionText(formText),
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
        ...(formDiagramNote.trim() ? { diagramNote: formDiagramNote.trim() } : {}),
        ...(formDiagramImage ? { diagramImage: formDiagramImage } : {}),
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
        list.map((item: Partial<AiDraftQuestion>) => {
          const text = item.questionText || '';
          const match = findCrossDeptMatch(text);
          return {
            topic: item.topic || unit?.title || 'Core Topic',
            questionText: text,
            mcqOptions: Array.isArray(item.mcqOptions) ? item.mcqOptions : [],
            correctOption: item.correctOption || '',
            modelAnswer: item.modelAnswer || '',
            markSplit: Array.isArray(item.markSplit) ? item.markSplit : [],
            alternativeAnswers: item.alternativeAnswers || '',
            reference: item.reference || '',
            selected: !match,
            duplicateMatch: match ? `${match.deptCode} (${match.subjectCode})` : null,
          };
        })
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
    const chosen = aiDrafts.filter(
      (d) =>
        d.selected &&
        d.questionText.trim().length >= 5 &&
        !findCrossDeptMatch(d.questionText)
    );
    if (chosen.length === 0) {
      setAiError('All selected drafts either are empty or match an existing question across departments.');
      return;
    }

    setSavingAiDrafts(true);
    try {
      const items: Array<Omit<Question, 'createdAt' | 'updatedAt'>> = chosen.map((d) => ({
        id: generateDocId('qai'),
        deptCode: sub.deptCode,
        subjectId: sub.id,
        subjectCode: sub.code,
        unitNo: aiUnitNo,
        topic: d.topic.slice(0, 150),
        questionType: aiType,
        questionText: d.questionText.slice(0, 3900),
        normalizedText: normalizeQuestionText(d.questionText),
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
      'DeptCode',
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
      q.deptCode,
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
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Hindustan_QuestionBank.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const targetSub = subjects.find((s) => s.id === subjectFilter) || subjects[0];
    if (!file || !targetSub) return;
    setImportFeedback(null);

    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      setImportFeedback('CSV file must include a header row and at least one question row.');
      return;
    }

    const imported: Array<Omit<Question, 'createdAt' | 'updatedAt'>> = [];
    let skippedDupes = 0;
    const seenBatchNorms = new Set<string>();

    for (let i = 1; i < Math.min(lines.length, 51); i++) {
      const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
      if (cols.length < 6) continue;
      const unitNo = Math.min(Math.max(Number(cols[0]) || 1, 1), 5);
      const topic = cols[1] || 'Imported Topic';
      const qType: QuestionType = QUESTION_TYPES.some((t) => t.value === cols[2])
        ? (cols[2] as QuestionType)
        : 'ShortAnswer';
      const marks = Math.min(Math.max(Number(cols[3]) || 2, 1), 25);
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

      const norm = normalizeQuestionText(qText);
      if (findCrossDeptMatch(qText) || seenBatchNorms.has(norm)) {
        skippedDupes++;
        continue;
      }
      seenBatchNorms.add(norm);

      imported.push({
        id: generateDocId('qcsv'),
        deptCode: targetSub.deptCode,
        subjectId: targetSub.id,
        subjectCode: targetSub.code,
        unitNo,
        topic,
        questionType: qType,
        questionText: qText,
        normalizedText: norm,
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
    setImportFeedback(
      `Imported ${imported.length} unique question(s) into ${targetSub.code}. ${
        skippedDupes > 0 ? `Skipped ${skippedDupes} duplicate(s) already present across departments.` : ''
      }`
    );
    e.target.value = '';
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Question bank & answer keys
          </h1>
          <p className="text-sm font-medium text-slate-600 mt-1">
            Department-scoped questions with cross-department uniqueness checks, Unicode Tamil/Hindi/Math support, and HOD approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shadow-xs">
            <FileSpreadsheet className="w-4 h-4 text-slate-700" />
            <span>Import CSV</span>
            <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
          </label>
          <button
            type="button"
            onClick={handleCsvExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shadow-xs"
          >
            <Download className="w-4 h-4 text-slate-700" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => openNewEditor()}
            disabled={subjects.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap disabled:opacity-50 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Add question</span>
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
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap disabled:opacity-50 shadow-sm"
          >
            <Sparkles className="w-4 h-4" />
            <span>AI draft questions</span>
          </button>
        </div>
      </div>

      {importFeedback && (
        <div className="highlight-blue p-3.5 text-sm font-semibold rounded-xl">
          {importFeedback}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 shadow-xs">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search question text, topic, or code..."
            className="w-full pl-9 pr-3 py-2 text-sm font-medium border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="px-3 py-2 text-sm font-semibold text-slate-800 border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">All visible subjects</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.code} · {s.name}
            </option>
          ))}
        </select>
        <select
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
          className="px-3 py-2 text-sm font-semibold text-slate-800 border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">All units</option>
          {[1, 2, 3, 4, 5].map((u) => (
            <option key={u} value={String(u)}>
              Unit {u}
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 text-sm font-semibold text-slate-800 border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">All types</option>
          {QUESTION_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm font-semibold text-slate-800 border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">All statuses</option>
          <option value="Draft">Draft</option>
          <option value="Submitted">Submitted</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

      {/* Master-Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs font-bold text-slate-700">
            <span className="tabular-nums">{filteredQuestions.length} questions</span>
            <span className="font-mono font-bold text-emerald-700 tabular-nums">
              {filteredQuestions.filter((q) => q.status === 'Approved').length} approved
            </span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
            {filteredQuestions.length === 0 ? (
              <div className="p-10 text-center text-sm font-medium text-slate-500">
                No questions match your filters. Use “Add question” or “AI draft questions” to populate this subject.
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
                    className={`interactive-row w-full text-left p-4 ${
                      active ? 'bg-blue-50/90 ring-1 ring-inset ring-blue-200' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                      <span className="font-mono font-bold text-blue-900">
                        {q.subjectCode} ({q.deptCode}) · U{q.unitNo} · {q.marks}M · {q.coCode}
                      </span>
                      <StatusText status={q.status} />
                    </div>
                    <p className="text-sm font-bold text-slate-900 mt-1.5 line-clamp-2">
                      {q.questionText}
                    </p>
                    <p className="text-xs font-semibold text-slate-500 mt-1.5">
                      {q.topic} · {q.bloomLevel} · {q.difficulty} · Used {q.usageCount}x
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 shadow-xs">
          {!selectedQuestion ? (
            <div className="py-16 text-center text-sm font-semibold text-slate-500">
              Select a question to inspect its full prompt, model answer, and marking points.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="highlight-blue p-3.5 rounded-lg flex items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700 font-mono font-bold">
                    <span className="text-blue-950 font-extrabold">
                      {selectedQuestion.subjectCode}
                    </span>
                    <span>·</span>
                    <span>Dept {selectedQuestion.deptCode}</span>
                    <span>·</span>
                    <span>Unit {selectedQuestion.unitNo}</span>
                    <span>·</span>
                    <span>{selectedQuestion.questionType}</span>
                    <span>·</span>
                    <span>{selectedQuestion.marks} Marks</span>
                    <span>·</span>
                    <span>{selectedQuestion.coCode}</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-600 mt-1">
                    Topic: {selectedQuestion.topic} · {selectedQuestion.bloomLevel} · {selectedQuestion.difficulty}
                  </p>
                </div>
                <StatusText status={selectedQuestion.status} />
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Question prompt
                </h3>
                <p className="text-sm font-semibold text-slate-900 leading-relaxed whitespace-pre-wrap">
                  {selectedQuestion.questionText}
                </p>
                {selectedQuestion.equationLatex && (
                  <p className="mt-2 p-2.5 bg-slate-50 border border-slate-200 rounded font-mono font-semibold text-xs text-slate-800">
                    {selectedQuestion.equationLatex}
                  </p>
                )}
                {(selectedQuestion.diagramImage || selectedQuestion.diagramNote) && (
                  <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    {selectedQuestion.diagramImage && (
                      <img
                        src={selectedQuestion.diagramImage}
                        alt={selectedQuestion.diagramNote || 'Question diagram'}
                        className="max-h-56 rounded border border-slate-200 bg-white"
                      />
                    )}
                    {selectedQuestion.diagramNote && (
                      <p className="text-xs font-semibold text-slate-700 italic">
                        Figure: {selectedQuestion.diagramNote}
                      </p>
                    )}
                  </div>
                )}
                {selectedQuestion.mcqOptions && selectedQuestion.mcqOptions.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs font-medium text-slate-800">
                    {selectedQuestion.mcqOptions.map((opt, idx) => (
                      <li key={idx}>
                        <span className="font-mono font-bold">
                          ({String.fromCharCode(65 + idx)})
                        </span>{' '}
                        {opt}
                        {selectedQuestion.correctOption === opt && (
                          <span className="ml-2 text-emerald-700 font-bold">
                            — Correct answer
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Model answer & marking scheme
                </h3>
                <p className="text-sm font-medium text-slate-800 leading-relaxed whitespace-pre-wrap">
                  {selectedQuestion.modelAnswer || 'No model answer added yet.'}
                </p>
                {selectedQuestion.markSplit.length > 0 && (
                  <div className="mt-3 border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {selectedQuestion.markSplit.map((ms, idx) => (
                      <div
                        key={idx}
                        className="px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <span className="font-medium text-slate-800">{ms.point}</span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {ms.marks}M
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {selectedQuestion.reviewRemarks && (
                <div className="highlight-amber p-3.5 rounded-lg text-xs">
                  <span className="font-bold">Reviewer remarks: </span>
                  <span className="font-medium">{selectedQuestion.reviewRemarks}</span>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(isReviewer ||
                    (selectedQuestion.createdBy === profile.uid &&
                      (selectedQuestion.status === 'Draft' ||
                        selectedQuestion.status === 'Rejected'))) && (
                    <button
                      type="button"
                      onClick={() => openEditEditor(selectedQuestion)}
                      className="px-3 py-1.5 text-xs font-bold text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      Edit question & key
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      openNewEditor({
                        ...selectedQuestion,
                        questionText: `${selectedQuestion.questionText} (Revised variant)`,
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Clone variant</span>
                  </button>

                  {selectedQuestion.createdBy === profile.uid &&
                    (selectedQuestion.status === 'Draft' ||
                      selectedQuestion.status === 'Rejected') && (
                      <button
                        type="button"
                        onClick={() =>
                          onSaveQuestion({ ...selectedQuestion, status: 'Submitted' }, false)
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-xs"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit for approval</span>
                      </button>
                    )}

                  {(isReviewer ||
                    (selectedQuestion.createdBy === profile.uid &&
                      (selectedQuestion.status === 'Draft' ||
                        selectedQuestion.status === 'Rejected'))) && (
                    <button
                      type="button"
                      onClick={() => onDeleteQuestion(selectedQuestion.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-red-700 border border-red-200 rounded-lg hover:bg-red-50 ml-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                {isReviewer && selectedQuestion.status !== 'Approved' && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                    <p className="text-xs font-bold text-slate-800">
                      HOD / Reviewer decision
                    </p>
                    <input
                      type="text"
                      value={reviewRemark}
                      onChange={(e) => setReviewRemark(e.target.value)}
                      placeholder="Optional approval note or required rejection remark..."
                      className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white"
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
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-700 rounded-lg hover:bg-emerald-600 shadow-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve question</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onReviewQuestion(
                            selectedQuestion,
                            'Rejected',
                            reviewRemark || 'Please refine clarity or marking scheme.'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-red-800 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject with remarks</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Editor Modal */}
      {showEditor && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full p-6 space-y-5 my-8 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900">
                {editingId ? 'Edit question & answer key' : 'Author question & answer key'}
              </h2>
              <button
                type="button"
                onClick={handleAiAnalyzeQuestion}
                disabled={aiAnalyzing}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{aiAnalyzing ? 'Analyzing...' : 'AI auto-tag & draft key'}</span>
              </button>
            </div>

            {aiNotice && (
              <div className="highlight-blue p-3 text-xs font-semibold rounded-lg">
                {aiNotice}
              </div>
            )}
            {duplicateAlert && (
              <div className="highlight-red p-3.5 text-xs rounded-lg flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="font-bold">{duplicateAlert}</span>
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
                  Unit number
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
                  Question type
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
                  Bloom’s level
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
                  Course outcome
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
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className="text-xs font-medium text-slate-700">
                  Question text (supports Tamil, Hindi, and Math Unicode)
                </label>
                <div className="flex flex-wrap gap-1">
                  {MATH_SYMBOLS.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => setFormText((prev) => prev + sym)}
                      className="px-1.5 py-0.5 text-xs font-mono border border-slate-200 rounded hover:bg-slate-100"
                    >
                      {sym}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={3}
                value={formText}
                onChange={(e) => {
                  setFormText(e.target.value);
                  setDuplicateAlert(null);
                }}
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
                    Correct option text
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
                Model answer / marking key (required before submission)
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
                  Key points & mark split
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setFormMarkSplit([...formMarkSplit, { point: '', marks: 1 }])
                  }
                  className="text-xs text-blue-900 font-medium hover:underline"
                >
                  + Add point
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
                    placeholder="Evaluation criterion"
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
                  Formula / expression (optional)
                </label>
                <input
                  type="text"
                  value={formEquation}
                  onChange={(e) => setFormEquation(e.target.value)}
                  placeholder="e.g. ∫₀^∞ x⁴ e^(-x) dx = 24"
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Textbook reference (optional)
                </label>
                <input
                  type="text"
                  value={formRef}
                  onChange={(e) => setFormRef(e.target.value)}
                  placeholder="Textbook & chapter"
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            {/* Optional Diagram / Figure Upload */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-800">
                    Diagram / figure attachment (optional)
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Upload architecture diagrams, graphs, circuits, or geometric figures (JPEG/PNG).
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{formDiagramImage ? 'Replace diagram' : 'Upload diagram'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleDiagramUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {formDiagramImage && (
                <div className="relative inline-block">
                  <img
                    src={formDiagramImage}
                    alt="Uploaded diagram preview"
                    className="max-h-44 rounded border border-slate-200 bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setFormDiagramImage('')}
                    className="absolute -top-2 -right-2 p-1 bg-white border border-slate-300 rounded-full text-slate-600 hover:text-red-700"
                    title="Remove diagram"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div>
                <input
                  type="text"
                  value={formDiagramNote}
                  onChange={(e) => setFormDiagramNote(e.target.value)}
                  placeholder="Figure caption / diagram instruction (e.g. Fig 1: ER Schema with Cardinality)"
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="px-4 py-2 text-sm font-bold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveForm('Draft')}
                className="px-4 py-2 text-sm font-bold text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Save as draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveForm('Submitted')}
                className="px-4 py-2 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-sm"
              >
                Submit for approval
              </button>
              {isReviewer && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveForm('Approved')}
                  className="px-4 py-2 text-sm font-bold text-white bg-emerald-700 rounded-lg hover:bg-emerald-600 shadow-sm"
                >
                  Save & approve
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AI Batch Modal */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full p-6 space-y-5 my-8 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  AI question & marking scheme generator
                </h2>
                <p className="text-xs font-medium text-slate-600 mt-0.5">
                  Automatically screens generated drafts against all departments to block duplicates.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAiModal(false)}
                className="px-3 py-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg"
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
                  Bloom’s target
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
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{aiGenerating ? 'Drafting...' : 'Generate candidate drafts'}</span>
                </button>
              </div>
            </form>

            {aiError && (
              <div className="highlight-red p-3 text-sm font-semibold rounded-lg">
                {aiError}
              </div>
            )}

            {aiDrafts.length > 0 && (
              <div className="space-y-4">
                <p className="text-xs font-bold text-slate-700">
                  Review and select unique drafts to save into your question bank:
                </p>
                {aiDrafts.map((d, idx) => (
                  <div
                    key={idx}
                    className={`interactive-card p-4 border rounded-lg space-y-2 ${
                      d.duplicateMatch
                        ? 'highlight-red'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        disabled={Boolean(d.duplicateMatch)}
                        checked={d.selected}
                        onChange={(e) => {
                          const next = [...aiDrafts];
                          next[idx].selected = e.target.checked;
                          setAiDrafts(next);
                        }}
                        className="mt-1"
                      />
                      <div className="flex-1 space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-mono font-bold text-slate-600">
                          <span>
                            {d.topic} · {aiMarks}M · {aiBloom} · {aiCo}
                          </span>
                          {d.duplicateMatch && (
                            <span className="text-red-800 font-extrabold">
                              Blocked: duplicate in {d.duplicateMatch}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-bold text-slate-900">
                          {d.questionText}
                        </p>
                        <p className="text-xs font-medium text-slate-700">
                          <span className="font-bold text-slate-900">Model answer: </span>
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
                    className="px-4 py-2 text-sm font-bold text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Save as drafts
                  </button>
                  <button
                    type="button"
                    disabled={savingAiDrafts}
                    onClick={() => handleCommitAiDrafts('Submitted')}
                    className="px-4 py-2 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-sm"
                  >
                    Save & submit for approval
                  </button>
                  {isReviewer && (
                    <button
                      type="button"
                      disabled={savingAiDrafts}
                      onClick={() => handleCommitAiDrafts('Approved')}
                      className="px-4 py-2 text-sm font-bold text-white bg-emerald-700 rounded-lg hover:bg-emerald-600 shadow-sm"
                    >
                      Save & approve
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
      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Approved</span>
      </span>
    );
  }
  if (status === 'Rejected') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700">
        <XCircle className="w-3.5 h-3.5" />
        <span>Rejected</span>
      </span>
    );
  }
  if (status === 'Submitted') {
    return <span className="text-xs font-bold text-amber-800">Submitted</span>;
  }
  return <span className="text-xs font-bold text-slate-600">Draft</span>;
}
