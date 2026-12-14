import {
  AlertCircle,
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  Database,
  FileCheck2,
  FilePlus2,
  RotateCcw,
  Sparkles,
  UserPlus,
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
  onOpenStaffSettings?: () => void;
  onOpenResetModal?: () => void;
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
  onOpenStaffSettings,
  onOpenResetModal,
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
          <p className="text-xs font-bold uppercase tracking-wider text-blue-900">
            Hindustan College · {activeDept.name} ({activeDept.code})
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            Welcome, {profile.displayName}
          </h1>
          <p className="text-sm font-medium text-slate-600 mt-1">
            Viewing as <strong className="text-slate-900">{roleDef.label}</strong> in{' '}
            <strong className="text-slate-900">{activeDept.code}</strong> — {roleDef.summary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onOpenResetModal && (
            <button
              type="button"
              onClick={onOpenResetModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-amber-950 bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset workspace</span>
            </button>
          )}
          {canGenerate ? (
            <button
              type="button"
              onClick={() => onNavigate('generate_paper')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-sm whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Generate paper</span>
            </button>
          ) : canHistory ? (
            <button
              type="button"
              onClick={() => onNavigate('paper_history')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-sm whitespace-nowrap shrink-0"
            >
              <FileCheck2 className="w-4 h-4" />
              <span>Open approved papers</span>
            </button>
          ) : null}
        </div>
      </div>

      {subjects.length === 0 && (effectiveRole === 'admin' || effectiveRole === 'hod') && (
        <div className="highlight-blue rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <Database className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Fresh blank workspace — ready to build from scratch
              </h2>
              <p className="text-sm font-medium text-slate-700 mt-0.5">
                Start creating your own departments, subjects, paper patterns, and question banks, or load the Hindustan College multi-department sample catalog anytime.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {canSetup && (
              <button
                type="button"
                onClick={() => onNavigate('academic_setup')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 whitespace-nowrap shadow-sm"
              >
                <span>Add subjects from scratch</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onSeedStarterData}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap disabled:opacity-60"
            >
              <span>{seeding ? 'Loading catalog...' : 'Load sample catalog'}</span>
            </button>
          </div>
        </div>
      )}

      {/* KPI Row */}
      {effectiveRole === 'exam_cell' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Ready for print"
            value={approvedPapers}
            note="Approved & finalized papers"
            tone={approvedPapers > 0 ? 'highlight' : 'neutral'}
          />
          <MetricCard
            label="Printed / issued"
            value={printedPapers}
            note="Marked issued by Exam Cell"
            tone="emerald"
          />
          <MetricCard
            label="Total paper downloads"
            value={papers.reduce((sum, p) => sum + (p.downloadCount || 0), 0)}
            note="Tracked PDF & DOCX exports"
            tone="neutral"
          />
          <MetricCard
            label="Access scope"
            value="Approved only"
            note="Drafts & raw bank hidden"
            tone="highlight"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Approved questions"
            value={approvedQuestions}
            note={`${questions.length} total in ${activeDept.code} (+ LN)`}
            tone="emerald"
          />
          <MetricCard
            label="Papers generated"
            value={papers.length}
            note={`${approvedPapers + printedPapers} approved or printed`}
            tone="highlight"
          />
          <MetricCard
            label="Pending approvals"
            value={pendingQuestions + pendingPapers}
            note={`${pendingQuestions} questions · ${pendingPapers} papers`}
            tone={pendingQuestions + pendingPapers > 0 ? 'amber' : 'neutral'}
          />
          <MetricCard
            label="Visible subjects"
            value={subjects.length}
            note={
              lowThresholdSubjects.length > 0
                ? `${lowThresholdSubjects.length} need more approved questions`
                : 'All subject banks healthy'
            }
            tone={lowThresholdSubjects.length > 0 ? 'amber' : 'neutral'}
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Action Queue */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Action queue &amp; alerts
            </h2>
            <span className="text-xs font-mono font-bold text-blue-950 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-md tabular-nums">
              {unreadNotifications.length} unread
            </span>
          </div>

          <div className="space-y-3">
            {effectiveRole !== 'exam_cell' && (pendingQuestions > 0 || pendingPapers > 0) && (
              <div className="p-3.5 highlight-amber rounded-lg flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <FileCheck2 className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-amber-950">
                      Items awaiting HOD scrutiny
                    </p>
                    <p className="text-xs font-medium text-amber-900 mt-0.5">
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
                    className="px-3 py-1.5 text-xs font-bold text-amber-950 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0"
                  >
                    Open queue
                  </button>
                )}
              </div>
            )}

            {effectiveRole !== 'exam_cell' && (rejectedQuestions > 0 || rejectedPapers > 0) && (
              <div className="p-3.5 highlight-red rounded-lg flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-red-950">
                      Returned items with remarks
                    </p>
                    <p className="text-xs font-medium text-red-900 mt-0.5">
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
                  className="px-3 py-1.5 text-xs font-bold text-red-900 bg-white border border-red-300 rounded-lg hover:bg-red-100 whitespace-nowrap shrink-0"
                >
                  Revise now
                </button>
              </div>
            )}

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {effectiveRole !== 'exam_cell' &&
                canQuestionBank &&
                lowThresholdSubjects.slice(0, 4).map((sub) => {
                  const count = questions.filter(
                    (q) => q.subjectId === sub.id && q.status === 'Approved'
                  ).length;
                  return (
                    <div
                      key={sub.id}
                      className="p-3.5 flex items-center justify-between gap-4 interactive-row"
                    >
                      <div className="flex items-start gap-3">
                        <BookOpen className="w-4 h-4 text-blue-900 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {sub.code} · {sub.name}
                          </p>
                          <p className="text-xs font-semibold text-slate-600 mt-0.5 tabular-nums">
                            {count} of {sub.minQuestionThreshold} approved questions ready ({sub.subjectType})
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('question_bank')}
                        className="text-xs font-bold text-blue-900 hover:underline whitespace-nowrap shrink-0"
                      >
                        Add questions
                      </button>
                    </div>
                  );
                })}

              {notifications.slice(0, 5).map((notif) => (
                <div
                  key={notif.id}
                  className={`p-3.5 flex items-start justify-between gap-4 interactive-row ${
                    !notif.isRead ? 'bg-blue-50/40' : ''
                  }`}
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
                          notif.isRead ? 'text-slate-600 font-semibold' : 'text-slate-900 font-bold'
                        }`}
                      >
                        {notif.title}
                      </p>
                      <p className="text-xs font-medium text-slate-600 mt-0.5">{notif.message}</p>
                    </div>
                  </div>
                  {!notif.isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkNotificationRead(notif.id)}
                      className="text-xs font-bold text-blue-900 hover:underline whitespace-nowrap shrink-0"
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
                  <div className="py-8 text-center text-sm font-semibold text-slate-600">
                    No pending actions right now. All queues for {activeDept.code} are clear.
                  </div>
                )}
            </div>
          </div>
        </section>

        {/* Quick Educator Launchpad & Permissions */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-6 shadow-xs">
          <div>
            <h2 className="text-base font-bold text-slate-900">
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
                  title="Generate confidential paper"
                  subtitle="Disjoint approved questions with QR verification & Either/Or preview"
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
              {effectiveRole === 'admin' && onOpenStaffSettings && (
                <ShortcutButton
                  icon={<UserPlus className="w-4 h-4 text-blue-900" />}
                  title="Create & manage faculty"
                  subtitle="Add new faculty logins, assign subjects, or transfer inactive staff"
                  onClick={onOpenStaffSettings}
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
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 mb-2.5">
              Active role permissions ({roleDef.shortLabel} · {activeDept.code})
            </h3>
            <ul className="space-y-1.5">
              {roleDef.permissions.map((p) => (
                <li key={p} className="flex items-start gap-2 text-xs font-medium text-slate-700">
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
  tone = 'neutral',
}: {
  label: string;
  value: number | string;
  note: string;
  tone?: 'neutral' | 'highlight' | 'amber' | 'emerald';
}) {
  const surfaceClass =
    tone === 'amber'
      ? 'bg-amber-50/70 border-amber-300'
      : tone === 'highlight'
        ? 'bg-blue-50/60 border-blue-200'
        : tone === 'emerald'
          ? 'bg-emerald-50/60 border-emerald-200'
          : 'bg-white border-slate-200';

  const labelColor =
    tone === 'amber'
      ? 'text-amber-950'
      : tone === 'highlight'
        ? 'text-blue-950'
        : tone === 'emerald'
          ? 'text-emerald-950'
          : 'text-slate-600';

  return (
    <div className={`border rounded-xl p-5 interactive-card ${surfaceClass}`}>
      <p className={`text-xs font-bold uppercase tracking-wide ${labelColor}`}>
        {label}
      </p>
      <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5 tabular-nums font-display">
        {value}
      </p>
      <p className="text-xs font-semibold text-slate-600 mt-1">{note}</p>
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
      className="group w-full text-left p-3.5 bg-white border border-slate-200 rounded-lg hover:border-blue-900/50 hover:bg-blue-50/40 interactive-card flex items-center justify-between gap-3"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 shrink-0 p-1.5 rounded-md bg-blue-50 border border-blue-100">
          {icon}
        </div>
        <div>
          <p className="text-sm font-bold text-slate-900">{title}</p>
          <p className="text-xs font-medium text-slate-600 mt-0.5">{subtitle}</p>
        </div>
      </div>
      <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-blue-900 group-hover:translate-x-0.5 transition-transform shrink-0" />
    </button>
  );
}
