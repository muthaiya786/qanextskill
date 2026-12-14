import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  LogIn,
} from 'lucide-react';
import { DEMO_ACCOUNTS, DEPARTMENTS, type DemoAccount } from '../lib/demoData';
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
  const [selectedDept, setSelectedDept] = useState<string>('IT');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLocked) return;
    onDemoLogin(identifier, password, selectedDept);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Hindustan College · QAPGS
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#common-login"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Common login
            </a>
            <a
              href="#demo-credentials"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Demo credentials
            </a>
            <a
              href="#roles"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Role permissions
            </a>
          </nav>
          <button
            type="button"
            onClick={() => onQuickDemoLogin(DEMO_ACCOUNTS[0], selectedDept)}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            Quick demo login
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-14 space-y-12">
        {logoutMessage && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-sm text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{logoutMessage}</span>
          </div>
        )}

        <section
          id="common-login"
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch"
        >
          {/* Left: Unified Common Login Card */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-blue-900 mb-2">
                Hindustan College · Common Staff &amp; Exam Portal
              </p>
              <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 leading-tight mb-2">
                Sign in to QAPGS
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                Common login for Admin, HOD, Faculty, and Exam Cell. Choose your department and sign in with your staff credentials or demo account.
              </p>

              {isLocked && (
                <div className="mb-4 p-3.5 text-sm text-red-900 bg-red-50 border border-red-200 rounded-lg flex items-start justify-between gap-3">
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
                      className="text-xs font-semibold underline shrink-0"
                    >
                      Unlock
                    </button>
                  )}
                </div>
              )}

              {error && !isLocked && (
                <div className="mb-4 p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
                  {error} ({5 - failedAttempts} attempt(s) remaining before lockout)
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Department
                  </label>
                  <select
                    value={selectedDept}
                    onChange={(e) => setSelectedDept(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-white text-slate-900"
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept.code} value={dept.code}>
                        {dept.code} — {dept.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Staff email or username
                  </label>
                  <input
                    required
                    disabled={isLocked}
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. faculty@hindustan.edu"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password
                  </label>
                  <input
                    required
                    disabled={isLocked}
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="demo123"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg disabled:bg-slate-100"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLocked}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors disabled:opacity-50"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Login</span>
                </button>
              </form>
            </div>

            <div className="pt-5 mt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                Or connect live cloud account:
              </span>
              <button
                type="button"
                onClick={onGoogleSignIn}
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
              >
                <span>{signingIn ? 'Connecting...' : 'Sign in with Google'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Right: Demo Credentials for all 4 roles */}
          <div
            id="demo-credentials"
            className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-blue-900" />
                  <h2 className="text-base font-semibold text-slate-900">
                    Demo logins (all 4 roles)
                  </h2>
                </div>
                <span className="font-mono text-xs text-slate-500">
                  Password: demo123
                </span>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {DEMO_ACCOUNTS.map((acc) => {
                  const def = ROLE_DEFINITIONS[acc.role];
                  return (
                    <div
                      key={acc.uid}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">
                          {def.label}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {acc.displayName} ·{' '}
                          <span className="font-mono text-slate-700">{acc.email}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIdentifier(acc.email);
                            setPassword(acc.password);
                          }}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-white whitespace-nowrap"
                        >
                          Fill
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickDemoLogin(acc, selectedDept)}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                        >
                          Login
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="text-xs text-slate-500 mt-5 pt-4 border-t border-slate-100">
              Logging out from any role or department returns directly to this common login screen.
            </p>
          </div>
        </section>

        {/* Role Overview */}
        <section id="roles" className="space-y-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              Role-based access &amp; department scoping
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Each role sees only permitted modules and department-scoped subjects.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {ROLE_ORDER.map((r) => {
              const def = ROLE_DEFINITIONS[r];
              return (
                <div
                  key={r}
                  className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {def.label}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      {def.summary}
                    </p>
                    <ul className="mt-4 space-y-2">
                      {def.permissions.slice(0, 3).map((perm) => (
                        <li
                          key={perm}
                          className="flex items-start gap-2 text-xs text-slate-700"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                          <span>{perm}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="pt-4 mt-4 border-t border-slate-100 text-xs text-slate-500">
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
