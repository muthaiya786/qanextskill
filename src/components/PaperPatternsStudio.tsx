import { useState } from 'react';
import { AlertCircle, CheckCircle2, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { buildDefaultPatternForSubject } from '../lib/demoData';
import type {
  Blueprint,
  BlueprintSectionRule,
  ChoiceMode,
  ExamType,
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
  { value: 'MCQ', label: 'MCQ' },
  { value: 'ShortAnswer', label: 'Short Answer' },
  { value: 'Paragraph', label: 'Paragraph' },
  { value: 'Essay', label: 'Essay' },
  { value: 'Problem', label: 'Lab Problem' },
  { value: 'CaseStudy', label: 'Case Study' },
];

export function PaperPatternsStudio({
  profile,
  subjects,
  blueprints,
  onSaveBlueprint,
}: PaperPatternsStudioProps) {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id || '');

  const activeSubject =
    subjects.find((s) => s.id === selectedSubjectId) || subjects[0] || null;

  const existingPattern = activeSubject
    ? blueprints.find((b) => b.subjectId === activeSubject.id) || null
    : null;

  const [draftBp, setDraftBp] = useState<Blueprint | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const currentPattern: Blueprint | null =
    draftBp && activeSubject && draftBp.subjectId === activeSubject.id
      ? draftBp
      : existingPattern ||
        (activeSubject
          ? buildDefaultPatternForSubject(
              activeSubject,
              profile.uid,
              profile.displayName
            )
          : null);

  function selectSubject(subId: string) {
    setSelectedSubjectId(subId);
    setDraftBp(null);
    setFeedback(null);
  }

  function mutateDraft(updater: (bp: Blueprint) => Blueprint) {
    if (!currentPattern) return;
    setDraftBp(updater(structuredClone(currentPattern)));
    setFeedback(null);
  }

  function handleResetDefault() {
    if (!activeSubject) return;
    const def = buildDefaultPatternForSubject(
      activeSubject,
      profile.uid,
      profile.displayName
    );
    if (existingPattern) def.id = existingPattern.id;
    setDraftBp(def);
    setFeedback(`Loaded default ${activeSubject.subjectType} (${def.maxMarks}M) pattern. Save to apply.`);
  }

  async function handleSave() {
    if (!currentPattern || !activeSubject) return;
    const calculatedTotal = currentPattern.sections.reduce(
      (sum, s) => sum + s.questionsToAnswer * s.marksEach,
      0
    );
    if (calculatedTotal !== currentPattern.maxMarks) {
      setFeedback(
        `Section totals (${calculatedTotal}M) must equal Maximum Marks (${currentPattern.maxMarks}M). Adjust question counts or marks each.`
      );
      return;
    }

    setSaving(true);
    try {
      await onSaveBlueprint(currentPattern, !existingPattern);
      setDraftBp(null);
      setFeedback(`Saved pattern for ${activeSubject.code} (${currentPattern.maxMarks} Marks).`);
    } finally {
      setSaving(false);
    }
  }

  const sectionSum = currentPattern
    ? currentPattern.sections.reduce(
        (sum, s) => sum + s.questionsToAnswer * s.marksEach,
        0
      )
    : 0;
  const totalsMatch = currentPattern ? sectionSum === currentPattern.maxMarks : true;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Paper patterns
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            One validated blueprint per subject. Totals across all parts must equal the subject’s maximum marks.
          </p>
        </div>

        <button
          type="button"
          disabled={!currentPattern || !totalsMatch || saving}
          onClick={handleSave}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save subject pattern'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Subject Picker */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-2 max-h-[620px] overflow-y-auto">
          <p className="text-xs font-semibold text-slate-500 px-2 pb-1">
            Select subject ({subjects.length})
          </p>
          {subjects.map((sub) => {
            const bp = blueprints.find((b) => b.subjectId === sub.id);
            const active = activeSubject?.id === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => selectSubject(sub.id)}
                className={`w-full text-left p-3 rounded-lg transition-colors ${
                  active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="font-semibold text-blue-900">
                    {sub.code} · {sub.subjectType}
                  </span>
                  <span className="text-slate-600 tabular-nums">
                    {bp ? `${bp.maxMarks}M` : 'Default'}
                  </span>
                </div>
                <p className="text-sm font-medium text-slate-900 mt-0.5">{sub.name}</p>
              </button>
            );
          })}
        </div>

        {/* Right: Pattern Editor */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          {!activeSubject || !currentPattern ? (
            <p className="py-12 text-center text-sm text-slate-500">
              Select a subject to configure its exam blueprint.
            </p>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    {activeSubject.code} · {activeSubject.syllabusCode} · {activeSubject.subjectType}
                  </p>
                  <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                    {activeSubject.name} Pattern
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleResetDefault}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Load {activeSubject.subjectType} default</span>
                </button>
              </div>

              {feedback && (
                <div
                  className={`p-3 text-xs rounded-lg border flex items-start gap-2 ${
                    totalsMatch
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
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

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Pattern title
                  </label>
                  <input
                    type="text"
                    value={currentPattern.name}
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
                    value={currentPattern.examType}
                    onChange={(e) =>
                      mutateDraft((bp) => ({
                        ...bp,
                        examType: e.target.value as ExamType,
                      }))
                    }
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
                    Max marks
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={200}
                    value={currentPattern.maxMarks}
                    onChange={(e) =>
                      mutateDraft((bp) => ({
                        ...bp,
                        maxMarks: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Sections & mark distribution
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

                {currentPattern.sections.map((sec, idx) => (
                  <div
                    key={`${sec.part}_${idx}`}
                    className="p-4 border border-slate-200 rounded-lg bg-slate-50/70 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-800">
                        PART {sec.part} · Subtotal: {sec.questionsToAnswer * sec.marksEach} Marks
                      </span>
                      {currentPattern.sections.length > 1 && (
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
                  className={`p-3 rounded-lg border text-xs flex items-center justify-between ${
                    totalsMatch
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  <span>
                    {totalsMatch
                      ? 'Valid blueprint: sum of all section marks matches Maximum Marks.'
                      : `Fix required: section marks add up to ${sectionSum}M, but Maximum Marks is ${currentPattern.maxMarks}M.`}
                  </span>
                  <span className="font-mono font-bold tabular-nums">
                    {sectionSum} / {currentPattern.maxMarks} Marks
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
