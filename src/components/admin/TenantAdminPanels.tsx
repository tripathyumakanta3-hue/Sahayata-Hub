import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  Compass,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Lock,
  MessageSquare,
  Palette,
  RefreshCw,
  ScanFace,
  ScanLine,
  Search,
  ShieldAlert,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Users,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac, type RbacRole, type FeatureFlags, type SchoolConfig } from '../../context/AuthRbacContext';
import { BulkStudentImportTab } from './BulkStudentImportTab';

interface AdminUserRow {
  uid: string;
  schoolId: string;
  role: RbacRole;
  displayName: string;
  email: string;
  phone: string;
  userCode: string;
  grade: string;
  section: string;
  active: boolean;
  suspended: boolean;
  mustResetPin: boolean;
  failedAttempts: number;
  lockedUntil: string | null;
  createdAt: string;
}

interface AuditLogRow {
  id: string;
  timestamp: string;
  actorUid: string;
  actorRole: RbacRole;
  actorName: string;
  action: string;
  target: string;
  details: string;
}

const FLAG_META: Array<{
  key: keyof FeatureFlags;
  icon: LucideIcon;
  group: 'learning' | 'operations';
  en: string;
  or: string;
  descEn: string;
  descOr: string;
}> = [
  {
    key: 'pdfIngestion',
    icon: BookOpen,
    group: 'learning',
    en: 'Knowledge Vault Read Access',
    or: 'ଜ୍ଞାନ ଭଣ୍ଡାର ପଠନ ସୁବିଧା',
    descEn: 'School-wide search & reading from the indexed textbook vault. Ingestion and PYQ uploads stay isolated in Developer Mode.',
    descOr: 'ସୂଚୀବଦ୍ଧ ପାଠ୍ୟପୁସ୍ତକ ଭଣ୍ଡାରରୁ ଖୋଜ ଓ ପଠନ ଅନୁମତି। ଅପଲୋଡ୍ ଓ ଇଣ୍ଡେକ୍ସିଂ କେବଳ ଡେଭଲପର୍ ମୋଡ୍‌ରେ ସୀମିତ।',
  },
  {
    key: 'panchpadiPlans',
    icon: Compass,
    group: 'learning',
    en: 'Panchapadi Lesson Plans',
    or: 'ପଞ୍ଚପଦୀ ପାଠ୍ୟ ଯୋଜନା',
    descEn: 'Concise 5-step lesson planning with LO codes & student publishing.',
    descOr: 'LO କୋଡ୍ ସହ ୫-ପର୍ଯ୍ୟାୟ ପାଠ୍ୟ ଯୋଜନା ଓ ପ୍ରକାଶନ।',
  },
  {
    key: 'joyfulLearning',
    icon: Sparkles,
    group: 'learning',
    en: 'Joyful Learning Generator',
    or: 'ଆନନ୍ଦଦାୟକ AI ଶିକ୍ଷା ଜେନେରେଟର୍',
    descEn: 'On-demand quizzes, Odisha stories, flashcards & roleplay per chapter.',
    descOr: 'ପ୍ରତି ଅଧ୍ୟାୟ ପାଇଁ କ୍ୱିଜ୍, ଗଳ୍ପ, ଫ୍ଲାସକାର୍ଡ ଓ ରୋଲପ୍ଲେ।',
  },
  {
    key: 'doubtSolver',
    icon: MessageSquare,
    group: 'learning',
    en: 'AI Doubt Solver',
    or: 'AI ସନ୍ଦେହ ସମାଧାନ',
    descEn: 'Step-by-step student photo & text homework doubt assistant.',
    descOr: 'ଫଟୋ ଓ ପାଠ୍ୟ ଦ୍ୱାରା ଛାତ୍ରମାନଙ୍କ ସନ୍ଦେହ ସମାଧାନ।',
  },
  {
    key: 'faceScanAttendance',
    icon: ScanFace,
    group: 'operations',
    en: 'Smart Face-Scan Attendance',
    or: 'ସ୍ମାର୍ଟ ଉପସ୍ଥାନ ସ୍କାନ୍',
    descEn: 'Classroom gate scan & attendance synced to MDM.',
    descOr: 'ଶ୍ରେଣୀଗୃହ ଉପସ୍ଥାନ ସ୍କାନ୍ ଓ MDM ସହ ସିଙ୍କ୍।',
  },
  {
    key: 'omrScanner',
    icon: ScanLine,
    group: 'operations',
    en: 'OMR Scanner & Evaluator',
    or: 'OMR ସ୍କାନର୍ ଓ ମୂଲ୍ୟାଙ୍କନ',
    descEn: 'Automated bubble-sheet evaluation and answer key scoring.',
    descOr: 'ସ୍ୱୟଂଚାଳିତ OMR ସିଟ୍ ମୂଲ୍ୟାଙ୍କନ ଓ ସ୍କୋରିଂ।',
  },
  {
    key: 'mdmCalculator',
    icon: Utensils,
    group: 'operations',
    en: 'MDM (PM POSHAN) Calculator',
    or: 'MDM (PM POSHAN) କ୍ୟାଲକୁଲେଟର୍',
    descEn: 'Daily ration estimation and monthly MDCF billing.',
    descOr: 'ଦୈନିକ ରାସନ୍ ହିସାବ ଓ ମାସିକ MDCF ବିଲିଂ।',
  },
  {
    key: 'smartBell',
    icon: Bell,
    group: 'operations',
    en: 'Smart Bell & PA System',
    or: 'ସ୍ମାର୍ଟ ବେଲ୍ ଓ ଘୋଷଣା',
    descEn: 'Automated school timetable bell chimes and announcements.',
    descOr: 'ସ୍ୱୟଂଚାଳିତ ବିଦ୍ୟାଳୟ ବେଲ୍ ଓ ଘୋଷଣା ବ୍ୟବସ୍ଥା।',
  },
];

// ======================= SCHOOL CONFIG BRANDING PANEL =======================
export function SchoolBrandingPanel({
  lang,
  onFeedback,
}: {
  lang: Language;
  onFeedback: (msg: string) => void;
}) {
  const isOr = lang === 'or';
  const { apiFetch, schoolConfig, setSchoolConfigLocal } = useAuthRbac();

  const [nameEn, setNameEn] = useState(schoolConfig?.nameEn || '');
  const [nameOr, setNameOr] = useState(schoolConfig?.nameOr || '');
  const [taglineEn, setTaglineEn] = useState(schoolConfig?.taglineEn || '');
  const [taglineOr, setTaglineOr] = useState(schoolConfig?.taglineOr || '');
  const [academicYear, setAcademicYear] = useState(schoolConfig?.academicYear || '2026-27');
  const [udiseCode, setUdiseCode] = useState(schoolConfig?.udiseCode || '');
  const [primaryColor, setPrimaryColor] = useState(schoolConfig?.primaryColor || '#0F2C59');
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(schoolConfig?.logoDataUrl || null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (schoolConfig) {
      setNameEn(schoolConfig.nameEn);
      setNameOr(schoolConfig.nameOr);
      setTaglineEn(schoolConfig.taglineEn);
      setTaglineOr(schoolConfig.taglineOr);
      setAcademicYear(schoolConfig.academicYear);
      setUdiseCode(schoolConfig.udiseCode);
      setPrimaryColor(schoolConfig.primaryColor);
      setLogoDataUrl(schoolConfig.logoDataUrl);
    }
  }, [schoolConfig]);

  const handleLogoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg(isOr ? 'କେବଳ PNG କିମ୍ବା WebP ଲୋଗୋ ବ୍ୟବହାର କରନ୍ତୁ।' : 'Logo must be PNG or WebP format (SVG blocked for security).');
      e.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg(isOr ? 'ଲୋଗୋ ଆକାର 2MB ରୁ କମ୍ ହେବା ଉଚିତ୍।' : 'Logo file must be 2MB or smaller.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setLogoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/admin/school-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nameEn,
          nameOr,
          taglineEn,
          taglineOr,
          academicYear,
          udiseCode,
          primaryColor,
          logoDataUrl,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; config?: SchoolConfig; error?: string };
      if (!res.ok || !data.ok || !data.config) {
        throw new Error(data.error || 'Could not update SchoolConfig.');
      }
      setSchoolConfigLocal(data.config);
      onFeedback(isOr ? 'ବିଦ୍ୟାଳୟ ବ୍ରାଣ୍ଡିଂ ସେଭ୍ ହେଲା।' : 'SchoolConfig branding saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <Palette className="w-5 h-5 text-[#0F2C59]" />
        <div>
          <h3 className="text-base font-bold text-slate-950">
            {isOr ? 'ବିଦ୍ୟାଳୟ ବ୍ରାଣ୍ଡିଂ (SchoolConfig)' : 'SchoolConfig Branding'}
          </h3>
          <p className="text-xs text-slate-500">
            {isOr
              ? 'ଏହି ବିଦ୍ୟାଳୟ ପାଇଁ ନାମ, ଲୋଗୋ, ଶିକ୍ଷା ବର୍ଷ ଓ ରଙ୍ଗ ପରିବର୍ତ୍ତନ କରନ୍ତୁ।'
              : 'Dynamic per-tenant name, sanitized PNG/WebP logo (<= 2MB), academic year, and accent color.'}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="space-y-1 text-xs font-semibold text-slate-700">
          <span>School Name (English)</span>
          <input
            type="text"
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-slate-950"
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-700">
          <span>ବିଦ୍ୟାଳୟର ନାମ (Odia)</span>
          <input
            type="text"
            value={nameOr}
            onChange={(e) => setNameOr(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-slate-950"
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-700">
          <span>Tagline (English)</span>
          <input
            type="text"
            value={taglineEn}
            onChange={(e) => setTaglineEn(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-slate-950"
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-700">
          <span>ଟ୍ୟାଗ୍‌ଲାଇନ୍ (Odia)</span>
          <input
            type="text"
            value={taglineOr}
            onChange={(e) => setTaglineOr(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-slate-950"
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-700">
          <span>Academic Year</span>
          <input
            type="text"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-slate-950 tabular-nums"
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-700">
          <span>UDISE Code</span>
          <input
            type="text"
            value={udiseCode}
            onChange={(e) => setUdiseCode(e.target.value)}
            placeholder="e.g. 21190400101"
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-slate-950 font-mono"
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-slate-700">
          <span>Accent Color</span>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={primaryColor}
              onChange={(e) => setPrimaryColor(e.target.value)}
              className="h-[42px] w-14 rounded-lg border border-slate-300 cursor-pointer"
            />
            <input
              type="text"
              value={primaryColor}
              onChange={(e) => setPrimaryColor(e.target.value)}
              className="flex-1 min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm font-mono text-slate-950"
            />
          </div>
        </label>

        <div className="space-y-1.5 text-xs font-semibold text-slate-700">
          <span>School Logo (PNG / WebP, max 2MB)</span>
          <div className="flex items-center gap-3">
            {logoDataUrl ? (
              <img
                src={logoDataUrl}
                alt="School logo preview"
                className="w-11 h-11 rounded-lg object-contain border border-slate-200 bg-slate-50"
              />
            ) : null}
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 cursor-pointer min-h-[42px]">
              <Upload className="w-3.5 h-3.5" />
              <span>{isOr ? 'ଲୋଗୋ ଅପଲୋଡ୍' : 'Upload Logo'}</span>
              <input
                type="file"
                accept="image/png,image/webp"
                onChange={handleLogoPick}
                className="hidden"
              />
            </label>
            {logoDataUrl && (
              <button
                type="button"
                onClick={() => setLogoDataUrl(null)}
                className="rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 px-2.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-2 rounded-xl bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 text-white px-5 py-2.5 text-sm font-semibold min-h-[44px] cursor-pointer"
      >
        {saving && <Loader2 className="w-4 h-4 animate-spin" />}
        <span>{isOr ? 'ବ୍ରାଣ୍ଡିଂ ସେଭ୍ କରନ୍ତୁ' : 'Save School Branding'}</span>
      </button>
    </form>
  );
}

// ======================= MODULE FEATURE FLAGS PANEL =======================
export function FeatureFlagsPanel({
  lang,
  onFeedback,
}: {
  lang: Language;
  onFeedback: (msg: string) => void;
}) {
  const isOr = lang === 'or';
  const { apiFetch, featureFlags, setFeatureFlagsLocal } = useAuthRbac();
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const enabledCount = useMemo(
    () => FLAG_META.filter((item) => Boolean(featureFlags[item.key])).length,
    [featureFlags]
  );

  const toggleFlag = async (key: keyof FeatureFlags) => {
    setSavingKey(key);
    const nextValue = !featureFlags[key];
    try {
      const res = await apiFetch('/api/admin/feature-flags', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: nextValue }),
      });
      const data = (await res.json()) as { ok?: boolean; featureFlags?: FeatureFlags };
      if (res.ok && data.ok && data.featureFlags) {
        setFeatureFlagsLocal(data.featureFlags);
        onFeedback(
          `${key} ${nextValue ? (isOr ? 'ସକ୍ରିୟ' : 'enabled') : isOr ? 'ବନ୍ଦ' : 'disabled'}.`
        );
      }
    } finally {
      setSavingKey(null);
    }
  };

  const groups: Array<{
    id: 'learning' | 'operations';
    titleEn: string;
    titleOr: string;
  }> = [
    {
      id: 'learning',
      titleEn: 'Teaching & Learning Modules',
      titleOr: 'ଶିକ୍ଷାଦାନ ଓ ଅଧ୍ୟୟନ ମଡ୍ୟୁଲ୍',
    },
    {
      id: 'operations',
      titleEn: 'Campus Administration & Evaluation',
      titleOr: 'ବିଦ୍ୟାଳୟ ପ୍ରଶାସନ ଓ ମୂଲ୍ୟାଙ୍କନ',
    },
  ];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-slate-950">
            {isOr ? 'ମଡ୍ୟୁଲ୍ ଫିଚର୍ ଫ୍ଲାଗ୍' : 'School Module Feature Flags'}
          </h3>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            {isOr
              ? 'ଏହି ବିଦ୍ୟାଳୟରେ କେଉଁ ମଡ୍ୟୁଲ୍ ଚାଲୁ ବା ବନ୍ଦ ରହିବ ତାହା ନିୟନ୍ତ୍ରଣ କରନ୍ତୁ। ଭେକ୍ଟର୍ ଇଣ୍ଡେକ୍ସିଂ ଓ PYQ ଅପଲୋଡ୍ କେବଳ ଡେଭଲପର୍ ମୋଡ୍‌ରେ ସୀମିତ।'
              : 'Toggle school-level visibility and API access for each module immediately. Textbook ingestion, legacy purge, and PYQ pipeline controls stay isolated inside Developer Mode.'}
          </p>
        </div>

        <div className="text-right shrink-0">
          <p className="text-2xl font-bold font-mono-tabular text-slate-950 leading-none">
            {enabledCount}
            <span className="text-sm font-medium text-slate-400"> / {FLAG_META.length}</span>
          </p>
          <p className="text-[11px] font-medium text-slate-500 mt-1">
            {isOr ? 'ସକ୍ରିୟ ମଡ୍ୟୁଲ୍' : 'modules enabled'}
          </p>
        </div>
      </div>

      <div className="divide-y divide-slate-200">
        {groups.map((group) => {
          const items = FLAG_META.filter((m) => m.group === group.id);
          return (
            <div key={group.id}>
              <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  {isOr ? group.titleOr : group.titleEn}
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {items.map((item) => {
                  const Icon = item.icon;
                  const enabled = Boolean(featureFlags[item.key]);
                  const isBusy = savingKey === item.key;
                  return (
                    <div
                      key={item.key}
                      className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <span
                          className={`w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0 border transition-colors ${
                            enabled
                              ? 'bg-[#0F2C59]/8 border-[#0F2C59]/15 text-[#0F2C59]'
                              : 'bg-slate-100 border-slate-200 text-slate-400'
                          }`}
                        >
                          <Icon className="w-[18px] h-[18px]" strokeWidth={2.1} />
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-bold leading-snug ${
                              enabled ? 'text-slate-950' : 'text-slate-600'
                            }`}
                          >
                            {isOr ? item.or : item.en}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                            {isOr ? item.descOr : item.descEn}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void toggleFlag(item.key)}
                        aria-pressed={enabled}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border min-h-[40px] cursor-pointer shrink-0 whitespace-nowrap transition-colors disabled:opacity-60 ${
                          enabled
                            ? 'border-emerald-700/25 bg-emerald-50 text-emerald-900 hover:bg-emerald-100/80'
                            : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
                        ) : enabled ? (
                          <ToggleRight className="w-5 h-5 text-emerald-700" />
                        ) : (
                          <ToggleLeft className="w-5 h-5 text-slate-400" />
                        )}
                        <span>
                          {enabled ? (isOr ? 'ଚାଲୁ' : 'Enabled') : isOr ? 'ବନ୍ଦ' : 'Disabled'}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ======================= USERS, ROLES, CSV IMPORT & PIN RESET PANEL =======================
export function UserManagementPanel({
  lang,
  onFeedback,
}: {
  lang: Language;
  onFeedback: (msg: string) => void;
}) {
  const isOr = lang === 'or';
  const { apiFetch, activeRole } = useAuthRbac();
  const canProvision = activeRole === 'admin';

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create form
  const [role, setRole] = useState<RbacRole>('teacher');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [userCode, setUserCode] = useState('');
  const [grade, setGrade] = useState('Class 10');
  const [initialPin, setInitialPin] = useState('');
  const [creating, setCreating] = useState(false);
  const [manageTab, setManageTab] = useState<'single' | 'bulk'>('single');

  // Reset PIN modal state (inline row editor)
  const [resetTargetUid, setResetTargetUid] = useState<string | null>(null);
  const [tempPin, setTempPin] = useState('');

  // Directory filters
  const [roleFilter, setRoleFilter] = useState<'all' | 'teacher' | 'student' | 'admin'>('all');
  const [directorySearch, setDirectorySearch] = useState('');

  const filteredUsers = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.userCode.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, directorySearch]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/admin/users');
      const data = (await res.json()) as { users?: AdminUserRow[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not load users.');
      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load directory.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setCreating(true);
    try {
      const res = await apiFetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role,
          displayName,
          email,
          phone,
          userCode: userCode || undefined,
          grade: role === 'student' ? grade : undefined,
          initialPin: role === 'teacher' && initialPin ? initialPin : undefined,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; user?: AdminUserRow; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not create user.');
      setDisplayName('');
      setEmail('');
      setPhone('');
      setUserCode('');
      setInitialPin('');
      onFeedback(
        isOr
          ? `${data.user?.displayName} ସଫଳତାର ସହ ଯୋଗ ହେଲେ।`
          : `Created ${data.user?.role} account (${data.user?.userCode}).`
      );
      await loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Creation failed.');
    } finally {
      setCreating(false);
    }
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        throw new Error('CSV must include a header row (name,role,email,phone,grade,userCode) and at least one data row.');
      }
      const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
      const rows = lines.slice(1).map((line) => {
        const cols = line.split(',').map((c) => c.trim());
        const obj: Record<string, string> = {};
        headers.forEach((h, i) => {
          obj[h] = cols[i] ?? '';
        });
        return obj;
      });
      const res = await apiFetch('/api/admin/users/bulk-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows }),
      });
      const data = (await res.json()) as { added?: number; skipped?: number; error?: string };
      if (!res.ok) throw new Error(data.error || 'CSV import failed.');
      onFeedback(`CSV import complete: ${data.added ?? 0} added, ${data.skipped ?? 0} skipped.`);
      await loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'CSV import failed.');
    }
  };

  const patchUser = async (uid: string, payload: Record<string, unknown>, label: string) => {
    const res = await apiFetch(`/api/admin/users/${encodeURIComponent(uid)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      onFeedback(label);
      await loadUsers();
    }
  };

  const submitPinReset = async (uid: string) => {
    setErrorMsg(null);
    if (!/^\d{6,8}$/.test(tempPin.trim())) {
      setErrorMsg('Temporary PIN must be 6 to 8 digits.');
      return;
    }
    const res = await apiFetch(`/api/admin/users/${encodeURIComponent(uid)}/reset-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ temporaryPin: tempPin.trim() }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      setErrorMsg(data.error || 'PIN reset failed.');
      return;
    }
    setResetTargetUid(null);
    setTempPin('');
    onFeedback(
      isOr
        ? 'ଅସ୍ଥାୟୀ PIN ସେଟ୍ ହେଲା (ପରବର୍ତ୍ତୀ ଲଗ୍‌ଇନ୍‌ରେ ବଦଳାଇବାକୁ ବାଧ୍ୟ)।'
        : 'Temporary PIN issued — user will be forced to reset PIN on next login.'
    );
    await loadUsers();
  };

  return (
    <div className="space-y-6">
      {!canProvision && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3 text-xs text-amber-950"
        >
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-800" />
          <p className="leading-relaxed">
            <strong>{isOr ? 'ପ୍ରୋଭିଜନିଂ ବନ୍ଦ:' : 'Provisioning Disabled in Developer Mode:'}</strong>{' '}
            {isOr
              ? 'ବ୍ୟବହାରକାରୀ ସୃଷ୍ଟି, CSV ଇମ୍ପୋର୍ଟ, PIN ରିସେଟ୍ ଓ ଶିକ୍ଷକ/ଛାତ୍ର ଆଇଡି ଜେନେରେସନ୍ କେବଳ ପ୍ରଶାସକ (Admin) ଭୂମିକା ପାଇଁ ସୀମିତ।'
              : 'Creating users, bulk CSV import, PIN resets, and teacher/student ID generation are strictly restricted to the authenticated Admin role.'}
          </p>
        </div>
      )}

      {/* Create User / Bulk Import Students Tab Switcher (Admin Only) */}
      {canProvision && (
        <div
          role="tablist"
          aria-label={isOr ? 'ବ୍ୟବହାରକାରୀ ପରିଚାଳନା ଟ୍ୟାବ୍' : 'User management mode'}
          className="inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-100 border border-slate-200 max-w-full overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={manageTab === 'single'}
            onClick={() => setManageTab('single')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors min-h-[40px] ${
              manageTab === 'single'
                ? 'bg-white text-slate-950 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <UserPlus className="w-4 h-4 text-[#0F2C59]" />
            <span>{isOr ? 'ଏକକ ବ୍ୟବହାରକାରୀ' : 'Create / Single User'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={manageTab === 'bulk'}
            onClick={() => setManageTab('bulk')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors min-h-[40px] ${
              manageTab === 'bulk'
                ? 'bg-white text-slate-950 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>
              {isOr
                ? 'ବଲ୍କ ଛାତ୍ର ଇମ୍ପୋର୍ଟ (CSV / Excel)'
                : 'Bulk Import Students (CSV / Excel)'}
            </span>
          </button>
        </div>
      )}

      {canProvision && manageTab === 'bulk' && (
        <BulkStudentImportTab
          lang={lang}
          onFeedback={onFeedback}
          onImportComplete={() => void loadUsers()}
        />
      )}

      {/* Create User + Quick CSV Import (Admin Only) */}
      {canProvision && manageTab === 'single' && (
      <form onSubmit={handleCreateUser} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[#0F2C59]" />
            <h3 className="text-base font-bold text-slate-950">
              {isOr ? 'ନୂଆ ବ୍ୟବହାରକାରୀ ଓ ଭୂମିକା ଯୋଗ କରନ୍ତୁ' : 'Create User & Assign Role'}
            </h3>
          </div>
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 cursor-pointer min-h-[38px]">
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <span>{isOr ? 'CSV ଇମ୍ପୋର୍ଟ' : 'Bulk CSV Import'}</span>
            <input type="file" accept=".csv,text/csv" onChange={handleCsvImport} className="hidden" />
          </label>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as RbacRole)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900"
          >
            <option value="teacher">Teacher (Educator)</option>
            <option value="student">Student (Learner)</option>
            <option value="admin">Admin (Administrator)</option>
          </select>
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Full Name *"
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-slate-950"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email (optional)"
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-slate-950"
          />
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 10-digit mobile"
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-slate-950"
          />
          <input
            type="text"
            value={userCode}
            onChange={(e) => setUserCode(e.target.value)}
            placeholder="ID Code (auto if blank)"
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-slate-950 font-mono"
          />
          {role === 'student' && (
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
            >
              {Array.from({ length: 10 }, (_, i) => `Class ${i + 1}`).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          {role === 'teacher' && (
            <input
              type="password"
              inputMode="numeric"
              value={initialPin}
              onChange={(e) => setInitialPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
              placeholder="Initial 6–8 digit PIN"
              className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-slate-950 font-mono"
            />
          )}
          <button
            type="submit"
            disabled={creating || displayName.trim().length < 2}
            className="min-h-[42px] rounded-xl bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            {creating && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isOr ? 'ଯୋଗ କରନ୍ତୁ' : 'Add User'}</span>
          </button>
        </div>
      </form>
      )}

      {/* Directory Table */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0F2C59]" />
              <h3 className="text-sm font-bold text-slate-950 font-mono-tabular">
                {isOr ? 'ବିଦ୍ୟାଳୟ ତାଲିକା' : 'School Directory'} ({filteredUsers.length} / {users.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void loadUsers()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-950 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isOr ? 'ରିଫ୍ରେସ୍' : 'Refresh'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200 overflow-x-auto">
              {(
                [
                  { id: 'all' as const, label: isOr ? 'ସବୁ' : 'All', count: users.length },
                  {
                    id: 'teacher' as const,
                    label: isOr ? 'ଶିକ୍ଷକ' : 'Teachers',
                    count: users.filter((u) => u.role === 'teacher').length,
                  },
                  {
                    id: 'student' as const,
                    label: isOr ? 'ଛାତ୍ର' : 'Students',
                    count: users.filter((u) => u.role === 'student').length,
                  },
                  {
                    id: 'admin' as const,
                    label: isOr ? 'ପ୍ରଶାସକ' : 'Admins',
                    count: users.filter((u) => u.role === 'admin').length,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleFilter(tab.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    roleFilter === tab.id
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label} <span className="font-mono-tabular text-slate-400">({tab.count})</span>
                </button>
              ))}
            </div>

            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={directorySearch}
                onChange={(e) => setDirectorySearch(e.target.value)}
                placeholder={isOr ? 'ନାମ କିମ୍ବା ID ଖୋଜନ୍ତୁ...' : 'Search name, ID, email...'}
                className="w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-950 min-h-[36px]"
              />
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {filteredUsers.map((u) => {
            const isLocked = Boolean(u.lockedUntil && new Date(u.lockedUntil).getTime() > Date.now());
            return (
              <div key={u.uid} className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-950">
                      {u.displayName}{' '}
                      <span className="font-mono text-xs text-slate-500">({u.userCode})</span>
                    </p>
                    <p className="text-xs text-slate-600">
                      {u.role.toUpperCase()}
                      {u.email ? ` · ${u.email}` : ''}
                      {u.phone ? ` · ${u.phone}` : ''}
                      {u.grade ? ` · ${u.grade}` : ''}
                      {u.mustResetPin ? ' · PIN reset required' : ''}
                      {u.suspended ? ' · SUSPENDED' : ''}
                      {isLocked ? ' · LOCKED' : ''}
                    </p>
                  </div>

                  {canProvision && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {u.role === 'teacher' && (
                      <button
                        type="button"
                        onClick={() => {
                          setResetTargetUid(resetTargetUid === u.uid ? null : u.uid);
                          setTempPin('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        Reset PIN
                      </button>
                    )}
                    {isLocked && (
                      <button
                        type="button"
                        onClick={() => void patchUser(u.uid, { unlock: true }, `Unlocked ${u.userCode}.`)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 px-2.5 py-1.5 text-xs font-bold text-amber-900 cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        Unlock
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void patchUser(
                          u.uid,
                          { suspended: !u.suspended },
                          `${u.displayName} ${u.suspended ? 'reactivated' : 'suspended'}.`
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                        u.suspended
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                          : 'border-rose-200 bg-white text-rose-700 hover:bg-rose-50'
                      }`}
                    >
                      {u.suspended ? 'Activate' : 'Suspend'}
                    </button>
                  </div>
                  )}
                </div>

                {canProvision && resetTargetUid === u.uid && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <input
                      type="password"
                      inputMode="numeric"
                      value={tempPin}
                      onChange={(e) => setTempPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                      placeholder="New temp 6–8 digit PIN"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono text-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => void submitPinReset(u.uid)}
                      className="rounded-lg bg-slate-950 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                    >
                      Issue Temp PIN
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetTargetUid(null)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {!loading && users.length === 0 && (
            <p className="p-6 text-center text-xs text-slate-500">
              No users registered yet in this school tenant.
            </p>
          )}
          {!loading && users.length > 0 && filteredUsers.length === 0 && (
            <p className="p-6 text-center text-xs text-slate-500">
              {isOr
                ? 'ଏହି ଫିଲ୍ଟର୍ ସହ କୌଣସି ବ୍ୟବହାରକାରୀ ମେଳ ଖାଉନାହାନ୍ତି।'
                : 'No users match the selected role filter or search query.'}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

// ======================= IMMUTABLE AUDIT LOGS PANEL =======================
export function AuditLogsPanel({ lang }: { lang: Language }) {
  const isOr = lang === 'or';
  const { apiFetch } = useAuthRbac();
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/audit-logs');
      const data = (await res.json()) as { logs?: AuditLogRow[] };
      if (res.ok && Array.isArray(data.logs)) {
        setLogs(data.logs);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-[#0F2C59]" />
          <div>
            <h3 className="text-sm font-bold text-slate-950">
              {isOr ? 'ଅପରିବର୍ତ୍ତନୀୟ ସୁରକ୍ଷା ଅଡିଟ୍ ଲଗ୍' : 'Immutable Audit Logs (Append-Only)'}
            </h3>
            <p className="text-xs text-slate-500">
              Tracks logins, role changes, PIN resets, branding updates, feature flag toggles, and chapter publishing.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadLogs()}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>
      <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
        {logs.map((row) => (
          <div key={row.id} className="px-5 py-3 flex flex-wrap items-start justify-between gap-2 text-xs">
            <div className="space-y-0.5 min-w-0">
              <p className="font-bold text-slate-950">
                {row.action} <span className="font-normal text-slate-500">→ {row.target}</span>
              </p>
              <p className="text-slate-600">{row.details}</p>
              <p className="text-slate-400">
                {row.actorName} ({row.actorRole})
              </p>
            </div>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
              {new Date(row.timestamp).toLocaleString()}
            </span>
          </div>
        ))}
        {!loading && logs.length === 0 && (
          <p className="p-8 text-center text-xs text-slate-500">No audit entries recorded yet.</p>
        )}
      </div>
    </section>
  );
}
