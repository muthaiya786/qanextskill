import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  RotateCcw,
  ScanSearch,
  Settings,
  Shield,
  Users,
} from 'lucide-react';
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
    updates: Partial<Pick<UserProfile, 'role' | 'status' | 'departmentCode' | 'department'>>
  ) => Promise<void>;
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
}: AnalyticsAndStaffProps) {
  const isAdmin = effectiveRole === 'admin';
  const [scanExecuted, setScanExecuted] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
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
      'SubjectCode',
      'SyllabusCode',
      'SubjectName',
      'ApprovedQuestions',
      'TotalQuestions',
      'Target',
      'PapersGenerated',
    ];
    const rows = subjects.map((s) => {
      const subQs = questions.filter((q) => q.subjectId === s.id);
      const approved = subQs.filter((q) => q.status === 'Approved').length;
      const subPapers = papers.filter((p) => p.subjectId === s.id).length;
      return [
        s.deptCode,
        s.code,
        s.syllabusCode,
        `"${s.name}"`,
        String(approved),
        String(subQs.length),
        String(s.minQuestionThreshold),
        String(subPapers),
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
      { id: 'staff', label: 'Staff access', icon: <Users className="w-4 h-4" /> },
      { id: 'logs', label: 'Audit logs', icon: <FileText className="w-4 h-4" /> },
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
            <p className="text-sm text-slate-600 mt-1">
              Manage common system preferences, module permissions, staff department assignments, and audit history.
            </p>
          </div>
          {isAdmin && settingsTab === 'permissions' && (
            <button
              type="button"
              onClick={onResetPermissionMatrix}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset default permissions</span>
            </button>
          )}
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
                className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-900 text-white'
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
              className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
            >
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Institution &amp; exam defaults
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Common defaults applied across question paper headers and exports.
                </p>
              </div>

              {settingsSaved && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Common settings saved.</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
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
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800"
                >
                  Save settings
                </button>
              </div>
            </form>

            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Active department workspace
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Select which department workspace is displayed alongside Common Languages (LN).
                  </p>
                </div>

                <select
                  value={activeDeptCode}
                  onChange={(e) => onSwitchDept(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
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

              {isDemoMode && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <h2 className="text-base font-semibold text-slate-900">
                    Catalog &amp; data reset
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Restore the seeded multi-department subjects, blueprints, and unique questions back to initial defaults.
                  </p>
                  <button
                    type="button"
                    onClick={onResetDemo}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore default catalog</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Editable Permission Matrix */}
        {settingsTab === 'permissions' && (
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
              <Shield className="w-4 h-4 text-blue-900" />
              <h2 className="text-base font-semibold text-slate-900">
                Role &amp; module permission matrix
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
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
                      <tr key={mod} className="hover:bg-slate-50">
                        <td className="py-3.5 px-5">
                          <p className="font-medium text-slate-900">{meta.label}</p>
                          <p className="text-xs text-slate-500">{meta.description}</p>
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

        {/* Tab 3: Staff Accounts */}
        {settingsTab === 'staff' && (
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-900" />
                <h2 className="text-base font-semibold text-slate-900">
                  Staff accounts &amp; department scope
                </h2>
              </div>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {staffList.length} staff
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {staffList.map((member) => (
                <div
                  key={member.uid}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {member.displayName}
                      {member.uid === profile.uid ? ' (You)' : ''}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {member.email} · {member.departmentCode} ({member.department}) · {member.status}
                    </p>
                  </div>

                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-3">
                      <select
                        value={member.departmentCode}
                        onChange={(e) => {
                          const d = departments.find((dep) => dep.code === e.target.value);
                          onUpdateStaffMember(member, {
                            departmentCode: e.target.value,
                            department: d?.name || e.target.value,
                          });
                        }}
                        className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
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
                        className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="admin">Admin</option>
                        <option value="hod">HOD / Reviewer</option>
                        <option value="faculty">Faculty</option>
                        <option value="exam_cell">Exam Cell</option>
                      </select>

                      <button
                        type="button"
                        disabled={member.uid === profile.uid}
                        onClick={() =>
                          onUpdateStaffMember(member, {
                            status: member.status === 'active' ? 'inactive' : 'active',
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40"
                      >
                        {member.status === 'active' ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tab 4: Audit Logs */}
        {settingsTab === 'logs' && (
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Recent activity &amp; audit log
              </h2>
            </div>
            {auditLogs.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">No audit entries yet.</div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {auditLogs.slice(0, 40).map((log) => (
                  <div
                    key={log.id}
                    className="px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{log.action}</span>
                      <span className="text-slate-600"> — {log.entityTitle}</span>
                      {log.remarks && (
                        <p className="text-slate-500 mt-0.5">{log.remarks}</p>
                      )}
                    </div>
                    <span className="font-mono text-slate-500 shrink-0">
                      {log.actorName} ({log.actorRole})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Reports & duplicate audit
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Bloom’s & CO distribution, subject question bank readiness, and cross-department duplicate check across the entire bank.
          </p>
        </div>

        <button
          type="button"
          onClick={exportSummaryCsv}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Export report CSV</span>
        </button>
      </div>

      {/* Cross-Department Duplicate Scanner */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Cross-department duplicate check (whole bank)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compares all {allBankQuestions.length} questions across IT, CS, CM, MA, and LN for identical or near-duplicate wording.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setScanExecuted(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <ScanSearch className="w-4 h-4 text-blue-900" />
            <span>{scanExecuted ? 'Re-scan whole bank' : 'Run duplicate scan'}</span>
          </button>
        </div>

        {scanExecuted && (
          duplicatePairs.length === 0 ? (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Verified {allBankQuestions.length} questions across all departments: zero cross-department or within-subject duplicates found.
              </span>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Found {duplicatePairs.length} duplicate or high-similarity pair(s). Review and rephrase one entry in Question bank.
                </span>
              </div>
              {duplicatePairs.map((pair, idx) => (
                <div
                  key={idx}
                  className="p-3.5 border border-slate-200 rounded-lg text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between font-mono text-slate-500">
                    <span>
                      {pair.q1.deptCode}:{pair.q1.subjectCode} vs {pair.q2.deptCode}:{pair.q2.subjectCode}
                    </span>
                    <span className="font-semibold text-red-700">
                      {pair.kind} ({Math.round(pair.similarity * 100)}%)
                    </span>
                  </div>
                  <p className="text-slate-900">1) {pair.q1.questionText}</p>
                  <p className="text-slate-600">2) {pair.q2.questionText}</p>
                </div>
              ))}
            </div>
          )
        )}
      </section>

      {/* Bloom's & CO Coverage */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Bloom’s taxonomy distribution
          </h2>
          <div className="space-y-3">
            {bloomCounts.map((b) => (
              <div key={b.label} className="flex items-center gap-3 text-xs">
                <span className="w-24 text-slate-700 font-medium">{b.label}</span>
                <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-900 rounded-full"
                    style={{ width: `${(b.count / maxBloom) * 100}%` }}
                  />
                </div>
                <span className="w-10 text-right font-mono text-slate-700 tabular-nums">
                  {b.count}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Course outcome (CO1–CO5) coverage
          </h2>
          <div className="space-y-3">
            {coCounts.map((c) => (
              <div key={c.label} className="flex items-center gap-3 text-xs">
                <span className="w-16 font-mono text-slate-700 font-semibold">
                  {c.label}
                </span>
                <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-700 rounded-full"
                    style={{ width: `${(c.count / maxCo) * 100}%` }}
                  />
                </div>
                <span className="w-10 text-right font-mono text-slate-700 tabular-nums">
                  {c.count}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Subject Bank Readiness */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Subject question bank readiness
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-3 px-4">Dept</th>
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Subject name</th>
                <th className="py-3 px-4 text-right">Approved</th>
                <th className="py-3 px-4 text-right">Total Qs</th>
                <th className="py-3 px-4 text-right">Target</th>
                <th className="py-3 px-4 text-right">Papers</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subjects.map((sub) => {
                const subQs = questions.filter((q) => q.subjectId === sub.id);
                const approved = subQs.filter((q) => q.status === 'Approved').length;
                const subPapers = papers.filter((p) => p.subjectId === sub.id).length;
                return (
                  <tr key={sub.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      {sub.deptCode}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-blue-900">
                      {sub.code}
                    </td>
                    <td className="py-3 px-4 text-slate-900">{sub.name}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {approved}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {subQs.length}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                      {sub.minQuestionThreshold}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {subPapers}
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
