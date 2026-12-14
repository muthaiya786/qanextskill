import { Download, Shield, Users } from 'lucide-react';
import { ROLE_DEFINITIONS } from '../lib/rbac';
import type {
  AuditLog,
  BloomLevel,
  CoCode,
  Paper,
  Question,
  Subject,
  UserProfile,
  UserRole,
} from '../types/qapgs';

interface AnalyticsAndStaffProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  subjects: Subject[];
  questions: Question[];
  papers: Paper[];
  staffList: UserProfile[];
  auditLogs: AuditLog[];
  onUpdateStaffMember: (
    targetUser: UserProfile,
    updates: Partial<Pick<UserProfile, 'role' | 'status' | 'assignedSubjectIds'>>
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

export function AnalyticsAndStaff({
  profile,
  effectiveRole,
  subjects,
  questions,
  papers,
  staffList,
  auditLogs,
  onUpdateStaffMember,
}: AnalyticsAndStaffProps) {
  const isAdmin = effectiveRole === 'admin';
  const isReviewer = effectiveRole === 'admin' || effectiveRole === 'hod';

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
    const header = ['SubjectCode', 'SubjectName', 'ApprovedQuestions', 'TotalQuestions', 'Target', 'PapersGenerated'];
    const rows = subjects.map((s) => {
      const subQs = questions.filter((q) => q.subjectId === s.id);
      const approved = subQs.filter((q) => q.status === 'Approved').length;
      const subPapers = papers.filter((p) => p.subjectId === s.id).length;
      return [
        s.code,
        `"${s.name}"`,
        String(approved),
        String(subQs.length),
        String(s.minQuestionThreshold),
        String(subPapers),
      ];
    });
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Hindustan_IT_OBE_Report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            OBE Coverage Analytics & Role Governance
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Bloom’s Taxonomy distribution, Course Outcome coverage for NAAC/NBA audits, and staff permissions.
          </p>
        </div>

        <button
          type="button"
          onClick={exportSummaryCsv}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Export Report CSV</span>
        </button>
      </div>

      {/* Bloom's & CO Coverage */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Bloom’s Taxonomy Distribution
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
            Course Outcome (CO1–CO5) Coverage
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

      {/* Subject Bank Readiness Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Subject Question Bank Readiness
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Subject Name</th>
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

      {/* Staff Role Management (Admin & HOD) */}
      {isReviewer && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-900" />
              <h2 className="text-base font-semibold text-slate-900">
                Staff Accounts & Role Assignments
              </h2>
            </div>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {staffList.length} registered staff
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
                    {member.email} · {member.department} · {member.status}
                  </p>
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={member.role}
                      onChange={(e) =>
                        onUpdateStaffMember(member, {
                          role: e.target.value as UserRole,
                        })
                      }
                      className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="admin">Department Admin</option>
                      <option value="hod">HOD / Reviewer</option>
                      <option value="faculty">Course Faculty</option>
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

      {/* Role Governance Reference */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-blue-900" />
          <h2 className="text-base font-semibold text-slate-900">
            Hindustan IT Department Role Permission Matrix
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {(['admin', 'hod', 'faculty', 'exam_cell'] as UserRole[]).map((r) => {
            const def = ROLE_DEFINITIONS[r];
            return (
              <div key={r} className="p-4 border border-slate-200 rounded-lg space-y-2">
                <p className="text-sm font-semibold text-slate-900">{def.label}</p>
                <p className="text-xs text-slate-600">{def.summary}</p>
                <ul className="text-xs text-slate-700 space-y-1 pt-2 border-t border-slate-100">
                  {def.permissions.map((p) => (
                    <li key={p}>• {p}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Audit Logs */}
      {isReviewer && auditLogs.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Recent Activity & Audit Log
            </h2>
          </div>
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {auditLogs.slice(0, 25).map((log) => (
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
        </section>
      )}
    </div>
  );
}
