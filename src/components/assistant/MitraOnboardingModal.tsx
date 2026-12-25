import { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronLeft,
  Presentation,
  Sparkles,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import type { RbacRole } from '../../context/AuthRbacContext';

export const MITRA_ONBOARDING_STORAGE_KEY = 'sahayata_mitra_onboarding_v2';

interface MitraOnboardingModalProps {
  open: boolean;
  lang: Language;
  currentRole?: RbacRole;
  onComplete: (chosenRole?: RbacRole) => void;
  onDismiss: () => void;
}

interface TutorialStep {
  title: string;
  body: string;
  actionHint: string;
}

export function MitraOnboardingModal({
  open,
  lang,
  onComplete,
  onDismiss,
}: MitraOnboardingModalProps) {
  const isOr = lang === 'or';
  const [stepIdx, setStepIdx] = useState(0);

  if (!open) return null;

  const steps: TutorialStep[] = [
    {
      title: isOr
        ? 'ବିଦ୍ୟାଳୟ ସେଟଅପ୍ — ଏକକ ଉତ୍ସ'
        : 'School Setup — Single Source of Truth',
      body: isOr
        ? 'ଆପଣଙ୍କ ବିଦ୍ୟାଳୟର ନାମ, ଶ୍ରେଣୀ ସଂଖ୍ୟା ଓ ଛାତ୍ର ତାଲିକା ଥରେ ସେଟ୍ କରନ୍ତୁ। ପ୍ରତ୍ୟେକ ପରିବର୍ତ୍ତନ ଆପଣଙ୍କ ବିଦ୍ୟାଳୟର ସମସ୍ତ ଶିକ୍ଷକଙ୍କ ପାଖରେ ତୁରନ୍ତ ସିଙ୍କ୍ ହୁଏ।'
        : 'Configure your school name, total classes, and class-wise student rosters once in School Setup. Every edit and deletion propagates in real time across every teacher at your school.',
      actionHint: isOr ? 'ମୁଖ୍ୟ ମେନୁ → ବିଦ୍ୟାଳୟ ସେଟଅପ୍' : 'Primary Tab → School Setup',
    },
    {
      title: isOr
        ? 'ମଧ୍ୟାହ୍ନ ଭୋଜନ (MDM) ଦୈନିକ ଉପସ୍ଥାନ'
        : 'MDM Manual Daily Attendance',
      body: isOr
        ? 'MDM ରେ ବାଲ୍‌ବାଟିକା, ପ୍ରାଥମିକ, ଉଚ୍ଚ ପ୍ରାଥମିକ ଓ ମାଧ୍ୟମିକ ସ୍ତରର ଦୈନିକ ଉପସ୍ଥାନ ସିଧାସଳଖ ମାନୁଆଲ୍ ଭାବରେ ଭରନ୍ତୁ। ଛୁଟି ଦିନ ପାଇଁ Holiday ଟଗଲ୍ ବ୍ୟବହାର କରନ୍ତୁ।'
        : 'Enter daily attendance manually in MDM across Balvatika, Primary, Upper Primary, and Secondary categories with automatic date reset and Holiday toggle switches.',
      actionHint: isOr ? 'ଶିକ୍ଷକ ଓ କାର୍ଯ୍ୟାଳୟ → MDM ରାସନ୍' : 'Teachers & Office → MDM Ration',
    },
    {
      title: isOr
        ? 'OMR, ମୂଲ୍ୟାଙ୍କନ, ପ୍ରଗତି ପତ୍ର ଓ ବିକଳ୍ପ ଶ୍ରେଣୀ'
        : 'OMR, Evaluations, Progress Cards & Substitutions',
      body: isOr
        ? 'ଏକକ ଛାତ୍ର ତାଲିକାରୁ OMR ସ୍କାନିଂ, ବିଷୟ ମୂଲ୍ୟାଙ୍କନ, ପ୍ରଗତି ପତ୍ର ଓ ଏକାଧିକ ଅନୁପସ୍ଥିତ ଶିକ୍ଷକଙ୍କ ପାଇଁ ବିକଳ୍ପ ଶ୍ରେଣୀ ଯୋଜନା କରନ୍ତୁ।'
        : 'Run OMR scanning, subjective evaluations, progress cards, timetables, and multi-select substitution class plans straight from your shared school database.',
      actionHint: isOr ? 'ଶିକ୍ଷକ ଓ କାର୍ଯ୍ୟାଳୟ → OMR / ପ୍ରଗତି ପତ୍ର / ବିକଳ୍ପ ଶ୍ରେଣୀ' : 'Teachers & Office → OMR / Progress Cards / Substitution',
    },
  ];

  const current = steps[stepIdx];
  const isLast = stepIdx === steps.length - 1;

  const finish = () => {
    try {
      localStorage.setItem(MITRA_ONBOARDING_STORAGE_KEY, 'done');
    } catch {
      // ignore storage errors
    }
    onComplete('teacher');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sahayak AI Workspace Guide"
    >
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-br from-teal-800 to-emerald-700 text-white px-6 py-5 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-2xl bg-white/15 inline-flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-amber-200" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold leading-tight">
                {isOr ? 'ସହାୟକ AI ଗାଇଡ୍' : 'Sahayak AI Quick Guide'}
              </h2>
              <p className="text-xs text-teal-100 mt-0.5">
                {isOr
                  ? 'ଶିକ୍ଷକ ଓ କାର୍ଯ୍ୟାଳୟ ପରିଚାଳନା'
                  : 'Teachers & Office Management Workspace'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              try {
                localStorage.setItem(MITRA_ONBOARDING_STORAGE_KEY, 'done');
              } catch {
                // ignore
              }
              onDismiss();
            }}
            aria-label="Close guide"
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {steps.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all ${
                    i === stepIdx ? 'w-7 bg-teal-700' : 'w-2 bg-slate-200 dark:bg-slate-700'
                  }`}
                />
              ))}
            </div>
            <span className="text-[11px] font-bold text-slate-500">
              Step {stepIdx + 1} of {steps.length}
            </span>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-teal-800 dark:text-teal-300">
              {stepIdx === 0 ? (
                <Building2 className="w-5 h-5" />
              ) : (
                <Presentation className="w-5 h-5" />
              )}
              <h3 className="text-base font-extrabold text-slate-950 dark:text-white">
                {current.title}
              </h3>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {current.body}
            </p>
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 px-3 py-1.5 text-xs font-bold text-teal-800 dark:text-teal-300">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{current.actionHint}</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              disabled={stepIdx === 0}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </button>

            <button
              type="button"
              onClick={() => (isLast ? finish() : setStepIdx((i) => i + 1))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white px-5 py-2.5 text-xs font-bold cursor-pointer"
            >
              <span>{isLast ? 'Start Managing School' : 'Next Tip'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
