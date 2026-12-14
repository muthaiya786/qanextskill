import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  Plus,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { generateDocId } from '../lib/firebase';
import type {
  Blueprint,
  BlueprintSectionRule,
  ChoiceMode,
  ExamType,
  GenerationMode,
  Paper,
  PaperQuestionSnapshot,
  PaperSection,
  Question,
  QuestionType,
  Subject,
  UserProfile,
} from '../types/qapgs';

interface PaperGeneratorStudioProps {
  profile: UserProfile;
  subjects: Subject[];
  blueprints: Blueprint[];
  questions: Question[];
  onSaveBlueprint: (
    bp: Omit<Blueprint, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onSavePaper: (
    paper: Omit<Paper, 'createdAt' | 'updatedAt'>,
    usedQuestionIds: string[]
  ) => Promise<void>;
}

const DEFAULT_INSTRUCTIONS = [
  'Answer ALL questions in Part A.',
  'Answer ONE question from each pair in Part B (Either / Or).',
  'Answer the required number of questions in Part C.',
  'Assume missing data suitably if any, and state clearly.',
];

export function PaperGeneratorStudio({
  profile,
  subjects,
  blueprints,
  questions,
  onSaveBlueprint,
  onSavePaper,
}: PaperGeneratorStudioProps) {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    subjects[0]?.id || ''
  );
  const [selectedBlueprintId, setSelectedBlueprintId] = useState<string>(
    blueprints[0]?.id || ''
  );
  const [generationMode, setGenerationMode] =
    useState<GenerationMode>('Automatic');
  const [setCode, setSetCode] = useState<'Set A' | 'Set B' | 'Set C'>('Set A');
  const [examMonthYear, setExamMonthYear] = useState('April / May 2026');
  const [excludeRecentlyUsed, setExcludeRecentlyUsed] = useState(true);
  const [includeUnapprovedDrafts, setIncludeUnapprovedDrafts] = useState(false);

  const [draftSections, setDraftSections] = useState<PaperSection[]>([]);
  const [previewAnswerKey, setPreviewAnswerKey] = useState(false);
  const [swapTarget, setSwapTarget] = useState<{
    secIdx: number;
    qIdx: number;
  } | null>(null);
  const [aiFilling, setAiFilling] = useState(false);
  const [aiCritique, setAiCritique] = useState<{
    overallVerdict: string;
    strengths: string[];
    improvements: string[];
  } | null>(null);
  const [critiquing, setCritiquing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [savingPaper, setSavingPaper] = useState(false);

  // Blueprint builder modal
  const [showBlueprintModal, setShowBlueprintModal] = useState(false);
  const [bpName, setBpName] = useState('');
  const [bpExamType, setBpExamType] = useState<ExamType>('Semester Exam');
  const [bpDuration, setBpDuration] = useState('3 Hours');
  const [bpMaxMarks, setBpMaxMarks] = useState(75);
  const [bpSections, setBpSections] = useState<BlueprintSectionRule[]>([
    {
      part: 'A',
      label: 'Short Answer Questions',
      questionType: 'ShortAnswer',
      questionsToSet: 10,
      questionsToAnswer: 10,
      marksEach: 2,
      choiceMode: 'Answer All',
    },
    {
      part: 'B',
      label: 'Paragraph Questions (Either / Or)',
      questionType: 'Paragraph',
      questionsToSet: 5,
      questionsToAnswer: 5,
      marksEach: 5,
      choiceMode: 'Either / Or',
    },
    {
      part: 'C',
      label: 'Essay Questions (Any 3 of 5)',
      questionType: 'Essay',
      questionsToSet: 5,
      questionsToAnswer: 3,
      marksEach: 10,
      choiceMode: 'Any N of M',
    },
  ]);

  const activeSubject =
    subjects.find((s) => s.id === selectedSubjectId) || subjects[0] || null;
  const activeBlueprint =
    blueprints.find((b) => b.id === selectedBlueprintId) || blueprints[0] || null;

  const eligiblePool = useMemo(() => {
    if (!activeSubject) return [];
    return questions.filter((q) => {
      if (q.subjectId !== activeSubject.id) return false;
      if (!includeUnapprovedDrafts && q.status !== 'Approved') return false;
      if (excludeRecentlyUsed && q.usageCount > 0) return false;
      return true;
    });
  }, [activeSubject, questions, includeUnapprovedDrafts, excludeRecentlyUsed]);

  function toSnapshot(
    q: Question,
    questionNo: string,
    subLabel?: string,
    isOrAlternative?: boolean
  ): PaperQuestionSnapshot {
    return {
      questionId: q.id,
      questionNo,
      ...(subLabel ? { subLabel } : {}),
      ...(isOrAlternative ? { isOrAlternative } : {}),
      unitNo: q.unitNo,
      topic: q.topic,
      questionType: q.questionType,
      questionText: q.questionText,
      ...(q.mcqOptions ? { mcqOptions: q.mcqOptions } : {}),
      ...(q.correctOption ? { correctOption: q.correctOption } : {}),
      marks: q.marks,
      difficulty: q.difficulty,
      bloomLevel: q.bloomLevel,
      coCode: q.coCode,
      modelAnswer: q.modelAnswer,
      markSplit: q.markSplit,
      ...(q.alternativeAnswers ? { alternativeAnswers: q.alternativeAnswers } : {}),
      ...(q.reference ? { reference: q.reference } : {}),
      ...(q.equationLatex ? { equationLatex: q.equationLatex } : {}),
    };
  }

  function buildPaperFromPool(mode: GenerationMode) {
    if (!activeSubject || !activeBlueprint) return;
    setAiCritique(null);
    setStatusMessage(null);

    const usedIds = new Set<string>();
    const sections: PaperSection[] = [];
    let runningQNo = 1;

    // Shuffle helper for Set A / B / C variation
    const shuffle = <T,>(arr: T[]): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    const fullSubjectPool = questions.filter(
      (q) =>
        q.subjectId === activeSubject.id &&
        (includeUnapprovedDrafts || q.status === 'Approved')
    );

    for (const rule of activeBlueprint.sections) {
      const sectionQuestions: PaperQuestionSnapshot[] = [];
      const slotsNeeded =
        rule.choiceMode === 'Either / Or'
          ? rule.questionsToSet * 2
          : rule.questionsToSet;

      if (mode !== 'Manual') {
        // Match by marks first, then questionType, preferring unused pool
        const primaryMatches = shuffle(
          eligiblePool.filter(
            (q) =>
              !usedIds.has(q.id) &&
              q.marks === rule.marksEach &&
              (q.questionType === rule.questionType || rule.marksEach === q.marks)
          )
        );
        const fallbackMatches = shuffle(
          fullSubjectPool.filter(
            (q) =>
              !usedIds.has(q.id) &&
              !primaryMatches.some((p) => p.id === q.id) &&
              q.marks === rule.marksEach
          )
        );
        const combined = [...primaryMatches, ...fallbackMatches];

        if (rule.choiceMode === 'Either / Or') {
          for (let p = 0; p < rule.questionsToSet; p++) {
            const qNoStr = String(runningQNo++);
            const first = combined[p * 2];
            const second = combined[p * 2 + 1];

            if (first) {
              usedIds.add(first.id);
              sectionQuestions.push(toSnapshot(first, qNoStr, 'a', false));
            } else {
              sectionQuestions.push(
                makeEmptySlot(qNoStr, rule.marksEach, rule.questionType, 'a', false)
              );
            }

            if (second) {
              usedIds.add(second.id);
              sectionQuestions.push(toSnapshot(second, qNoStr, 'b', true));
            } else {
              sectionQuestions.push(
                makeEmptySlot(qNoStr, rule.marksEach, rule.questionType, 'b', true)
              );
            }
          }
        } else {
          for (let i = 0; i < slotsNeeded; i++) {
            const qNoStr = String(runningQNo++);
            const chosen = combined[i];
            if (chosen) {
              usedIds.add(chosen.id);
              sectionQuestions.push(toSnapshot(chosen, qNoStr));
            } else {
              sectionQuestions.push(
                makeEmptySlot(qNoStr, rule.marksEach, rule.questionType)
              );
            }
          }
        }
      } else {
        // Manual mode initializes empty slots ready for faculty selection
        if (rule.choiceMode === 'Either / Or') {
          for (let p = 0; p < rule.questionsToSet; p++) {
            const qNoStr = String(runningQNo++);
            sectionQuestions.push(
              makeEmptySlot(qNoStr, rule.marksEach, rule.questionType, 'a', false)
            );
            sectionQuestions.push(
              makeEmptySlot(qNoStr, rule.marksEach, rule.questionType, 'b', true)
            );
          }
        } else {
          for (let i = 0; i < slotsNeeded; i++) {
            const qNoStr = String(runningQNo++);
            sectionQuestions.push(
              makeEmptySlot(qNoStr, rule.marksEach, rule.questionType)
            );
          }
        }
      }

      sections.push({
        part: rule.part,
        label: rule.label,
        choiceMode: rule.choiceMode,
        questionsToAnswer: rule.questionsToAnswer,
        marksEach: rule.marksEach,
        totalMarks: rule.questionsToAnswer * rule.marksEach,
        questions: sectionQuestions,
      });
    }

    setDraftSections(sections);
    const missingCount = sections
      .flatMap((s) => s.questions)
      .filter((q) => q.questionId === 'EMPTY_SLOT').length;

    if (missingCount > 0 && mode !== 'Manual') {
      setStatusMessage(
        `${missingCount} slot(s) could not be filled from existing ${activeSubject.code} bank questions. Use "AI Fill Missing Slots" or pick manually.`
      );
    } else {
      setStatusMessage(
        `${setCode} composed cleanly using ${mode} mode.`
      );
    }
  }

  function makeEmptySlot(
    questionNo: string,
    marks: number,
    questionType: QuestionType,
    subLabel?: string,
    isOrAlternative?: boolean
  ): PaperQuestionSnapshot {
    return {
      questionId: 'EMPTY_SLOT',
      questionNo,
      ...(subLabel ? { subLabel } : {}),
      ...(isOrAlternative ? { isOrAlternative } : {}),
      unitNo: 1,
      topic: 'Unassigned Slot',
      questionType,
      questionText: `[Empty ${marks}-mark slot — click Swap or AI Fill Missing Slots]`,
      marks,
      difficulty: 'Medium',
      bloomLevel: 'Understand',
      coCode: 'CO1',
      modelAnswer: '',
      markSplit: [{ point: 'Evaluation key', marks }],
    };
  }

  async function handleAiFillMissingSlots() {
    if (!activeSubject || draftSections.length === 0) return;
    setAiFilling(true);
    setStatusMessage(null);
    try {
      const updated = draftSections.map((sec) => ({
        ...sec,
        questions: [...sec.questions],
      }));

      for (let sIdx = 0; sIdx < updated.length; sIdx++) {
        const sec = updated[sIdx];
        const emptyIndices = sec.questions
          .map((q, idx) => (q.questionId === 'EMPTY_SLOT' ? idx : -1))
          .filter((idx) => idx !== -1);

        if (emptyIndices.length === 0) continue;

        const batchCount = Math.min(emptyIndices.length, 5);
        const unitIndex = (sIdx % Math.max(activeSubject.units.length, 1)) + 1;
        const unit = activeSubject.units.find((u) => u.unitNo === unitIndex);

        const res = await fetch('/api/ai/generate-questions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subjectCode: activeSubject.code,
            subjectName: activeSubject.name,
            programme: activeSubject.programme,
            semester: activeSubject.semester,
            unitNo: unitIndex,
            unitTitle: unit?.title || `Unit ${unitIndex}`,
            topics: unit?.topics || '',
            coCode: unit?.mappedCos[0] || `CO${unitIndex}`,
            coDescription: '',
            questionType: sec.questions[emptyIndices[0]].questionType,
            marks: sec.marksEach,
            difficulty: sIdx === 0 ? 'Easy' : sIdx === 1 ? 'Medium' : 'Hard',
            bloomLevel: sIdx === 0 ? 'Understand' : sIdx === 1 ? 'Apply' : 'Analyze',
            count: batchCount,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'AI slot fill failed');
        const genList = Array.isArray(data.questions) ? data.questions : [];

        for (let i = 0; i < Math.min(emptyIndices.length, genList.length); i++) {
          const targetIdx = emptyIndices[i];
          const oldSlot = sec.questions[targetIdx];
          const g = genList[i];
          sec.questions[targetIdx] = {
            ...oldSlot,
            questionId: generateDocId('q_paper_ai'),
            unitNo: unitIndex,
            topic: g.topic || unit?.title || 'AI Drafted Topic',
            questionText: g.questionText,
            mcqOptions: Array.isArray(g.mcqOptions) ? g.mcqOptions : [],
            correctOption: g.correctOption || '',
            bloomLevel: sIdx === 0 ? 'Understand' : sIdx === 1 ? 'Apply' : 'Analyze',
            coCode: (unit?.mappedCos[0] || `CO${unitIndex}`) as PaperQuestionSnapshot['coCode'],
            modelAnswer: g.modelAnswer || '',
            markSplit: Array.isArray(g.markSplit) ? g.markSplit : oldSlot.markSplit,
            reference: g.reference || '',
          };
        }
      }

      setDraftSections(updated);
      setStatusMessage('AI drafted questions and answer keys for open slots.');
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Unable to fill slots with AI.'
      );
    } finally {
      setAiFilling(false);
    }
  }

  async function handleAiCritiquePaper() {
    if (!activeSubject || !activeBlueprint || draftSections.length === 0) return;
    setCritiquing(true);
    setAiCritique(null);
    try {
      const res = await fetch('/api/ai/review-paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectName: `${activeSubject.code} ${activeSubject.name}`,
          examType: activeBlueprint.examType,
          maxMarks: activeBlueprint.maxMarks,
          sections: draftSections,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI review failed');
      setAiCritique(data);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'AI review failed.');
    } finally {
      setCritiquing(false);
    }
  }

  function handleMoveQuestion(secIdx: number, qIdx: number, dir: -1 | 1) {
    const next = draftSections.map((s) => ({ ...s, questions: [...s.questions] }));
    const list = next[secIdx].questions;
    const target = qIdx + dir;
    if (target < 0 || target >= list.length) return;
    const temp = list[qIdx];
    list[qIdx] = list[target];
    list[target] = temp;
    setDraftSections(next);
  }

  function handleSwapQuestion(q: Question) {
    if (!swapTarget) return;
    const { secIdx, qIdx } = swapTarget;
    const next = draftSections.map((s) => ({ ...s, questions: [...s.questions] }));
    const current = next[secIdx].questions[qIdx];
    next[secIdx].questions[qIdx] = toSnapshot(
      q,
      current.questionNo,
      current.subLabel,
      current.isOrAlternative
    );
    setDraftSections(next);
    setSwapTarget(null);
  }

  async function handleSaveNewBlueprint(e: React.FormEvent) {
    e.preventDefault();
    const total = bpSections.reduce(
      (sum, s) => sum + s.questionsToAnswer * s.marksEach,
      0
    );
    if (total !== Number(bpMaxMarks)) {
      setStatusMessage(
        `Blueprint section total (${total}) must equal Maximum Marks (${bpMaxMarks}).`
      );
      return;
    }
    const id = generateDocId('bp');
    await onSaveBlueprint(
      {
        id,
        name: bpName.trim(),
        programme: activeSubject?.programme || 'UG',
        subjectId: 'COMMON',
        examType: bpExamType,
        maxMarks: Number(bpMaxMarks),
        duration: bpDuration.trim(),
        sections: bpSections,
        difficultyMix: { easy: 30, medium: 50, hard: 20 },
        createdBy: profile.uid,
        createdByName: profile.displayName,
      },
      true
    );
    setSelectedBlueprintId(id);
    setShowBlueprintModal(false);
    setBpName('');
  }

  async function handleCommitPaper(status: 'Draft' | 'Submitted') {
    if (!activeSubject || !activeBlueprint || draftSections.length === 0) return;
    const flatQuestions = draftSections.flatMap((s) => s.questions);
    const hasEmpty = flatQuestions.some((q) => q.questionId === 'EMPTY_SLOT');
    if (hasEmpty) {
      setStatusMessage('Please fill or swap all empty slots before saving this paper.');
      return;
    }

    setSavingPaper(true);
    try {
      const id = generateDocId('paper');
      const paper: Omit<Paper, 'createdAt' | 'updatedAt'> = {
        id,
        title: `${activeSubject.code} ${activeSubject.name} — ${activeBlueprint.examType} (${setCode})`,
        blueprintId: activeBlueprint.id,
        subjectId: activeSubject.id,
        subjectCode: activeSubject.code,
        subjectName: activeSubject.name,
        programme: activeSubject.programme,
        degree: activeSubject.degree,
        semester: activeSubject.semester,
        regulation: activeSubject.regulation,
        academicYear: activeSubject.academicYear,
        examType: activeBlueprint.examType,
        examMonthYear: examMonthYear.trim(),
        duration: activeBlueprint.duration,
        maxMarks: activeBlueprint.maxMarks,
        setCode,
        instructions: DEFAULT_INSTRUCTIONS,
        generationMode,
        sections: draftSections,
        status,
        version: 1,
        watermarkText: 'CONFIDENTIAL',
        createdBy: profile.uid,
        createdByName: profile.displayName,
        downloadCount: 0,
      };
      const bankIds = flatQuestions
        .map((q) => q.questionId)
        .filter((qid) => questions.some((bq) => bq.id === qid && bq.status === 'Approved'));

      await onSavePaper(paper, bankIds);
      setStatusMessage(
        status === 'Submitted'
          ? `Paper submitted to HOD for review and approval.`
          : `Paper saved as Draft in Approvals & Papers.`
      );
      setDraftSections([]);
    } finally {
      setSavingPaper(false);
    }
  }

  // Live Balance Analytics
  const flatDraft = draftSections.flatMap((s) => s.questions);
  const totalPaperMarks = draftSections.reduce((s, sec) => s + sec.totalMarks, 0);
  const emptySlotsCount = flatDraft.filter((q) => q.questionId === 'EMPTY_SLOT').length;

  const unitCoverage = useMemo(() => {
    const map: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const q of flatDraft) {
      if (q.questionId !== 'EMPTY_SLOT') {
        map[q.unitNo] = (map[q.unitNo] || 0) + q.marks;
      }
    }
    return map;
  }, [flatDraft]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Blueprint & AI Paper Generator
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Configure exam patterns, generate balanced Set A / B / C papers with matching answer keys, and verify unit coverage.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowBlueprintModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Blueprint</span>
        </button>
      </div>

      {/* Step 1: Configuration Deck */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Subject
            </label>
            <select
              value={selectedSubjectId}
              onChange={(e) => {
                setSelectedSubjectId(e.target.value);
                setDraftSections([]);
              }}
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
              Blueprint / Pattern
            </label>
            <select
              value={selectedBlueprintId}
              onChange={(e) => {
                setSelectedBlueprintId(e.target.value);
                setDraftSections([]);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {blueprints.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.maxMarks}M)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Generation Mode
            </label>
            <select
              value={generationMode}
              onChange={(e) => setGenerationMode(e.target.value as GenerationMode)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="Automatic">Automatic (Balanced Selection)</option>
              <option value="Semi-Automatic">Semi-Automatic (Fill + Swap)</option>
              <option value="Manual">Manual (Pick Every Question)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Paper Set
              </label>
              <select
                value={setCode}
                onChange={(e) =>
                  setSetCode(e.target.value as 'Set A' | 'Set B' | 'Set C')
                }
                className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="Set A">Set A</option>
                <option value="Set B">Set B</option>
                <option value="Set C">Set C</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Exam Session
              </label>
              <input
                type="text"
                value={examMonthYear}
                onChange={(e) => setExamMonthYear(e.target.value)}
                className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={excludeRecentlyUsed}
                onChange={(e) => setExcludeRecentlyUsed(e.target.checked)}
              />
              <span>Avoid previously used questions</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeUnapprovedDrafts}
                onChange={(e) => setIncludeUnapprovedDrafts(e.target.checked)}
              />
              <span>Include Draft/Submitted bank questions</span>
            </label>
          </div>

          <button
            type="button"
            disabled={!activeSubject || !activeBlueprint}
            onClick={() => buildPaperFromPool(generationMode)}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Wand2 className="w-4 h-4" />
            <span>Compose {setCode} Paper</span>
          </button>
        </div>

        {activeBlueprint && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
            {activeBlueprint.sections.map((sec) => (
              <div
                key={sec.part}
                className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs"
              >
                <p className="font-semibold text-slate-900">
                  Part {sec.part} · {sec.choiceMode}
                </p>
                <p className="text-slate-600 mt-0.5 tabular-nums">
                  Answer {sec.questionsToAnswer} of {sec.questionsToSet} × {sec.marksEach}M ={' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {sec.questionsToAnswer * sec.marksEach} Marks
                  </span>
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {statusMessage && (
        <div className="p-3.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-800 flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-blue-900 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Step 2: Live Paper Composer & Exam Preview */}
      {draftSections.length > 0 && activeSubject && activeBlueprint && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Paper Sheet */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewAnswerKey(!previewAnswerKey)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    {previewAnswerKey ? 'Viewing: Answer Key' : 'Viewing: Student Question Paper'}
                  </span>
                </button>
                {emptySlotsCount > 0 && (
                  <button
                    type="button"
                    onClick={handleAiFillMissingSlots}
                    disabled={aiFilling}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{aiFilling ? 'AI Filling...' : `AI Fill ${emptySlotsCount} Missing`}</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleAiCritiquePaper}
                disabled={critiquing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{critiquing ? 'Checking Balance...' : 'AI Scrutiny Check'}</span>
              </button>
            </div>

            {/* Official Header Preview */}
            <div className="border border-slate-300 rounded-lg p-5 space-y-3 text-center">
              <div className="flex justify-end">
                <div className="border border-slate-400 px-3 py-1 text-xs font-mono">
                  Reg. No: [ _ _ _ _ _ _ _ _ _ ]
                </div>
              </div>
              <h2 className="text-base font-bold uppercase tracking-wide text-slate-900">
                Hindustan College · Department of Information Technology
              </h2>
              <p className="text-xs font-semibold text-slate-700">
                {activeBlueprint.examType} Examination — {examMonthYear} ({setCode})
              </p>
              <div className="grid grid-cols-2 gap-2 text-left text-xs pt-2 border-t border-slate-200">
                <p>
                  <span className="font-semibold">Subject:</span> {activeSubject.code} — {activeSubject.name}
                </p>
                <p>
                  <span className="font-semibold">Programme:</span> {activeSubject.degree} (Sem {activeSubject.semester})
                </p>
                <p>
                  <span className="font-semibold">Time:</span> {activeBlueprint.duration}
                </p>
                <p>
                  <span className="font-semibold">Maximum Marks:</span> {activeBlueprint.maxMarks}
                </p>
              </div>
            </div>

            {/* Sections */}
            <div className="space-y-6">
              {draftSections.map((sec, secIdx) => (
                <div key={sec.part} className="space-y-3">
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                    <h3 className="text-sm font-bold text-slate-900">
                      PART {sec.part} — {sec.label}
                    </h3>
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                      {sec.questionsToAnswer} × {sec.marksEach} = {sec.totalMarks} Marks
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {sec.questions.map((q, qIdx) => (
                      <div key={`${sec.part}_${qIdx}`} className="py-3 space-y-2">
                        {q.isOrAlternative && (
                          <p className="text-center text-xs font-semibold text-slate-500 py-1">
                            (OR)
                          </p>
                        )}
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 space-y-1">
                            <div className="flex items-start gap-2">
                              <span className="font-mono text-xs font-semibold text-slate-900 pt-0.5 shrink-0">
                                {q.subLabel ? `${q.questionNo}(${q.subLabel})` : `${q.questionNo}.`}
                              </span>
                              <textarea
                                rows={2}
                                value={q.questionText}
                                onChange={(e) => {
                                  const next = draftSections.map((s) => ({
                                    ...s,
                                    questions: [...s.questions],
                                  }));
                                  next[secIdx].questions[qIdx] = {
                                    ...q,
                                    questionText: e.target.value,
                                  };
                                  setDraftSections(next);
                                }}
                                className={`w-full text-sm rounded px-2 py-1 border ${
                                  q.questionId === 'EMPTY_SLOT'
                                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                                    : 'border-transparent hover:border-slate-200 focus:border-blue-900 focus:outline-none text-slate-900'
                                }`}
                              />
                            </div>
                            <p className="text-xs font-mono text-slate-500 pl-7">
                              Unit {q.unitNo} · {q.coCode} · {q.bloomLevel} · {q.difficulty} · {q.marks}M
                            </p>
                            {previewAnswerKey && (
                              <div className="ml-7 mt-2 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 space-y-1">
                                <p>
                                  <span className="font-semibold text-slate-900">
                                    Answer Key:{' '}
                                  </span>
                                  {q.modelAnswer || 'Not specified'}
                                </p>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              title="Move up"
                              onClick={() => handleMoveQuestion(secIdx, qIdx, -1)}
                              className="p-1.5 text-slate-400 hover:text-slate-700 border border-slate-200 rounded"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Move down"
                              onClick={() => handleMoveQuestion(secIdx, qIdx, 1)}
                              className="p-1.5 text-slate-400 hover:text-slate-700 border border-slate-200 rounded"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setSwapTarget({ secIdx, qIdx })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>Swap</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Live Validation & Actions Sidebar */}
          <div className="lg:col-span-4 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Live Blueprint Validation
              </h3>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Total Paper Marks</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {totalPaperMarks} / {activeBlueprint.maxMarks}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Filled Slots</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {flatDraft.length - emptySlotsCount} / {flatDraft.length}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-xs font-medium text-slate-700">
                  Unit Coverage (Marks)
                </p>
                {[1, 2, 3, 4, 5].map((u) => (
                  <div key={u} className="flex items-center gap-2 text-xs">
                    <span className="font-mono text-slate-500 w-12">Unit {u}</span>
                    <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-900"
                        style={{
                          width: `${Math.min(
                            ((unitCoverage[u] || 0) / Math.max(totalPaperMarks, 1)) * 100 * 2.5,
                            100
                          )}%`,
                        }}
                      />
                    </div>
                    <span className="font-mono text-slate-700 w-8 text-right tabular-nums">
                      {unitCoverage[u] || 0}M
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-slate-200 space-y-2.5">
                <button
                  type="button"
                  disabled={savingPaper || emptySlotsCount > 0}
                  onClick={() => handleCommitPaper('Draft')}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Paper as Draft</span>
                </button>
                <button
                  type="button"
                  disabled={savingPaper || emptySlotsCount > 0}
                  onClick={() => handleCommitPaper('Submitted')}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>Submit to HOD for Approval</span>
                </button>
              </div>
            </div>

            {aiCritique && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>AI Scrutiny Feedback</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {aiCritique.overallVerdict}
                </p>
                {aiCritique.strengths?.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-emerald-800 mb-1">
                      Strengths
                    </p>
                    <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4">
                      {aiCritique.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {aiCritique.improvements?.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-amber-800 mb-1">
                      Suggestions
                    </p>
                    <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4">
                      {aiCritique.improvements.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Swap Question Picker Modal */}
      {swapTarget && activeSubject && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Select Replacement Question ({draftSections[swapTarget.secIdx]?.marksEach} Marks)
              </h2>
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {questions
                .filter(
                  (q) =>
                    q.subjectId === activeSubject.id &&
                    q.marks === draftSections[swapTarget.secIdx]?.marksEach
                )
                .map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handleSwapQuestion(q)}
                    className="w-full text-left py-3 px-2 hover:bg-slate-50 rounded-lg"
                  >
                    <p className="text-xs font-mono text-slate-500">
                      Unit {q.unitNo} · {q.coCode} · {q.bloomLevel} · {q.difficulty} · {q.status}
                    </p>
                    <p className="text-sm text-slate-900 mt-1">{q.questionText}</p>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* New Blueprint Modal */}
      {showBlueprintModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-semibold text-slate-900">
              Create Exam Blueprint
            </h2>
            <form onSubmit={handleSaveNewBlueprint} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Blueprint Name
                  </label>
                  <input
                    required
                    type="text"
                    value={bpName}
                    onChange={(e) => setBpName(e.target.value)}
                    placeholder="e.g. Internal Assessment II (50 Marks)"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Examination Type
                  </label>
                  <select
                    value={bpExamType}
                    onChange={(e) => setBpExamType(e.target.value as ExamType)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Internal I">Internal I</option>
                    <option value="Internal II">Internal II</option>
                    <option value="Model Exam">Model Exam</option>
                    <option value="Semester Exam">Semester Exam</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Maximum Marks
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={200}
                    value={bpMaxMarks}
                    onChange={(e) => setBpMaxMarks(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Duration
                  </label>
                  <input
                    type="text"
                    value={bpDuration}
                    onChange={(e) => setBpDuration(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-slate-700">
                  Sections (Total ={' '}
                  {bpSections.reduce(
                    (s, r) => s + r.questionsToAnswer * r.marksEach,
                    0
                  )}{' '}
                  Marks)
                </p>
                {bpSections.map((sec, idx) => (
                  <div
                    key={sec.part}
                    className="grid grid-cols-5 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  >
                    <input
                      type="text"
                      value={sec.label}
                      onChange={(e) => {
                        const next = [...bpSections];
                        next[idx].label = e.target.value;
                        setBpSections(next);
                      }}
                      className="col-span-2 px-2 py-1.5 border border-slate-200 rounded bg-white"
                    />
                    <select
                      value={sec.choiceMode}
                      onChange={(e) => {
                        const next = [...bpSections];
                        next[idx].choiceMode = e.target.value as ChoiceMode;
                        setBpSections(next);
                      }}
                      className="px-2 py-1.5 border border-slate-200 rounded bg-white"
                    >
                      <option value="Answer All">Answer All</option>
                      <option value="Either / Or">Either / Or</option>
                      <option value="Any N of M">Any N of M</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={sec.questionsToAnswer}
                      onChange={(e) => {
                        const next = [...bpSections];
                        next[idx].questionsToAnswer = Number(e.target.value);
                        if (next[idx].choiceMode !== 'Any N of M') {
                          next[idx].questionsToSet = Number(e.target.value);
                        }
                        setBpSections(next);
                      }}
                      title="Questions to Answer"
                      className="px-2 py-1.5 border border-slate-200 rounded bg-white"
                    />
                    <input
                      type="number"
                      min={1}
                      max={25}
                      value={sec.marksEach}
                      onChange={(e) => {
                        const next = [...bpSections];
                        next[idx].marksEach = Number(e.target.value);
                        setBpSections(next);
                      }}
                      title="Marks Each"
                      className="px-2 py-1.5 border border-slate-200 rounded bg-white"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowBlueprintModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800"
                >
                  Save Blueprint
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
