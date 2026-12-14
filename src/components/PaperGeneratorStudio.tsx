import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  buildDefaultPatternForSubject,
  buildExamBlueprintForSubject,
} from '../lib/demoData';
import { generateDocId } from '../lib/firebase';
import {
  buildPaperQrPayload,
  generateConfidentialPaperCode,
} from '../lib/qr';
import {
  EXAM_CYCLES,
  getExamCycleMeta,
  getSemestersForProgramme,
} from '../lib/rbac';
import { QrCodeBadge } from './QrCodeBadge';
import type {
  Blueprint,
  ExamType,
  GenerationMode,
  Paper,
  PaperQuestionSnapshot,
  PaperSection,
  ProgrammeType,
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
  existingPapers: Paper[];
  initialPreset?: {
    programme?: ProgrammeType | 'ALL';
    semester?: number | 'ALL';
    examType?: ExamType;
  } | null;
  onSavePaper: (
    paper: Omit<Paper, 'createdAt' | 'updatedAt'>,
    usedQuestionIds: string[]
  ) => Promise<void>;
}

interface GapDetail {
  part: string;
  questionType: QuestionType;
  marksEach: number;
  required: number;
  available: number;
  missing: number;
}

export function PaperGeneratorStudio({
  profile,
  subjects,
  blueprints,
  questions,
  existingPapers,
  initialPreset,
  onSavePaper,
}: PaperGeneratorStudioProps) {
  const [programmeFilter, setProgrammeFilter] = useState<ProgrammeType | 'ALL'>(
    initialPreset?.programme || 'ALL'
  );
  const [semesterFilter, setSemesterFilter] = useState<number | 'ALL'>(
    initialPreset?.semester || 'ALL'
  );
  const [selectedExamType, setSelectedExamType] = useState<ExamType>(
    initialPreset?.examType || 'Internal I'
  );
  const [selectedUnits, setSelectedUnits] = useState<number[]>(() =>
    getExamCycleMeta(initialPreset?.examType || 'Internal I').defaultUnits
  );

  const filteredSubjects = useMemo(() => {
    return subjects.filter((s) => {
      if (programmeFilter !== 'ALL' && s.programme !== programmeFilter) return false;
      if (semesterFilter !== 'ALL' && s.semester !== semesterFilter) return false;
      return true;
    });
  }, [subjects, programmeFilter, semesterFilter]);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    filteredSubjects[0]?.id || subjects[0]?.id || ''
  );
  const [selectedBlueprintId, setSelectedBlueprintId] = useState<string>('');
  const [generationMode, setGenerationMode] =
    useState<GenerationMode>('Automatic');
  const [setCode, setSetCode] = useState<'Set A' | 'Set B' | 'Set C'>('Set A');
  const [paperCode, setPaperCode] = useState<string>(() =>
    generateConfidentialPaperCode(subjects[0]?.deptCode || 'HC')
  );
  const [examMonthYear, setExamMonthYear] = useState('April / May 2026');
  const [excludeRecentlyUsed, setExcludeRecentlyUsed] = useState(true);
  const [keepSetsDisjoint, setKeepSetsDisjoint] = useState(true);

  const [draftSections, setDraftSections] = useState<PaperSection[]>([]);
  const [previewAnswerKey, setPreviewAnswerKey] = useState(false);
  const [swapTarget, setSwapTarget] = useState<{
    secIdx: number;
    qIdx: number;
  } | null>(null);
  const [gapReport, setGapReport] = useState<GapDetail[]>([]);
  const [aiGapAdvice, setAiGapAdvice] = useState<{
    summary: string;
    stepsToFix: string[];
  } | null>(null);
  const [explainingGap, setExplainingGap] = useState(false);
  const [aiFilling, setAiFilling] = useState(false);
  const [aiCritique, setAiCritique] = useState<{
    overallVerdict: string;
    strengths: string[];
    improvements: string[];
  } | null>(null);
  const [critiquing, setCritiquing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [savingPaper, setSavingPaper] = useState(false);

  useEffect(() => {
    if (initialPreset?.programme) setProgrammeFilter(initialPreset.programme);
    if (initialPreset?.semester) setSemesterFilter(initialPreset.semester);
    if (initialPreset?.examType) {
      setSelectedExamType(initialPreset.examType);
      setSelectedUnits(getExamCycleMeta(initialPreset.examType).defaultUnits);
      setSelectedBlueprintId('');
      setDraftSections([]);
    }
  }, [initialPreset]);

  const activeSubject =
    filteredSubjects.find((s) => s.id === selectedSubjectId) ||
    filteredSubjects[0] ||
    null;

  const subjectBlueprints = useMemo(() => {
    if (!activeSubject) return [];
    return blueprints.filter((b) => b.subjectId === activeSubject.id);
  }, [activeSubject, blueprints]);

  const activeBlueprint = useMemo(() => {
    if (!activeSubject) return null;
    if (selectedBlueprintId) {
      const explicit = subjectBlueprints.find((b) => b.id === selectedBlueprintId);
      if (explicit) return explicit;
    }
    const matchingExamBp = subjectBlueprints.find(
      (b) => b.examType === selectedExamType
    );
    if (matchingExamBp) return matchingExamBp;

    const baseSemBp =
      subjectBlueprints.find((b) => b.examType === 'Semester Exam') ||
      subjectBlueprints[0] ||
      buildDefaultPatternForSubject(
        activeSubject,
        profile.uid,
        profile.displayName
      );

    return buildExamBlueprintForSubject(
      activeSubject,
      selectedExamType,
      profile.uid,
      profile.displayName,
      baseSemBp
    );
  }, [
    activeSubject,
    subjectBlueprints,
    selectedBlueprintId,
    selectedExamType,
    profile.uid,
    profile.displayName,
  ]);

  // Track which of the 4 ERP exam cycles (Internal I, Internal II, Model Exam, Semester Exam) already exist for this subject
  const subjectExamCoverage = useMemo(() => {
    if (!activeSubject) return new Map<ExamType, Paper[]>();
    const map = new Map<ExamType, Paper[]>();
    for (const cycle of EXAM_CYCLES) {
      map.set(
        cycle.type,
        existingPapers.filter(
          (p) => p.subjectId === activeSubject.id && p.examType === cycle.type
        )
      );
    }
    return map;
  }, [activeSubject, existingPapers]);

  // Question IDs already used in OTHER sets/exams of the same subject (to keep variants disjoint)
  const otherSetQuestionIds = useMemo(() => {
    if (!activeSubject || !keepSetsDisjoint) return new Set<string>();
    const ids = new Set<string>();
    for (const p of existingPapers) {
      if (
        p.subjectId === activeSubject.id &&
        (p.setCode !== setCode || p.examType !== selectedExamType)
      ) {
        for (const sec of p.sections) {
          for (const q of sec.questions) {
            ids.add(q.questionId);
          }
        }
      }
    }
    return ids;
  }, [activeSubject, existingPapers, keepSetsDisjoint, setCode, selectedExamType]);

  // Approved-only pool for the chosen subject
  const approvedSubjectPool = useMemo(() => {
    if (!activeSubject) return [];
    return questions.filter(
      (q) => q.subjectId === activeSubject.id && q.status === 'Approved'
    );
  }, [activeSubject, questions]);

  function handleSelectExamType(nextType: ExamType) {
    setSelectedExamType(nextType);
    setSelectedBlueprintId('');
    setSelectedUnits(getExamCycleMeta(nextType).defaultUnits);
    setDraftSections([]);
    setGapReport([]);
    setAiGapAdvice(null);
    setStatusMessage(null);
  }

  function toggleUnit(unitNo: number) {
    setSelectedUnits((prev) => {
      if (prev.includes(unitNo)) {
        return prev.length > 1 ? prev.filter((u) => u !== unitNo) : prev;
      }
      return [...prev, unitNo].sort((a, b) => a - b);
    });
  }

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
      ...(q.diagramImage ? { diagramImage: q.diagramImage } : {}),
      ...(q.diagramNote ? { diagramNote: q.diagramNote } : {}),
    };
  }

  function buildPaperFromPool(mode: GenerationMode) {
    if (!activeSubject || !activeBlueprint) return;
    setAiCritique(null);
    setAiGapAdvice(null);
    setStatusMessage(null);

    const usedInPaper = new Set<string>();
    const sections: PaperSection[] = [];
    const gaps: GapDetail[] = [];
    const targetUnitSet = new Set(selectedUnits);
    let runningQNo = 1;

    const shuffle = <T,>(arr: T[]): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    for (const rule of activeBlueprint.sections) {
      const sectionQuestions: PaperQuestionSnapshot[] = [];
      const slotsNeeded =
        rule.choiceMode === 'Either / Or'
          ? rule.questionsToSet * 2
          : rule.questionsToSet;

      if (mode !== 'Manual') {
        // Priority 1: Approved, inside selected units, exact marks & type, unused, not in other variants
        const tier1 = shuffle(
          approvedSubjectPool.filter(
            (q) =>
              !usedInPaper.has(q.id) &&
              !otherSetQuestionIds.has(q.id) &&
              (!excludeRecentlyUsed || q.usageCount === 0) &&
              targetUnitSet.has(q.unitNo) &&
              q.marks === rule.marksEach &&
              q.questionType === rule.questionType
          )
        );
        // Priority 2: Approved, inside selected units, exact marks (any compatible type)
        const tier2 = shuffle(
          approvedSubjectPool.filter(
            (q) =>
              !usedInPaper.has(q.id) &&
              !otherSetQuestionIds.has(q.id) &&
              !tier1.some((t) => t.id === q.id) &&
              targetUnitSet.has(q.unitNo) &&
              q.marks === rule.marksEach &&
              (!excludeRecentlyUsed || q.usageCount === 0)
          )
        );
        // Priority 3: Approved, exact marks in remaining syllabus units
        const tier3 = shuffle(
          approvedSubjectPool.filter(
            (q) =>
              !usedInPaper.has(q.id) &&
              !otherSetQuestionIds.has(q.id) &&
              !tier1.some((t) => t.id === q.id) &&
              !tier2.some((t) => t.id === q.id) &&
              q.marks === rule.marksEach &&
              (!excludeRecentlyUsed || q.usageCount === 0)
          )
        );
        // Priority 4 (only if excludeRecentlyUsed is unchecked): previously used approved questions
        const tier4 = !excludeRecentlyUsed
          ? shuffle(
              approvedSubjectPool.filter(
                (q) =>
                  !usedInPaper.has(q.id) &&
                  !otherSetQuestionIds.has(q.id) &&
                  !tier1.some((t) => t.id === q.id) &&
                  !tier2.some((t) => t.id === q.id) &&
                  !tier3.some((t) => t.id === q.id) &&
                  q.marks === rule.marksEach
              )
            )
          : [];

        const combined = [...tier1, ...tier2, ...tier3, ...tier4];
        if (combined.length < slotsNeeded) {
          gaps.push({
            part: rule.part,
            questionType: rule.questionType,
            marksEach: rule.marksEach,
            required: slotsNeeded,
            available: combined.length,
            missing: slotsNeeded - combined.length,
          });
        }

        if (rule.choiceMode === 'Either / Or') {
          for (let p = 0; p < rule.questionsToSet; p++) {
            const qNoStr = String(runningQNo++);
            const first = combined[p * 2];
            const second = combined[p * 2 + 1];

            if (first) {
              usedInPaper.add(first.id);
              sectionQuestions.push(toSnapshot(first, qNoStr, 'a', false));
            } else {
              sectionQuestions.push(
                makeEmptySlot(qNoStr, rule.marksEach, rule.questionType, 'a', false)
              );
            }

            if (second) {
              usedInPaper.add(second.id);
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
              usedInPaper.add(chosen.id);
              sectionQuestions.push(toSnapshot(chosen, qNoStr));
            } else {
              sectionQuestions.push(
                makeEmptySlot(qNoStr, rule.marksEach, rule.questionType)
              );
            }
          }
        }
      } else {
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
    setGapReport(gaps);
    const missingCount = sections
      .flatMap((s) => s.questions)
      .filter((q) => q.questionId === 'EMPTY_SLOT').length;

    if (missingCount > 0 && mode !== 'Manual') {
      setStatusMessage(
        `${missingCount} slot(s) need approved ${activeSubject.code} questions for ${selectedExamType}. Fill gaps below or use AI Fill.`
      );
    } else {
      setStatusMessage(
        `${selectedExamType} paper ${paperCode} composed for ${activeSubject.programme} Sem ${activeSubject.semester} (${activeSubject.code}).`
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
      unitNo: selectedUnits[0] || 1,
      topic: 'Unassigned Slot',
      questionType,
      questionText: `[Empty ${marks}-mark ${questionType} slot — click Swap or AI Fill]`,
      marks,
      difficulty: 'Medium',
      bloomLevel: 'Understand',
      coCode: 'CO1',
      modelAnswer: '',
      markSplit: [{ point: 'Evaluation key', marks }],
    };
  }

  async function handleAiExplainGap() {
    if (!activeSubject || gapReport.length === 0) return;
    setExplainingGap(true);
    setAiGapAdvice(null);
    try {
      const res = await fetch('/api/ai/explain-gap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectCode: activeSubject.code,
          subjectName: activeSubject.name,
          setCode,
          gaps: gapReport,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to explain gap.');
      setAiGapAdvice(data);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Unable to reach AI advisor.');
    } finally {
      setExplainingGap(false);
    }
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

        const batchCount = Math.min(emptyIndices.length, 6);
        const unitIndex =
          selectedUnits[sIdx % Math.max(selectedUnits.length, 1)] || 1;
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
      const remainingEmpty = updated
        .flatMap((s) => s.questions)
        .filter((q) => q.questionId === 'EMPTY_SLOT').length;
      if (remainingEmpty === 0) setGapReport([]);
      setStatusMessage('AI filled open slots with matching answer keys.');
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
          examType: selectedExamType,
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
    const alreadyInPaper = draftSections
      .flatMap((s) => s.questions)
      .some((item) => item.questionId === q.id);
    if (alreadyInPaper) {
      setStatusMessage('That question is already placed elsewhere in this paper. Choose a different approved question.');
      setSwapTarget(null);
      return;
    }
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

  async function handleCommitPaper(status: 'Draft' | 'Submitted') {
    if (!activeSubject || !activeBlueprint || draftSections.length === 0) return;
    const flatQuestions = draftSections.flatMap((s) => s.questions);
    const hasEmpty = flatQuestions.some((q) => q.questionId === 'EMPTY_SLOT');
    if (hasEmpty) {
      setStatusMessage('Fill or swap all empty slots before saving this paper.');
      return;
    }

    setSavingPaper(true);
    try {
      const id = generateDocId('paper');
      const finalPaperCode =
        paperCode.trim() || generateConfidentialPaperCode(activeSubject.deptCode);
      const qrPayload = buildPaperQrPayload({
        id,
        paperCode: finalPaperCode,
        subjectCode: activeSubject.code,
        examType: selectedExamType,
        examMonthYear: examMonthYear.trim(),
        version: 1,
      });

      const paper: Omit<Paper, 'createdAt' | 'updatedAt'> = {
        id,
        paperCode: finalPaperCode,
        qrPayload,
        title: `${activeSubject.code} ${activeSubject.name} — ${selectedExamType} (${activeSubject.programme} Sem ${activeSubject.semester}) [${finalPaperCode}]`,
        blueprintId: activeBlueprint.id,
        deptCode: activeSubject.deptCode,
        subjectId: activeSubject.id,
        subjectCode: activeSubject.code,
        subjectName: activeSubject.name,
        syllabusCode: activeSubject.syllabusCode,
        programme: activeSubject.programme,
        degree: activeSubject.degree,
        semester: activeSubject.semester,
        regulation: activeSubject.regulation,
        academicYear: activeSubject.academicYear,
        examType: selectedExamType,
        examMonthYear: examMonthYear.trim(),
        duration: activeBlueprint.duration,
        maxMarks: activeBlueprint.maxMarks,
        setCode,
        instructions: activeBlueprint.sections.map(
          (sec) => `Part ${sec.part}: ${sec.label} (${sec.questionsToAnswer} × ${sec.marksEach} = ${sec.questionsToAnswer * sec.marksEach} Marks).`
        ),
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
        .filter((qid) => approvedSubjectPool.some((bq) => bq.id === qid));

      await onSavePaper(paper, bankIds);
      setDraftSections([]);
      setGapReport([]);
      setPaperCode(generateConfidentialPaperCode(activeSubject.deptCode));
    } finally {
      setSavingPaper(false);
    }
  }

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

  const swapCandidates = useMemo(() => {
    if (!swapTarget || !activeSubject) return [];
    const targetMarks = draftSections[swapTarget.secIdx]?.marksEach;
    const usedIds = new Set(flatDraft.map((q) => q.questionId));
    return approvedSubjectPool.filter(
      (q) =>
        q.marks === targetMarks &&
        !usedIds.has(q.id) &&
        !otherSetQuestionIds.has(q.id)
    );
  }, [swapTarget, activeSubject, draftSections, flatDraft, approvedSubjectPool, otherSetQuestionIds]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Generate question paper
          </h1>
          <p className="text-sm font-medium text-slate-600 mt-1">
            Compose Internal I, Internal II, Model, or End-Semester papers for UG (Sem 1–6) and PG (Sem 1–4) with QR verification.
          </p>
        </div>

        <button
          type="button"
          disabled={!activeSubject || !activeBlueprint}
          onClick={() => buildPaperFromPool(generationMode)}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 shadow-sm"
        >
          <Wand2 className="w-4 h-4" />
          <span>Compose {selectedExamType}</span>
        </button>
      </div>

      {/* Programme, Semester, Exam Cycle & Subject Config */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
        {/* Row 1: Programme (UG/PG) + Semester + Exam Type */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-3">
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Programme level
            </label>
            <div className="inline-flex w-full p-1 bg-slate-100 rounded-lg border border-slate-200">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'UG', label: 'UG (6 Sem)' },
                  { id: 'PG', label: 'PG (4 Sem)' },
                ] as const
              ).map((prog) => (
                <button
                  key={prog.id}
                  type="button"
                  onClick={() => {
                    setProgrammeFilter(prog.id);
                    if (prog.id === 'PG' && typeof semesterFilter === 'number' && semesterFilter > 4) {
                      setSemesterFilter('ALL');
                    }
                    setDraftSections([]);
                  }}
                  className={`flex-1 px-2.5 py-1.5 text-xs font-bold rounded-md transition-colors whitespace-nowrap ${
                    programmeFilter === prog.id
                      ? 'bg-white text-blue-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {prog.label}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Semester
            </label>
            <select
              value={semesterFilter}
              onChange={(e) => {
                setSemesterFilter(
                  e.target.value === 'ALL' ? 'ALL' : Number(e.target.value)
                );
                setDraftSections([]);
              }}
              className="w-full px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">All semesters</option>
              {getSemestersForProgramme(programmeFilter === 'PG' ? 'PG' : 'UG').map(
                (sem) => (
                  <option key={sem} value={sem}>
                    Semester {sem}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="lg:col-span-7">
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Examination cycle (2 Internals, Model &amp; End Semester per semester)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {EXAM_CYCLES.map((cycle) => {
                const active = selectedExamType === cycle.type;
                const countForSub = subjectExamCoverage.get(cycle.type)?.length || 0;
                return (
                  <button
                    key={cycle.type}
                    type="button"
                    onClick={() => handleSelectExamType(cycle.type)}
                    className={`p-2.5 rounded-lg border text-left transition-all ${
                      active
                        ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold">{cycle.shortLabel}</span>
                      <span
                        className={`text-[11px] font-mono font-bold tabular-nums ${
                          active
                            ? 'text-blue-100'
                            : countForSub > 0
                              ? 'text-emerald-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {countForSub > 0 ? `${countForSub} ready` : cycle.defaultDuration}
                      </span>
                    </div>
                    <p
                      className={`text-[11px] font-medium mt-0.5 truncate ${
                        active ? 'text-blue-100' : 'text-slate-600'
                      }`}
                    >
                      {cycle.frequencyLabel}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Row 2: Subject, Pattern, Mode, Variant/Session */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-slate-100">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Subject ({filteredSubjects.length} available)
            </label>
            <select
              value={activeSubject?.id || ''}
              onChange={(e) => {
                const nextSubId = e.target.value;
                const nextSub = filteredSubjects.find((s) => s.id === nextSubId);
                setSelectedSubjectId(nextSubId);
                setSelectedBlueprintId('');
                setPaperCode(
                  generateConfidentialPaperCode(nextSub?.deptCode || 'HC')
                );
                setDraftSections([]);
                setGapReport([]);
                setAiGapAdvice(null);
              }}
              className="w-full px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white"
            >
              {filteredSubjects.length === 0 ? (
                <option value="">No subjects for this filter</option>
              ) : (
                filteredSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} ({s.programme} S{s.semester}) · {s.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Paper pattern ({activeBlueprint?.maxMarks || 0}M · {activeBlueprint?.duration || '—'})
            </label>
            <select
              value={selectedBlueprintId}
              onChange={(e) => {
                setSelectedBlueprintId(e.target.value);
                setDraftSections([]);
                setGapReport([]);
              }}
              className="w-full px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white"
            >
              <option value="">
                Auto: {selectedExamType} ({activeBlueprint?.maxMarks || 50}M)
              </option>
              {subjectBlueprints.map((bp) => (
                <option key={bp.id} value={bp.id}>
                  {bp.name} ({bp.examType} · {bp.maxMarks}M)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Generation mode
            </label>
            <select
              value={generationMode}
              onChange={(e) => setGenerationMode(e.target.value as GenerationMode)}
              className="w-full px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white"
            >
              <option value="Automatic">Automatic (Approved Bank)</option>
              <option value="Semi-Automatic">Semi-Automatic (Fill + Swap)</option>
              <option value="Manual">Manual (Pick Every Slot)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Variant pool
              </label>
              <select
                value={setCode}
                onChange={(e) => {
                  setSetCode(e.target.value as 'Set A' | 'Set B' | 'Set C');
                  setPaperCode(
                    generateConfidentialPaperCode(activeSubject?.deptCode || 'HC')
                  );
                }}
                className="w-full px-2.5 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white"
              >
                <option value="Set A">Variant 1</option>
                <option value="Set B">Variant 2</option>
                <option value="Set C">Variant 3</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Exam session
              </label>
              <input
                type="text"
                value={examMonthYear}
                onChange={(e) => setExamMonthYear(e.target.value)}
                className="w-full px-2.5 py-2 text-sm font-medium border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* Row 3: Syllabus Unit Scope & Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100 text-xs font-semibold text-slate-700">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-800 mr-1">Units scope:</span>
              {[1, 2, 3, 4, 5].map((u) => {
                const active = selectedUnits.includes(u);
                return (
                  <button
                    key={u}
                    type="button"
                    onClick={() => toggleUnit(u)}
                    className={`px-2 py-1 rounded border font-mono font-bold transition-colors ${
                      active
                        ? 'bg-blue-900 text-white border-blue-900'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    U{u}
                  </button>
                );
              })}
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={excludeRecentlyUsed}
                onChange={(e) => setExcludeRecentlyUsed(e.target.checked)}
              />
              <span>Avoid used questions</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={keepSetsDisjoint}
                onChange={(e) => setKeepSetsDisjoint(e.target.checked)}
              />
              <span>Disjoint variants</span>
            </label>
            <div className="highlight-blue inline-flex items-center gap-2 px-3 py-1.5 rounded-lg">
              <span className="font-bold">QR code:</span>
              <span className="font-mono font-extrabold text-blue-950">
                {paperCode}
              </span>
              <button
                type="button"
                onClick={() =>
                  setPaperCode(
                    generateConfidentialPaperCode(activeSubject?.deptCode || 'HC')
                  )
                }
                className="text-blue-900 hover:underline font-bold ml-1"
              >
                Regenerate
              </button>
            </div>
          </div>

          {activeSubject && (
            <span className="font-mono font-bold text-slate-700 tabular-nums">
              {approvedSubjectPool.length} approved in {activeSubject.code}
            </span>
          )}
        </div>

        {activeBlueprint && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-1">
            {activeBlueprint.sections.map((sec) => (
              <div
                key={sec.part}
                className="interactive-card p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
              >
                <p className="font-bold text-slate-900">
                  Part {sec.part} · {sec.choiceMode}
                </p>
                <p className="text-slate-700 font-medium mt-0.5 tabular-nums">
                  {sec.questionsToAnswer} of {sec.questionsToSet} × {sec.marksEach}M ={' '}
                  <span className="font-mono font-extrabold text-blue-900">
                    {sec.questionsToAnswer * sec.marksEach}M
                  </span>
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {statusMessage && (
        <div className="highlight-blue p-3.5 text-sm font-semibold rounded-xl flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-blue-900 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Bank Gap Diagnostic Banner */}
      {gapReport.length > 0 && (
        <div className="highlight-amber rounded-xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-amber-950">
                Blueprint shortfall report for {activeSubject?.code} ({selectedExamType})
              </h2>
              <p className="text-xs font-semibold text-amber-900 mt-0.5">
                Only approved, non-repeating questions for this subject are eligible. Missing slots:
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleAiExplainGap}
                disabled={explainingGap}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-amber-950 bg-white border border-amber-300 rounded-lg hover:bg-amber-100"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{explainingGap ? 'Analyzing...' : 'AI explain gap'}</span>
              </button>
              <button
                type="button"
                onClick={handleAiFillMissingSlots}
                disabled={aiFilling}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{aiFilling ? 'Drafting...' : `AI fill ${emptySlotsCount} missing`}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {gapReport.map((g) => (
              <div key={g.part} className="bg-white border border-amber-200 rounded-lg p-3 text-xs shadow-2xs">
                <p className="font-bold text-slate-900">
                  Part {g.part} ({g.questionType} · {g.marksEach}M)
                </p>
                <p className="text-slate-700 font-medium mt-0.5 tabular-nums">
                  Needed {g.required} · Found {g.available} ·{' '}
                  <span className="font-extrabold text-red-700">Missing {g.missing}</span>
                </p>
              </div>
            ))}
          </div>

          {aiGapAdvice && (
            <div className="bg-white border border-amber-200 rounded-lg p-4 text-xs text-slate-800 space-y-2">
              <p className="font-bold text-slate-900">{aiGapAdvice.summary}</p>
              <ul className="list-disc pl-4 space-y-1 font-medium">
                {aiGapAdvice.stepsToFix.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Composer & Exam Format Preview */}
      {draftSections.length > 0 && activeSubject && activeBlueprint && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <button
                type="button"
                onClick={() => setPreviewAnswerKey(!previewAnswerKey)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold border rounded-lg ${
                  previewAnswerKey
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>
                  {previewAnswerKey ? 'Viewing: Answer key' : 'Viewing: Student paper'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleAiCritiquePaper}
                disabled={critiquing}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{critiquing ? 'Checking balance...' : 'AI scrutiny check'}</span>
              </button>
            </div>

            {/* Official Header with Confidential QR & Blind Paper Code */}
            <div className="border border-slate-300 rounded-lg p-5 space-y-3 text-center">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <QrCodeBadge
                  payload={buildPaperQrPayload({
                    id: 'draft_preview',
                    paperCode,
                    subjectCode: activeSubject.code,
                    examType: selectedExamType,
                    examMonthYear: examMonthYear.trim(),
                    version: 1,
                  })}
                  paperCode={paperCode}
                  size={54}
                />
                <div className="border border-slate-400 px-3 py-1.5 text-xs font-mono">
                  Reg. No: [ _ _ _ _ _ _ _ _ _ ]
                </div>
              </div>
              <h2 className="text-base font-bold uppercase tracking-wide text-slate-900">
                Hindustan College · Department {activeSubject.deptCode}
              </h2>
              <p className="text-xs font-bold text-slate-800">
                {getExamCycleMeta(selectedExamType).label} — {examMonthYear}
              </p>
              <div className="grid grid-cols-2 gap-2 text-left text-xs pt-2 border-t border-slate-200">
                <p>
                  <span className="font-semibold">Subject:</span> {activeSubject.code} — {activeSubject.name}
                </p>
                <p>
                  <span className="font-semibold">Programme:</span> {activeSubject.degree} ({activeSubject.programme}) · Sem {activeSubject.semester}
                </p>
                <p>
                  <span className="font-semibold">Duration:</span> {activeBlueprint.duration}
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
                            {q.equationLatex && (
                              <div className="ml-7 mt-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded font-mono text-xs text-slate-800">
                                {q.equationLatex}
                              </div>
                            )}
                            {q.diagramImage && (
                              <div className="ml-7 mt-2 border border-slate-200 rounded-lg p-2.5 bg-white inline-block">
                                <img
                                  src={q.diagramImage}
                                  alt={q.diagramNote || `Question ${q.questionNo} diagram`}
                                  className="max-h-48 w-auto object-contain rounded"
                                />
                                {q.diagramNote && (
                                  <p className="text-[11px] text-slate-500 mt-1 text-center">
                                    {q.diagramNote}
                                  </p>
                                )}
                              </div>
                            )}
                            {!q.diagramImage && q.diagramNote && (
                              <p className="text-xs italic text-slate-500 pl-7">
                                [Diagram note: {q.diagramNote}]
                              </p>
                            )}
                            {q.mcqOptions && q.mcqOptions.length > 0 && (
                              <p className="text-xs text-slate-600 pl-7">
                                {q.mcqOptions
                                  .map((opt, oi) => `(${String.fromCharCode(65 + oi)}) ${opt}`)
                                  .join('   ')}
                              </p>
                            )}
                            <p className="text-xs font-mono text-slate-500 pl-7">
                              Unit {q.unitNo} · {q.coCode} · {q.bloomLevel} · {q.difficulty} · {q.marks}M
                            </p>
                            {previewAnswerKey && (
                              <div className="ml-7 mt-2 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                                <span className="font-semibold text-slate-900">
                                  Answer key ({paperCode}):{' '}
                                </span>
                                {q.modelAnswer || 'Not specified'}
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

          <div className="lg:col-span-4 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-xs">
              <h3 className="text-base font-bold text-slate-900">
                Live validation
              </h3>

              <div className="space-y-2 text-xs">
                <div
                  className={`p-2.5 rounded-lg flex items-center justify-between ${
                    totalPaperMarks === activeBlueprint.maxMarks
                      ? 'highlight-emerald'
                      : 'highlight-amber'
                  }`}
                >
                  <span className="font-bold">Total paper marks</span>
                  <span className="font-mono font-extrabold tabular-nums">
                    {totalPaperMarks} / {activeBlueprint.maxMarks}
                  </span>
                </div>
                <div
                  className={`p-2.5 rounded-lg flex items-center justify-between ${
                    emptySlotsCount === 0
                      ? 'bg-slate-50 border border-slate-200 text-slate-800'
                      : 'highlight-red'
                  }`}
                >
                  <span className="font-bold">Filled slots</span>
                  <span className="font-mono font-extrabold tabular-nums">
                    {flatDraft.length - emptySlotsCount} / {flatDraft.length}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-xs font-bold text-slate-800">
                  Unit coverage (Marks)
                </p>
                {[1, 2, 3, 4, 5].map((u) => (
                  <div key={u} className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-600 w-12">Unit {u}</span>
                    <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-900 rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(
                            ((unitCoverage[u] || 0) / Math.max(totalPaperMarks, 1)) * 100 * 2.5,
                            100
                          )}%`,
                        }}
                      />
                    </div>
                    <span className="font-mono font-bold text-slate-900 w-8 text-right tabular-nums">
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
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>Save as draft</span>
                </button>
                <button
                  type="button"
                  disabled={savingPaper || emptySlotsCount > 0}
                  onClick={() => handleCommitPaper('Submitted')}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 shadow-sm"
                >
                  <Send className="w-4 h-4" />
                  <span>Submit for approval</span>
                </button>
              </div>
            </div>

            {aiCritique && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-xs">
                <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>AI scrutiny feedback</span>
                </div>
                <p className="text-xs font-medium text-slate-700 leading-relaxed">
                  {aiCritique.overallVerdict}
                </p>
                {aiCritique.strengths?.length > 0 && (
                  <div className="highlight-emerald p-3 rounded-lg">
                    <p className="text-xs font-extrabold text-emerald-900 mb-1">Strengths</p>
                    <ul className="space-y-1 text-xs font-medium list-disc pl-4">
                      {aiCritique.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {aiCritique.improvements?.length > 0 && (
                  <div className="highlight-amber p-3 rounded-lg">
                    <p className="text-xs font-extrabold text-amber-950 mb-1">Suggestions</p>
                    <ul className="space-y-1 text-xs font-medium list-disc pl-4">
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

      {/* Swap Modal */}
      {swapTarget && activeSubject && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">
                Choose approved replacement ({draftSections[swapTarget.secIdx]?.marksEach} Marks)
              </h2>
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                className="px-3 py-1 text-xs font-bold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg"
              >
                Close
              </button>
            </div>
            {swapCandidates.length === 0 ? (
              <p className="py-8 text-center text-sm font-medium text-slate-500">
                No unused approved {draftSections[swapTarget.secIdx]?.marksEach}-mark questions left for {activeSubject.code}. Add and approve more questions in Question bank.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {swapCandidates.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handleSwapQuestion(q)}
                    className="interactive-row w-full text-left py-3 px-3 rounded-lg"
                  >
                    <p className="text-xs font-mono font-bold text-blue-900">
                      Unit {q.unitNo} · {q.coCode} · {q.bloomLevel} · {q.difficulty} · Used {q.usageCount}x
                    </p>
                    <p className="text-sm font-semibold text-slate-900 mt-1">{q.questionText}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
