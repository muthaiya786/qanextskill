import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  RotateCcw,
  ScanSearch,
  Settings,
  Shield,
  UserPlus,
  Users,
} from 'lucide-react';
import { generateDocId } from '../lib/firebase';
import {
  computeTextSimilarity,
  MODULE_META,
  MODULE_ORDER,
  normalizeQuestionText,
  ROLE_DEFINITIONS,
} from '../lib/rbac';
import type {
  AuditLog,
  BloomLevel,
  CoCode,
  Department,
  ModuleKey,
  Paper,
  PermissionMatrix,
  Question,
  Subject,
  UserProfile,
  UserRole,
} from '../types/qapgs';

interface AnalyticsAndStaffProps {
  mode: 'reports' | 'roles_permissions';
  profile: UserProfile;
  effectiveRole: UserRole;
  activeDeptCode: string;
  onSwitchDept: (deptCode: string) => void;
  isDemoMode: boolean;
  onResetDemo: () => void;
  onOpenResetModal?: () => void;
  departments: Department[];
  subjects: Subject[];
  questions: Question[];
  allBankQuestions: Question[];
  papers: Paper[];
  staffList: UserProfile[];
  auditLogs: AuditLog[];
  permissionMatrix: PermissionMatrix;
  onUpdatePermissionMatrix: (next: PermissionMatrix) => Promise<void>;
  onResetPermissionMatrix: () => Promise<void>;
  onUpdateStaffMember: (
    targetUser: UserProfile,
    updates: Partial<
      Pick<
        UserProfile,
        'role' | 'status' | 'departmentCode' | 'department' | 'assignedSubjectIds'
      >
    >
  ) => Promise<void>;
  onCreateStaffMember: (
    newMember: Omit<UserProfile, 'createdAt' | 'updatedAt'>,
    demoPassword: string
  ) => Promise<void>;
  onReassignStaffSubjects: (params: {
    subjectIds: string[];
    fromUserUid?: string;
    toUserUid?: string;
    perSubjectTargets?: Record<string, string>;
    deactivateFromUser?: boolean;
  }) => Promise<void>;
  initialSettingsTab?: 'general' | 'permissions' | 'staff' | 'logs';
}

const BLOOMS: BloomLevel[] = [
  'Remember',
  'Understand',
  'Apply',
  'Analyze',
  'Evaluate',
  'Create',
];
const COS: CoCode[] = ['CO1', 'CO2', 'CO3', 'CO4', 'CO5'];
const ALL_ROLES: UserRole[] = ['admin', 'hod', 'faculty', 'exam_cell'];

type SettingsTab = 'general' | 'permissions' | 'staff' | 'logs';

interface DuplicatePair {
  q1: Question;
  q2: Question;
  similarity: number;
  kind: 'Exact' | 'Similar';
}

export function AnalyticsAndStaff({
  mode,
  profile,
  effectiveRole,
  activeDeptCode,
  onSwitchDept,
  isDemoMode,
  onResetDemo,
  onOpenResetModal,
  departments,
  subjects,
  questions,
  allBankQuestions,
  papers,
  staffList,
  auditLogs,
  permissionMatrix,
  onUpdatePermissionMatrix,
  onResetPermissionMatrix,
  onUpdateStaffMember,
  onCreateStaffMember,
  onReassignStaffSubjects,
  initialSettingsTab = 'general',
}: AnalyticsAndStaffProps) {
  const isAdmin = effectiveRole === 'admin';
  const [scanExecuted, setScanExecuted] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>(initialSettingsTab);
  const [institutionTitle, setInstitutionTitle] = useState(
    () => localStorage.getItem('qapgs_institution_name') || 'Hindustan College of Arts & Science'
  );
  const [defaultWatermark, setDefaultWatermark] = useState(
    () => localStorage.getItem('qapgs_default_watermark') || 'CONFIDENTIAL'
  );
  const [defaultAcademicYear, setDefaultAcademicYear] = useState(
    () => localStorage.getItem('qapgs_default_ay') || '2025-2026'
  );
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Create Staff / Faculty Modal State
  const [showCreateStaffModal, setShowCreateStaffModal] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('demo123');
  const [staffRole, setStaffRole] = useState<UserRole>('faculty');
  const [staffDeptCode, setStaffDeptCode] = useState<string>(
    departments[0]?.code || 'IT'
  );
  const [staffDesignation, setStaffDesignation] = useState('Assistant Professor');
  const [staffSubjectIds, setStaffSubjectIds] = useState<string[]>([]);
  const [staffModalError, setStaffModalError] = useState<string | null>(null);
  const [savingStaff, setSavingStaff] = useState(false);

  // Assign Subjects Modal State
  const [editingSubjectsFor, setEditingSubjectsFor] = useState<UserProfile | null>(null);
  const [editingSubjectSet, setEditingSubjectSet] = useState<string[]>([]);

  // Deactivate + Individual Subject Reassign Modal State
  const [deactivateTarget, setDeactivateTarget] = useState<UserProfile | null>(null);
  const [perSubjectReassign, setPerSubjectReassign] = useState<Record<string, string>>({});
  const [strandedSelection, setStrandedSelection] = useState<Record<string, string>>({});

  const activeEligibleStaff = useMemo(
    () =>
      staffList.filter((u) => u.status === 'active' && u.role !== 'exam_cell'),
    [staffList]
  );

  const activeStaffUidSet = useMemo(
    () => new Set(activeEligibleStaff.map((u) => u.uid)),
    [activeEligibleStaff]
  );

  // Subjects whose assigned faculty list has zero active staff members
  const strandedSubjects = useMemo(
    () =>
      subjects.filter(
        (sub) =>
          sub.status === 'active' &&
          !sub.assignedFacultyIds.some((uid) => activeStaffUidSet.has(uid))
      ),
    [subjects, activeStaffUidSet]
  );

  function getMemberSubjects(member: UserProfile): Subject[] {
    return subjects.filter(
      (s) =>
        s.assignedFacultyIds.includes(member.uid) ||
        member.assignedSubjectIds.includes(s.id)
    );
  }

  async function handleCreateStaffSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStaffModalError(null);
    if (staffName.trim().length < 2) {
      setStaffModalError('Enter the full staff name.');
      return;
    }
    if (!staffEmail.includes('@')) {
      setStaffModalError('Enter a valid college email address (e.g. anitha.it@hindustan.edu).');
      return;
    }
    if (staffPassword.trim().length < 4) {
      setStaffModalError('Enter a password of at least 4 characters.');
      return;
    }

    const deptObj = departments.find((d) => d.code === staffDeptCode);
    setSavingStaff(true);
    try {
      await onCreateStaffMember(
        {
          uid: generateDocId('staff'),
          displayName: staffName.trim(),
          email: staffEmail.trim().toLowerCase(),
          role: staffRole,
          designation: staffDesignation.trim() || 'Faculty',
          departmentCode: staffDeptCode,
          department: deptObj?.name || staffDeptCode,
          assignedSubjectIds: staffRole === 'exam_cell' ? [] : staffSubjectIds,
          status: 'active',
        },
        staffPassword.trim()
      );
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('demo123');
      setStaffRole('faculty');
      setStaffSubjectIds([]);
      setShowCreateStaffModal(false);
    } catch (err) {
      setStaffModalError(
        err instanceof Error ? err.message : 'Could not create staff account.'
      );
    } finally {
      setSavingStaff(false);
    }
  }

  function handleDeactivateClick(member: UserProfile) {
    if (member.status !== 'active') {
      onUpdateStaffMember(member, { status: 'active' });
      return;
    }
    const memberSubs = getMemberSubjects(member);
    if (memberSubs.length === 0) {
      onUpdateStaffMember(member, { status: 'inactive' });
      return;
    }
    const initialMap: Record<string, string> = {};
    for (const sub of memberSubs) {
      const otherActive = sub.assignedFacultyIds.some(
        (uid) => uid !== member.uid && activeStaffUidSet.has(uid)
      );
      if (otherActive) {
        initialMap[sub.id] = '';
      } else {
        const deptColleague =
          activeEligibleStaff.find(
            (u) => u.uid !== member.uid && u.departmentCode === sub.deptCode
          ) || activeEligibleStaff.find((u) => u.uid !== member.uid);
        initialMap[sub.id] = deptColleague?.uid || '';
      }
    }
    setPerSubjectReassign(initialMap);
    setDeactivateTarget(member);
  }

  function handleSaveGeneralSettings(e: React.FormEvent) {
    e.preventDefault();
    localStorage.setItem('qapgs_institution_name', institutionTitle.trim());
    localStorage.setItem('qapgs_default_watermark', defaultWatermark.trim());
    localStorage.setItem('qapgs_default_ay', defaultAcademicYear.trim());
    setSettingsSaved(true);
    setTimeout(() => setSettingsSaved(false), 2500);
  }

  const duplicatePairs = useMemo<DuplicatePair[]>(() => {
    if (!scanExecuted) return [];
    const found: DuplicatePair[] = [];
    for (let i = 0; i < allBankQuestions.length; i++) {
      const a = allBankQuestions[i];
      const normA = a.normalizedText || normalizeQuestionText(a.questionText);
      for (let j = i + 1; j < allBankQuestions.length; j++) {
        const b = allBankQuestions[j];
        const normB = b.normalizedText || normalizeQuestionText(b.questionText);
        if (normA === normB) {
          found.push({ q1: a, q2: b, similarity: 1, kind: 'Exact' });
        } else {
          const sim = computeTextSimilarity(a.questionText, b.questionText);
          if (sim >= 0.75) {
            found.push({ q1: a, q2: b, similarity: sim, kind: 'Similar' });
          }
        }
      }
    }
    return found;
  }, [scanExecuted, allBankQuestions]);

  const bloomCounts = BLOOMS.map((b) => ({
    label: b,
    count: questions.filter((q) => q.bloomLevel === b).length,
  }));
  const coCounts = COS.map((c) => ({
    label: c,
    count: questions.filter((q) => q.coCode === c).length,
  }));
  const maxBloom = Math.max(...bloomCounts.map((b) => b.count), 1);
  const maxCo = Math.max(...coCounts.map((c) => c.count), 1);

  function exportSummaryCsv() {
    const header = [
      'Dept',
      'Programme',
      'Semester',
      'SubjectCode',
      'SyllabusCode',
      'SubjectName',
      'ApprovedQuestions',
      'TotalQuestions',
      'Target',
      'Internal_I_Papers',
      'Internal_II_Papers',
      'Model_Exam_Papers',
      'Semester_Exam_Papers',
    ];
    const rows = subjects.map((s) => {
      const subQs = questions.filter((q) => q.subjectId === s.id);
      const approved = subQs.filter((q) => q.status === 'Approved').length;
      const subPapers = papers.filter((p) => p.subjectId === s.id);
      return [
        s.deptCode,
        s.programme,
        String(s.semester),
        s.code,
        s.syllabusCode,
        `"${s.name}"`,
        String(approved),
        String(subQs.length),
        String(s.minQuestionThreshold),
        String(subPapers.filter((p) => p.examType === 'Internal I').length),
        String(subPapers.filter((p) => p.examType === 'Internal II').length),
        String(subPapers.filter((p) => p.examType === 'Model Exam').length),
        String(subPapers.filter((p) => p.examType === 'Semester Exam').length),
      ];
    });
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Hindustan_QAPGS_Report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleMatrixToggle(mod: ModuleKey, role: UserRole) {
    if (mod === 'roles_permissions' && role === 'admin') return;
    const next: PermissionMatrix = {
      ...permissionMatrix,
      [mod]: {
        ...permissionMatrix[mod],
        [role]: !permissionMatrix[mod]?.[role],
      },
    };
    onUpdatePermissionMatrix(next);
  }

  if (mode === 'roles_permissions') {
    const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
      { id: 'general', label: 'General settings', icon: <Settings className="w-4 h-4" /> },
      { id: 'permissions', label: 'Roles & permissions', icon: <Shield className="w-4 h-4" /> },
      { id: 'staff', label: `Faculty & staff (${staffList.length})`, icon: <Users className="w-4 h-4" /> },
      { id: 'logs', label: 'Audit logs', icon: <FileText className="w-4 h-4" /> },
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Settings
            </h1>
            <p className="text-sm font-medium text-slate-600 mt-1">
              Manage common system preferences, module permissions, faculty creation, subject assignments, and audit history.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isAdmin && settingsTab === 'permissions' && (
              <button
                type="button"
                onClick={onResetPermissionMatrix}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shadow-xs"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset default permissions</span>
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setSettingsTab('staff');
                  setStaffModalError(null);
                  setStaffDeptCode(activeDeptCode || departments[0]?.code || 'IT');
                  setStaffSubjectIds([]);
                  setShowCreateStaffModal(true);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap shadow-sm"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add faculty / staff</span>
              </button>
            )}
          </div>
        </div>

        {/* Settings Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {tabs.map((tab) => {
            const active = settingsTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSettingsTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-lg transition-all whitespace-nowrap ${
                  active
                    ? 'bg-blue-900 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: General & Common Settings */}
        {settingsTab === 'general' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveGeneralSettings}
              className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs"
            >
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Institution &amp; exam defaults
                </h2>
                <p className="text-xs font-medium text-slate-600 mt-0.5">
                  Common defaults applied across question paper headers and exports.
                </p>
              </div>

              {settingsSaved && (
                <div className="highlight-emerald p-3.5 rounded-lg text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Common settings saved.</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Institution header title
                </label>
                <input
                  type="text"
                  value={institutionTitle}
                  onChange={(e) => setInstitutionTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Default watermark text
                  </label>
                  <input
                    type="text"
                    value={defaultWatermark}
                    onChange={(e) => setDefaultWatermark(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Default academic year
                  </label>
                  <input
                    type="text"
                    value={defaultAcademicYear}
                    onChange={(e) => setDefaultAcademicYear(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-sm"
                >
                  Save settings
                </button>
              </div>
            </form>

            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xs">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Active department workspace
                  </h2>
                  <p className="text-xs font-medium text-slate-600 mt-0.5">
                    Select which department workspace is displayed alongside Common Languages (LN).
                  </p>
                </div>

                <select
                  value={activeDeptCode}
                  onChange={(e) => onSwitchDept(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  {departments
                    .filter((d) => d.status === 'active')
                    .map((dept) => (
                      <option key={dept.code} value={dept.code}>
                        {dept.code} — {dept.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Editable Permission Matrix */}
        {settingsTab === 'permissions' && (
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/60 flex items-center gap-2">
              <Shield className="w-4 h-4 text-blue-900" />
              <h2 className="text-base font-extrabold text-slate-900">
                Role &amp; module permission matrix
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-700">
                    <th className="py-3 px-5">Module</th>
                    {ALL_ROLES.map((r) => (
                      <th key={r} className="py-3 px-4 text-center">
                        {ROLE_DEFINITIONS[r].shortLabel}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {MODULE_ORDER.map((mod) => {
                    const meta = MODULE_META[mod];
                    return (
                      <tr key={mod} className="interactive-row">
                        <td className="py-3.5 px-5">
                          <p className="font-bold text-slate-900">{meta.label}</p>
                          <p className="text-xs font-medium text-slate-600">{meta.description}</p>
                        </td>
                        {ALL_ROLES.map((role) => {
                          const checked = Boolean(permissionMatrix[mod]?.[role]);
                          const locked = mod === 'roles_permissions' && role === 'admin';
                          return (
                            <td key={role} className="py-3.5 px-4 text-center">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!isAdmin || locked}
                                onChange={() => handleMatrixToggle(mod, role)}
                                className="w-4 h-4 accent-blue-900 cursor-pointer disabled:opacity-50"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Tab 3: Staff Accounts, Creation & Inactive Reassignment */}
        {settingsTab === 'staff' && (
          <div className="space-y-5">
            {strandedSubjects.length > 0 && (
              <section className="highlight-amber rounded-xl p-5 space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-extrabold text-amber-950">
                      {strandedSubjects.length} subject(s) have no active faculty assigned
                    </h3>
                    <p className="text-xs font-semibold text-amber-900 mt-0.5">
                      Reassign these subjects to an active staff member so question bank updates and paper generation remain covered.
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  {strandedSubjects.map((sub) => {
                    const chosenUid =
                      strandedSelection[sub.id] ||
                      activeEligibleStaff.find((u) => u.departmentCode === sub.deptCode)?.uid ||
                      activeEligibleStaff[0]?.uid ||
                      '';
                    return (
                      <div
                        key={sub.id}
                        className="bg-white border border-amber-200 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs"
                      >
                        <div>
                          <span className="font-mono font-bold text-blue-900">
                            {sub.code} ({sub.deptCode})
                          </span>{' '}
                          <span className="font-bold text-slate-900">— {sub.name}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={chosenUid}
                            onChange={(e) =>
                              setStrandedSelection((prev) => ({
                                ...prev,
                                [sub.id]: e.target.value,
                              }))
                            }
                            className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                          >
                            {activeEligibleStaff.map((u) => (
                              <option key={u.uid} value={u.uid}>
                                {u.displayName} ({u.departmentCode} · {u.role.toUpperCase()})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!chosenUid}
                            onClick={() =>
                              onReassignStaffSubjects({
                                subjectIds: [sub.id],
                                toUserUid: chosenUid,
                              })
                            }
                            className="px-3 py-1.5 text-xs font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-50"
                          >
                            Assign
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-900" />
                  <h2 className="text-base font-extrabold text-slate-900">
                    Staff accounts &amp; department scope
                  </h2>
                </div>
                <span className="text-xs text-slate-700 font-mono font-bold tabular-nums">
                  {staffList.length} staff · {staffList.filter((s) => s.status === 'active').length} active
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {staffList.map((member) => {
                  const memberSubs = getMemberSubjects(member);
                  const isInactive = member.status !== 'active';
                  return (
                    <div
                      key={member.uid}
                      className={`interactive-row p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                        isInactive ? 'bg-slate-50/70' : ''
                      }`}
                    >
                      <div>
                        <p className="text-sm font-extrabold text-slate-900">
                          {member.displayName}
                          {member.uid === profile.uid ? (
                            <span className="ml-1.5 text-xs font-bold text-blue-900">(You)</span>
                          ) : null}
                          {isInactive ? (
                            <span className="ml-2 text-xs font-bold text-red-700">· Inactive</span>
                          ) : null}
                        </p>
                        <p className="text-xs font-semibold text-slate-600 mt-0.5">
                          {member.email} · {member.departmentCode} ({member.department}) · {member.designation || ROLE_DEFINITIONS[member.role].shortLabel}
                        </p>
                        {member.role !== 'exam_cell' && (
                          <p className="text-xs font-mono font-semibold text-slate-600 mt-1">
                            Subjects ({memberSubs.length}):{' '}
                            <span className={memberSubs.length > 0 ? 'text-blue-900 font-bold' : 'text-amber-800 font-bold'}>
                              {memberSubs.length > 0
                                ? memberSubs.map((s) => s.code).join(', ')
                                : 'None assigned'}
                            </span>
                          </p>
                        )}
                      </div>

                      {isAdmin && (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <select
                            value={member.departmentCode}
                            onChange={(e) => {
                              const d = departments.find((dep) => dep.code === e.target.value);
                              onUpdateStaffMember(member, {
                                departmentCode: e.target.value,
                                department: d?.name || e.target.value,
                              });
                            }}
                            className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                          >
                            {departments.map((d) => (
                              <option key={d.code} value={d.code}>
                                {d.code} — {d.name}
                              </option>
                            ))}
                          </select>

                          <select
                            value={member.role}
                            onChange={(e) =>
                              onUpdateStaffMember(member, {
                                role: e.target.value as UserRole,
                              })
                            }
                            className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="admin">Admin</option>
                            <option value="hod">HOD / Reviewer</option>
                            <option value="faculty">Faculty</option>
                            <option value="exam_cell">Exam Cell</option>
                          </select>

                          {member.role !== 'exam_cell' && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSubjectsFor(member);
                                setEditingSubjectSet(memberSubs.map((s) => s.id));
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>Subjects</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={member.uid === profile.uid}
                            onClick={() => handleDeactivateClick(member)}
                            className={`px-3 py-1.5 text-xs font-bold border rounded-lg disabled:opacity-40 ${
                              member.status === 'active'
                                ? 'border-slate-300 text-slate-800 hover:bg-slate-50'
                                : 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                            }`}
                          >
                            {member.status === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* Tab 4: Audit Logs */}
        {settingsTab === 'logs' && (
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/60">
              <h2 className="text-base font-extrabold text-slate-900">
                Recent activity &amp; audit log
              </h2>
            </div>
            {auditLogs.length === 0 ? (
              <div className="p-6 text-sm font-medium text-slate-500">No audit entries yet.</div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {auditLogs.slice(0, 40).map((log) => (
                  <div
                    key={log.id}
                    className="interactive-row px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900">{log.action}</span>
                      <span className="font-medium text-slate-700"> — {log.entityTitle}</span>
                      {log.remarks && (
                        <p className="text-slate-600 mt-0.5">{log.remarks}</p>
                      )}
                    </div>
                    <span className="font-mono font-semibold text-slate-600 shrink-0">
                      {log.actorName} ({log.actorRole})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Settings Footer: Admin-only Workspace Reset */}
        {isAdmin && (onOpenResetModal || isDemoMode) && (
          <footer className="pt-4 border-t border-slate-200">
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Workspace reset
                </h2>
                <p className="text-xs font-medium text-slate-600 mt-0.5">
                  Start fresh from scratch with a blank workspace, clear generated papers, or restore the sample catalog.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenResetModal || onResetDemo}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-amber-950 bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset workspace</span>
              </button>
            </div>
          </footer>
        )}

        {/* Create Staff / Faculty Modal */}
        {showCreateStaffModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 my-8 shadow-xl">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Add faculty / staff account
                </h2>
                <p className="text-xs font-medium text-slate-600 mt-0.5">
                  New accounts can sign in immediately from the Home login page with their college email and password.
                </p>
              </div>

              {staffModalError && (
                <div className="highlight-red p-3 text-xs font-bold rounded-lg">
                  {staffModalError}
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
                      value={staffName}
                      onChange={(e) => setStaffName(e.target.value)}
                      placeholder="e.g. Dr. K. Meenakshi"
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
                      value={staffEmail}
                      onChange={(e) => setStaffEmail(e.target.value)}
                      placeholder="meenakshi@hindustan.edu"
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
                      value={staffRole}
                      onChange={(e) => setStaffRole(e.target.value as UserRole)}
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
                      value={staffDeptCode}
                      onChange={(e) => setStaffDeptCode(e.target.value)}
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
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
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
                    value={staffDesignation}
                    onChange={(e) => setStaffDesignation(e.target.value)}
                    placeholder="Assistant Professor (IT)"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>

                {staffRole !== 'exam_cell' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Assign subjects ({staffSubjectIds.length} selected)
                    </label>
                    <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                      {subjects
                        .filter(
                          (s) =>
                            s.deptCode === staffDeptCode ||
                            s.deptCode === 'LN' ||
                            staffRole === 'admin'
                        )
                        .map((sub) => {
                          const checked = staffSubjectIds.includes(sub.id);
                          return (
                            <label
                              key={sub.id}
                              className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setStaffSubjectIds((prev) =>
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
                    onClick={() => setShowCreateStaffModal(false)}
                    className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-200 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingStaff}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 disabled:opacity-60"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{savingStaff ? 'Creating...' : 'Create account'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit Subject Assignments Modal */}
        {editingSubjectsFor && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 my-8">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Assign subjects — {editingSubjectsFor.displayName}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select which subjects this staff member handles for question bank &amp; paper generation.
                </p>
              </div>
              <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                {subjects.map((sub) => {
                  const checked = editingSubjectSet.includes(sub.id);
                  return (
                    <label
                      key={sub.id}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setEditingSubjectSet((prev) =>
                            checked
                              ? prev.filter((id) => id !== sub.id)
                              : [...prev, sub.id]
                          )
                        }
                      />
                      <span className="font-mono font-semibold text-blue-900">
                        {sub.code} ({sub.deptCode})
                      </span>
                      <span className="text-slate-700 truncate">{sub.name}</span>
                    </label>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingSubjectsFor(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onUpdateStaffMember(editingSubjectsFor, {
                      assignedSubjectIds: editingSubjectSet,
                    });
                    setEditingSubjectsFor(null);
                  }}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800"
                >
                  Save assignments
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Deactivate Individual Staff & Per-Subject Reassignment Modal */}
        {deactivateTarget && (
          <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full p-6 space-y-4 my-8 shadow-xl">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Deactivate {deactivateTarget.displayName}
                </h2>
                <p className="text-xs font-medium text-slate-600 mt-1">
                  Only this staff member will become inactive. Choose a replacement per individual subject below, or leave any subject as is.
                </p>
              </div>

              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {getMemberSubjects(deactivateTarget).map((sub) => {
                  const otherCoFaculty = staffList.filter(
                    (u) =>
                      u.uid !== deactivateTarget.uid &&
                      u.status === 'active' &&
                      sub.assignedFacultyIds.includes(u.uid)
                  );
                  const chosenUid = perSubjectReassign[sub.id] || '';
                  return (
                    <div
                      key={sub.id}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-mono font-bold text-blue-900">
                            {sub.code}
                          </span>{' '}
                          <span className="font-bold text-slate-900">— {sub.name}</span>
                        </div>
                        {otherCoFaculty.length > 0 ? (
                          <span className="font-bold text-emerald-700">
                            Covered by {otherCoFaculty.map((c) => c.displayName).join(', ')}
                          </span>
                        ) : (
                          <span className="font-bold text-amber-800">
                            Needs individual replacement
                          </span>
                        )}
                      </div>

                      <select
                        value={chosenUid}
                        onChange={(e) =>
                          setPerSubjectReassign((prev) => ({
                            ...prev,
                            [sub.id]: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">
                          {otherCoFaculty.length > 0
                            ? 'Keep existing active co-faculty'
                            : 'Leave unassigned for now'}
                        </option>
                        {activeEligibleStaff
                          .filter((u) => u.uid !== deactivateTarget.uid)
                          .map((u) => (
                            <option key={u.uid} value={u.uid}>
                              {u.displayName} ({u.departmentCode} · {u.role.toUpperCase()})
                            </option>
                          ))}
                      </select>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setDeactivateTarget(null)}
                  className="px-4 py-2 text-sm font-bold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const subsToTransfer = getMemberSubjects(deactivateTarget).map(
                      (s) => s.id
                    );
                    await onReassignStaffSubjects({
                      subjectIds: subsToTransfer,
                      fromUserUid: deactivateTarget.uid,
                      perSubjectTargets: perSubjectReassign,
                      deactivateFromUser: true,
                    });
                    setDeactivateTarget(null);
                  }}
                  className="px-4 py-2 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-sm"
                >
                  Deactivate {deactivateTarget.displayName.split(' ')[0]}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Reports & duplicate audit
          </h1>
          <p className="text-sm font-medium text-slate-600 mt-1">
            Bloom’s & CO distribution, subject question bank readiness, and cross-department duplicate check across the entire bank.
          </p>
        </div>

        <button
          type="button"
          onClick={exportSummaryCsv}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 shadow-sm"
        >
          <Download className="w-4 h-4" />
          <span>Export report CSV</span>
        </button>
      </div>

      {/* Cross-Department Duplicate Scanner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Cross-department duplicate check (whole bank)
            </h2>
            <p className="text-xs font-medium text-slate-600 mt-0.5">
              Compares all <span className="font-mono font-bold text-slate-900 tabular-nums">{allBankQuestions.length}</span> questions across IT, CS, CM, MA, and LN for identical or near-duplicate wording.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setScanExecuted(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 shadow-xs"
          >
            <ScanSearch className="w-4 h-4 text-blue-900" />
            <span>{scanExecuted ? 'Re-scan whole bank' : 'Run duplicate scan'}</span>
          </button>
        </div>

        {scanExecuted && (
          duplicatePairs.length === 0 ? (
            <div className="highlight-emerald p-4 rounded-lg text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Verified {allBankQuestions.length} questions across all departments: zero cross-department or within-subject duplicates found.
              </span>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="highlight-amber p-3.5 rounded-lg text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Found {duplicatePairs.length} duplicate or high-similarity pair(s). Review and rephrase one entry in Question bank.
                </span>
              </div>
              {duplicatePairs.map((pair, idx) => (
                <div
                  key={idx}
                  className="highlight-red p-3.5 rounded-lg text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between font-mono font-bold">
                    <span>
                      {pair.q1.deptCode}:{pair.q1.subjectCode} vs {pair.q2.deptCode}:{pair.q2.subjectCode}
                    </span>
                    <span className="font-extrabold text-red-800">
                      {pair.kind} ({Math.round(pair.similarity * 100)}%)
                    </span>
                  </div>
                  <p className="font-semibold text-slate-900">1) {pair.q1.questionText}</p>
                  <p className="font-medium text-slate-700">2) {pair.q2.questionText}</p>
                </div>
              ))}
            </div>
          )
        )}
      </section>

      {/* Bloom's & CO Coverage */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="interactive-card bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-extrabold text-slate-900">
            Bloom’s taxonomy distribution
          </h2>
          <div className="space-y-3">
            {bloomCounts.map((b) => (
              <div key={b.label} className="flex items-center gap-3 text-xs">
                <span className="w-24 text-slate-800 font-bold">{b.label}</span>
                <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-900 rounded-full transition-all duration-300"
                    style={{ width: `${(b.count / maxBloom) * 100}%` }}
                  />
                </div>
                <span className="w-10 text-right font-mono font-extrabold text-slate-900 tabular-nums">
                  {b.count}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="interactive-card bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-extrabold text-slate-900">
            Course outcome (CO1–CO5) coverage
          </h2>
          <div className="space-y-3">
            {coCounts.map((c) => (
              <div key={c.label} className="flex items-center gap-3 text-xs">
                <span className="w-16 font-mono text-slate-800 font-bold">
                  {c.label}
                </span>
                <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-700 rounded-full transition-all duration-300"
                    style={{ width: `${(c.count / maxCo) * 100}%` }}
                  />
                </div>
                <span className="w-10 text-right font-mono font-extrabold text-slate-900 tabular-nums">
                  {c.count}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Subject Bank & Exam Cycle Readiness */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-900">
            Subject bank &amp; exam cycle readiness
          </h2>
          <span className="text-xs font-semibold text-slate-600">
            Tracks 2 Internals, Model &amp; End-Semester papers per semester
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-700">
                <th className="py-3 px-4">Code · Sem</th>
                <th className="py-3 px-4">Subject name</th>
                <th className="py-3 px-4 text-right">Bank (Appr/Tgt)</th>
                <th className="py-3 px-3 text-center">CIA-I</th>
                <th className="py-3 px-3 text-center">CIA-II</th>
                <th className="py-3 px-3 text-center">Model</th>
                <th className="py-3 px-3 text-center">End Sem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subjects.map((sub) => {
                const subQs = questions.filter((q) => q.subjectId === sub.id);
                const approved = subQs.filter((q) => q.status === 'Approved').length;
                const subPapers = papers.filter((p) => p.subjectId === sub.id);
                const cia1 = subPapers.filter((p) => p.examType === 'Internal I').length;
                const cia2 = subPapers.filter((p) => p.examType === 'Internal II').length;
                const modelCount = subPapers.filter((p) => p.examType === 'Model Exam').length;
                const semCount = subPapers.filter((p) => p.examType === 'Semester Exam').length;
                const meetsTarget = approved >= sub.minQuestionThreshold;
                return (
                  <tr key={sub.id} className="interactive-row">
                    <td className="py-3 px-4 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">
                      {sub.code} · {sub.programme} S{sub.semester}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">{sub.name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={`font-extrabold ${
                          meetsTarget ? 'text-emerald-700' : 'text-amber-800'
                        }`}
                      >
                        {approved}
                      </span>
                      <span className="text-slate-500 font-semibold">
                        /{sub.minQuestionThreshold}
                      </span>
                    </td>
                    <td className={`py-3 px-3 text-center font-mono text-xs font-bold tabular-nums ${cia1 > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                      {cia1 > 0 ? cia1 : '—'}
                    </td>
                    <td className={`py-3 px-3 text-center font-mono text-xs font-bold tabular-nums ${cia2 > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                      {cia2 > 0 ? cia2 : '—'}
                    </td>
                    <td className={`py-3 px-3 text-center font-mono text-xs font-bold tabular-nums ${modelCount > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                      {modelCount > 0 ? modelCount : '—'}
                    </td>
                    <td className={`py-3 px-3 text-center font-mono text-xs font-bold tabular-nums ${semCount > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                      {semCount > 0 ? semCount : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
