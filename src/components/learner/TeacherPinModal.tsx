import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Delete, Lock, ShieldCheck, X } from 'lucide-react';
import type { Language } from '../../types';
import {
  DEFAULT_TEACHER_PIN,
  isUsingDefaultTeacherPin,
  setTeacherPortalUnlockedInSession,
  verifyTeacherPin,
} from '../../utils/teacherPinStorage';

interface TeacherPinModalProps {
  open: boolean;
  lang: Language;
  onSuccess: () => void;
  onCancel: () => void;
}

const KEYPAD_ROWS: ReadonlyArray<ReadonlyArray<string>> = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['clear', '0', 'backspace'],
];

export function TeacherPinModal({
  open,
  lang,
  onSuccess,
  onCancel,
}: TeacherPinModalProps) {
  const isOr = lang === 'or';
  const [digits, setDigits] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState<number>(0);
  const [verifying, setVerifying] = useState<boolean>(false);
  const verifyTimerRef = useRef<number | null>(null);

  const usingDefaultPin = open ? isUsingDefaultTeacherPin() : true;

  const clearTimer = () => {
    if (verifyTimerRef.current !== null) {
      window.clearTimeout(verifyTimerRef.current);
      verifyTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (open) {
      setDigits('');
      setErrorMessage(null);
      setVerifying(false);
    }
    return () => {
      clearTimer();
    };
  }, [open]);

  const submitPin = useCallback(
    (candidate: string) => {
      if (candidate.length !== 4) return;
      setVerifying(true);
      clearTimer();

      verifyTimerRef.current = window.setTimeout(() => {
        if (verifyTeacherPin(candidate)) {
          setTeacherPortalUnlockedInSession(true);
          setErrorMessage(null);
          setDigits('');
          setVerifying(false);
          onSuccess();
        } else {
          setErrorMessage(
            isOr
              ? 'ଭୁଲ୍ PIN। ଛାତ୍ର ପ୍ରବେଶ ନିଷିଦ୍ଧ। (Incorrect PIN. Student access restricted.)'
              : 'Incorrect PIN. Student access restricted.'
          );
          setShakeCount((c) => c + 1);
          setDigits('');
          setVerifying(false);
        }
      }, 130);
    },
    [isOr, onSuccess]
  );

  const handleDigitInput = useCallback(
    (digit: string) => {
      if (verifying) return;
      setErrorMessage(null);
      setDigits((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        if (next.length === 4) {
          submitPin(next);
        }
        return next;
      });
    },
    [submitPin, verifying]
  );

  const handleBackspace = useCallback(() => {
    if (verifying) return;
    setDigits((prev) => prev.slice(0, -1));
  }, [verifying]);

  const handleClear = useCallback(() => {
    if (verifying) return;
    setDigits('');
    setErrorMessage(null);
  }, [verifying]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
        return;
      }
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        handleDigitInput(event.key);
        return;
      }
      if (event.key === 'Backspace') {
        event.preventDefault();
        handleBackspace();
        return;
      }
      if (event.key === 'Delete') {
        event.preventDefault();
        handleClear();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onCancel, handleDigitInput, handleBackspace, handleClear]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="teacher-pin-modal-title"
      aria-describedby="teacher-pin-modal-desc"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs app-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden app-sheet-enter">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-3 border-b border-slate-100">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-slate-950 text-white inline-flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" strokeWidth={2.3} />
            </span>
            <div className="min-w-0">
              <h2
                id="teacher-pin-modal-title"
                className="text-lg font-extrabold tracking-tight text-slate-950 leading-tight"
              >
                {isOr ? 'ଶିକ୍ଷକ ପୋର୍ଟାଲ୍ PIN ଲକ୍' : 'Teacher Portal Lock'}
              </h2>
              <p
                id="teacher-pin-modal-desc"
                className="text-xs font-medium text-slate-600 mt-0.5 leading-snug"
              >
                {isOr
                  ? 'ଶିକ୍ଷକ ସାଧନ ଖୋଲିବା ପାଇଁ ୪-ଅଙ୍କ PIN ଦିଅନ୍ତୁ'
                  : 'Enter 4-digit Teacher PIN to unlock teacher tools'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}
            className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-950 inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={2.5} />
          </button>
        </div>

        {/* PIN Slots + Feedback + Numeric Keypad */}
        <div className="px-6 py-5 space-y-5">
          {/* 4-Digit PIN Indicator */}
          <div className="space-y-3">
            <div
              key={shakeCount}
              aria-label={
                isOr
                  ? `ଦାଖଲ ହୋଇଥିବା ଅଙ୍କ: ${digits.length} / 4`
                  : `Entered digits: ${digits.length} of 4`
              }
              className={`flex items-center justify-center gap-3 ${
                shakeCount > 0 && errorMessage ? 'animate-pin-shake' : ''
              }`}
            >
              {[0, 1, 2, 3].map((slot) => {
                const isFilled = slot < digits.length;
                const isActive = slot === digits.length && !verifying;
                return (
                  <div
                    key={slot}
                    className={`w-13 h-14 rounded-2xl border-2 flex items-center justify-center transition-colors ${
                      errorMessage
                        ? 'border-red-500 bg-red-50/70'
                        : isFilled
                        ? 'border-slate-950 bg-slate-950 text-white'
                        : isActive
                        ? 'border-indigo-600 bg-indigo-50/40'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    {isFilled ? (
                      <span
                        aria-hidden="true"
                        className="w-3 h-3 rounded-full bg-white"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={`w-2 h-2 rounded-full ${
                          isActive ? 'bg-indigo-400' : 'bg-slate-300'
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Clear Error Banner */}
            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 flex items-start gap-2.5 text-red-900"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" strokeWidth={2.4} />
                <span className="text-xs sm:text-sm font-semibold leading-snug">
                  {errorMessage}
                </span>
              </div>
            )}
          </div>

          {/* Numeric Keypad (3x4 Grid) */}
          <div
            role="group"
            aria-label={isOr ? 'ସଂଖ୍ୟା କିପ୍ୟାଡ୍' : 'Numeric keypad'}
            className="grid grid-cols-3 gap-2.5"
          >
            {KEYPAD_ROWS.flat().map((key) => {
              if (key === 'clear') {
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={verifying || digits.length === 0}
                    onClick={handleClear}
                    className="app-tactile min-h-[54px] rounded-2xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-950 disabled:opacity-45 text-sm font-bold cursor-pointer disabled:cursor-not-allowed"
                  >
                    {isOr ? 'ସଫା' : 'Clear'}
                  </button>
                );
              }
              if (key === 'backspace') {
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={verifying || digits.length === 0}
                    onClick={handleBackspace}
                    aria-label={isOr ? 'ଶେଷ ଅଙ୍କ ଲିଭାନ୍ତୁ' : 'Backspace'}
                    className="app-tactile min-h-[54px] rounded-2xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-950 disabled:opacity-45 inline-flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Delete className="w-5 h-5" strokeWidth={2.2} />
                  </button>
                );
              }
              return (
                <button
                  key={key}
                  type="button"
                  disabled={verifying}
                  onClick={() => handleDigitInput(key)}
                  className="app-tactile min-h-[54px] rounded-2xl border border-slate-200 bg-white text-slate-950 hover:bg-slate-50 hover:border-slate-300 active:bg-slate-950 active:text-white text-xl font-extrabold font-mono-tabular shadow-2xs cursor-pointer disabled:opacity-60"
                >
                  {key}
                </button>
              );
            })}
          </div>

          {/* Footer: Demo Hint + Stay on Student Portal Action */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              {usingDefaultPin ? (
                <span className="font-medium">
                  {isOr ? 'ଡେମୋ PIN:' : 'Demo PIN:'}{' '}
                  <strong className="font-mono-tabular font-bold text-slate-700">
                    {DEFAULT_TEACHER_PIN}
                  </strong>
                </span>
              ) : (
                <span className="font-medium">
                  {isOr
                    ? 'କଷ୍ଟମ୍ ଶିକ୍ଷକ PIN ସକ୍ରିୟ ଅଛି'
                    : 'Custom Teacher PIN active'}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onCancel}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs sm:text-sm font-bold text-slate-700 hover:text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isOr ? 'ଛାତ୍ର ପୋର୍ଟାଲ୍‌ରେ ରହନ୍ତୁ' : 'Return to Student Portal'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
