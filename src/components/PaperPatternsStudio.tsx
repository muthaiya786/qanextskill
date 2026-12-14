import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import {
  buildDefaultPatternForSubject,
  buildPresetPatternForSubject,
  PATTERN_PRESETS,
  type PatternPresetKey,
} from '../lib/demoData';
import { generateDocId } from '../lib/firebase';
import { EXAM_CYCLES, getSemestersForProgramme } from '../lib/rbac';
import type {
  Blueprint,
  BlueprintSectionRule,
  ChoiceMode,
  ExamType,
  ProgrammeType,
  QuestionType,
  Subject,
  UserProfile,
} from '../types/qapgs';

interface PaperPatternsStudioProps {
  profile: UserProfile;
  subjects: Subject[];
  blueprints: Blueprint[];
  onSaveBlueprint: (
    bp: Omit<Blueprint, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
}

const QUESTION_TYPE_OPTIONS: Array<{ value: QuestionType; label: string }> = [
  { value: 'ShortAnswer', label: 'Short Answer' },
  { value: 'Paragraph', label: 'Paragraph / Descriptive' },
  { value: 'Essay', label: 'Essay / Long Answer' },
  { value: 'DiagramBased', label: 'Diagram / Architecture Based' },
  { value: 'ProofDerivation', label: 'Derivation / Proof' },
  { value: 'Comprehension', label: 'Comprehension / Grammar' },
  { value: 'Problem', label: 'Numerical / Lab Problem' },
  { value: 'CaseStudy', label: 'Case Study / Analysis' },
  { value: 'MCQ', label: 'MCQ (Objective)' },
  { value: 'FillBlanks', label: 'Fill in the Blanks' },
  { value: 'TrueFalse', label: 'True / False' },
  { value: 'MatchFollowing', label: 'Match the Following' },
];

export function PaperPatternsStudio({
  profile,
  subjects,
  blueprints,
  onSaveBlueprint,
}: PaperPatternsStudioProps) {
  const [viewMode, setViewMode] = useState<'list' | 'edit'>('list');
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [programmeFilter, setProgrammeFilter] = useState<'ALL' | ProgrammeType>('ALL');
  const [semesterFilter, setSemesterFilter] = useState<number | 'ALL'>('ALL');
  const [examFilter, setExamFilter] = useState<string>('ALL');

  const [editingBp, setEditingBp] = useState<Blueprint | null>(null);
  const [isNewPattern, setIsNewPattern] = useState(false);
  const [selectedPresetKey, setSelectedPresetKey] = useState<PatternPresetKey>('core_75');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const subjectById = useMemo(
    () => Object.fromEntries(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  // Merge stored blueprints + fallback default pattern for any visible subject lacking a saved pattern
  const allDisplayPatterns = useMemo(() => {
    const savedSubjectIds = new Set(blueprints.map((b) => b.subjectId));
    const missingDefaults = subjects
      .filter((s) => !savedSubjectIds.has(s.id))
      .map((s) => buildDefaultPatternForSubject(s, profile.uid, profile.displayName));
    return [...blueprints, ...missingDefaults];
  }, [blueprints, subjects, profile.uid, profile.displayName]);

  const deptCodes = useMemo(() => {
    const set = new Set<string>();
    subjects.forEach((s) => set.add(s.deptCode));
    allDisplayPatterns.forEach((b) => set.add(b.deptCode));
    return Array.from(set).sort();
  }, [subjects, allDisplayPatterns]);

  const filteredPatterns = useMemo(() => {
    return allDisplayPatterns.filter((bp) => {
      const sub = subjectById[bp.subjectId];
      if (deptFilter !== 'ALL' && bp.deptCode !== deptFilter) return false;
      if (programmeFilter !== 'ALL' && bp.programme !== programmeFilter) return false;
      if (semesterFilter !== 'ALL' && sub && sub.semester !== semesterFilter) return false;
      if (examFilter !== 'ALL' && bp.examType !== examFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matches =
          bp.name.toLowerCase().includes(q) ||
          bp.subjectCode.toLowerCase().includes(q) ||
          (sub?.name.toLowerCase().includes(q) ?? false) ||
          bp.sections.some((s) => s.questionType.toLowerCase().includes(q));
        if (!matches) return false;
      }
      return true;
    });
  }, [allDisplayPatterns, deptFilter, programmeFilter, semesterFilter, examFilter, search, subjectById]);

  function openEditPattern(bp: Blueprint) {
    const isSaved = blueprints.some((b) => b.id === bp.id);
    setEditingBp(structuredClone(bp));
    setIsNewPattern(!isSaved);
    setFeedback(null);
    setViewMode('edit');
  }

  function openCreateNewPattern(prefillSub?: Subject) {
    const targetSub = prefillSub || subjects[0];
    if (!targetSub) return;
    const presetKey: PatternPresetKey =
      targetSub.deptCode === 'MA'
        ? 'math_75'
        : targetSub.deptCode === 'LN' || targetSub.subjectType === 'Language'
          ? 'language_60'
          : targetSub.deptCode === 'CM'
            ? 'commerce_75'
            : targetSub.subjectType === 'Practical'
              ? 'practical_50'
              : targetSub.subjectType === 'Elective'
                ? 'elective_60'
                : 'core_75';
    const newId = generateDocId(`bp_${targetSub.code.toLowerCase()}`);
    const draft = buildPresetPatternForSubject(
      presetKey,
      targetSub,
      profile.uid,
      profile.displayName,
      newId
    );
    setSelectedPresetKey(presetKey);
    setEditingBp(draft);
    setIsNewPattern(true);
    setFeedback(null);
    setViewMode('edit');
  }

  function openClonePattern(bp: Blueprint) {
    const copy = structuredClone(bp);
    copy.id = generateDocId(`bp_${bp.subjectCode.toLowerCase()}`);
    copy.name = `${bp.name} (Copy)`;
    copy.createdBy = profile.uid;
    copy.createdByName = profile.displayName;
    setEditingBp(copy);
    setIsNewPattern(true);
    setFeedback(null);
    setViewMode('edit');
  }

  function handleApplyPreset(presetKey: PatternPresetKey) {
    if (!editingBp) return;
    setSelectedPresetKey(presetKey);
    const sub = subjectById[editingBp.subjectId] || {
      id: editingBp.subjectId,
      code: editingBp.subjectCode,
      name: editingBp.subjectCode,
      deptCode: editingBp.deptCode,
      programme: editingBp.programme,
      subjectType: editingBp.subjectType,
    };
    const next = buildPresetPatternForSubject(
      presetKey,
      sub,
      profile.uid,
      profile.displayName,
      editingBp.id
    );
    setEditingBp(next);
    setFeedback(`Applied "${PATTERN_PRESETS.find((p) => p.key === presetKey)?.label}" preset. Edit sections if needed and save.`);
  }

  function mutateDraft(updater: (bp: Blueprint) => Blueprint) {
    if (!editingBp) return;
    setEditingBp(updater(structuredClone(editingBp)));
    setFeedback(null);
  }

  async function handleSave() {
    if (!editingBp) return;
    const calculatedTotal = editingBp.sections.reduce(
      (sum, s) => sum + s.questionsToAnswer * s.marksEach,
      0
    );
    if (calculatedTotal !== editingBp.maxMarks) {
      setFeedback(
        `Section totals (${calculatedTotal}M) must equal Maximum Marks (${editingBp.maxMarks}M). Adjust question counts or marks each.`
      );
      return;
    }

    setSaving(true);
    try {
      await onSaveBlueprint(editingBp, isNewPattern);
      setFeedback(`Saved pattern "${editingBp.name}" (${editingBp.maxMarks} Marks).`);
      setEditingBp(null);
      setViewMode('list');
    } finally {
      setSaving(false);
    }
  }

  if (viewMode === 'edit' && editingBp) {
    const activeSubject = subjectById[editingBp.subjectId];
    const sectionSum = editingBp.sections.reduce(
      (sum, s) => sum + s.questionsToAnswer * s.marksEach,
      0
    );
    const totalsMatch = sectionSum === editingBp.maxMarks;

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setViewMode('list');
                setEditingBp(null);
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-900 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to paper patterns list</span>
            </button>
            <h1 className="text-2xl font-extrabold text-slate-900">
              {isNewPattern ? 'Create paper pattern' : 'Edit paper pattern'}
            </h1>
            <p className="text-sm font-medium text-slate-600">
              Configure sections, question models (diagram, derivation, comprehension, problem, essay), and mark distribution.
            </p>
          </div>

          <button
            type="button"
            disabled={!totalsMatch || saving}
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-sm disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save pattern'}</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 shadow-xs">
          {/* Quick Department / Subject Model Preset Loader */}
          <div className="p-4 highlight-blue rounded-lg space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-blue-950">
                  Load subject &amp; department pattern preset
                </p>
                <p className="text-xs font-medium text-blue-900/90">
                  Start from an IT Diagram, Mathematics Proof, English Comprehension, Commerce Case Study, or Internal template.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={selectedPresetKey}
                  onChange={(e) => handleApplyPreset(e.target.value as PatternPresetKey)}
                  className="px-3 py-2 text-xs border border-blue-300 rounded-lg bg-white font-bold text-slate-900"
                >
                  {PATTERN_PRESETS.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {feedback && (
            <div
              className={`p-3.5 text-xs font-bold rounded-lg flex items-start gap-2 ${
                totalsMatch ? 'highlight-emerald' : 'highlight-red'
              }`}
            >
              {totalsMatch ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Target subject
              </label>
              <select
                disabled={!isNewPattern}
                value={editingBp.subjectId}
                onChange={(e) => {
                  const sub = subjectById[e.target.value];
                  if (!sub) return;
                  mutateDraft((bp) => ({
                    ...bp,
                    subjectId: sub.id,
                    subjectCode: sub.code,
                    deptCode: sub.deptCode,
                    programme: sub.programme,
                    subjectType: sub.subjectType,
                    name: `${sub.code} — ${bp.examType} Pattern (${bp.maxMarks}M)`,
                  }));
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
              >
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.code} ({sub.deptCode}) · {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Pattern title
              </label>
              <input
                type="text"
                value={editingBp.name}
                onChange={(e) =>
                  mutateDraft((bp) => ({ ...bp, name: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Exam type
              </label>
              <select
                value={editingBp.examType}
                onChange={(e) =>
                  mutateDraft((bp) => ({
                    ...bp,
                    examType: e.target.value as ExamType,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {EXAM_CYCLES.map((c) => (
                  <option key={c.type} value={c.type}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Maximum marks
              </label>
              <input
                type="number"
                min={10}
                max={200}
                value={editingBp.maxMarks}
                onChange={(e) =>
                  mutateDraft((bp) => ({
                    ...bp,
                    maxMarks: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Exam duration
              </label>
              <input
                type="text"
                value={editingBp.duration}
                onChange={(e) =>
                  mutateDraft((bp) => ({
                    ...bp,
                    duration: e.target.value,
                  }))
                }
                placeholder="e.g. 3 Hours"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex items-end">
              <div className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 font-mono">
                {activeSubject
                  ? `${activeSubject.deptCode} · ${activeSubject.syllabusCode}`
                  : `${editingBp.deptCode} · ${editingBp.subjectCode}`}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Sections &amp; question model rules
              </h3>
              <button
                type="button"
                onClick={() =>
                  mutateDraft((bp) => {
                    const nextChar = String.fromCharCode(65 + bp.sections.length);
                    const newRule: BlueprintSectionRule = {
                      part: nextChar,
                      label: 'Additional Section',
                      questionType: 'ShortAnswer',
                      questionsToSet: 5,
                      questionsToAnswer: 5,
                      marksEach: 2,
                      choiceMode: 'Answer All',
                    };
                    return { ...bp, sections: [...bp.sections, newRule] };
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-900 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add part</span>
              </button>
            </div>

            {editingBp.sections.map((sec, idx) => (
              <div
                key={`${sec.part}_${idx}`}
                className="p-4 border border-slate-200 rounded-lg bg-slate-50/70 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-slate-800">
                    PART {sec.part} · Subtotal: {sec.questionsToAnswer * sec.marksEach} Marks
                  </span>
                  {editingBp.sections.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        mutateDraft((bp) => ({
                          ...bp,
                          sections: bp.sections.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-xs text-red-700 hover:underline inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs">
                  <input
                    type="text"
                    value={sec.label}
                    onChange={(e) =>
                      mutateDraft((bp) => {
                        bp.sections[idx].label = e.target.value;
                        return bp;
                      })
                    }
                    placeholder="Section heading"
                    className="sm:col-span-2 px-2.5 py-1.5 border border-slate-200 rounded bg-white"
                  />
                  <select
                    value={sec.questionType}
                    onChange={(e) =>
                      mutateDraft((bp) => {
                        bp.sections[idx].questionType = e.target.value as QuestionType;
                        return bp;
                      })
                    }
                    className="px-2 py-1.5 border border-slate-200 rounded bg-white"
                  >
                    {QUESTION_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={sec.choiceMode}
                    onChange={(e) =>
                      mutateDraft((bp) => {
                        const cm = e.target.value as ChoiceMode;
                        bp.sections[idx].choiceMode = cm;
                        if (cm === 'Answer All' || cm === 'Either / Or') {
                          bp.sections[idx].questionsToAnswer = bp.sections[idx].questionsToSet;
                        }
                        return bp;
                      })
                    }
                    className="px-2 py-1.5 border border-slate-200 rounded bg-white"
                  >
                    <option value="Answer All">Answer All</option>
                    <option value="Either / Or">Either / Or</option>
                    <option value="Any N of M">Any N of M</option>
                  </select>
                  <div>
                    <label className="block text-[10px] text-slate-500">To set</label>
                    <input
                      type="number"
                      min={1}
                      max={25}
                      value={sec.questionsToSet}
                      onChange={(e) =>
                        mutateDraft((bp) => {
                          const val = Number(e.target.value);
                          bp.sections[idx].questionsToSet = val;
                          if (bp.sections[idx].choiceMode !== 'Any N of M') {
                            bp.sections[idx].questionsToAnswer = val;
                          }
                          return bp;
                        })
                      }
                      className="w-full px-2 py-1 border border-slate-200 rounded bg-white font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="block text-[10px] text-slate-500">Answer</label>
                      <input
                        type="number"
                        min={1}
                        max={sec.questionsToSet}
                        value={sec.questionsToAnswer}
                        onChange={(e) =>
                          mutateDraft((bp) => {
                            bp.sections[idx].questionsToAnswer = Number(e.target.value);
                            return bp;
                          })
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500">Marks</label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={sec.marksEach}
                        onChange={(e) =>
                          mutateDraft((bp) => {
                            bp.sections[idx].marksEach = Number(e.target.value);
                            return bp;
                          })
                        }
                        className="w-full px-2 py-1 border border-slate-200 rounded bg-white font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <div
              className={`p-3.5 rounded-lg text-xs font-bold flex items-center justify-between ${
                totalsMatch ? 'highlight-emerald' : 'highlight-red'
              }`}
            >
              <span>
                {totalsMatch
                  ? 'Valid blueprint: sum of all section marks matches Maximum Marks.'
                  : `Fix required: section marks add up to ${sectionSum}M, but Maximum Marks is ${editingBp.maxMarks}M.`}
              </span>
              <span className="font-mono font-extrabold tabular-nums">
                {sectionSum} / {editingBp.maxMarks} Marks
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Default: List-First Read-Only Directory with Explicit Edit & Create Buttons
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Paper patterns
          </h1>
          <p className="text-sm font-medium text-slate-600 mt-1">
            Browse all department and subject exam blueprints. Click Edit on any pattern to customize parts, diagram models, proofs, or mark splits.
          </p>
        </div>

        <button
          type="button"
          disabled={subjects.length === 0}
          onClick={() => openCreateNewPattern()}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-sm disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Create new pattern</span>
        </button>
      </div>

      {feedback && (
        <div className="p-3.5 text-xs font-bold highlight-emerald rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 shadow-xs">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subject, pattern, or model (Diagram, Proof)..."
            className="w-full pl-9 pr-3 py-2 text-sm font-medium border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">All departments</option>
          {deptCodes.map((d) => (
            <option key={d} value={d}>
              Department: {d}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={programmeFilter}
            onChange={(e) => {
              const p = e.target.value as 'ALL' | ProgrammeType;
              setProgrammeFilter(p);
              if (p === 'PG' && typeof semesterFilter === 'number' && semesterFilter > 4) {
                setSemesterFilter('ALL');
              }
            }}
            className="px-2.5 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">UG &amp; PG</option>
            <option value="UG">UG (6 Sem)</option>
            <option value="PG">PG (4 Sem)</option>
          </select>
          <select
            value={semesterFilter}
            onChange={(e) =>
              setSemesterFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
            }
            className="px-2.5 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">All Sem</option>
            {getSemestersForProgramme(programmeFilter === 'PG' ? 'PG' : 'UG').map((sem) => (
              <option key={sem} value={sem}>
                Sem {sem}
              </option>
            ))}
          </select>
        </div>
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
      </div>

      {/* Patterns Table List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700 bg-slate-50/70">
          <span>Showing {filteredPatterns.length} blueprint pattern(s)</span>
          <span className="font-mono text-blue-900">UG (6 Sem) · PG (4 Sem)</span>
        </div>

        {filteredPatterns.length === 0 ? (
          <div className="p-12 text-center text-sm font-semibold text-slate-600">
            No paper patterns match your filter. Click “Create new pattern” to add one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 uppercase tracking-wide">
                  <th className="py-3 px-5">Subject &amp; Dept</th>
                  <th className="py-3 px-4">Pattern Name &amp; Exam</th>
                  <th className="py-3 px-4">Parts &amp; Question Models</th>
                  <th className="py-3 px-4 text-right">Marks / Time</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredPatterns.map((bp) => {
                  const sub = subjectById[bp.subjectId];
                  return (
                    <tr key={bp.id} className="interactive-row">
                      <td className="py-3.5 px-5 align-top">
                        <p className="font-mono text-xs font-bold text-blue-900">
                          {bp.subjectCode} · {bp.deptCode} · {bp.programme} {sub ? `Sem ${sub.semester}` : ''}
                        </p>
                        <p className="text-sm font-bold text-slate-900 mt-0.5">
                          {sub?.name || bp.subjectCode}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <p className="font-bold text-slate-900">{bp.name}</p>
                        <p className="text-xs font-semibold text-slate-600 mt-0.5">
                          {bp.examType} · {bp.subjectType}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 align-top text-xs text-slate-700">
                        <div className="space-y-1">
                          {bp.sections.map((sec) => (
                            <p key={sec.part} className="font-mono font-medium">
                              <span className="font-bold text-slate-900">
                                {sec.part}:
                              </span>{' '}
                              {sec.questionsToAnswer}/{sec.questionsToSet} × {sec.marksEach}M ·{' '}
                              <span className="font-bold text-blue-950">{sec.questionType}</span> ({sec.choiceMode})
                            </p>
                          ))}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 align-top text-right font-mono text-xs tabular-nums">
                        <p className="font-extrabold text-slate-900">{bp.maxMarks} Marks</p>
                        <p className="font-semibold text-slate-600 mt-0.5">{bp.duration}</p>
                      </td>
                      <td className="py-3.5 px-5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openClonePattern(bp)}
                            title="Clone as another exam pattern for this subject"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Clone</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditPattern(bp)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-slate-900 rounded-lg hover:bg-blue-900"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
