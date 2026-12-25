import React, { useState } from 'react';
import { Lock, ShieldCheck, KeyRound, Delete, ArrowLeft } from 'lucide-react';
import type { Language } from '../../types';
import {
  hasTeacherPinConfigured,
  isValidFourDigitPin,
  saveTeacherPin,
  verifyTeacherPin,
} from '../../utils/teacherPin';

interface TeacherPinGateProps {
  lang: Language;
  onUnlocked: () => void;
  onReturnToStudents: () => void;
}

export function TeacherPinGate({
  lang,
  onUnlocked,
  onReturnToStudents,
}: TeacherPinGateProps) {
  const isOr = lang === 'or';
  const [hasPin, setHasPin] = useState<boolean>(() => hasTeacherPinConfigured());
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [setupStep, setSetupStep] = useState<'create' | 'confirm'>('create');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeValue = hasPin
    ? pinInput
    : setupStep === 'create'
      ? pinInput
      : confirmPinInput;

  const setActiveValue = (next: string) => {
    const digitsOnly = next.replace(/\D/g, '').slice(0, 4);
    setErrorMsg(null);
    if (hasPin || setupStep === 'create') {
      setPinInput(digitsOnly);
    } else {
      setConfirmPinInput(digitsOnly);
    }
  };

  const handleDigitClick = (digit: string) => {
    if (activeValue.length >= 4) return;
    const next = `${activeValue}${digit}`;
    setActiveValue(next);
    if (next.length === 4) {
      if (hasPin) {
        if (verifyTeacherPin(next)) {
          onUnlocked();
        } else {
          setErrorMsg(
            isOr
              ? 'ଭୁଲ୍ ୪-ଅଙ୍କ PIN। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।'
              : 'Incorrect 4-digit PIN. Please try again.'
          );
          setPinInput('');
        }
      } else if (setupStep === 'create') {
        setSetupStep('confirm');
      } else {
        if (next === pinInput) {
          saveTeacherPin(next);
          setHasPin(true);
          onUnlocked();
        } else {
          setErrorMsg(
            isOr
              ? 'PIN ମେଳ ଖାଉନାହିଁ। ଦୟାକରି ପୁଣି ୪-ଅଙ୍କ PIN ସେଟ୍ କରନ୍ତୁ।'
              : 'PINs did not match. Please enter your 4-digit PIN again.'
          );
          setPinInput('');
          setConfirmPinInput('');
          setSetupStep('create');
        }
      }
    }
  };

  const handleBackspace = () => {
    setErrorMsg(null);
    setActiveValue(activeValue.slice(0, -1));
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidFourDigitPin(activeValue)) {
      setErrorMsg(
        isOr ? 'ଦୟାକରି ୪ଟି ଅଙ୍କ ଦିଅନ୍ତୁ।' : 'Please enter all 4 digits.'
      );
      return;
    }

    if (hasPin) {
      if (verifyTeacherPin(activeValue)) {
        onUnlocked();
      } else {
        setErrorMsg(
          isOr
            ? 'ଭୁଲ୍ ୪-ଅଙ୍କ PIN। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।'
            : 'Incorrect 4-digit PIN. Please try again.'
        );
        setPinInput('');
      }
      return;
    }

    if (setupStep === 'create') {
      setSetupStep('confirm');
      return;
    }

    if (confirmPinInput === pinInput) {
      saveTeacherPin(confirmPinInput);
      setHasPin(true);
      onUnlocked();
    } else {
      setErrorMsg(
        isOr
          ? 'PIN ମେଳ ଖାଉନାହିଁ। ଦୟାକରି ପୁଣି ୪-ଅଙ୍କ PIN ସେଟ୍ କରନ୍ତୁ।'
          : 'PINs did not match. Please start again.'
      );
      setPinInput('');
      setConfirmPinInput('');
      setSetupStep('create');
    }
  };

  return (
    <section
      aria-label={isOr ? 'ଶିକ୍ଷକ ପୋର୍ଟାଲ୍ PIN ସୁରକ୍ଷା' : 'Teacher Portal 4-Digit PIN Security'}
      className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 max-w-md mx-auto shadow-sm space-y-6"
    >
      <div className="flex flex-col items-center text-center space-y-2.5">
        <div className="w-14 h-14 rounded-2xl bg-slate-900 text-white inline-flex items-center justify-center">
          {hasPin ? <Lock className="w-6 h-6" /> : <KeyRound className="w-6 h-6" />}
        </div>
        <h2 className="text-xl font-bold text-slate-950 text-balance">
          {hasPin
            ? isOr
              ? 'ଶିକ୍ଷକ ପୋର୍ଟାଲ୍ ଅନଲକ୍ କରନ୍ତୁ'
              : 'Unlock Teacher Portal'
            : setupStep === 'create'
              ? isOr
                ? '୪-ଅଙ୍କ ଶିକ୍ଷକ PIN ସେଟ୍ କରନ୍ତୁ'
                : 'Create 4-Digit Teacher PIN'
              : isOr
                ? 'ଆପଣଙ୍କ ୪-ଅଙ୍କ PIN ନିଶ୍ଚିତ କରନ୍ତୁ'
                : 'Confirm 4-Digit PIN'}
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed max-w-sm">
          {hasPin
            ? isOr
              ? 'ଉପସ୍ଥାନ, OMR, ମାର୍କ, MDM ଏବଂ ସମୟସାରଣୀ ଖୋଲିବା ପାଇଁ ଆପଣଙ୍କ ୪-ଅଙ୍କ PIN ଦିଅନ୍ତୁ।'
              : 'Enter your 4-digit Teacher PIN to access Attendance, OMR, MDM, Timetable, and class records.'
            : setupStep === 'create'
              ? isOr
                ? 'ଶିକ୍ଷକ ସାଧନଗୁଡ଼ିକୁ ସୁରକ୍ଷିତ ରଖିବା ପାଇଁ ଏକ ୪-ଅଙ୍କ PIN ତିଆରି କରନ୍ତୁ। ଆପଣ ଏହାକୁ ସେଟିଂସ୍‌ରେ ବଦଳାଇ ପାରିବେ।'
                : 'Set a 4-digit PIN to protect Teacher Portal tools and student records. You can change it anytime in Settings.'
              : isOr
                ? 'ସେଟ୍ କରିବା ପାଇଁ ସେହି ୪ଟି ଅଙ୍କ ପୁଣିଥରେ ଦିଅନ୍ତୁ।'
                : 'Re-enter the same 4 digits to confirm your Teacher PIN.'}
        </p>
      </div>

      {/* 4-dot visual PIN indicator + keyboard input fallback */}
      <form onSubmit={handleSubmitForm} className="space-y-5">
        <div className="flex items-center justify-center gap-3" aria-hidden="true">
          {[0, 1, 2, 3].map((slot) => {
            const filled = slot < activeValue.length;
            return (
              <div
                key={slot}
                className={`w-12 h-14 rounded-xl border-2 flex items-center justify-center text-2xl font-bold font-mono-tabular transition-colors ${
                  filled
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-300 bg-slate-50 text-slate-400'
                }`}
              >
                {filled ? '•' : ''}
              </div>
            );
          })}
        </div>

        <div className="sr-only">
          <label htmlFor="teacher-pin-direct-input">
            {isOr ? '୪-ଅଙ୍କ PIN' : '4-digit PIN'}
          </label>
          <input
            id="teacher-pin-direct-input"
            type="password"
            inputMode="numeric"
            pattern="\d{4}"
            maxLength={4}
            value={activeValue}
            onChange={(e) => setActiveValue(e.target.value)}
            autoComplete="one-time-code"
          />
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-red-800 text-center"
          >
            {errorMsg}
          </div>
        )}

        {/* Touch-friendly 3x4 keypad (>=48px targets) */}
        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigitClick(digit)}
              className="min-h-[52px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 active:bg-slate-200 text-lg font-bold font-mono-tabular text-slate-950 transition-colors cursor-pointer"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setPinInput('');
              setConfirmPinInput('');
              if (!hasPin) setSetupStep('create');
            }}
            className="min-h-[52px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 transition-colors cursor-pointer"
          >
            {isOr ? 'ସଫା' : 'Clear'}
          </button>
          <button
            type="button"
            onClick={() => handleDigitClick('0')}
            className="min-h-[52px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 active:bg-slate-200 text-lg font-bold font-mono-tabular text-slate-950 transition-colors cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label={isOr ? 'ପଛକୁ କାଟନ୍ତୁ' : 'Backspace'}
            className="min-h-[52px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center justify-center text-slate-700 transition-colors cursor-pointer"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <button
          type="submit"
          className="w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>
            {hasPin
              ? isOr
                ? 'ଶିକ୍ଷକ ପୋର୍ଟାଲ୍ ଖୋଲନ୍ତୁ'
                : 'Unlock Teacher Portal'
              : setupStep === 'create'
                ? isOr
                  ? 'ଆଗକୁ ବଢ଼ନ୍ତୁ'
                  : 'Continue'
                : isOr
                  ? 'PIN ସେଟ୍ କରି ଖୋଲନ୍ତୁ'
                  : 'Save PIN & Unlock'}
          </span>
        </button>
      </form>

      <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onReturnToStudents}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-950 min-h-[44px] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isOr ? 'ଛାତ୍ର ପୋର୍ଟାଲ୍ କୁ ଫେରନ୍ତୁ' : 'Back to Student Portal'}</span>
        </button>
        <span className="text-xs text-slate-500">
          {isOr ? 'ସେଟିଂସ୍‌ରେ PIN ପରିଚାଳନା' : 'Manage PIN in Settings'}
        </span>
      </div>
    </section>
  );
}
