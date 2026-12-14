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
  NotificationItem,
  Paper,
  Question,
  Subject,
  UserProfile,
  UserRole,
  WorkspaceTab,
} from '../types/qapgs';

interface OverviewDashboardProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  subjects: Subject[];
  questions: Question[];
  papers: Paper[];
  notifications: NotificationItem[];
  seeding: boolean;
  onSeedStarterData: () => Promise<void>;
  onMarkNotificationRead: (notifId: string) => Promise<void>;
  onNavigate: (tab: WorkspaceTab) => void;
}

export function OverviewDashboard({
  profile,
  effectiveRole,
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

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Hindustan College · Department of Information Technology
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Welcome, {profile.displayName}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Signed in as {roleDef.label} — {roleDef.summary}
          </p>
        </div>

        {effectiveRole !== 'exam_cell' && (
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('paper_generator')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Generate Paper</span>
            </button>
          </div>
        )}
      </div>

      {subjects.length === 0 && (effectiveRole === 'admin' || effectiveRole === 'hod') && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <Database className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Initialize Hindustan IT Department Catalog
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Load 3 sample IT subjects (Data Structures, DBMS, Applied ML), 3 standard university exam blueprints, and 14 approved starter questions with answer keys.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSeedStarterData}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <span>{seeding ? 'Loading Starter Data...' : 'Load IT Starter Data'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Row */}
      {effectiveRole === 'exam_cell' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Ready for Print"
            value={approvedPapers}
            note="Approved & finalized papers"
          />
          <MetricCard
            label="Printed / Issued"
            value={printedPapers}
            note="Marked issued by Exam Cell"
          />
          <MetricCard
            label="Total Paper Downloads"
            value={papers.reduce((sum, p) => sum + (p.downloadCount || 0), 0)}
            note="Tracked PDF/DOCX exports"
          />
          <MetricCard
            label="Confidentiality Scope"
            value="Strict"
            note="Drafts & raw bank hidden"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Approved Questions"
            value={approvedQuestions}
            note={`${questions.length} total in bank`}
          />
          <MetricCard
            label="Papers Generated"
            value={papers.length}
            note={`${approvedPapers + printedPapers} approved or printed`}
          />
          <MetricCard
            label="Pending Approvals"
            value={pendingQuestions + pendingPapers}
            note={`${pendingQuestions} questions · ${pendingPapers} papers`}
          />
          <MetricCard
            label="Active IT Subjects"
            value={subjects.length}
            note={
              lowThresholdSubjects.length > 0
                ? `${lowThresholdSubjects.length} below bank target`
                : 'All banks healthy'
            }
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Action Queue */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Action Queue & Academic Alerts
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
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(pendingPapers > 0 ? 'reviews_papers' : 'question_bank')
                  }
                  className="text-xs font-medium text-blue-900 hover:underline whitespace-nowrap shrink-0"
                >
                  Open Queue
                </button>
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
                      {rejectedQuestions} question(s) and {rejectedPapers} paper(s) require correction.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(rejectedPapers > 0 ? 'reviews_papers' : 'question_bank')
                  }
                  className="text-xs font-medium text-blue-900 hover:underline whitespace-nowrap shrink-0"
                >
                  Revise Now
                </button>
              </div>
            )}

            {effectiveRole !== 'exam_cell' &&
              lowThresholdSubjects.slice(0, 3).map((sub) => {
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
                          {count} of {sub.minQuestionThreshold} recommended approved questions
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('question_bank')}
                      className="text-xs font-medium text-blue-900 hover:underline whitespace-nowrap shrink-0"
                    >
                      Add with AI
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
                  No pending actions right now. All academic queues are clear.
                </div>
              )}
          </div>
        </section>

        {/* Quick Educator Launchpad & Permissions */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Quick Educator Shortcuts
            </h2>
            <div className="mt-4 space-y-2.5">
              {effectiveRole !== 'exam_cell' ? (
                <>
                  <ShortcutButton
                    icon={<Sparkles className="w-4 h-4 text-blue-900" />}
                    title="AI Question & Answer Studio"
                    subtitle="Draft CO-mapped questions and marking schemes"
                    onClick={() => onNavigate('question_bank')}
                  />
                  <ShortcutButton
                    icon={<FilePlus2 className="w-4 h-4 text-blue-900" />}
                    title="Blueprint & Multi-Set Generator"
                    subtitle="Create Set A / B / C with Unit & Bloom’s balance"
                    onClick={() => onNavigate('paper_generator')}
                  />
                  <ShortcutButton
                    icon={<BookOpen className="w-4 h-4 text-blue-900" />}
                    title="Subjects & Syllabus Units"
                    subtitle="Manage UG/PG courses, units, and CO1–CO5"
                    onClick={() => onNavigate('department')}
                  />
                  <ShortcutButton
                    icon={<FileCheck2 className="w-4 h-4 text-blue-900" />}
                    title="Approvals & Paper Repository"
                    subtitle="Review, approve, or export PDF / DOCX packs"
                    onClick={() => onNavigate('reviews_papers')}
                  />
                </>
              ) : (
                <ShortcutButton
                  icon={<FileCheck2 className="w-4 h-4 text-blue-900" />}
                  title="Approved Papers & Print Vault"
                  subtitle="Download secured PDF / DOCX and mark issued"
                  onClick={() => onNavigate('reviews_papers')}
                />
              )}
            </div>
          </div>

          <div className="pt-5 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-900 mb-2.5">
              Your Active Role Permissions ({roleDef.shortLabel})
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
