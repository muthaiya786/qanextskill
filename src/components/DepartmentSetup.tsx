import { useState } from 'react';
import { Lock, Search, Unlock } from 'lucide-react';
import { getSemestersForProgramme } from '../lib/rbac';
import type {
  CoCode,
  CourseOutcome,
  ProgrammeType,
  Subject,
  SyllabusUnit,
  UserProfile,
  UserRole,
} from '../types/qapgs';

interface DepartmentSetupProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  activeDeptCode: string;
  subjects: Subject[];
  onToggleSyllabusLock: (subject: Subject) => Promise<void>;
  onUpdateSubjectSyllabus: (
    subject: Subject,
    units: SyllabusUnit[],
    courseOutcomes: CourseOutcome[]
  ) => Promise<void>;
}

const ALL_COS: CoCode[] = ['CO1', 'CO2', 'CO3', 'CO4', 'CO5'];

export function DepartmentSetup({
  profile,
  effectiveRole,
  activeDeptCode,
  subjects,
  onToggleSyllabusLock,
  onUpdateSubjectSyllabus,
}: DepartmentSetupProps) {
  const canLock = effectiveRole === 'admin' || effectiveRole === 'hod';
  const [search, setSearch] = useState('');
  const [programmeFilter, setProgrammeFilter] = useState<'ALL' | ProgrammeType>('ALL');
  const [semesterFilter, setSemesterFilter] = useState<number | 'ALL'>('ALL');
  const [selectedId, setSelectedId] = useState<string>(subjects[0]?.id || '');

  const [editingSyllabus, setEditingSyllabus] = useState(false);
  const [draftUnits, setDraftUnits] = useState<SyllabusUnit[]>([]);
  const [draftCos, setDraftCos] = useState<CourseOutcome[]>([]);
  const [saving, setSaving] = useState(false);

  const filteredSubjects = subjects.filter((s) => {
    const matchesSearch =
      s.code.toLowerCase().includes(search.toLowerCase()) ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.syllabusCode.toLowerCase().includes(search.toLowerCase());
    const matchesProg = programmeFilter === 'ALL' || s.programme === programmeFilter;
    const matchesSem = semesterFilter === 'ALL' || s.semester === semesterFilter;
    return matchesSearch && matchesProg && matchesSem;
  });

  const selectedSubject =
    filteredSubjects.find((s) => s.id === selectedId) || filteredSubjects[0] || null;

  const canEditSelectedSyllabus =
    selectedSubject !== null &&
    (canLock ||
      (!selectedSubject.syllabusLocked &&
        (selectedSubject.assignedFacultyIds.includes(profile.uid) ||
          selectedSubject.deptCode === 'LN')));

  function openSyllabusEditor(sub: Subject) {
    setDraftUnits(
      sub.units.length > 0
        ? sub.units.map((u) => ({ ...u, mappedCos: [...u.mappedCos] }))
        : [1, 2, 3, 4, 5].map((n) => ({
            unitNo: n,
            title: `Unit ${n}`,
            topics: '',
            mappedCos: [`CO${n}` as CoCode],
          }))
    );
    setDraftCos(
      sub.courseOutcomes.length > 0
        ? sub.courseOutcomes.map((c) => ({ ...c }))
        : ALL_COS.map((c) => ({ code: c, description: '' }))
    );
    setEditingSyllabus(true);
  }

  async function handleSaveSyllabus() {
    if (!selectedSubject) return;
    setSaving(true);
    try {
      await onUpdateSubjectSyllabus(selectedSubject, draftUnits, draftCos);
      setEditingSyllabus(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Syllabus &amp; course outcomes
          </h1>
          <p className="text-sm font-medium text-slate-600 mt-1">
            Showing {activeDeptCode} subjects plus shared Common Language (LN) courses. Admin and HOD control syllabus locking.
          </p>
        </div>

        {canEditSelectedSyllabus && selectedSubject && !editingSyllabus && (
          <button
            type="button"
            onClick={() => openSyllabusEditor(selectedSubject)}
            className="px-5 py-2.5 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-sm whitespace-nowrap shrink-0"
          >
            Edit units &amp; COs
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-4 shadow-xs">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subject or syllabus code..."
              className="w-full pl-9 pr-3 py-2 text-sm font-medium border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['ALL', 'UG', 'PG'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setProgrammeFilter(tab);
                  if (tab === 'PG' && typeof semesterFilter === 'number' && semesterFilter > 4) {
                    setSemesterFilter('ALL');
                  }
                }}
                className={`flex-1 px-3 py-1.5 text-xs font-bold rounded-md transition-colors whitespace-nowrap ${
                  programmeFilter === tab
                    ? 'bg-white text-blue-950 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'ALL' ? 'All' : tab === 'UG' ? 'UG (6 Sem)' : 'PG (4 Sem)'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSemesterFilter('ALL')}
              className={`px-2 py-1 text-xs font-bold rounded-md border ${
                semesterFilter === 'ALL'
                  ? 'bg-blue-900 text-white border-blue-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              All Sem
            </button>
            {getSemestersForProgramme(programmeFilter === 'PG' ? 'PG' : 'UG').map((sem) => (
              <button
                key={sem}
                type="button"
                onClick={() => setSemesterFilter(sem)}
                className={`px-2 py-1 text-xs font-mono font-bold rounded-md border tabular-nums ${
                  semesterFilter === sem
                    ? 'bg-blue-900 text-white border-blue-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                S{sem}
              </button>
            ))}
          </div>

          <div className="divide-y divide-slate-200 max-h-[540px] overflow-y-auto">
            {filteredSubjects.length === 0 ? (
              <p className="py-8 text-center text-sm font-semibold text-slate-600">
                No visible subjects match your filter.
              </p>
            ) : (
              filteredSubjects.map((sub) => {
                const isSelected = selectedSubject?.id === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(sub.id);
                      setEditingSyllabus(false);
                    }}
                    className={`w-full text-left py-3 px-3 rounded-lg transition-colors ${
                      isSelected
                        ? 'bg-blue-50 border border-blue-200'
                        : 'interactive-row border border-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-blue-900">
                        {sub.code} · {sub.deptCode}
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          sub.syllabusLocked ? 'text-amber-800' : 'text-emerald-700'
                        }`}
                      >
                        {sub.syllabusLocked ? 'Locked' : 'Unlocked'}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">
                      {sub.name}
                    </p>
                    <p className="text-xs font-mono font-semibold text-slate-600 mt-1">
                      {sub.syllabusCode} · Sem {sub.semester}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 shadow-xs">
          {!selectedSubject ? (
            <div className="py-12 text-center text-sm font-semibold text-slate-600">
              Select a subject to inspect or edit its syllabus units and Course Outcomes.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 p-4 highlight-blue rounded-xl">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-blue-950 font-mono font-bold">
                    <span>{selectedSubject.code}</span>
                    <span>·</span>
                    <span>{selectedSubject.syllabusCode}</span>
                    <span>·</span>
                    <span>{selectedSubject.deptCode}</span>
                    <span>·</span>
                    <span>Semester {selectedSubject.semester}</span>
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900 mt-1">
                    {selectedSubject.name}
                  </h2>
                  <p className="text-xs font-semibold text-slate-700 mt-1">
                    {selectedSubject.subjectType} · {selectedSubject.degree} ·{' '}
                    {selectedSubject.isCommonLanguage
                      ? 'Shared across all departments'
                      : `Scoped to ${selectedSubject.deptCode}`}
                  </p>
                </div>

                {canLock && (
                  <button
                    type="button"
                    onClick={() => onToggleSyllabusLock(selectedSubject)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold border border-slate-300 rounded-lg bg-white hover:bg-slate-100 text-slate-900 whitespace-nowrap shrink-0"
                  >
                    {selectedSubject.syllabusLocked ? (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Unlock syllabus</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Lock syllabus</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {selectedSubject.syllabusLocked && !canLock && (
                <div className="p-3.5 highlight-amber rounded-lg text-xs font-bold">
                  This syllabus is locked by Admin/HOD. Ask your HOD or Admin to unlock it before making unit or CO edits.
                </div>
              )}

              {editingSyllabus ? (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-slate-900">
                      Syllabus units (1–5)
                    </h3>
                    {draftUnits.map((unit, idx) => (
                      <div
                        key={unit.unitNo}
                        className="p-4 border border-slate-200 rounded-lg space-y-2.5 bg-slate-50/40"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-mono text-xs font-bold text-slate-800">
                            UNIT {unit.unitNo}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {ALL_COS.map((co) => {
                              const active = unit.mappedCos.includes(co);
                              return (
                                <button
                                  key={co}
                                  type="button"
                                  onClick={() => {
                                    const next = [...draftUnits];
                                    const current = next[idx].mappedCos;
                                    next[idx].mappedCos = active
                                      ? current.filter((c) => c !== co)
                                      : [...current, co];
                                    setDraftUnits(next);
                                  }}
                                  className={`px-2 py-0.5 text-xs font-mono font-bold rounded border ${
                                    active
                                      ? 'bg-blue-900 text-white border-blue-900'
                                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                  }`}
                                >
                                  {co}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <input
                          type="text"
                          value={unit.title}
                          onChange={(e) => {
                            const next = [...draftUnits];
                            next[idx].title = e.target.value;
                            setDraftUnits(next);
                          }}
                          placeholder="Unit title"
                          className="w-full px-3 py-1.5 text-sm font-semibold border border-slate-300 rounded-lg bg-white"
                        />
                        <textarea
                          rows={2}
                          value={unit.topics}
                          onChange={(e) => {
                            const next = [...draftUnits];
                            next[idx].topics = e.target.value;
                            setDraftUnits(next);
                          }}
                          placeholder="Distinct unit topics and sub-topics"
                          className="w-full px-3 py-1.5 text-sm font-medium border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-slate-900">
                      Course outcomes (CO1–CO5)
                    </h3>
                    {draftCos.map((co, idx) => (
                      <div key={co.code} className="flex items-center gap-3">
                        <span className="font-mono text-xs font-bold text-blue-900 w-10 shrink-0">
                          {co.code}
                        </span>
                        <input
                          type="text"
                          value={co.description}
                          onChange={(e) => {
                            const next = [...draftCos];
                            next[idx].description = e.target.value;
                            setDraftCos(next);
                          }}
                          className="flex-1 px-3 py-1.5 text-sm font-medium border border-slate-300 rounded-lg"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setEditingSyllabus(false)}
                      className="px-4 py-2 text-sm font-bold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-100"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveSyllabus}
                      disabled={saving}
                      className="px-4 py-2 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                    >
                      {saving ? 'Saving...' : 'Save syllabus'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 mb-3">
                      Course units &amp; mapped outcomes
                    </h3>
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                      {selectedSubject.units.map((u) => (
                        <div key={u.unitNo} className="p-4 interactive-row">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-bold text-slate-900">
                              Unit {u.unitNo}: {u.title}
                            </p>
                            <span className="font-mono text-xs font-bold text-blue-900">
                              {u.mappedCos.join(', ')}
                            </span>
                          </div>
                          <p className="text-xs font-medium text-slate-700 mt-1 leading-relaxed">
                            {u.topics}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900 mb-3">
                      Course outcomes
                    </h3>
                    <div className="space-y-2 border border-slate-200 rounded-lg p-4 bg-slate-50/50">
                      {selectedSubject.courseOutcomes.map((co) => (
                        <div
                          key={co.code}
                          className="flex items-start gap-3 text-sm py-1.5 border-b border-slate-200 last:border-0"
                        >
                          <span className="font-mono text-xs font-bold text-blue-900 pt-0.5 shrink-0">
                            {co.code}
                          </span>
                          <span className="text-slate-800 text-xs font-medium leading-relaxed">
                            {co.description}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
