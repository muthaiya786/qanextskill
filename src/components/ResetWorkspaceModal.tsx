import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Database,
  Eraser,
  FileX2,
  RotateCcw,
  X,
} from 'lucide-react';

export type ResetMode = 'scratch' | 'papers_only' | 'starter';

interface ResetWorkspaceModalProps {
  open: boolean;
  resetting: boolean;
  counts: {
    subjects: number;
    questions: number;
    blueprints: number;
    papers: number;
  };
  onClose: () => void;
  onConfirmReset: (mode: ResetMode) => Promise<void>;
}

export function ResetWorkspaceModal({
  open,
  resetting,
  counts,
  onClose,
  onConfirmReset,
}: ResetWorkspaceModalProps) {
  const [selectedMode, setSelectedMode] = useState<ResetMode>('scratch');

  if (!open) return null;

  const options: Array<{
    mode: ResetMode;
    title: string;
    description: string;
    impact: string;
    icon: React.ReactNode;
    accent: string;
  }> = [
    {
      mode: 'scratch',
      title: 'Start from scratch (Blank workspace)',
      description:
        'Clears all subjects, syllabi, question bank items, paper patterns, and generated papers so you can create your own setup cleanly from zero.',
      impact: 'Keeps departments and staff accounts intact so you stay signed in.',
      icon: <Eraser className="w-5 h-5 text-red-700" />,
      accent: 'border-red-300 bg-red-50/70',
    },
    {
      mode: 'papers_only',
      title: 'Clear generated papers only',
      description:
        'Deletes all generated, submitted, and approved question papers and resets question usage counts back to 0.',
      impact: 'Keeps all subjects, syllabi, patterns, and question bank items.',
      icon: <FileX2 className="w-5 h-5 text-amber-800" />,
      accent: 'border-amber-300 bg-amber-50/70',
    },
    {
      mode: 'starter',
      title: 'Restore default starter catalog',
      description:
        'Reloads the full Hindustan College multi-department starter catalog with 16 subjects (IT, CS, CM, MA, LN), patterns, and starter questions.',
      impact: 'Replaces current workspace items with fresh sample starter data.',
      icon: <Database className="w-5 h-5 text-blue-900" />,
      accent: 'border-blue-300 bg-blue-50/70',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        className="bg-white border border-slate-200 rounded-xl max-w-xl w-full p-6 space-y-5 my-8 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 shrink-0">
              <RotateCcw className="w-5 h-5 text-amber-900" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Reset workspace
              </h2>
              <p className="text-xs font-medium text-slate-600 mt-0.5">
                Choose whether to start fresh from scratch, clear papers only, or restore starter data.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={resetting}
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg border border-slate-200"
            aria-label="Close reset dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Current workspace summary */}
        <div className="grid grid-cols-4 gap-2.5 bg-slate-50 border border-slate-200 rounded-lg p-3 text-center">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Subjects
            </p>
            <p className="text-base font-extrabold text-slate-900 font-mono tabular-nums">
              {counts.subjects}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Patterns
            </p>
            <p className="text-base font-extrabold text-slate-900 font-mono tabular-nums">
              {counts.blueprints}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Questions
            </p>
            <p className="text-base font-extrabold text-slate-900 font-mono tabular-nums">
              {counts.questions}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Papers
            </p>
            <p className="text-base font-extrabold text-slate-900 font-mono tabular-nums">
              {counts.papers}
            </p>
          </div>
        </div>

        {/* Reset choices */}
        <div className="space-y-3">
          {options.map((opt) => {
            const active = selectedMode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                disabled={resetting}
                onClick={() => setSelectedMode(opt.mode)}
                className={`interactive-card w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3.5 ${
                  active
                    ? `${opt.accent} ring-2 ring-blue-900/20`
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="mt-0.5 shrink-0">{opt.icon}</div>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-extrabold text-slate-900">
                      {opt.title}
                    </p>
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        active ? 'border-blue-900 bg-blue-900' : 'border-slate-300 bg-white'
                      }`}
                    >
                      {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-700 mt-1 leading-relaxed">
                    {opt.description}
                  </p>
                  <p className="text-[11px] font-bold text-slate-600 mt-1.5">
                    {opt.impact}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="highlight-amber p-3 rounded-lg text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
          <span className="font-semibold">
            {selectedMode === 'scratch'
              ? 'This will empty your current subjects, patterns, questions, and papers so you can build cleanly from scratch.'
              : selectedMode === 'papers_only'
                ? 'All generated and approved papers will be removed while keeping your question bank and patterns.'
                : 'Current changes will be replaced with the default Hindustan College multi-department catalog.'}
          </span>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
          <button
            type="button"
            disabled={resetting}
            onClick={onClose}
            className="px-4 py-2 text-sm font-bold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={resetting}
            onClick={() => onConfirmReset(selectedMode)}
            className={`inline-flex items-center gap-2 px-5 py-2 text-sm font-bold text-white rounded-lg shadow-sm disabled:opacity-60 ${
              selectedMode === 'scratch'
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-blue-900 hover:bg-blue-800'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>
              {resetting
                ? 'Resetting...'
                : selectedMode === 'scratch'
                  ? 'Clear & start from scratch'
                  : selectedMode === 'papers_only'
                    ? 'Clear generated papers'
                    : 'Restore starter catalog'}
            </span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}
