import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  KeyRound,
  Languages,
  Lock,
  LogOut,
  ShieldCheck,
  Trash2,
  UserCircle2,
  Users,
} from 'lucide-react';
import type { Language, ModuleId, UserProfilePreferences } from '../types';
import { saveUserProfile } from '../utils/roleStorage';
import {
  clearTeacherPin,
  hasTeacherPinConfigured,
  isTeacherPortalUnlockedSession,
  isValidFourDigitPin,
  saveTeacherPin,
  setTeacherSessionUnlocked,
  verifyTeacherPin,
} from '../utils/teacherPin';
import { PWAInstallButton } from './PWAInstallButton';
import { useAuthRbac, type RbacRole } from '../context/AuthRbacContext';

interface SettingsProfileViewProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  profile: UserProfilePreferences;
  onUpdateProfile: (profile: UserProfilePreferences) => void;
  onNavigate?: (moduleId: ModuleId) => void;
  onSwitchRole?: (role: RbacRole) => void;
}

export function SettingsProfileView({
  lang,
  onChangeLang,
  profile,
  onUpdateProfile,
  onNavigate,
}: SettingsProfileViewProps) {
  const { session, schoolConfig, schoolUdiseCode, schoolStaff, logout } = useAuthRbac();
  const isOr = lang === 'or';

  const [displayName, setDisplayName] = useState(
    session?.displayName || profile.displayName || ''
  );
  const [contactInfo, setContactInfo] = useState(
    session?.phone || profile.contactInfo || ''
  );
  const [profileSavedNotice, setProfileSavedNotice] = useState(false);

  // Teacher 4-digit PIN management
  const [pinConfigured, setPinConfigured] = useState<boolean>(() =>
    hasTeacherPinConfigured()
  );
  const [sessionUnlocked, setSessionUnlocked] = useState<boolean>(() =>
    isTeacherPortalUnlockedSession()
  );
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMessage, setPinMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = saveUserProfile({
      preferredRole: 'teacher',
      displayName: displayName.trim(),
      schoolOrClass: schoolConfig.nameEn,
      contactInfo: contactInfo.trim(),
    });
    onUpdateProfile(updated);
    setProfileSavedNotice(true);
    window.setTimeout(() => setProfileSavedNotice(false), 3000);
  };

  const handleSaveTeacherPin = (e: React.FormEvent) => {
    e.preventDefault();
    setPinMessage(null);
    if (pinConfigured && !verifyTeacherPin(currentPin)) {
      setPinMessage({
        kind: 'error',
        text: isOr ? 'ବର୍ତ୍ତମାନର PIN ଭୁଲ୍ ଅଛି।' : 'Current PIN is incorrect.',
      });
      return;
    }
    if (!isValidFourDigitPin(newPin)) {
      setPinMessage({
        kind: 'error',
        text: isOr ? 'ଦୟାକରି ୪ ଅଙ୍କର ସଂଖ୍ୟା PIN ଦିଅନ୍ତୁ।' : 'Please enter a valid 4-digit numeric PIN.',
      });
      return;
    }
    if (newPin !== confirmPin) {
      setPinMessage({
        kind: 'error',
        text: isOr ? 'ନୂଆ PIN ମେଳ ଖାଉ ନାହିଁ।' : 'New PIN and confirm PIN do not match.',
      });
      return;
    }
    saveTeacherPin(newPin);
    setPinConfigured(true);
    setTeacherSessionUnlocked(true);
    setSessionUnlocked(true);
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setPinMessage({
      kind: 'success',
      text: isOr ? 'ଶିକ୍ଷକ PIN ସଫଳତାର ସହିତ ସେଭ୍ ହେଲା।' : 'Teacher PIN saved securely.',
    });
  };

  const handleRemovePin = () => {
    clearTeacherPin();
    setPinConfigured(false);
    setSessionUnlocked(true);
    setPinMessage({
      kind: 'success',
      text: isOr ? 'PIN ଲକ୍ ହଟାଗଲା।' : 'Teacher PIN lock removed.',
    });
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Shared School Tenant Info Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-11 h-11 rounded-2xl bg-teal-800 text-white inline-flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-950 dark:text-white">
                {schoolConfig.nameEn}
              </h2>
              <p className="text-xs font-mono font-bold text-teal-700 dark:text-teal-300 mt-0.5">
                UDISE Code: {schoolUdiseCode || 'Not Linked'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Academic Year: {schoolConfig.academicYear} · {schoolStaff.length}{' '}
                {schoolStaff.length === 1 ? 'teacher linked' : 'teachers linked'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('setup')}
                className="rounded-xl border border-teal-700 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 px-3 py-2 text-xs font-bold cursor-pointer"
              >
                Open School Setup
              </button>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-100 px-3 py-2 text-xs font-bold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {schoolStaff.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-teal-700" />
              Registered School Teachers & Office Staff
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {schoolStaff.map((member) => (
                <div
                  key={member.uid}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 px-3 py-2 text-xs"
                >
                  <p className="font-bold text-slate-900 dark:text-white truncate">
                    {member.displayName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {member.designation || 'Teacher / Staff'}
                    {member.email ? ` · ${member.email}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Teacher / Staff Profile */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <UserCircle2 className="w-5 h-5 text-teal-800 dark:text-teal-300" />
          <h3 className="text-base font-extrabold text-slate-950 dark:text-white">
            {isOr ? 'ଶିକ୍ଷକ ପ୍ରୋଫାଇଲ୍' : 'Account Profile'}
          </h3>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Contact Phone
              </label>
              <input
                type="tel"
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                placeholder="10-digit mobile"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="text-xs text-slate-500 truncate">{session?.email || ''}</p>
            <button
              type="submit"
              className="rounded-xl bg-teal-800 hover:bg-teal-900 text-white px-4 py-2 text-xs font-bold cursor-pointer"
            >
              Save Profile
            </button>
          </div>

          {profileSavedNotice && (
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Profile preferences saved.
            </p>
          )}
        </form>
      </section>

      {/* Language & App Preferences */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <Languages className="w-5 h-5 text-teal-800 dark:text-teal-300" />
          <h3 className="text-base font-extrabold text-slate-950 dark:text-white">
            {isOr ? 'ଭାଷା ଓ ଆପ୍ ସେଟିଂସ୍' : 'Language & Install App'}
          </h3>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {(
              [
                { code: 'en', label: 'English' },
                { code: 'or', label: 'ଓଡ଼ିଆ' },
                { code: 'hi', label: 'हिन्दी' },
              ] as Array<{ code: Language; label: string }>
            ).map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => onChangeLang(opt.code)}
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  lang === opt.code
                    ? 'bg-teal-800 border-teal-800 text-white'
                    : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <PWAInstallButton lang={lang} />
        </div>
      </section>

      {/* Optional Teacher 4-digit Quick Lock PIN */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 text-teal-800 dark:text-teal-300" />
            <div>
              <h3 className="text-base font-extrabold text-slate-950 dark:text-white">
                {isOr ? 'ଶିକ୍ଷକ ୪-ଅଙ୍କ PIN ଲକ୍' : 'Teacher 4-Digit Quick Lock'}
              </h3>
              <p className="text-xs text-slate-500">
                {pinConfigured
                  ? sessionUnlocked
                    ? 'PIN is configured and unlocked for this session.'
                    : 'PIN is configured.'
                  : 'Optional extra lock for shared school computers or tablets.'}
              </p>
            </div>
          </div>

          {pinConfigured && (
            <button
              type="button"
              onClick={handleRemovePin}
              className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove PIN
            </button>
          )}
        </div>

        <form onSubmit={handleSaveTeacherPin} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          {pinConfigured && (
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Current PIN"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-center"
            />
          )}
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="New 4-digit PIN"
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-center"
          />
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={confirmPin}
            onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="Confirm PIN"
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-center"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-teal-700 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            {pinConfigured ? 'Update PIN' : 'Set PIN'}
          </button>
        </form>

        {pinMessage && (
          <p
            className={`text-xs font-bold flex items-center gap-1.5 ${
              pinMessage.kind === 'success'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            {pinMessage.text}
          </p>
        )}
      </section>
    </div>
  );
}
