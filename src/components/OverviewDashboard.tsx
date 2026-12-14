import {
  AlertCircle,
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  Database,
  FileCheck2,
  FilePlus2,
  Sparkles,
} from 'lucide-react';
import { ROLE_DEFINITIONS } from '../lib/rbac';
import type {
  Department,
  ModuleKey,
  NotificationItem,
  Paper,
  Question,
  Subject,
  UserProfile,
  UserRole,
} from '../types/qapgs';

interface OverviewDashboardProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  activeDept: Department;
  allowedModules: ModuleKey[];
  subjects: Subject[];
  questions: Question[];
  papers: Paper[];
  notifications: NotificationItem[];
  seeding: boolean;
  onSeedStarterData: () => Promise<void>;
  onMarkNotificationRead: (notifId: string) => Promise<void>;
  onNavigate: (tab: ModuleKey) => void;
}

export function OverviewDashboard({
  profile,
  effectiveRole,
  activeDept,
  allowedModules,
  subjects,
  questions,
  papers,
  notifications,
  seeding,
  onSeedStarterData,
  onMarkNotificationRead,
  onNavigate,
}: OverviewDashboardProps) {
  const roleDef = ROLE_DEFINITIONS[effectiveRole];

  const approvedQuestions = questions.filter((q) => q.status === 'Approved').length;
  const pendingQuestions = questions.filter((q) => q.status === 'Submitted').length;
  const rejectedQuestions = questions.filter((q) => q.status === 'Rejected').length;

  const pendingPapers = papers.filter(
    (p) => p.status === 'Submitted' || p.status === 'Under Review'
  ).length;
  const rejectedPapers = papers.filter((p) => p.status === 'Rejected').length;
  const approvedPapers = papers.filter(
    (p) => p.status === 'Approved' || p.status === 'Finalized'
  ).length;
  const printedPapers = papers.filter((p) => p.status === 'Printed').length;

  const lowThresholdSubjects = subjects.filter((sub) => {
    const count = questions.filter(
      (q) => q.subjectId === sub.id && q.status === 'Approved'
    ).length;
    return count < sub.minQuestionThreshold;
  });

  const unreadNotifications = notifications.filter((n) => !n.isRead);
  const canGenerate = allowedModules.includes('generate_paper');
  const canQuestionBank = allowedModules.includes('question_bank');
  const canSyllabus = allowedModules.includes('syllabus');
  const canReview = allowedModules.includes('review_approval');
  const canHistory = allowedModules.includes('paper_history');
  const canSetup = allowedModules.includes('academic_setup');

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Hindustan College · {activeDept.name} ({activeDept.code})
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Welcome, {profile.displayName}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Viewing as {roleDef.label} in {activeDept.code} — {roleDef.summary}
          </p>
        </div>

        {canGenerate ? (
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('generate_paper')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Generate paper</span>
            </button>
          </div>
        ) : canHistory ? (
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('paper_history')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <FileCheck2 className="w-4 h-4" />
              <span>Open approved papers</span>
            </button>
          </div>
        ) : null}
      </div>

      {subjects.length === 0 && (effectiveRole === 'admin' || effectiveRole === 'hod') && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <Database className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Initialize Hindustan multi-department catalog
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Load all 5 departments (IT, CS, CM, MA, LN), 16 validated subjects with syllabus codes, per-subject patterns, and starter approved questions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSeedStarterData}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <span>{seeding ? 'Loading catalog...' : 'Load multi-department starter data'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Row */}
      {effectiveRole === 'exam_cell' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Ready for print"
            value={approvedPapers}
            note="Approved & finalized papers"
          />
          <MetricCard
            label="Printed / issued"
            value={printedPapers}
            note="Marked issued by Exam Cell"
          />
          <MetricCard
            label="Total paper downloads"
            value={papers.reduce((sum, p) => sum + (p.downloadCount || 0), 0)}
            note="Tracked PDF & DOCX exports"
          />
          <MetricCard
            label="Access scope"
            value="Approved only"
            note="Drafts & raw bank hidden"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Approved questions"
            value={approvedQuestions}
            note={`${questions.length} total in ${activeDept.code} (+ LN)`}
          />
          <MetricCard
            label="Papers generated"
            value={papers.length}
            note={`${approvedPapers + printedPapers} approved or printed`}
          />
          <MetricCard
            label="Pending approvals"
            value={pendingQuestions + pendingPapers}
            note={`${pendingQuestions} questions · ${pendingPapers} papers`}
          />
          <MetricCard
            label="Visible subjects"
            value={subjects.length}
            note={
              lowThresholdSubjects.length > 0
                ? `${lowThresholdSubjects.length} need more approved questions`
                : 'All subject banks healthy'
            }
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Action Queue */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Action queue & alerts
            </h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {unreadNotifications.length} unread
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {effectiveRole !== 'exam_cell' && (pendingQuestions > 0 || pendingPapers > 0) && (
              <div className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <FileCheck2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      Items awaiting HOD scrutiny
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {pendingQuestions} question(s) and {pendingPapers} paper(s) submitted for review.
                    </p>
                  </div>
                </div>
                {(canReview || canQuestionBank) && (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(
                        pendingPapers > 0 && canReview
                          ? 'review_approval'
                          : canQuestionBank
                            ? 'question_bank'
                            : 'paper_history'
                      )
                    }
                    className="text-xs font-medium text-blue-900 hover:underline whitespace-nowrap shrink-0"
                  >
                    Open queue
                  </button>
                )}
              </div>
            )}

            {effectiveRole !== 'exam_cell' && (rejectedQuestions > 0 || rejectedPapers > 0) && (
              <div className="py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      Returned items with remarks
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {rejectedQuestions} question(s) and {rejectedPapers} paper(s) need correction.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      rejectedPapers > 0 && canHistory
                        ? 'paper_history'
                        : 'question_bank'
                    )
                  }
                  className="text-xs font-medium text-blue-900 hover:underline whitespace-nowrap shrink-0"
                >
                  Revise now
                </button>
              </div>
            )}

            {effectiveRole !== 'exam_cell' &&
              canQuestionBank &&
              lowThresholdSubjects.slice(0, 4).map((sub) => {
                const count = questions.filter(
                  (q) => q.subjectId === sub.id && q.status === 'Approved'
                ).length;
                return (
                  <div
                    key={sub.id}
                    className="py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3">
                      <BookOpen className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium text-slate-900">
                          {sub.code} · {sub.name}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {count} of {sub.minQuestionThreshold} approved questions ready ({sub.subjectType})
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('question_bank')}
                      className="text-xs font-medium text-blue-900 hover:underline whitespace-nowrap shrink-0"
                    >
                      Add questions
                    </button>
                  </div>
                );
              })}

            {notifications.slice(0, 5).map((notif) => (
              <div
                key={notif.id}
                className="py-3.5 flex items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <Bell
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      notif.isRead ? 'text-slate-400' : 'text-blue-900'
                    }`}
                  />
                  <div>
                    <p
                      className={`text-sm ${
                        notif.isRead ? 'text-slate-600 font-normal' : 'text-slate-900 font-medium'
                      }`}
                    >
                      {notif.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">{notif.message}</p>
                  </div>
                </div>
                {!notif.isRead && (
                  <button
                    type="button"
                    onClick={() => onMarkNotificationRead(notif.id)}
                    className="text-xs text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))}

            {pendingQuestions === 0 &&
              pendingPapers === 0 &&
              rejectedQuestions === 0 &&
              rejectedPapers === 0 &&
              lowThresholdSubjects.length === 0 &&
              notifications.length === 0 && (
                <div className="py-8 text-center text-sm text-slate-500">
                  No pending actions right now. All queues for {activeDept.code} are clear.
                </div>
              )}
          </div>
        </section>

        {/* Quick Educator Launchpad & Permissions */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Quick shortcuts
            </h2>
            <div className="mt-4 space-y-2.5">
              {canQuestionBank && (
                <ShortcutButton
                  icon={<Sparkles className="w-4 h-4 text-blue-900" />}
                  title="Question bank & answer keys"
                  subtitle="Author unique questions with AI Bloom’s & CO tagging"
                  onClick={() => onNavigate('question_bank')}
                />
              )}
              {canGenerate && (
                <ShortcutButton
                  icon={<FilePlus2 className="w-4 h-4 text-blue-900" />}
                  title="Generate Set A / B / C paper"
                  subtitle="Disjoint approved questions with Either/Or exam preview"
                  onClick={() => onNavigate('generate_paper')}
                />
              )}
              {canSyllabus && (
                <ShortcutButton
                  icon={<BookOpen className="w-4 h-4 text-blue-900" />}
                  title="Syllabus & CO mappings"
                  subtitle="Manage Units 1–5, Course Outcomes, and lock status"
                  onClick={() => onNavigate('syllabus')}
                />
              )}
              {canSetup && (
                <ShortcutButton
                  icon={<Database className="w-4 h-4 text-blue-900" />}
                  title="Academic setup"
                  subtitle="Configure departments, subject codes, and syllabus codes"
                  onClick={() => onNavigate('academic_setup')}
                />
              )}
              {canHistory && (
                <ShortcutButton
                  icon={<FileCheck2 className="w-4 h-4 text-blue-900" />}
                  title={effectiveRole === 'exam_cell' ? 'Approved papers & print vault' : 'Paper history & export'}
                  subtitle="View, print PDF, or download DOCX packs"
                  onClick={() => onNavigate('paper_history')}
                />
              )}
            </div>
          </div>

          <div className="pt-5 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-900 mb-2.5">
              Active role permissions ({roleDef.shortLabel} · {activeDept.code})
            </h3>
            <ul className="space-y-1.5">
              {roleDef.permissions.map((p) => (
                <li key={p} className="flex items-start gap-2 text-xs text-slate-600">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  note,
}: {
  label: string;
  value: number | string;
  note: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums font-display">
        {value}
      </p>
      <p className="text-xs text-slate-500 mt-1">{note}</p>
    </div>
  );
}

function ShortcutButton({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left p-3.5 border border-slate-200 rounded-lg hover:border-blue-900/40 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 shrink-0">{icon}</div>
        <div>
          <p className="text-sm font-medium text-slate-900">{title}</p>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>
      </div>
      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
    </button>
  );
}
