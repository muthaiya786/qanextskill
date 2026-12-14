import { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  LogIn,
} from 'lucide-react';
import { DEMO_ACCOUNTS, loadDemoState, type DemoAccount } from '../lib/demoData';
import { ROLE_DEFINITIONS } from '../lib/rbac';
import type { UserRole } from '../types/qapgs';

interface LoginScreenProps {
  onDemoLogin: (identifier: string, password: string, deptCode?: string) => void;
  onQuickDemoLogin: (account: DemoAccount, deptCode?: string) => void;
  onGoogleSignIn: () => void;
  onResetLockout?: () => void;
  signingIn: boolean;
  error: string | null;
  logoutMessage?: string | null;
  failedAttempts: number;
  isLocked: boolean;
}

const ROLE_ORDER: UserRole[] = ['admin', 'hod', 'faculty', 'exam_cell'];

export function LoginScreen({
  onDemoLogin,
  onQuickDemoLogin,
  onGoogleSignIn,
  onResetLockout,
  signingIn,
  error,
  logoutMessage,
  failedAttempts,
  isLocked,
}: LoginScreenProps) {
  const [identifier, setIdentifier] = useState('admin@hindustan.edu');
  const [password, setPassword] = useState('demo123');
  const demoSnapshot = loadDemoState();
  const activeDepartments = demoSnapshot.departments.filter(
    (d) => d.status === 'active'
  );
  const [selectedDept, setSelectedDept] = useState<string>(
    activeDepartments[0]?.code || 'IT'
  );

  // Merge seeded accounts with any Admin-created active staff accounts
  const seededIds = new Set(DEMO_ACCOUNTS.map((a) => a.uid));
  const customAccounts: DemoAccount[] = demoSnapshot.staffList
    .filter((u) => !seededIds.has(u.uid) && u.status === 'active')
    .map((u) => ({
      uid: u.uid,
      email: u.email,
      username: u.email.split('@')[0],
      password: demoSnapshot.staffCredentials?.[u.uid] || 'demo123',
      displayName: u.displayName,
      role: u.role,
      departmentCode: u.departmentCode,
      department: u.department,
      designation: u.designation || 'Faculty',
      assignedSubjectIds: u.assignedSubjectIds,
    }));
  const loginAccounts = [...DEMO_ACCOUNTS, ...customAccounts];

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLocked) return;
    onDemoLogin(identifier, password, selectedDept);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="border-b border-slate-200 bg-white sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Hindustan College · QAPGS
          </span>
          <nav className="flex items-center gap-6 text-sm font-semibold text-slate-700">
            <a
              href="#staff-login"
              className="hover:text-blue-900 transition-colors whitespace-nowrap shrink-0"
            >
              Staff login
            </a>
            <a
              href="#individual-logins"
              className="hover:text-blue-900 transition-colors whitespace-nowrap shrink-0"
            >
              Individual role access
            </a>
            <a
              href="#roles"
              className="hidden sm:inline hover:text-blue-900 transition-colors whitespace-nowrap shrink-0"
            >
              Permissions overview
            </a>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-14 space-y-12">
        {logoutMessage && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-4 highlight-emerald rounded-xl flex items-center gap-2.5 text-sm font-semibold"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{logoutMessage}</span>
          </motion.div>
        )}

        <section
          id="staff-login"
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch"
        >
          {/* Left: Credential Login */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between shadow-xs"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-blue-900 mb-2">
                Hindustan College · Academic Examination Portal
              </p>
              <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-900 leading-tight mb-2">
                Question &amp; answer paper portal
              </h1>
              <p className="text-sm font-medium text-slate-600 leading-relaxed mb-6">
                Sign in with your department and staff credentials. Each role accesses its own scoped workspace from this portal.
              </p>

              {isLocked && (
                <div className="mb-4 p-3.5 text-sm font-semibold highlight-red rounded-lg flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Account temporarily locked after 5 failed credential attempts.
                    </span>
                  </div>
                  {onResetLockout && (
                    <button
                      type="button"
                      onClick={onResetLockout}
                      className="text-xs font-bold underline shrink-0"
                    >
                      Unlock
                    </button>
                  )}
                </div>
              )}

              {error && !isLocked && (
                <div className="mb-4 p-3.5 text-sm font-semibold highlight-red rounded-lg">
                  {error} ({5 - failedAttempts} attempt(s) remaining before lockout)
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Department
                  </label>
                  <select
                    value={selectedDept}
                    onChange={(e) => setSelectedDept(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-semibold border border-slate-300 rounded-lg bg-white text-slate-900 hover:border-slate-400"
                  >
                    {activeDepartments.map((dept) => (
                      <option key={dept.code} value={dept.code}>
                        {dept.code} — {dept.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Staff email or username
                  </label>
                  <input
                    required
                    disabled={isLocked}
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. faculty@hindustan.edu"
                    className="w-full px-3.5 py-2.5 text-sm font-medium border border-slate-300 rounded-lg hover:border-slate-400 disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Password
                  </label>
                  <input
                    required
                    disabled={isLocked}
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="demo123"
                    className="w-full px-3.5 py-2.5 text-sm font-medium border border-slate-300 rounded-lg hover:border-slate-400 disabled:bg-slate-100"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLocked}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-white bg-blue-900 rounded-lg hover:bg-blue-800 shadow-sm disabled:opacity-50"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign in to portal</span>
                </button>
              </form>
            </div>

            <div className="pt-5 mt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-600">
                Or connect live cloud account:
              </span>
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap"
              >
                <span>{signingIn ? 'Connecting...' : 'Sign in with Google'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>

          {/* Right: Individual Role Login */}
          <motion.div
            id="individual-logins"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: 0.05 }}
            className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between shadow-xs"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-blue-900" />
                  <h2 className="text-base font-bold text-slate-900">
                    Individual role login
                  </h2>
                </div>
                <span className="font-mono text-xs font-bold text-blue-950 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-md">
                  Demo pass: demo123
                </span>
              </div>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg max-h-[340px] overflow-y-auto">
                {loginAccounts.map((acc) => {
                  const def = ROLE_DEFINITIONS[acc.role];
                  return (
                    <div
                      key={acc.uid}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 interactive-row"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">
                          {def.label} · {acc.departmentCode}
                        </p>
                        <p className="text-xs font-medium text-slate-600 mt-0.5">
                          {acc.displayName} ·{' '}
                          <span className="font-mono font-semibold text-blue-900">{acc.email}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIdentifier(acc.email);
                            setPassword(acc.password);
                            setSelectedDept(acc.departmentCode || 'IT');
                          }}
                          className="px-3 py-1.5 text-xs font-bold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
                        >
                          Fill
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onQuickDemoLogin(acc, acc.departmentCode || selectedDept)
                          }
                          className="px-3.5 py-1.5 text-xs font-bold text-white bg-slate-900 rounded-lg hover:bg-blue-900 whitespace-nowrap"
                        >
                          Login as {def.shortLabel}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-3.5 mt-5 highlight-blue rounded-lg text-xs font-semibold">
              Admins can create additional faculty and staff accounts inside Academic setup or Settings → Faculty &amp; staff.
            </div>
          </motion.div>
        </section>

        {/* Role Overview */}
        <section id="roles" className="space-y-5">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">
              Role-based access &amp; department scoping
            </h2>
            <p className="text-sm font-medium text-slate-600 mt-1">
              Each role sees only permitted modules and department-scoped subjects.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {ROLE_ORDER.map((r) => {
              const def = ROLE_DEFINITIONS[r];
              return (
                <div
                  key={r}
                  className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between interactive-card"
                >
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {def.label}
                    </h3>
                    <p className="text-xs font-medium text-slate-600 mt-1 leading-relaxed">
                      {def.summary}
                    </p>
                    <ul className="mt-4 space-y-2">
                      {def.permissions.slice(0, 3).map((perm) => (
                        <li
                          key={perm}
                          className="flex items-start gap-2 text-xs font-medium text-slate-800"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                          <span>{perm}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="pt-4 mt-4 border-t border-slate-200 text-xs font-semibold text-slate-600">
                    {def.restrictions[0]}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
