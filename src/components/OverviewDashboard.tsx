import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CalendarClock,
  Database,
  FileCheck2,
  FilePlus2,
} from 'lucide-react';
import {
  EXAM_CYCLES,
  getSemestersForProgramme,
  ROLE_DEFINITIONS,
} from '../lib/rbac';
import type {
  Department,
  ExamType,
  ModuleKey,
  NotificationItem,
  Paper,
  ProgrammeType,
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
  onNavigate: (
    tab: ModuleKey,
    preset?: {
      programme?: ProgrammeType | 'ALL';
      semester?: number | 'ALL';
      examType?: ExamType;
    }
  ) => void;
}

type QueueTab = 'all' | 'reviews' | 'subjects' | 'alerts';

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
  const [queueTab, setQueueTab] = useState<QueueTab>('all');
  const [cycleProgramme, setCycleProgramme] = useState<ProgrammeType | 'ALL'>('ALL');
  const [cycleSemester, setCycleSemester] = useState<number | 'ALL'>('ALL');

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

  const totalPendingCount =
    pendingQuestions + pendingPapers + rejectedQuestions + rejectedPapers;

  const overallBankProgress = subjects.length
    ? Math.round(
        (subjects.filter(
          (sub) =>
            questions.filter((q) => q.subjectId === sub.id && q.status === 'Approved')
              .length >= sub.minQuestionThreshold
        ).length /
          subjects.length) *
          100
      )
    : 0;

  const semesterOptions = useMemo(() => {
    if (cycleProgramme === 'PG') return getSemestersForProgramme('PG');
    return getSemestersForProgramme('UG');
  }, [cycleProgramme]);

  const cycleFilteredSubjects = useMemo(() => {
    return subjects.filter((s) => {
      if (cycleProgramme !== 'ALL' && s.programme !== cycleProgramme) return false;
      if (cycleSemester !== 'ALL' && s.semester !== cycleSemester) return false;
      return true;
    });
  }, [subjects, cycleProgramme, cycleSemester]);

  const cycleFilteredPapers = useMemo(() => {
    return papers.filter((p) => {
      if (cycleProgramme !== 'ALL' && p.programme !== cycleProgramme) return false;
      if (cycleSemester !== 'ALL' && p.semester !== cycleSemester) return false;
      return true;
    });
  }, [papers, cycleProgramme, cycleSemester]);

  return (
    <div className="space-y-7">
      {/* Crisp Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-900">
            Hindustan College · {activeDept.name} ({activeDept.code})
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            Welcome, {profile.displayName}
          </h1>
          <p className="text-sm font-semibold text-slate-600 mt-1">
            {activeDept.code} Department · {roleDef.label}
          </p>
        </div>

        {canGenerate ? (
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('generate_paper')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-sm whitespace-nowrap shrink-0"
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
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-sm whitespace-nowrap shrink-0"
            >
              <FileCheck2 className="w-4 h-4" />
              <span>Open approved papers</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Empty Blank Workspace Banner */}
      {subjects.length === 0 && (effectiveRole === 'admin' || effectiveRole === 'hod') && (
        <div className="highlight-blue rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <Database className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Blank workspace ready
              </h2>
              <p className="text-sm font-medium text-slate-700 mt-0.5">
                Add your own departments, subjects, and patterns, or load sample data anytime.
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
                <span>Add subjects</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onSeedStarterData}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap disabled:opacity-60"
            >
              <span>{seeding ? 'Loading...' : 'Load sample catalog'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Interactive KPI Cards */}
      {effectiveRole === 'exam_cell' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Ready to print"
            value={approvedPapers}
            note="Approved question papers"
            tone={approvedPapers > 0 ? 'highlight' : 'neutral'}
            onClick={canHistory ? () => onNavigate('paper_history') : undefined}
          />
          <MetricCard
            label="Printed"
            value={printedPapers}
            note="Issued by Exam Cell"
            tone="emerald"
            onClick={canHistory ? () => onNavigate('paper_history') : undefined}
          />
          <MetricCard
            label="Downloads"
            value={papers.reduce((sum, p) => sum + (p.downloadCount || 0), 0)}
            note="PDF and DOCX exports"
            tone="neutral"
          />
          <MetricCard
            label="Print access"
            value="Approved"
            note="Verified papers only"
            tone="highlight"
            onClick={canHistory ? () => onNavigate('paper_history') : undefined}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Approved questions"
            value={approvedQuestions}
            note={`${questions.length} total in ${activeDept.code}`}
            tone="emerald"
            onClick={canQuestionBank ? () => onNavigate('question_bank') : undefined}
          />
          <MetricCard
            label="Papers generated"
            value={papers.length}
            note={`${approvedPapers + printedPapers} approved`}
            tone="highlight"
            onClick={canHistory ? () => onNavigate('paper_history') : undefined}
          />
          <MetricCard
            label="Pending approvals"
            value={pendingQuestions + pendingPapers}
            note={`${pendingQuestions} questions · ${pendingPapers} papers`}
            tone={pendingQuestions + pendingPapers > 0 ? 'amber' : 'neutral'}
            onClick={
              canReview
                ? () => onNavigate('review_approval')
                : canQuestionBank
                  ? () => onNavigate('question_bank')
                  : undefined
            }
          />
          <MetricCard
            label="Active subjects"
            value={subjects.length}
            note={
              lowThresholdSubjects.length > 0
                ? `${lowThresholdSubjects.length} need more questions`
                : 'All subject banks ready'
            }
            tone={lowThresholdSubjects.length > 0 ? 'amber' : 'neutral'}
            onClick={
              canSetup
                ? () => onNavigate('academic_setup')
                : canSyllabus
                  ? () => onNavigate('syllabus')
                  : undefined
            }
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Interactive Action Queue & Subject Readiness */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-extrabold text-slate-900">
              Workspace activity
            </h2>

            {/* Interactive Queue Filter Tabs */}
            <div className="inline-flex p-1 bg-slate-100 rounded-lg border border-slate-200 self-start sm:self-auto">
              {(
                [
                  { id: 'all', label: 'All' },
                  {
                    id: 'reviews',
                    label: `Reviews${totalPendingCount > 0 ? ` (${totalPendingCount})` : ''}`,
                  },
                  { id: 'subjects', label: `Subjects (${subjects.length})` },
                  {
                    id: 'alerts',
                    label: `Alerts${unreadNotifications.length > 0 ? ` (${unreadNotifications.length})` : ''}`,
                  },
                ] as const
              ).map((tab) => {
                const active = queueTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setQueueTab(tab.id)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-md transition-all whitespace-nowrap ${
                      active
                        ? 'bg-white text-blue-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={queueTab}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14 }}
              className="space-y-3"
            >
              {(queueTab === 'all' || queueTab === 'reviews') &&
                effectiveRole !== 'exam_cell' &&
                (pendingQuestions > 0 || pendingPapers > 0) && (
                  <div className="p-3.5 highlight-amber rounded-lg flex items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <FileCheck2 className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-bold text-amber-950">
                          Pending approval
                        </p>
                        <p className="text-xs font-medium text-amber-900 mt-0.5">
                          {pendingQuestions} question(s) and {pendingPapers} paper(s) waiting for review.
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
                        Review now
                      </button>
                    )}
                  </div>
                )}

              {(queueTab === 'all' || queueTab === 'reviews') &&
                effectiveRole !== 'exam_cell' &&
                (rejectedQuestions > 0 || rejectedPapers > 0) && (
                  <div className="p-3.5 highlight-red rounded-lg flex items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-bold text-red-950">
                          Needs revision
                        </p>
                        <p className="text-xs font-medium text-red-900 mt-0.5">
                          {rejectedQuestions} question(s) and {rejectedPapers} paper(s) returned with remarks.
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
                      Fix now
                    </button>
                  </div>
                )}

              {/* Subject Readiness Progress List */}
              {(queueTab === 'all' || queueTab === 'subjects') &&
                effectiveRole !== 'exam_cell' &&
                subjects.length > 0 && (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {(queueTab === 'subjects' ? subjects : subjects.slice(0, 4)).map((sub) => {
                      const count = questions.filter(
                        (q) => q.subjectId === sub.id && q.status === 'Approved'
                      ).length;
                      const pct = Math.min(
                        Math.round((count / Math.max(sub.minQuestionThreshold, 1)) * 100),
                        100
                      );
                      const ready = count >= sub.minQuestionThreshold;
                      return (
                        <div
                          key={sub.id}
                          className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 interactive-row"
                        >
                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-bold text-slate-900 truncate">
                                <span className="font-mono text-blue-900">{sub.code}</span> · {sub.name}
                                <span className="text-xs font-semibold text-slate-500 ml-1.5">
                                  ({sub.programme} · Sem {sub.semester})
                                </span>
                              </p>
                              <span
                                className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
                                  ready ? 'text-emerald-700' : 'text-amber-800'
                                }`}
                              >
                                {count}/{sub.minQuestionThreshold}
                              </span>
                            </div>
                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  ready ? 'bg-emerald-600' : 'bg-blue-900'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                          {canQuestionBank && (
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate(ready && canGenerate ? 'generate_paper' : 'question_bank', {
                                  programme: sub.programme,
                                  semester: sub.semester,
                                })
                              }
                              className="px-3 py-1.5 text-xs font-bold text-blue-900 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap shrink-0 self-start sm:self-center"
                            >
                              {ready && canGenerate ? 'Generate' : 'Add questions'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

              {/* Notifications */}
              {(queueTab === 'all' || queueTab === 'alerts') &&
                notifications.length > 0 && (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {(queueTab === 'alerts' ? notifications : notifications.slice(0, 4)).map(
                      (notif) => (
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
                                  notif.isRead
                                    ? 'text-slate-600 font-semibold'
                                    : 'text-slate-900 font-bold'
                                }`}
                              >
                                {notif.title}
                              </p>
                              <p className="text-xs font-medium text-slate-600 mt-0.5">
                                {notif.message}
                              </p>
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
                      )
                    )}
                  </div>
                )}

              {/* Empty state per tab */}
              {((queueTab === 'reviews' && totalPendingCount === 0) ||
                (queueTab === 'subjects' && subjects.length === 0) ||
                (queueTab === 'alerts' && notifications.length === 0) ||
                (queueTab === 'all' &&
                  totalPendingCount === 0 &&
                  subjects.length === 0 &&
                  notifications.length === 0)) && (
                <div className="py-10 text-center text-sm font-semibold text-slate-600 border border-dashed border-slate-200 rounded-lg">
                  Nothing pending here for {activeDept.code}.
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </section>

        {/* Exam Cycle & UG/PG Semester Tracker */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-blue-900" />
                <span>Exam cycles &amp; semesters</span>
              </h2>
              <p className="text-xs font-medium text-slate-600 mt-0.5">
                2 internals, model &amp; end-sem per semester
              </p>
            </div>
          </div>

          {/* Programme Filter: All / UG (6 Sem) / PG (4 Sem) */}
          <div className="inline-flex w-full p-1 bg-slate-100 rounded-lg border border-slate-200">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'UG', label: 'UG (6 Sem)' },
                { id: 'PG', label: 'PG (4 Sem)' },
              ] as const
            ).map((prog) => {
              const active = cycleProgramme === prog.id;
              return (
                <button
                  key={prog.id}
                  type="button"
                  onClick={() => {
                    setCycleProgramme(prog.id);
                    if (prog.id === 'PG' && typeof cycleSemester === 'number' && cycleSemester > 4) {
                      setCycleSemester('ALL');
                    }
                  }}
                  className={`flex-1 px-2.5 py-1.5 text-xs font-bold rounded-md transition-all whitespace-nowrap ${
                    active
                      ? 'bg-white text-blue-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {prog.label}
                </button>
              );
            })}
          </div>

          {/* Semester Selector Buttons */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCycleSemester('ALL')}
              className={`px-2.5 py-1 text-xs font-bold rounded-md border transition-colors ${
                cycleSemester === 'ALL'
                  ? 'bg-blue-900 text-white border-blue-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              All Sem
            </button>
            {semesterOptions.map((sem) => {
              const active = cycleSemester === sem;
              return (
                <button
                  key={sem}
                  type="button"
                  onClick={() => setCycleSemester(sem)}
                  className={`px-2.5 py-1 text-xs font-mono font-bold rounded-md border transition-colors tabular-nums ${
                    active
                      ? 'bg-blue-900 text-white border-blue-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  S{sem}
                </button>
              );
            })}
          </div>

          {/* 4 ERP Exam Cycles (Internal I, Internal II, Model, Semester) */}
          <div className="space-y-2">
            {EXAM_CYCLES.map((cycle) => {
              const matchingPapers = cycleFilteredPapers.filter(
                (p) => p.examType === cycle.type
              );
              const approvedCount = matchingPapers.filter(
                (p) =>
                  p.status === 'Approved' ||
                  p.status === 'Finalized' ||
                  p.status === 'Printed'
              ).length;
              const targetAction = canGenerate
                ? () =>
                    onNavigate('generate_paper', {
                      programme: cycleProgramme,
                      semester: cycleSemester,
                      examType: cycle.type,
                    })
                : canHistory
                  ? () => onNavigate('paper_history')
                  : undefined;

              return (
                <button
                  key={cycle.type}
                  type="button"
                  disabled={!targetAction}
                  onClick={targetAction}
                  className="group w-full text-left p-3 bg-slate-50/70 border border-slate-200 rounded-lg hover:border-blue-900/50 hover:bg-blue-50/40 interactive-card flex items-center justify-between gap-3 disabled:cursor-default"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">
                      {cycle.label}
                    </p>
                    <p className="text-xs font-medium text-slate-600 mt-0.5">
                      {cycle.frequencyLabel} · {cycle.defaultDuration}
                    </p>
                  </div>
                  <div className="text-right shrink-0 flex items-center gap-2.5">
                    <div className="font-mono text-xs tabular-nums">
                      <p className="font-extrabold text-slate-900">
                        {matchingPapers.length} paper(s)
                      </p>
                      <p className="font-semibold text-emerald-700">
                        {approvedCount} ready
                      </p>
                    </div>
                    {targetAction && (
                      <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-900 group-hover:translate-x-0.5 transition-transform" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {effectiveRole !== 'exam_cell' && subjects.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-800">
                  Bank readiness ({cycleFilteredSubjects.length} subjects)
                </span>
                <span className="font-mono text-blue-900 tabular-nums">
                  {overallBankProgress}% ready
                </span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                  style={{ width: `${overallBankProgress}%` }}
                />
              </div>
              <p className="text-xs font-medium text-slate-600">
                {subjects.length - lowThresholdSubjects.length} of {subjects.length} subjects meet their question threshold.
              </p>
            </div>
          )}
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
  onClick,
}: {
  label: string;
  value: number | string;
  note: string;
  tone?: 'neutral' | 'highlight' | 'amber' | 'emerald';
  onClick?: () => void;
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

  const interactiveClass = onClick
    ? 'group cursor-pointer text-left w-full hover:border-blue-900/50'
    : '';

  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className={`text-xs font-bold uppercase tracking-wide ${labelColor}`}>
          {label}
        </p>
        {onClick && (
          <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-900 group-hover:translate-x-0.5 transition-transform" />
        )}
      </div>
      <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5 tabular-nums font-display">
        {value}
      </p>
      <p className="text-xs font-semibold text-slate-600 mt-1">{note}</p>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`border rounded-xl p-5 interactive-card ${surfaceClass} ${interactiveClass}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div className={`border rounded-xl p-5 interactive-card ${surfaceClass}`}>
      {content}
    </div>
  );
}
