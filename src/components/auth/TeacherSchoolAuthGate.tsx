import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Mail,
  School,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import {
  isValidUdiseCode,
  lookupSchoolByUdise,
  sanitizeUdiseInput,
  type SchoolRegistryDoc,
} from '../../utils/schoolTenantFirestore';
import {
  AVAILABLE_SUB_SECTIONS,
  DEFAULT_ENABLED_SCHOOL_SECTIONS,
  SCHOOL_SECTIONS,
  type SchoolSectionId,
} from '../../utils/schoolMasterSync';

interface TeacherSchoolAuthGateProps {
  lang: Language;
  onChangeLang?: (next: Language) => void;
}

type AuthTab = 'signin' | 'register';

function mapAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Incorrect email or password. Please check and try again.';
  }
  if (raw.includes('auth/user-not-found')) {
    return 'No teacher account found with this email. Switch to Register / Join School.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'This email is already registered. Please sign in instead.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Password should be at least 6 characters.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not enabled yet in Firebase Console. Please use Google Sign-In or enable Email/Password under Authentication → Sign-in method.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Google Sign-In window was closed before completing.';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'Network issue detected. Please check your internet connection and retry.';
  }
  return raw.replace(/^Firebase:\s*/i, '').trim() || 'Could not complete authentication.';
}

export const TeacherSchoolAuthGate: React.FC<TeacherSchoolAuthGateProps> = ({
  lang,
  onChangeLang,
}) => {
  const {
    firebaseUser,
    needsSchoolLink,
    signInWithEmailPassword,
    signInWithGoogle,
    registerOrJoinSchoolAccount,
    linkCurrentUserToSchool,
    sendPasswordReset,
    logout,
  } = useAuthRbac();

  const [tab, setTab] = useState<AuthTab>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [udiseCode, setUdiseCode] = useState('');
  const [schoolLookup, setSchoolLookup] = useState<SchoolRegistryDoc | null>(null);
  const [lookupStatus, setLookupStatus] = useState<'idle' | 'checking' | 'found' | 'new'>('idle');
  const [schoolName, setSchoolName] = useState('');
  const [schoolNameOr, setSchoolNameOr] = useState('');
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [teacherName, setTeacherName] = useState('');
  const [designation, setDesignation] = useState('Assistant Teacher');
  const [phone, setPhone] = useState('');
  const [selectedSections, setSelectedSections] = useState<Record<SchoolSectionId, boolean>>({
    ...DEFAULT_ENABLED_SCHOOL_SECTIONS,
  });
  const [selectedSubSections, setSelectedSubSections] = useState<string[]>(['A']);

  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleSchoolSection = (id: SchoolSectionId) => {
    setSelectedSections((prev) => {
      const nextVal = !prev[id];
      const next = { ...prev, [id]: nextVal };
      if (!Object.values(next).some(Boolean)) return prev;
      return next;
    });
  };

  const toggleSubSection = (sub: string) => {
    setSelectedSubSections((prev) => {
      if (prev.includes(sub)) {
        return prev.length <= 1 ? prev : prev.filter((s) => s !== sub);
      }
      return [...prev, sub].sort();
    });
  };

  const isOr = lang === 'or';
  const isHi = lang === 'hi';

  useEffect(() => {
    if (firebaseUser && !teacherName) {
      setTeacherName(firebaseUser.displayName || firebaseUser.email?.split('@')[0] || '');
    }
  }, [firebaseUser, teacherName]);

  // Automatic real-time lookup of 11-digit UDISE Code when signed in (linking flow)
  // For unauthenticated signup, Firestore read requires auth, so we check cleanly after sign-in too.
  useEffect(() => {
    const clean = sanitizeUdiseInput(udiseCode);
    if (!isValidUdiseCode(clean)) {
      setLookupStatus('idle');
      setSchoolLookup(null);
      return;
    }
    if (!firebaseUser) {
      setLookupStatus('idle');
      setSchoolLookup(null);
      return;
    }

    let cancelled = false;
    setLookupStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const found = await lookupSchoolByUdise(clean);
        if (cancelled) return;
        if (found) {
          setSchoolLookup(found);
          setSchoolName(found.schoolName);
          setSchoolNameOr(found.schoolNameOr || '');
          setAcademicYear(found.academicYear || '2026-27');
          setLookupStatus('found');
        } else {
          setSchoolLookup(null);
          setLookupStatus('new');
        }
      } catch {
        if (!cancelled) {
          setSchoolLookup(null);
          setLookupStatus('new');
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [udiseCode, firebaseUser]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetSent(false);
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      await signInWithEmailPassword(email, password);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanUdise = sanitizeUdiseInput(udiseCode);
    if (!isValidUdiseCode(cleanUdise)) {
      setError('UDISE Code must be exactly 11 digits.');
      return;
    }
    if (!teacherName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (lookupStatus !== 'found' && !schoolName.trim()) {
      setError('Please enter your School Name to register this school (if already registered, your name will be ignored and you will join automatically).');
      return;
    }

    setBusy(true);
    try {
      await registerOrJoinSchoolAccount({
        email,
        password,
        udiseCode: cleanUdise,
        schoolName: schoolName.trim() || `School ${cleanUdise}`,
        schoolNameOr: schoolNameOr.trim(),
        academicYear: academicYear.trim() || '2026-27',
        teacherName: teacherName.trim(),
        designation: designation.trim() || 'Teacher / Staff',
        phone: phone.trim(),
        preferredLanguage: lang,
        enabledSchoolSections: selectedSections,
        subSections: selectedSubSections,
      });
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLinkSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanUdise = sanitizeUdiseInput(udiseCode);
    if (!isValidUdiseCode(cleanUdise)) {
      setError('UDISE Code must be exactly 11 digits.');
      return;
    }
    if (!teacherName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (lookupStatus !== 'found' && !schoolName.trim()) {
      setError('Please enter your School Name to register this new UDISE Code.');
      return;
    }

    setBusy(true);
    try {
      await linkCurrentUserToSchool({
        udiseCode: cleanUdise,
        schoolName: schoolName.trim(),
        schoolNameOr: schoolNameOr.trim(),
        academicYear: academicYear.trim() || '2026-27',
        teacherName: teacherName.trim(),
        designation: designation.trim() || 'Teacher / Staff',
        phone: phone.trim(),
        preferredLanguage: lang,
        enabledSchoolSections: lookupStatus === 'found' ? undefined : selectedSections,
        subSections: lookupStatus === 'found' ? undefined : selectedSubSections,
      });
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setResetSent(false);
    if (!email.trim() || !email.includes('@')) {
      setError('Enter your registered email address first to receive a password reset link.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setResetSent(true);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const heading = needsSchoolLink
    ? isOr
      ? 'ବିଦ୍ୟାଳୟ ସହିତ ସଂଯୋଗ କରନ୍ତୁ'
      : isHi
        ? 'अपने विद्यालय से जुड़ें'
        : 'Link Your School Workspace'
    : isOr
      ? 'ଶିକ୍ଷକ ଓ କାର୍ଯ୍ୟାଳୟ ପରିଚାଳନା'
      : isHi
        ? 'शिक्षक एवं कार्यालय प्रबंधन'
        : 'Teachers & Office Management';

  return (
    <div className="min-h-screen w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-center items-center px-4 py-8">
      <div className="w-full max-w-[460px]">
        {/* Top brand bar */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shadow-sm">
              <School className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight leading-tight text-slate-900 dark:text-white">
                {isOr ? 'ସ୍କୁଲ୍ ସହାୟକ' : isHi ? 'स्कूल सहायक' : 'School Sahayak'}
              </h1>
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {isOr
                  ? 'ଶିକ୍ଷକ ଓ କାର୍ଯ୍ୟାଳୟ ପୋର୍ଟାଲ୍'
                  : isHi
                    ? 'शिक्षक एवं कार्यालय पोर्टल'
                    : 'Shared School Workspace'}
              </p>
            </div>
          </div>

          {onChangeLang && (
            <div className="flex items-center gap-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1">
              {(['en', 'or', 'hi'] as Language[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onChangeLang(code)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition ${
                    lang === code
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {code === 'en' ? 'EN' : code === 'or' ? 'ଓଡ଼' : 'हिं'}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm p-6 sm:p-7">
          <div className="mb-5">
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">{heading}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {needsSchoolLink
                ? 'Enter your 11-digit UDISE Code to register a new school or join your school’s shared workspace with colleagues.'
                : 'Sign in or register with your school’s 11-digit UDISE Code. Every teacher at the same school shares live real-time data.'}
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
          {resetSent && (
            <div className="mb-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              Password reset link sent to your email address.
            </div>
          )}

          {needsSchoolLink && firebaseUser ? (
            <form onSubmit={handleLinkSchool} className="space-y-4">
              <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white truncate">
                    {firebaseUser.displayName || firebaseUser.email}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {firebaseUser.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-rose-600 shrink-0 ml-2"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  11-Digit School UDISE Code *
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={11}
                    value={udiseCode}
                    onChange={(e) => setUdiseCode(sanitizeUdiseInput(e.target.value))}
                    placeholder="e.g. 21090100101"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    required
                  />
                </div>
                {lookupStatus === 'checking' && (
                  <p className="mt-1.5 text-[11px] text-slate-500 flex items-center gap-1.5">
                    <Loader2 className="w-3 h-3 animate-spin" /> Checking school registry…
                  </p>
                )}
                {lookupStatus === 'found' && schoolLookup && (
                  <p className="mt-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Existing school found — you will join: {schoolLookup.schoolName}
                  </p>
                )}
                {lookupStatus === 'new' && (
                  <p className="mt-1.5 text-[11px] font-semibold text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5 shrink-0" />
                    New UDISE Code — enter School Name below to register your school.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  School Name {lookupStatus === 'found' ? '(Locked to Existing School)' : '*'}
                </label>
                <input
                  type="text"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  disabled={lookupStatus === 'found'}
                  placeholder="e.g. Govt. Nodal High School"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:bg-slate-100 dark:disabled:bg-slate-800 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  required={lookupStatus !== 'found'}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                    placeholder="Teacher / Staff Name"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    Designation
                  </label>
                  <select
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="Headmaster / Principal">Headmaster / Principal</option>
                    <option value="Assistant Teacher">Assistant Teacher</option>
                    <option value="Class Teacher">Class Teacher</option>
                    <option value="Office Clerk / Staff">Office Clerk / Staff</option>
                    <option value="MDM In-Charge">MDM In-Charge</option>
                  </select>
                </div>
              </div>

              {lookupStatus !== 'found' && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      {isOr ? 'ବିଦ୍ୟାଳୟ ବିଭାଗ ଚୟନ (Balvatika – Class 12)' : 'School Sections (Balvatika – Class 12)'}
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {Object.values(selectedSections).filter(Boolean).length} active
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SCHOOL_SECTIONS.map((sec) => {
                      const active = selectedSections[sec.id];
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => toggleSchoolSection(sec.id)}
                          className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-bold transition cursor-pointer ${
                            active
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500'
                          }`}
                        >
                          <span className="block truncate">{isOr ? sec.labelOr.split(' (')[0] : sec.shortEn}</span>
                          <span className="text-[10px] font-medium opacity-75">{sec.classesLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 mr-1">
                      {isOr ? 'ଉପ-ବିଭାଗ:' : 'Sub-Sections:'}
                    </span>
                    {AVAILABLE_SUB_SECTIONS.map((sub) => {
                      const active = selectedSubSections.includes(sub);
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => toggleSubSection(sub)}
                          className={`w-7 h-7 rounded-md border text-[11px] font-extrabold transition cursor-pointer ${
                            active
                              ? 'border-emerald-700 bg-emerald-700 text-white'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {sub}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-bold text-sm py-3 flex items-center justify-center gap-2 transition"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {lookupStatus === 'found' ? 'Join School Workspace' : 'Register School & Continue'}
              </button>
            </form>
          ) : (
            <>
              {/* Clean 2-tab switcher */}
              <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setTab('signin');
                    setError(null);
                  }}
                  className={`py-2 rounded-xl text-xs font-extrabold transition ${
                    tab === 'signin'
                      ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Teacher Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('register');
                    setError(null);
                  }}
                  className={`py-2 rounded-xl text-xs font-extrabold transition ${
                    tab === 'register'
                      ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Register / Join School
                </button>
              </div>

              {/* Google Sign-In */}
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={googleBusy || busy}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800/80 disabled:opacity-60 py-2.5 px-4 flex items-center justify-center gap-2.5 text-sm font-bold text-slate-800 dark:text-slate-100 transition mb-4"
              >
                {googleBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                )}
                Continue with Google
              </button>

              <div className="flex items-center gap-3 my-4">
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  or with email
                </span>
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
              </div>

              {tab === 'signin' ? (
                <form onSubmit={handleSignIn} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Teacher / Staff Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="teacher@school.edu"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => void handlePasswordReset()}
                        className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 pr-10 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy || googleBusy}
                    className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-bold text-sm py-3 flex items-center justify-center gap-2 transition"
                  >
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                    Sign In to School Workspace
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      11-Digit School UDISE Code *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={11}
                      value={udiseCode}
                      onChange={(e) => setUdiseCode(sanitizeUdiseInput(e.target.value))}
                      placeholder="e.g. 21090100101"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      required
                    />
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      First teacher registers the school. Other teachers entering the same UDISE Code join automatically.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      School Name *
                    </label>
                    <input
                      type="text"
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      placeholder="e.g. Govt. Nodal High School"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Your Full Name *
                      </label>
                      <input
                        type="text"
                        value={teacherName}
                        onChange={(e) => setTeacherName(e.target.value)}
                        placeholder="Full name"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Designation
                      </label>
                      <select
                        value={designation}
                        onChange={(e) => setDesignation(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        <option value="Headmaster / Principal">Headmaster / Principal</option>
                        <option value="Assistant Teacher">Assistant Teacher</option>
                        <option value="Class Teacher">Class Teacher</option>
                        <option value="Office Clerk / Staff">Office Clerk / Staff</option>
                        <option value="MDM In-Charge">MDM In-Charge</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="teacher@school.edu"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Phone (Optional)
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="10-digit mobile"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Create Password *
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      required
                    />
                  </div>

                  {/* Flexible School Sections & Sub-Sections (used when registering a new school) */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        {isOr ? 'ବିଦ୍ୟାଳୟ ବିଭାଗ (ନୂତନ ସ୍କୁଲ୍ ପାଇଁ)' : 'Sections (for new school registration)'}
                      </span>
                      <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {Object.values(selectedSections).filter(Boolean).length} selected
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {SCHOOL_SECTIONS.map((sec) => {
                        const active = selectedSections[sec.id];
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() => toggleSchoolSection(sec.id)}
                            className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-bold transition cursor-pointer ${
                              active
                                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500'
                            }`}
                          >
                            <span className="block truncate">{isOr ? sec.labelOr.split(' (')[0] : sec.shortEn}</span>
                            <span className="text-[10px] font-medium opacity-75">{sec.classesLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 mr-1">
                        {isOr ? 'ଉପ-ବିଭାଗ:' : 'Sub-Sections:'}
                      </span>
                      {AVAILABLE_SUB_SECTIONS.map((sub) => {
                        const active = selectedSubSections.includes(sub);
                        return (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => toggleSubSection(sub)}
                            className={`w-7 h-7 rounded-md border text-[11px] font-extrabold transition cursor-pointer ${
                              active
                                ? 'border-emerald-700 bg-emerald-700 text-white'
                                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {sub}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Ignored if joining an already-registered UDISE Code (keeps existing school setup intact).
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={busy || googleBusy}
                    className="w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-bold text-sm py-3 flex items-center justify-center gap-2 transition mt-1"
                  >
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                    Create Account & Link School
                  </button>
                </form>
              )}
            </>
          )}
        </div>

        <div className="mt-4 flex items-center justify-center gap-5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-emerald-600" />
            Multi-Teacher Real-Time Sync
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            UDISE School Isolation
          </span>
        </div>
      </div>
    </div>
  );
};
