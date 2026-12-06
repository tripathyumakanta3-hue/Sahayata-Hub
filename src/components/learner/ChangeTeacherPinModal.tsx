import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, RotateCcw, X } from 'lucide-react';
import type { Language } from '../../types';
import {
  DEFAULT_TEACHER_PIN,
  isUsingDefaultTeacherPin,
  isValidTeacherPin,
  resetTeacherPinToDefault,
  saveCustomTeacherPinDetailed,
  verifyTeacherPin,
} from '../../utils/teacherPinStorage';

interface ChangeTeacherPinModalProps {
  open: boolean;
  lang: Language;
  onClose: () => void;
  onPinUpdated: (message: string) => void;
}

export function ChangeTeacherPinModal({
  open,
  lang,
  onClose,
  onPinUpdated,
}: ChangeTeacherPinModalProps) {
  const isOr = lang === 'or';
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showDigits, setShowDigits] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const isDefault = open ? isUsingDefaultTeacherPin() : true;

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearCloseTimer();
    if (open) {
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setShowDigits(false);
      setError(null);
      setSavedNotice(null);
    }
    return () => {
      clearCloseTimer();
    };
  }, [open, clearCloseTimer]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        clearCloseTimer();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, clearCloseTimer]);

  if (!open) return null;

  const sanitizePin = (raw: string) => raw.replace(/\D/g, '').slice(0, 4);

  const handleCloseSafe = () => {
    clearCloseTimer();
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);

    try {
      if (!verifyTeacherPin(currentPin)) {
        setError(
          isOr
            ? 'ବର୍ତ୍ତମାନର PIN ଭୁଲ୍ ଅଛି। ଦୟାକରି ସଠିକ୍ ୪-ଅଙ୍କ PIN ଦିଅନ୍ତୁ।'
            : 'Current PIN is incorrect. Please enter your active 4-digit PIN.'
        );
        return;
      }

      if (!isValidTeacherPin(newPin)) {
        setError(
          isOr
            ? 'ନୂତନ PIN ଠିକ୍ ୪ଟି ସଂଖ୍ୟା ହେବା ଆବଶ୍ୟକ।'
            : 'New PIN must be exactly 4 numeric digits.'
        );
        return;
      }

      if (newPin !== confirmPin) {
        setError(
          isOr
            ? 'ନୂତନ PIN ଏବଂ ନିଶ୍ଚିତ PIN ମେଳ ଖାଉନାହିଁ।'
            : 'New PIN and confirmation PIN do not match.'
        );
        return;
      }

      const result = saveCustomTeacherPinDetailed(newPin);
      if (!result.saved) {
        setError(
          isOr
            ? 'PIN ସଂରକ୍ଷଣ କରିହେଲା ନାହିଁ। ପୁନଃ ଚେଷ୍ଟା କରନ୍ତୁ।'
            : 'Could not save PIN on this device. Please try again.'
        );
        return;
      }

      const msg = result.persistedToDevice
        ? isOr
          ? 'ଶିକ୍ଷକ PIN ସଫଳତାର ସହିତ ଅପଡେଟ୍ ହୋଇଛି।'
          : 'Teacher PIN updated successfully.'
        : isOr
        ? 'ଶିକ୍ଷକ PIN ଏହି ସେସନ୍ ପାଇଁ ଅପଡେଟ୍ ହୋଇଛି।'
        : 'Teacher PIN updated for this session.';
      setSavedNotice(msg);
      onPinUpdated(msg);
      clearCloseTimer();
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        onClose();
      }, 600);
    } catch {
      setError(
        isOr
          ? 'PIN ଅପଡେଟ୍ କରିବାରେ ତ୍ରୁଟି ହେଲା। ପୁନଃ ଚେଷ୍ଟା କରନ୍ତୁ।'
          : 'Unexpected error updating PIN. Please try again.'
      );
    }
  };

  const handleResetDemo = () => {
    try {
      resetTeacherPinToDefault();
      const msg = isOr
        ? `ଶିକ୍ଷକ PIN ପୁନଃ ଡେମୋ PIN (${DEFAULT_TEACHER_PIN}) କୁ ସେଟ୍ ହୋଇଛି।`
        : `Teacher PIN reset to Demo PIN (${DEFAULT_TEACHER_PIN}).`;
      setSavedNotice(msg);
      onPinUpdated(msg);
      clearCloseTimer();
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        onClose();
      }, 600);
    } catch {
      setError(
        isOr
          ? 'ଡେମୋ PIN ପୁନଃସେଟ୍ କରିହେଲା ନାହିଁ।'
          : 'Could not reset PIN right now. Please try again.'
      );
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-teacher-pin-title"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs app-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCloseSafe();
      }}
    >
      <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden app-sheet-enter">
        <div className="px-6 pt-5 pb-4 flex items-start justify-between gap-3 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-indigo-700 text-white inline-flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <h2
                id="change-teacher-pin-title"
                className="text-lg font-extrabold tracking-tight text-slate-950 leading-tight"
              >
                {isOr ? 'ଶିକ୍ଷକ PIN ବଦଳାନ୍ତୁ' : 'Change Teacher PIN'}
              </h2>
              <p className="text-xs font-medium text-slate-600 mt-0.5">
                {isOr
                  ? 'ଏହି ଡିଭାଇସ୍‌ରେ ଶିକ୍ଷକ ପୋର୍ଟାଲ୍ ପାଇଁ ୪-ଅଙ୍କ PIN ସେଟ୍ କରନ୍ତୁ'
                  : 'Set a custom 4-digit PIN for the Teacher Portal on this device'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseSafe}
            aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}
            className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-950 inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={2.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {isDefault
                ? isOr
                  ? `ବର୍ତ୍ତମାନ ଡେମୋ PIN: ${DEFAULT_TEACHER_PIN}`
                  : `Currently using Demo PIN: ${DEFAULT_TEACHER_PIN}`
                : isOr
                ? 'କଷ୍ଟମ୍ ଶିକ୍ଷକ PIN ସକ୍ରିୟ'
                : 'Custom Teacher PIN active'}
            </span>
            <button
              type="button"
              onClick={() => setShowDigits((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-800 hover:text-indigo-950 cursor-pointer"
            >
              {showDigits ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showDigits ? (isOr ? 'ଲୁଚାନ୍ତୁ' : 'Hide') : isOr ? 'ଦେଖନ୍ତୁ' : 'Show'}</span>
            </button>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="block text-xs font-bold text-slate-700">
                {isOr ? 'ବର୍ତ୍ତମାନର ୪-ଅଙ୍କ PIN' : 'Current 4-digit PIN'}
              </span>
              <input
                type={showDigits ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={currentPin}
                onChange={(e) => {
                  setCurrentPin(sanitizePin(e.target.value));
                  setError(null);
                }}
                placeholder="••••"
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-bold font-mono-tabular tracking-[0.35em] text-slate-950 min-h-[46px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="block text-xs font-bold text-slate-700">
                {isOr ? 'ନୂତନ ୪-ଅଙ୍କ PIN' : 'New 4-digit PIN'}
              </span>
              <input
                type={showDigits ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={4}
                value={newPin}
                onChange={(e) => {
                  setNewPin(sanitizePin(e.target.value));
                  setError(null);
                }}
                placeholder="••••"
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-bold font-mono-tabular tracking-[0.35em] text-slate-950 min-h-[46px]"
              />
            </label>

            <label className="block space-y-1">
              <span className="block text-xs font-bold text-slate-700">
                {isOr ? 'ନୂତନ PIN ପୁନଃ ଲେଖନ୍ତୁ' : 'Confirm New 4-digit PIN'}
              </span>
              <input
                type={showDigits ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={4}
                value={confirmPin}
                onChange={(e) => {
                  setConfirmPin(sanitizePin(e.target.value));
                  setError(null);
                }}
                placeholder="••••"
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-bold font-mono-tabular tracking-[0.35em] text-slate-950 min-h-[46px]"
              />
            </label>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 flex items-start gap-2 text-red-900"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span className="text-xs sm:text-sm font-semibold">{error}</span>
            </div>
          )}

          {savedNotice && (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 flex items-start gap-2 text-emerald-900"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span className="text-xs sm:text-sm font-semibold">{savedNotice}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleCloseSafe}
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[44px] whitespace-nowrap"
            >
              {isOr ? 'ବାତିଲ୍' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer min-h-[44px] whitespace-nowrap"
            >
              {isOr ? 'PIN ସଂରକ୍ଷଣ କରନ୍ତୁ' : 'Save New PIN'}
            </button>
          </div>

          {!isDefault && (
            <div className="pt-3 border-t border-slate-100 flex justify-center">
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-950 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {isOr
                    ? `ଡେମୋ PIN (${DEFAULT_TEACHER_PIN}) କୁ ଫେରାନ୍ତୁ`
                    : `Reset to Demo PIN (${DEFAULT_TEACHER_PIN})`}
                </span>
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
}
