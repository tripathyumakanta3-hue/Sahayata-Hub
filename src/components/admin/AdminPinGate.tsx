import React, { useState } from 'react';
import { Shield, KeyRound, Delete, ArrowLeft, ShieldCheck } from 'lucide-react';
import type { Language } from '../../types';
import {
  hasAdminPinConfigured,
  isValidAdminPin,
  saveAdminPin,
  verifyAdminPin,
} from '../../utils/adminPin';
import { SCHOOL_BRAND } from '../../utils/schoolDataStore';

interface AdminPinGateProps {
  lang: Language;
  onUnlocked: () => void;
  onGoHome: () => void;
}

export function AdminPinGate({ lang, onUnlocked, onGoHome }: AdminPinGateProps) {
  const isOr = lang === 'or';
  const [hasPin, setHasPin] = useState<boolean>(() => hasAdminPinConfigured());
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
        if (verifyAdminPin(next)) {
          onUnlocked();
        } else {
          setErrorMsg(
            isOr
              ? 'ଭୁଲ୍ ପ୍ରଶାସକ PIN। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।'
              : 'Incorrect Admin 4-digit PIN. Please try again.'
          );
          setPinInput('');
        }
      } else if (setupStep === 'create') {
        setSetupStep('confirm');
      } else if (next === pinInput) {
        saveAdminPin(next);
        setHasPin(true);
        onUnlocked();
      } else {
        setErrorMsg(
          isOr
            ? 'PIN ମେଳ ଖାଉନାହିଁ। ଦୟାକରି ପୁଣି ସେଟ୍ କରନ୍ତୁ।'
            : 'Admin PINs did not match. Please try again.'
        );
        setPinInput('');
        setConfirmPinInput('');
        setSetupStep('create');
      }
    }
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAdminPin(activeValue)) {
      setErrorMsg(isOr ? 'ଦୟାକରି ୪ଟି ଅଙ୍କ ଦିଅନ୍ତୁ।' : 'Please enter all 4 digits.');
      return;
    }
    if (hasPin) {
      if (verifyAdminPin(activeValue)) {
        onUnlocked();
      } else {
        setErrorMsg(
          isOr ? 'ଭୁଲ୍ ପ୍ରଶାସକ PIN।' : 'Incorrect Admin 4-digit PIN.'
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
      saveAdminPin(confirmPinInput);
      setHasPin(true);
      onUnlocked();
    } else {
      setErrorMsg(isOr ? 'PIN ମେଳ ଖାଉନାହିଁ।' : 'PINs did not match. Start again.');
      setPinInput('');
      setConfirmPinInput('');
      setSetupStep('create');
    }
  };

  return (
    <section
      aria-label={isOr ? 'ପ୍ରଶାସକ ପୋର୍ଟାଲ୍ PIN ସୁରକ୍ଷା' : 'Administrator Portal Security'}
      className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 max-w-md mx-auto space-y-6"
    >
      <div className="flex flex-col items-center text-center space-y-2.5">
        <div className="w-14 h-14 rounded-2xl bg-[#0F2C59] text-white inline-flex items-center justify-center">
          {hasPin ? <Shield className="w-6 h-6" /> : <KeyRound className="w-6 h-6" />}
        </div>
        <p className="text-xs font-semibold text-[#0F2C59]">
          {isOr ? SCHOOL_BRAND.nameOr : `${SCHOOL_BRAND.nameEn} · ${SCHOOL_BRAND.nameHi}`}
        </p>
        <h2 className="text-xl font-bold text-slate-950 text-balance">
          {hasPin
            ? isOr
              ? 'ପ୍ରଶାସକ ପୋର୍ଟାଲ୍ ଅନଲକ୍ କରନ୍ତୁ'
              : 'Unlock Admin Console'
            : setupStep === 'create'
              ? isOr
                ? '୪-ଅଙ୍କ ପ୍ରଶାସକ PIN ସେଟ୍ କରନ୍ତୁ'
                : 'Create 4-Digit Admin PIN'
              : isOr
                ? 'ପ୍ରଶାସକ PIN ନିଶ୍ଚିତ କରନ୍ତୁ'
                : 'Confirm Admin PIN'}
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed max-w-sm">
          {hasPin
            ? isOr
              ? 'ବିଦ୍ୟାଳୟ ସୂଚନା, ଏକାଡେମିକ୍ କ୍ୟାଲେଣ୍ଡର୍ ଓ ବିଶ୍ଳେଷଣ ଖୋଲିବାକୁ ଆପଣଙ୍କ Admin PIN ଦିଅନ୍ତୁ।'
              : 'Separate administrator lock protecting school-wide notifications, academic calendar, and analytics.'
            : isOr
              ? 'ପ୍ରଧାନଶିକ୍ଷକ/ପ୍ରଶାସକ ପୋର୍ଟାଲ୍ ସୁରକ୍ଷିତ ରଖିବା ପାଇଁ ଏକ ପୃଥକ୍ ୪-ଅଙ୍କ PIN ସେଟ୍ କରନ୍ତୁ।'
              : 'Set a separate 4-digit Principal/Admin PIN to restrict school-wide settings and broadcasts.'}
        </p>
      </div>

      <form onSubmit={handleSubmitForm} className="space-y-5">
        <div className="flex items-center justify-center gap-3" aria-hidden="true">
          {[0, 1, 2, 3].map((slot) => {
            const filled = slot < activeValue.length;
            return (
              <div
                key={slot}
                className={`w-12 h-14 rounded-xl border-2 flex items-center justify-center text-2xl font-bold font-mono-tabular transition-colors ${
                  filled
                    ? 'border-[#0F2C59] bg-[#0F2C59] text-white'
                    : 'border-slate-300 bg-slate-50 text-slate-400'
                }`}
              >
                {filled ? '•' : ''}
              </div>
            );
          })}
        </div>

        <div className="sr-only">
          <label htmlFor="admin-pin-input">Admin 4-digit PIN</label>
          <input
            id="admin-pin-input"
            type="password"
            inputMode="numeric"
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
            className="min-h-[52px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
          >
            {isOr ? 'ସଫା' : 'Clear'}
          </button>
          <button
            type="button"
            onClick={() => handleDigitClick('0')}
            className="min-h-[52px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 active:bg-slate-200 text-lg font-bold font-mono-tabular text-slate-950 cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => setActiveValue(activeValue.slice(0, -1))}
            aria-label="Backspace"
            className="min-h-[52px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center justify-center text-slate-700 cursor-pointer"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <button
          type="submit"
          className="w-full min-h-[48px] rounded-xl bg-[#0F2C59] hover:bg-[#0B2246] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>
            {hasPin
              ? isOr
                ? 'ପ୍ରଶାସକ ପୋର୍ଟାଲ୍ ଖୋଲନ୍ତୁ'
                : 'Unlock Admin Console'
              : setupStep === 'create'
                ? isOr
                  ? 'ଆଗକୁ ବଢ଼ନ୍ତୁ'
                  : 'Continue'
                : isOr
                  ? 'PIN ସେଟ୍ କରି ଖୋଲନ୍ତୁ'
                  : 'Save Admin PIN & Unlock'}
          </span>
        </button>
      </form>

      <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onGoHome}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-950 min-h-[44px] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isOr ? 'ହୋମ୍ କୁ ଫେରନ୍ତୁ' : 'Back to Home'}</span>
        </button>
        <span className="text-xs text-slate-500">
          {isOr ? 'ସେଟିଂସ୍‌ରେ Admin PIN' : 'Manage in Settings'}
        </span>
      </div>
    </section>
  );
}
