import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  LogIn,
} from 'lucide-react';
import { DEMO_ACCOUNTS, type DemoAccount } from '../lib/demoData';
import { ROLE_DEFINITIONS } from '../lib/rbac';
import type { UserRole } from '../types/qapgs';

interface LoginScreenProps {
  onDemoLogin: (identifier: string, password: string) => void;
  onQuickDemoLogin: (account: DemoAccount) => void;
  onGoogleSignIn: () => void;
  signingIn: boolean;
  error: string | null;
}

const ROLE_ORDER: UserRole[] = ['admin', 'hod', 'faculty', 'exam_cell'];

export function LoginScreen({
  onDemoLogin,
  onQuickDemoLogin,
  onGoogleSignIn,
  signingIn,
  error,
}: LoginScreenProps) {
  const [identifier, setIdentifier] = useState('admin@hindustan.edu');
  const [password, setPassword] = useState('demo123');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onDemoLogin(identifier, password);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Hindustan IT · QAPGS
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#demo-credentials"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Demo Credentials
            </a>
            <a
              href="#roles"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Role Matrix
            </a>
          </nav>
          <button
            type="button"
            onClick={() => onQuickDemoLogin(DEMO_ACCOUNTS[0])}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            Quick Demo Login
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-14 space-y-14">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left: Login Form */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-blue-900 mb-2">
                Hindustan College · Department of Information Technology
              </p>
              <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 leading-tight mb-2">
                Staff Examination & Question Paper Portal
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                Sign in with any role demo credential below to explore AI question generation, blueprint composition, HOD approval, and Exam Cell exports.
              </p>

              {error && (
                <div className="mb-4 p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Staff Email or Username
                  </label>
                  <input
                    required
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. faculty@hindustan.edu or faculty"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password
                  </label>
                  <input
                    required
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="demo123"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900/20 focus:border-blue-900"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign In to Demo Portal</span>
                </button>
              </form>
            </div>

            <div className="pt-5 mt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                Or connect live database:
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

          {/* Right: All 4 Role Demo Credentials */}
          <div
            id="demo-credentials"
            className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-blue-900" />
                  <h2 className="text-base font-semibold text-slate-900">
                    Demo Login Credentials (All 4 Roles)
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
                          <span className="font-mono text-slate-700">
                            {acc.email}
                          </span>{' '}
                          (or <span className="font-mono">{acc.username}</span>)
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
                          onClick={() => onQuickDemoLogin(acc)}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                        >
                          Enter
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="text-xs text-slate-500 mt-5 pt-4 border-t border-slate-100">
              Demo sessions include pre-loaded IT courses, blueprints, sample questions, and papers saved locally in your browser.
            </p>
          </div>
        </section>

        {/* Role Matrix */}
        <section id="roles" className="space-y-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              Role-Based Access & Permission Architecture
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Each staff role sees only the modules and records required for their academic responsibility.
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
