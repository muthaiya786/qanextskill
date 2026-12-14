import { useState } from 'react';
import { AlertCircle, Building2, Plus, Search, UserPlus, Users } from 'lucide-react';
import { generateDocId } from '../lib/firebase';
import {
  buildSyllabusCode,
  getSemestersForProgramme,
  validateSubjectCode,
} from '../lib/rbac';
import type {
  CoCode,
  Department,
  ProgrammeType,
  Subject,
  SubjectType,
  UserProfile,
  UserRole,
} from '../types/qapgs';

interface AcademicSetupProps {
  profile: UserProfile;
  departments: Department[];
  subjects: Subject[];
  staffList: UserProfile[];
  onSaveDepartment: (dept: Department, isNew: boolean) => Promise<void>;
  onSaveSubject: (
    subject: Omit<Subject, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onCreateStaffMember: (
    newMember: Omit<UserProfile, 'createdAt' | 'updatedAt'>,
    demoPassword: string
  ) => Promise<void>;
}

const ALL_COS: CoCode[] = ['CO1', 'CO2', 'CO3', 'CO4', 'CO5'];

export function AcademicSetup({
  profile,
  departments,
  subjects,
  staffList,
  onSaveDepartment,
  onSaveSubject,
  onCreateStaffMember,
}: AcademicSetupProps) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [programmeFilter, setProgrammeFilter] = useState<'ALL' | ProgrammeType>('ALL');

  // Add department modal
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [newDeptCode, setNewDeptCode] = useState('');
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptIsLang, setNewDeptIsLang] = useState(false);
  const [deptError, setDeptError] = useState<string | null>(null);

  // Add subject modal
  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [subDeptCode, setSubDeptCode] = useState('IT');
  const [subType, setSubType] = useState<SubjectType>('Core');
  const [subProgramme, setSubProgramme] = useState<ProgrammeType>('UG');
  const [subSemester, setSubSemester] = useState(3);
  const [subRegulation, setSubRegulation] = useState('R2024');
  const [subCode, setSubCode] = useState('24ITC401');
  const [subName, setSubName] = useState('');
  const [subDegree, setSubDegree] = useState('B.Tech IT');
  const [subCredits, setSubCredits] = useState(4);
  const [subYear, setSubYear] = useState('2025-2026');
  const [subThreshold, setSubThreshold] = useState(25);
  const [subError, setSubError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Add faculty / staff modal
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState('demo123');
  const [newStaffRole, setNewStaffRole] = useState<UserRole>('faculty');
  const [newStaffDeptCode, setNewStaffDeptCode] = useState('IT');
  const [newStaffDesignation, setNewStaffDesignation] = useState('Assistant Professor');
  const [newStaffSubjectIds, setNewStaffSubjectIds] = useState<string[]>([]);
  const [staffError, setStaffError] = useState<string | null>(null);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id || '');
  const [quickReassignUid, setQuickReassignUid] = useState<string>('');

  const activeStaffUidSet = new Set(
    staffList.filter((st) => st.status === 'active' && st.role !== 'exam_cell').map((st) => st.uid)
  );
  const eligibleActiveStaff = staffList.filter(
    (st) => st.status === 'active' && st.role !== 'exam_cell'
  );

  const filteredSubjects = subjects.filter((s) => {
    if (deptFilter !== 'ALL' && s.deptCode !== deptFilter) return false;
    if (programmeFilter !== 'ALL' && s.programme !== programmeFilter) return false;
    if (
      search.trim() &&
      !s.code.toLowerCase().includes(search.toLowerCase()) &&
      !s.name.toLowerCase().includes(search.toLowerCase()) &&
      !s.syllabusCode.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const selectedSubject =
    filteredSubjects.find((s) => s.id === selectedSubjectId) ||
    filteredSubjects[0] ||
    null;

  function suggestCode(dept: string, type: SubjectType, sem: number): string {
    const typeChar =
      type === 'Core' ? 'C' : type === 'Elective' ? 'E' : type === 'Practical' ? 'P' : 'A';
    const existingCount = subjects.filter(
      (s) => s.deptCode === dept && s.semester === sem && s.subjectType === type
    ).length;
    const serial = String(existingCount + 1).padStart(2, '0');
    return `24${dept.toUpperCase()}${typeChar}${sem}${serial}`;
  }

  async function handleCreateDepartment(e: React.FormEvent) {
    e.preventDefault();
    const cleanCode = newDeptCode.trim().toUpperCase();
    const cleanName = newDeptName.trim();
    if (!/^[A-Z]{2}$/.test(cleanCode)) {
      setDeptError('Department code must be exactly 2 uppercase letters (for example, AI or EC).');
      return;
    }
    if (departments.some((d) => d.code === cleanCode)) {
      setDeptError(`Department "${cleanCode}" already exists. Choose a different 2-letter code.`);
      return;
    }
    if (cleanName.length < 3) {
      setDeptError('Enter a full department name (at least 3 characters).');
      return;
    }

    setSaving(true);
    try {
      await onSaveDepartment(
        {
          code: cleanCode,
          name: cleanName,
          isCommonLanguage: newDeptIsLang,
          status: 'active',
        },
        true
      );
      setNewDeptCode('');
      setNewDeptName('');
      setNewDeptIsLang(false);
      setDeptError(null);
      setShowDeptModal(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateSubject(e: React.FormEvent) {
    e.preventDefault();
    setSubError(null);
    const cleanCode = subCode.trim().toUpperCase();

    const codeError = validateSubjectCode(cleanCode, subDeptCode, subType, subSemester);
    if (codeError) {
      setSubError(codeError);
      return;
    }
    if (subjects.some((s) => s.code.toUpperCase() === cleanCode)) {
      setSubError(`Subject code "${cleanCode}" already exists. Increment the 2-digit serial (e.g. ${suggestCode(subDeptCode, subType, subSemester)}).`);
      return;
    }
    if (subName.trim().length < 2) {
      setSubError('Enter a subject name.');
      return;
    }

    setSaving(true);
    try {
      const id = `sub_${cleanCode.toLowerCase()}`;
      const newSub: Omit<Subject, 'createdAt' | 'updatedAt'> = {
        id,
        deptCode: subDeptCode,
        code: cleanCode,
        syllabusCode: buildSyllabusCode(cleanCode, subRegulation),
        name: subName.trim(),
        programme: subProgramme,
        degree: subDegree.trim() || `${subDeptCode} ${subProgramme}`,
        semester: Number(subSemester),
        regulation: subRegulation.trim() || 'R2024',
        credits: Number(subCredits),
        subjectType: subType,
        isCommonLanguage: subDeptCode === 'LN' || subType === 'Language',
        academicYear: subYear.trim() || '2025-2026',
        assignedFacultyIds: [profile.uid],
        syllabusLocked: false,
        minQuestionThreshold: Number(subThreshold) || (subType === 'Practical' ? 6 : 25),
        status: 'active',
        createdBy: profile.uid,
        courseOutcomes: ALL_COS.map((c) => ({
          code: c,
          description: `Course outcome ${c} for ${cleanCode} ${subName.trim()}`,
        })),
        units: [1, 2, 3, 4, 5].map((u) => ({
          unitNo: u,
          title: `Unit ${u}`,
          topics: 'Add topics and sub-topics in Syllabus & COs',
          mappedCos: [`CO${u}` as CoCode],
        })),
      };
      await onSaveSubject(newSub, true);
      setSelectedSubjectId(id);
      setSubName('');
      setShowSubjectModal(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleAssignToggle(sub: Subject, facultyUid: string) {
    const exists = sub.assignedFacultyIds.includes(facultyUid);
    const updatedIds = exists
      ? sub.assignedFacultyIds.filter((id) => id !== facultyUid)
      : [...sub.assignedFacultyIds, facultyUid];
    await onSaveSubject({ ...sub, assignedFacultyIds: updatedIds }, false);
  }

  function openCreateStaffModal(preselectedSub?: Subject | null) {
    setStaffError(null);
    setNewStaffName('');
    setNewStaffEmail('');
    setNewStaffPassword('demo123');
    setNewStaffRole('faculty');
    setNewStaffDeptCode(
      preselectedSub && preselectedSub.deptCode !== 'LN'
        ? preselectedSub.deptCode
        : departments[0]?.code || 'IT'
    );
    setNewStaffDesignation('Assistant Professor');
    setNewStaffSubjectIds(preselectedSub ? [preselectedSub.id] : []);
    setShowStaffModal(true);
  }

  async function handleCreateStaffSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStaffError(null);
    if (newStaffName.trim().length < 2) {
      setStaffError('Enter the full faculty or staff name.');
      return;
    }
    if (!newStaffEmail.includes('@')) {
      setStaffError('Enter a valid college email address (for example, anitha@hindustan.edu).');
      return;
    }
    if (newStaffPassword.trim().length < 4) {
      setStaffError('Password must be at least 4 characters.');
      return;
    }
    const deptObj = departments.find((d) => d.code === newStaffDeptCode);
    setSaving(true);
    try {
      await onCreateStaffMember(
        {
          uid: generateDocId('staff'),
          displayName: newStaffName.trim(),
          email: newStaffEmail.trim().toLowerCase(),
          role: newStaffRole,
          designation: newStaffDesignation.trim() || 'Faculty',
          departmentCode: newStaffDeptCode,
          department: deptObj?.name || newStaffDeptCode,
          assignedSubjectIds: newStaffRole === 'exam_cell' ? [] : newStaffSubjectIds,
          status: 'active',
        },
        newStaffPassword.trim()
      );
      setShowStaffModal(false);
    } catch (err) {
      setStaffError(
        err instanceof Error ? err.message : 'Unable to create faculty account.'
      );
    } finally {
      setSaving(false);
    }
  }

  const livePreviewSyllabusCode = buildSyllabusCode(subCode || '24ITC401', subRegulation || 'R2024');
  const liveCodeValidation = validateSubjectCode(subCode, subDeptCode, subType, subSemester);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Academic setup
          </h1>
          <p className="text-sm font-medium text-slate-600 mt-1">
            Manage departments, validated subject codes (YY+DEPT+TYPE+SEM+NN), syllabus codes, and faculty assignments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openCreateStaffModal(selectedSubject)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 text-blue-900" />
            <span>Add faculty / staff</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDeptError(null);
              setShowDeptModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
          >
            <Building2 className="w-4 h-4 text-blue-900" />
            <span>Add department</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSubError(null);
              setSubCode(suggestCode(subDeptCode, subType, subSemester));
              setShowSubjectModal(true);
            }}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-sm whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add subject</span>
          </button>
        </div>
      </div>

      {/* Departments Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">
            Active departments ({departments.length})
          </h2>
          <span className="text-xs font-semibold text-slate-600">
            LN subjects are shared across all departments; Core, Elective &amp; Practical stay private.
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {departments.map((dept) => {
            const count = subjects.filter((s) => s.deptCode === dept.code).length;
            return (
              <div
                key={dept.code}
                className={`p-3.5 border rounded-lg flex flex-col justify-between gap-2 interactive-card ${
                  dept.isCommonLanguage
                    ? 'bg-blue-50/70 border-blue-200'
                    : 'bg-slate-50/70 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-extrabold text-blue-900">
                    {dept.code}
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-700 tabular-nums">
                    {count} sub
                  </span>
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">{dept.name}</p>
                  <p className="text-xs font-semibold text-slate-600 mt-0.5">
                    {dept.isCommonLanguage ? 'Shared across all depts' : 'Department private'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Subject Directory & Faculty Assignment */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-xs">
          <div className="space-y-2.5">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search code, syllabus code, or name..."
                  className="w-full pl-9 pr-3 py-2 text-sm font-medium border border-slate-300 rounded-lg"
                />
              </div>
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">All depts</option>
                {departments.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code}
                  </option>
                ))}
              </select>
            </div>

            <div className="inline-flex w-full p-1 bg-slate-100 rounded-lg border border-slate-200">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'UG', label: 'UG (6 Sem)' },
                  { id: 'PG', label: 'PG (4 Sem)' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setProgrammeFilter(tab.id)}
                  className={`flex-1 px-2.5 py-1 text-xs font-bold rounded-md transition-colors whitespace-nowrap ${
                    programmeFilter === tab.id
                      ? 'bg-white text-blue-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-200 max-h-[500px] overflow-y-auto">
            {filteredSubjects.map((sub) => {
              const active = selectedSubject?.id === sub.id;
              const activeAssignedCount = sub.assignedFacultyIds.filter((uid) =>
                activeStaffUidSet.has(uid)
              ).length;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    setSelectedSubjectId(sub.id);
                    setQuickReassignUid('');
                  }}
                  className={`w-full text-left p-3 rounded-lg transition-colors ${
                    active
                      ? 'bg-blue-50 border border-blue-200'
                      : 'interactive-row border border-transparent'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="font-bold text-blue-900">
                      {sub.code} · {sub.deptCode} · {sub.programme} S{sub.semester}
                    </span>
                    <span className={activeAssignedCount === 0 ? 'text-amber-800 font-bold' : 'text-slate-600 font-semibold'}>
                      {activeAssignedCount === 0 ? 'Needs active staff' : sub.subjectType}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">{sub.name}</p>
                  <p className="text-xs font-mono font-semibold text-slate-600 mt-0.5">{sub.syllabusCode}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
          {!selectedSubject ? (
            <p className="text-sm font-semibold text-slate-600 py-10 text-center">
              Select a subject to inspect its code structure and assigned faculty.
            </p>
          ) : (
            <>
              <div className="p-4 highlight-blue rounded-xl">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-bold text-blue-950">
                  <span>{selectedSubject.code}</span>
                  <span>·</span>
                  <span>{selectedSubject.syllabusCode}</span>
                  <span>·</span>
                  <span>Dept: {selectedSubject.deptCode}</span>
                  <span>·</span>
                  <span>{selectedSubject.subjectType}</span>
                </div>
                <h2 className="text-xl font-extrabold text-slate-900 mt-1">
                  {selectedSubject.name}
                </h2>
                <p className="text-xs font-semibold text-slate-700 mt-1">
                  {selectedSubject.degree} ({selectedSubject.programme}) · Semester {selectedSubject.semester} · {selectedSubject.credits} Credits · {selectedSubject.isCommonLanguage ? 'Shared across all departments' : `Private to ${selectedSubject.deptCode}`}
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <Users className="w-4 h-4 text-blue-900" />
                  <span>Assigned faculty &amp; reviewers</span>
                </div>

                {selectedSubject.assignedFacultyIds.filter((uid) =>
                  activeStaffUidSet.has(uid)
                ).length === 0 && (
                  <div className="p-4 highlight-amber rounded-lg space-y-2.5">
                    <p className="text-xs text-amber-950 font-bold">
                      This subject has no active faculty assigned. Reassign it to an active staff member so question authoring and paper generation stay covered.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={quickReassignUid}
                        onChange={(e) => setQuickReassignUid(e.target.value)}
                        className="px-3 py-1.5 text-xs border border-amber-300 rounded-lg bg-white"
                      >
                        <option value="">Choose active staff member...</option>
                        {eligibleActiveStaff.map((st) => (
                          <option key={st.uid} value={st.uid}>
                            {st.displayName} ({st.departmentCode} · {st.role.toUpperCase()})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!quickReassignUid}
                        onClick={async () => {
                          if (!quickReassignUid) return;
                          const cleanIds = selectedSubject.assignedFacultyIds.filter(
                            (uid) => activeStaffUidSet.has(uid)
                          );
                          await onSaveSubject(
                            {
                              ...selectedSubject,
                              assignedFacultyIds: Array.from(
                                new Set([...cleanIds, quickReassignUid])
                              ),
                            },
                            false
                          );
                          setQuickReassignUid('');
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50"
                      >
                        Reassign to active staff
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {staffList
                    .filter((st) => st.role !== 'exam_cell')
                    .map((st) => {
                      const assigned = selectedSubject.assignedFacultyIds.includes(st.uid);
                      const isInactive = st.status !== 'active';
                      return (
                        <button
                          key={st.uid}
                          type="button"
                          onClick={() => handleAssignToggle(selectedSubject, st.uid)}
                          className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors ${
                            assigned
                              ? isInactive
                                ? 'bg-amber-100 text-amber-950 border-amber-400'
                                : 'bg-blue-900 text-white border-blue-900 shadow-xs'
                              : isInactive
                                ? 'bg-slate-50 text-slate-400 border-slate-200'
                                : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {st.displayName} ({st.role.toUpperCase()}){isInactive ? ' · Inactive' : ''}
                        </button>
                      );
                    })}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <span>
                  Status:{' '}
                  <strong className="text-slate-900">
                    {selectedSubject.status === 'active' ? 'Active' : 'Inactive'}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onSaveSubject(
                      {
                        ...selectedSubject,
                        status: selectedSubject.status === 'active' ? 'inactive' : 'active',
                      },
                      false
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700"
                >
                  {selectedSubject.status === 'active' ? 'Deactivate subject' : 'Activate subject'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add Department Modal */}
      {showDeptModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-semibold text-slate-900">Add department</h2>
            {deptError && (
              <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{deptError}</span>
              </div>
            )}
            <form onSubmit={handleCreateDepartment} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  2-letter department code
                </label>
                <input
                  required
                  maxLength={2}
                  type="text"
                  value={newDeptCode}
                  onChange={(e) => setNewDeptCode(e.target.value.toUpperCase())}
                  placeholder="e.g. AI"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Department name
                </label>
                <input
                  required
                  type="text"
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder="e.g. Artificial Intelligence"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newDeptIsLang}
                  onChange={(e) => setNewDeptIsLang(e.target.checked)}
                />
                <span>Common language department (visible to all departments)</span>
              </label>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowDeptModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Create department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Subject Modal */}
      {showSubjectModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 my-8">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Add subject</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Subject code format: YY + DEPT(2) + TYPE(C/E/P/A) + SEM(1) + SERIAL(2).
              </p>
            </div>

            {subError && (
              <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{subError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSubject} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Department
                  </label>
                  <select
                    value={subDeptCode}
                    onChange={(e) => {
                      const d = e.target.value;
                      setSubDeptCode(d);
                      const nextType: SubjectType = d === 'LN' ? 'Language' : subType === 'Language' ? 'Core' : subType;
                      setSubType(nextType);
                      setSubCode(suggestCode(d, nextType, subSemester));
                      setSubDegree(d === 'LN' ? 'Common Language' : `B.Sc / B.Tech ${d}`);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subject type
                  </label>
                  <select
                    value={subType}
                    onChange={(e) => {
                      const t = e.target.value as SubjectType;
                      setSubType(t);
                      setSubCode(suggestCode(subDeptCode, t, subSemester));
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Core">Core (75M)</option>
                    <option value="Elective">Elective (60M)</option>
                    <option value="Language">Language (60M)</option>
                    <option value="Practical">Practical (50M)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subject code
                  </label>
                  <input
                    required
                    type="text"
                    value={subCode}
                    onChange={(e) => setSubCode(e.target.value.toUpperCase())}
                    placeholder="e.g. 24ITC401"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Auto syllabus code
                  </label>
                  <input
                    readOnly
                    type="text"
                    value={livePreviewSyllabusCode}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 font-mono text-slate-600"
                  />
                </div>
              </div>

              {liveCodeValidation && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {liveCodeValidation}
                </p>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Subject name
                </label>
                <input
                  required
                  type="text"
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="e.g. Cloud Computing"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Programme
                  </label>
                  <select
                    value={subProgramme}
                    onChange={(e) => {
                      const nextProg = e.target.value as ProgrammeType;
                      setSubProgramme(nextProg);
                      const maxSem = nextProg === 'PG' ? 4 : 6;
                      const clampedSem = Math.min(subSemester, maxSem);
                      setSubSemester(clampedSem);
                      setSubCode(suggestCode(subDeptCode, subType, clampedSem));
                      if (subDeptCode !== 'LN') {
                        setSubDegree(
                          nextProg === 'PG' ? `M.Sc / M.Com ${subDeptCode}` : `B.Sc / B.Tech ${subDeptCode}`
                        );
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="UG">UG (Sem 1–6)</option>
                    <option value="PG">PG (Sem 1–4)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Semester ({subProgramme === 'UG' ? '1–6' : '1–4'})
                  </label>
                  <select
                    value={subSemester}
                    onChange={(e) => {
                      const s = Number(e.target.value);
                      setSubSemester(s);
                      setSubCode(suggestCode(subDeptCode, subType, s));
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white font-mono"
                  >
                    {getSemestersForProgramme(subProgramme).map((sem) => (
                      <option key={sem} value={sem}>
                        Semester {sem}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Regulation
                  </label>
                  <input
                    type="text"
                    value={subRegulation}
                    onChange={(e) => setSubRegulation(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Degree
                  </label>
                  <input
                    type="text"
                    value={subDegree}
                    onChange={(e) => setSubDegree(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Credits
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={subCredits}
                    onChange={(e) => setSubCredits(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Min bank target
                  </label>
                  <input
                    type="number"
                    min={3}
                    max={200}
                    value={subThreshold}
                    onChange={(e) => setSubThreshold(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Academic year
                </label>
                <input
                  type="text"
                  value={subYear}
                  onChange={(e) => setSubYear(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowSubjectModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                >
                  {saving ? 'Creating...' : 'Create subject & pattern'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Faculty / Staff Modal */}
      {showStaffModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 my-8">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Create faculty / staff account
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Created staff can sign in immediately from the Home login page using their email and password.
              </p>
            </div>

            {staffError && (
              <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{staffError}</span>
              </div>
            )}

            <form onSubmit={handleCreateStaffSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full name
                  </label>
                  <input
                    required
                    type="text"
                    value={newStaffName}
                    onChange={(e) => setNewStaffName(e.target.value)}
                    placeholder="e.g. Prof. S. Divya"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    College email
                  </label>
                  <input
                    required
                    type="email"
                    value={newStaffEmail}
                    onChange={(e) => setNewStaffEmail(e.target.value)}
                    placeholder="divya@hindustan.edu"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Role
                  </label>
                  <select
                    value={newStaffRole}
                    onChange={(e) => setNewStaffRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="faculty">Faculty</option>
                    <option value="hod">HOD / Reviewer</option>
                    <option value="admin">Admin</option>
                    <option value="exam_cell">Exam Cell</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Department
                  </label>
                  <select
                    value={newStaffDeptCode}
                    onChange={(e) => setNewStaffDeptCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Login password
                  </label>
                  <input
                    required
                    type="text"
                    value={newStaffPassword}
                    onChange={(e) => setNewStaffPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Designation
                </label>
                <input
                  type="text"
                  value={newStaffDesignation}
                  onChange={(e) => setNewStaffDesignation(e.target.value)}
                  placeholder="Assistant Professor"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              {newStaffRole !== 'exam_cell' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Assign subjects ({newStaffSubjectIds.length} selected)
                  </label>
                  <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {subjects
                      .filter(
                        (s) =>
                          s.deptCode === newStaffDeptCode ||
                          s.deptCode === 'LN' ||
                          newStaffRole === 'admin'
                      )
                      .map((sub) => {
                        const checked = newStaffSubjectIds.includes(sub.id);
                        return (
                          <label
                            key={sub.id}
                            className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setNewStaffSubjectIds((prev) =>
                                  checked
                                    ? prev.filter((id) => id !== sub.id)
                                    : [...prev, sub.id]
                                )
                              }
                            />
                            <span className="font-mono font-semibold text-blue-900">
                              {sub.code}
                            </span>
                            <span className="text-slate-700 truncate">{sub.name}</span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowStaffModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{saving ? 'Creating...' : 'Create faculty account'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
