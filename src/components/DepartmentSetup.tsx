import { useState } from 'react';
import { Lock, Plus, Search, Unlock, Users } from 'lucide-react';
import type {
  CoCode,
  CourseOutcome,
  ProgrammeType,
  Subject,
  SubjectType,
  SyllabusUnit,
  UserProfile,
  UserRole,
} from '../types/qapgs';

interface DepartmentSetupProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  subjects: Subject[];
  staffList: UserProfile[];
  onSaveSubject: (
    subject: Omit<Subject, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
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
  subjects,
  staffList,
  onSaveSubject,
  onToggleSyllabusLock,
  onUpdateSubjectSyllabus,
}: DepartmentSetupProps) {
  const isReviewer = effectiveRole === 'admin' || effectiveRole === 'hod';
  const [search, setSearch] = useState('');
  const [programmeFilter, setProgrammeFilter] = useState<'ALL' | ProgrammeType>('ALL');
  const [selectedId, setSelectedId] = useState<string>(subjects[0]?.id || '');
  const [showNewModal, setShowNewModal] = useState(false);

  // New subject form state
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [programme, setProgramme] = useState<ProgrammeType>('UG');
  const [degree, setDegree] = useState('B.Tech IT');
  const [semester, setSemester] = useState(3);
  const [regulation, setRegulation] = useState('R2023');
  const [credits, setCredits] = useState(4);
  const [subjectType, setSubjectType] = useState<SubjectType>('Theory');
  const [academicYear, setAcademicYear] = useState('2025-2026');
  const [minThreshold, setMinThreshold] = useState(25);
  const [saving, setSaving] = useState(false);

  // Inline syllabus editor state
  const selectedSubject =
    subjects.find((s) => s.id === selectedId) || subjects[0] || null;

  const [editingSyllabus, setEditingSyllabus] = useState(false);
  const [draftUnits, setDraftUnits] = useState<SyllabusUnit[]>([]);
  const [draftCos, setDraftCos] = useState<CourseOutcome[]>([]);

  const filteredSubjects = subjects.filter((s) => {
    const matchesSearch =
      s.code.toLowerCase().includes(search.toLowerCase()) ||
      s.name.toLowerCase().includes(search.toLowerCase());
    const matchesProg = programmeFilter === 'ALL' || s.programme === programmeFilter;
    return matchesSearch && matchesProg;
  });

  const canEditSelectedSyllabus =
    selectedSubject !== null &&
    (isReviewer ||
      (!selectedSubject.syllabusLocked &&
        selectedSubject.assignedFacultyIds.includes(profile.uid)));

  function openSyllabusEditor(sub: Subject) {
    setDraftUnits(
      sub.units.length > 0
        ? sub.units.map((u) => ({ ...u, mappedCos: [...u.mappedCos] }))
        : [
            { unitNo: 1, title: '', topics: '', mappedCos: ['CO1'] },
            { unitNo: 2, title: '', topics: '', mappedCos: ['CO2'] },
            { unitNo: 3, title: '', topics: '', mappedCos: ['CO3'] },
            { unitNo: 4, title: '', topics: '', mappedCos: ['CO4'] },
            { unitNo: 5, title: '', topics: '', mappedCos: ['CO5'] },
          ]
    );
    setDraftCos(
      sub.courseOutcomes.length > 0
        ? sub.courseOutcomes.map((c) => ({ ...c }))
        : ALL_COS.map((c) => ({ code: c, description: '' }))
    );
    setEditingSyllabus(true);
  }

  async function handleCreateSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    setSaving(true);
    try {
      const cleanId = `sub_${code.trim().toLowerCase().replace(/[^a-z0-9]/g, '')}_${Date.now().toString(36)}`;
      const newSub: Omit<Subject, 'createdAt' | 'updatedAt'> = {
        id: cleanId,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        programme,
        degree: degree.trim() || (programme === 'UG' ? 'B.Tech IT' : 'M.Sc IT'),
        semester: Number(semester),
        regulation: regulation.trim(),
        credits: Number(credits),
        subjectType,
        academicYear: academicYear.trim(),
        assignedFacultyIds: [profile.uid],
        syllabusLocked: false,
        minQuestionThreshold: Number(minThreshold) || 25,
        status: 'active',
        createdBy: profile.uid,
        courseOutcomes: ALL_COS.map((c) => ({
          code: c,
          description: `Course outcome ${c} for ${code.trim().toUpperCase()}`,
        })),
        units: [1, 2, 3, 4, 5].map((u) => ({
          unitNo: u,
          title: `Unit ${u}`,
          topics: 'Add unit topics and sub-topics',
          mappedCos: [`CO${u}` as CoCode],
        })),
      };
      await onSaveSubject(newSub, true);
      setSelectedId(cleanId);
      setCode('');
      setName('');
      setShowNewModal(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleAssignToggle(sub: Subject, facultyUid: string) {
    const exists = sub.assignedFacultyIds.includes(facultyUid);
    const updatedIds = exists
      ? sub.assignedFacultyIds.filter((id) => id !== facultyUid)
      : [...sub.assignedFacultyIds, facultyUid];
    await onSaveSubject(
      {
        ...sub,
        assignedFacultyIds: updatedIds,
      },
      false
    );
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
          <h1 className="text-2xl font-bold text-slate-900">
            Subjects & Syllabus Management
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Configure UG (Sem 1–6) and PG (Sem 1–4) IT courses, units, and Course Outcomes (CO1–CO5).
          </p>
        </div>
        {isReviewer && (
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add IT Subject</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List: Subjects */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code or subject..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['ALL', 'UG', 'PG'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setProgrammeFilter(tab)}
                className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  programmeFilter === tab
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'ALL' ? 'All Programmes' : tab}
              </button>
            ))}
          </div>

          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {filteredSubjects.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No subjects match your filter.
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
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-blue-900">
                        {sub.code}
                      </span>
                      <span className="text-xs text-slate-500">
                        {sub.syllabusLocked ? 'Locked' : 'Editable'}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 mt-0.5">
                      {sub.name}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {sub.degree} · Sem {sub.semester} · {sub.regulation}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
          {!selectedSubject ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Select a subject to inspect or edit its syllabus units and Course Outcomes.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
                    <span>{selectedSubject.code}</span>
                    <span>·</span>
                    <span>{selectedSubject.degree}</span>
                    <span>·</span>
                    <span>Semester {selectedSubject.semester}</span>
                    <span>·</span>
                    <span>{selectedSubject.regulation}</span>
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 mt-1">
                    {selectedSubject.name}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {selectedSubject.subjectType} · {selectedSubject.credits} Credits · AY {selectedSubject.academicYear} · Min Bank Target: {selectedSubject.minQuestionThreshold} Qs
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isReviewer && (
                    <button
                      type="button"
                      onClick={() => onToggleSyllabusLock(selectedSubject)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700 whitespace-nowrap"
                    >
                      {selectedSubject.syllabusLocked ? (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Unlock Syllabus</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Lock Syllabus</span>
                        </>
                      )}
                    </button>
                  )}
                  {canEditSelectedSyllabus && !editingSyllabus && (
                    <button
                      type="button"
                      onClick={() => openSyllabusEditor(selectedSubject)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                    >
                      Edit Units & COs
                    </button>
                  )}
                </div>
              </div>

              {/* Faculty Assignment (Admin / HOD) */}
              {isReviewer && staffList.length > 0 && (
                <div className="pb-5 border-b border-slate-200">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>Assigned Course Faculty</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {staffList
                      .filter((st) => st.role === 'faculty' || st.role === 'hod' || st.role === 'admin')
                      .map((st) => {
                        const assigned = selectedSubject.assignedFacultyIds.includes(st.uid);
                        return (
                          <button
                            key={st.uid}
                            type="button"
                            onClick={() => handleAssignToggle(selectedSubject, st.uid)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                              assigned
                                ? 'bg-blue-900 text-white border-blue-900'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {st.displayName} ({st.role.toUpperCase()})
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Syllabus Units & CO Editor / Viewer */}
              {editingSyllabus ? (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Syllabus Units (1–5)
                    </h3>
                    {draftUnits.map((unit, idx) => (
                      <div
                        key={unit.unitNo}
                        className="p-4 border border-slate-200 rounded-lg space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-mono text-xs font-semibold text-slate-700">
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
                                  className={`px-2 py-0.5 text-xs font-mono rounded border ${
                                    active
                                      ? 'bg-blue-900 text-white border-blue-900'
                                      : 'bg-white text-slate-600 border-slate-200'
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
                          placeholder="Unit Title"
                          className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                        />
                        <textarea
                          rows={2}
                          value={unit.topics}
                          onChange={(e) => {
                            const next = [...draftUnits];
                            next[idx].topics = e.target.value;
                            setDraftUnits(next);
                          }}
                          placeholder="Topics & sub-topics"
                          className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Course Outcomes (CO1–CO5)
                    </h3>
                    {draftCos.map((co, idx) => (
                      <div key={co.code} className="flex items-center gap-3">
                        <span className="font-mono text-xs font-semibold text-slate-700 w-10 shrink-0">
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
                          className="flex-1 px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setEditingSyllabus(false)}
                      className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveSyllabus}
                      disabled={saving}
                      className="px-4 py-2 text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                    >
                      {saving ? 'Saving...' : 'Save Syllabus'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-3">
                      Course Units & Mapped Outcomes
                    </h3>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                      {selectedSubject.units.map((u) => (
                        <div key={u.unitNo} className="p-4">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900">
                              Unit {u.unitNo}: {u.title}
                            </p>
                            <span className="font-mono text-xs text-blue-900">
                              {u.mappedCos.join(', ')}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                            {u.topics}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 mb-3">
                      Course Outcomes
                    </h3>
                    <div className="space-y-2">
                      {selectedSubject.courseOutcomes.map((co) => (
                        <div
                          key={co.code}
                          className="flex items-start gap-3 text-sm py-1.5 border-b border-slate-100 last:border-0"
                        >
                          <span className="font-mono text-xs font-semibold text-blue-900 pt-0.5 shrink-0">
                            {co.code}
                          </span>
                          <span className="text-slate-700 text-xs leading-relaxed">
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

      {/* Add Subject Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-5">
            <h2 className="text-lg font-semibold text-slate-900">
              Add Information Technology Subject
            </h2>
            <form onSubmit={handleCreateSubject} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subject Code
                  </label>
                  <input
                    required
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="e.g. 23IT501"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Programme
                  </label>
                  <select
                    value={programme}
                    onChange={(e) => {
                      const val = e.target.value as ProgrammeType;
                      setProgramme(val);
                      setDegree(val === 'UG' ? 'B.Tech IT' : 'M.Sc IT');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="UG">UG (6 Semesters)</option>
                    <option value="PG">PG (4 Semesters)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Subject Name
                </label>
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Operating Systems"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Degree
                  </label>
                  <input
                    type="text"
                    value={degree}
                    onChange={(e) => setDegree(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Semester
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={programme === 'UG' ? 6 : 4}
                    value={semester}
                    onChange={(e) => setSemester(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Regulation
                  </label>
                  <input
                    type="text"
                    value={regulation}
                    onChange={(e) => setRegulation(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Type
                  </label>
                  <select
                    value={subjectType}
                    onChange={(e) => setSubjectType(e.target.value as SubjectType)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Theory">Theory</option>
                    <option value="Practical">Practical</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Credits
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={credits}
                    onChange={(e) => setCredits(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Min Bank Target
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={200}
                    value={minThreshold}
                    onChange={(e) => setMinThreshold(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Academic Year
                </label>
                <input
                  type="text"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                >
                  {saving ? 'Creating...' : 'Create Subject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
