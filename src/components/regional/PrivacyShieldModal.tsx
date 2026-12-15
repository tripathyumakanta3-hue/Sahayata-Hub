import { useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  ROLE_BADGE_META,
  type RegionalUiLang,
  type VerifiedRoleBadge,
} from '../../data/sambalpuriCultureData';

export interface VerifiedIdentityInfo {
  handle: string;
  displayName: string;
  roleBadge: VerifiedRoleBadge;
  district: string;
  verifiedAt?: string;
  privacyShieldActive: boolean;
  encryptedVaultStored: boolean;
}

interface PrivacyShieldModalProps {
  open: boolean;
  uiLang: RegionalUiLang;
  currentIdentity: VerifiedIdentityInfo;
  isSessionVerified: boolean;
  onClose: () => void;
  onVerified: (sessionToken: string, identity: VerifiedIdentityInfo) => void;
}

const ODISHA_DISTRICTS = [
  'Sambalpur',
  'Subarnapur (Sonepur)',
  'Bargarh',
  'Balangir',
  'Jharsuguda',
  'Sundargarh',
  'Kalahandi',
  'Koraput',
  'Nuapada',
  'Boudh',
  'Deogarh',
  'Cuttack',
  'Khordha (Bhubaneswar)',
  'Puri',
  'Ganjam',
];

export function PrivacyShieldModal({
  open,
  uiLang,
  currentIdentity,
  isSessionVerified,
  onClose,
  onVerified,
}: PrivacyShieldModalProps) {
  const isEn = uiLang === 'en';
  const isSbp = uiLang === 'sbp';

  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [handleInput, setHandleInput] = useState(
    currentIdentity.handle || '@farmer_subarnapur'
  );
  const [displayName, setDisplayName] = useState(currentIdentity.displayName || '');
  const [district, setDistrict] = useState(currentIdentity.district || 'Sambalpur');
  const [roleBadge, setRoleBadge] = useState<VerifiedRoleBadge>(
    currentIdentity.roleBadge || 'certified_farmer'
  );
  const [mobileNumber, setMobileNumber] = useState('');
  const [simComplianceAccepted, setSimComplianceAccepted] = useState(true);

  const [challengeId, setChallengeId] = useState('');
  const [maskedMobile, setMaskedMobile] = useState('');
  const [sandboxOtpPreview, setSandboxOtpPreview] = useState('');
  const [otpInput, setOtpInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleRequestOtp = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/regional/identity/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle: handleInput.trim(),
          displayName: displayName.trim() || undefined,
          district,
          roleBadge,
          mobileNumber: mobileNumber.trim(),
          simComplianceAccepted,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        challengeId?: string;
        handle?: string;
        maskedMobile?: string;
        sandboxOtpPreview?: string;
        error?: string;
      };
      if (!res.ok || !data.challengeId) {
        setErrorMsg(data.error || 'Could not start SIM/OTP verification.');
        return;
      }
      setChallengeId(data.challengeId);
      setHandleInput(data.handle || handleInput);
      setMaskedMobile(data.maskedMobile || '');
      setSandboxOtpPreview(data.sandboxOtpPreview || '');
      setOtpInput('');
      setStep('otp');
    } catch {
      setErrorMsg(
        isEn
          ? 'Network error while requesting OTP. Please try again.'
          : 'OTP ପଠାଇବାରେ ନେଟୱର୍କ ତ୍ରୁଟି ହେଲା। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/regional/identity/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId,
          otp: otpInput.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        sessionToken?: string;
        identity?: VerifiedIdentityInfo;
        error?: string;
      };
      if (!res.ok || !data.sessionToken || !data.identity) {
        setErrorMsg(data.error || 'OTP verification failed.');
        return;
      }
      onVerified(data.sessionToken, data.identity);
      setStep('details');
      setMobileNumber('');
      setOtpInput('');
      onClose();
    } catch {
      setErrorMsg(
        isEn
          ? 'Could not verify OTP right now.'
          : 'OTP ଯାଞ୍ଚ ହୋଇପାରିଲା ନାହିଁ।'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hybrid Identity and Privacy Shield"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-[#075E54] text-white px-5 py-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-5 h-5 text-emerald-200" />
            </span>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold leading-tight">
                {isEn
                  ? 'Hybrid Identity & Privacy Shield'
                  : isSbp
                    ? 'ଗୋପନୀୟ @handle ଆର୍ SIM ଯାଞ୍ଚ ସୁରକ୍ଷା'
                    : 'ଗୋପନୀୟ @handle ଓ SIM ଯାଞ୍ଚ ସୁରକ୍ଷା'}
              </h3>
              <p className="text-xs text-emerald-100 mt-1">
                {isEn
                  ? 'Chat with a unique @handle while your mobile number stays encrypted & hidden.'
                  : 'ଆପଣଙ୍କ ମୋବାଇଲ୍ ନମ୍ବର ସମ୍ପୂର୍ଣ୍ଣ ଗୁପ୍ତ ରହିବ — କେବଳ @handle ରେ ଚାଟ୍ କରନ୍ତୁ।'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy shield dialog"
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Architecture Assurance Note */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 space-y-1.5">
            <div className="flex items-center gap-2 font-extrabold text-slate-900">
              <Lock className="w-4 h-4 text-[#075E54] shrink-0" />
              <span>
                {isEn
                  ? 'Zero-Spam Privacy + Lawful Accountability'
                  : 'ସ୍ପାମ୍-ମୁକ୍ତ ଗୋପନୀୟତା + ସରକାରୀ ସୁରକ୍ଷା ଯାଞ୍ଚ'}
              </span>
            </div>
            <p className="leading-relaxed">
              {isEn
                ? '1) Other members only see your @handle and verified role badge — never your phone number. 2) Your SIM number is encrypted (AES-256-GCM) in a backend compliance register accessible strictly through formal legal audit procedures.'
                : '୧) ଅନ୍ୟ ସଦସ୍ୟମାନେ କେବଳ ଆପଣଙ୍କ @handle ଓ ଯାଞ୍ଚିତ ପଦବୀ ଦେଖିବେ — ମୋବାଇଲ୍ ନମ୍ବର ନୁହେଁ। ୨) ଆପଣଙ୍କ SIM ବିବରଣୀ AES-256-GCM ଏନକ୍ରିପସନ୍‌ରେ ସୁରକ୍ଷିତ ରହେ ଓ କେବଳ ଆଇନଗତ ପ୍ରକ୍ରିୟାରେ ଯାଞ୍ଚଯୋଗ୍ୟ।'}
            </p>
          </div>

          {isSessionVerified && step === 'details' && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-950 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {isEn
                  ? `Active Verified Shield: ${currentIdentity.handle} (${ROLE_BADGE_META[currentIdentity.roleBadge].labelEn}). Re-verify below to switch handle or role.`
                  : `ସକ୍ରିୟ ସୁରକ୍ଷା: ${currentIdentity.handle}। ନୂଆ @handle ବା ପଦବୀ ବଦଳାଇବା ପାଇଁ ତଳେ ଯାଞ୍ଚ କରନ୍ତୁ।`}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
              {errorMsg}
            </div>
          )}

          {step === 'details' ? (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">
                    {isEn ? 'Unique @handle (Public)' : 'ଆପଣଙ୍କ @handle (ସାର୍ବଜନୀନ)'}
                  </span>
                  <input
                    type="text"
                    value={handleInput}
                    onChange={(e) => setHandleInput(e.target.value)}
                    placeholder="@farmer_subarnapur"
                    maxLength={25}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono text-slate-900 min-h-[42px]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">
                    {isEn ? 'Display Name' : 'ପ୍ରଦର୍ଶିତ ନାମ'}
                  </span>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder={isEn ? 'e.g. Ramesh Meher' : 'ଯଥା: ରମେଶ ମେହେର'}
                    maxLength={48}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 min-h-[42px]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">
                    {isEn ? 'Verified Community Role' : 'ଯାଞ୍ଚିତ ସମାଜ ପଦବୀ (Trust Badge)'}
                  </span>
                  <select
                    value={roleBadge}
                    onChange={(e) => setRoleBadge(e.target.value as VerifiedRoleBadge)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 min-h-[42px]"
                  >
                    <option value="certified_farmer">
                      {isEn ? 'Certified Farmer' : 'ପ୍ରମାଣିତ ଚାଷୀ (Certified Farmer)'}
                    </option>
                    <option value="certified_teacher">
                      {isEn ? 'Certified Teacher (School Admin)' : 'ପ୍ରମାଣିତ ଶିକ୍ଷକ (School Admin)'}
                    </option>
                    <option value="verified_official">
                      {isEn ? 'Verified Official (Broadcast)' : 'ଯାଞ୍ଚିତ ଅଧିକାରୀ (Broadcast)'}
                    </option>
                    <option value="verified_citizen">
                      {isEn ? 'Verified Community Member' : 'ଯାଞ୍ଚିତ ସଦସ୍ୟ (Verified Member)'}
                    </option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">
                    {isEn ? 'District' : 'ଜିଲ୍ଲା'}
                  </span>
                  <select
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 min-h-[42px]"
                  >
                    {ODISHA_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-[#075E54]" />
                  <span>
                    {isEn
                      ? '10-Digit SIM Mobile Number (Encrypted Backend Only — Never Shown)'
                      : '୧୦-ଅଙ୍କ SIM ମୋବାଇଲ୍ ନମ୍ବର (କେବଳ ଗୋପନୀୟ ଯାଞ୍ଚ ପାଇଁ — କେବେ ଦେଖାଯିବ ନାହିଁ)'}
                  </span>
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="9861012345"
                  maxLength={10}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono tracking-wider text-slate-900 min-h-[42px]"
                />
              </label>

              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={simComplianceAccepted}
                  onChange={(e) => setSimComplianceAccepted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-[#075E54]"
                />
                <span className="leading-snug">
                  {isEn
                    ? 'I consent to SIM/OTP verification and encrypted backend identity mapping for anti-fraud & lawful accountability.'
                    : 'ଠକେଇ ରୋକିବା ଓ ଆଇନଗତ ସୁରକ୍ଷା ପାଇଁ SIM/OTP ଯାଞ୍ଚ ଓ ଏନକ୍ରିପ୍ଟେଡ୍ ପଞ୍ଜୀକରଣକୁ ମୁଁ ସମ୍ମତି ଦେଉଛି।'}
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[42px]"
                >
                  {isEn ? 'Cancel' : 'ବାତିଲ୍'}
                </button>
                <button
                  type="button"
                  disabled={submitting || mobileNumber.length !== 10 || !handleInput.trim()}
                  onClick={handleRequestOtp}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#075E54] hover:bg-[#054c44] disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold cursor-pointer min-h-[42px]"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <KeyRound className="w-4 h-4" />
                  )}
                  <span>{isEn ? 'Verify SIM & Send OTP' : 'SIM ଯାଞ୍ଚ ଓ OTP ପଠାନ୍ତୁ'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2 text-xs text-emerald-950">
                <p className="font-extrabold">
                  {isEn
                    ? `SIM Compliance Passed · OTP Sent to ${maskedMobile}`
                    : `SIM ଯାଞ୍ଚ ସଫଳ · ${maskedMobile} କୁ OTP ପଠାଗଲା`}
                </p>
                {sandboxOtpPreview && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-emerald-200">
                    <span>
                      {isEn ? 'Preview SMS OTP:' : 'ପରୀକ୍ଷା SMS OTP:'}{' '}
                      <strong className="font-mono text-sm tracking-widest">
                        {sandboxOtpPreview}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setOtpInput(sandboxOtpPreview)}
                      className="px-2.5 py-1 rounded-lg bg-[#075E54] text-white text-[11px] font-bold cursor-pointer"
                    >
                      {isEn ? 'Auto-fill OTP' : 'OTP ଭରନ୍ତୁ'}
                    </button>
                  </div>
                )}
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-700">
                  {isEn ? 'Enter 6-Digit Verification OTP' : '୬-ଅଙ୍କ OTP ଲେଖନ୍ତୁ'}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  maxLength={6}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-center text-lg font-mono font-extrabold tracking-[0.35em] text-slate-950 min-h-[48px]"
                />
              </label>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('details');
                    setErrorMsg(null);
                  }}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[42px]"
                >
                  {isEn ? 'Back' : 'ପଛକୁ'}
                </button>
                <button
                  type="button"
                  disabled={submitting || otpInput.length !== 6}
                  onClick={handleVerifyOtp}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#075E54] hover:bg-[#054c44] disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold cursor-pointer min-h-[42px]"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>
                    {isEn ? 'Activate Privacy Shield' : 'ଗୋପନୀୟତା ସୁରକ୍ଷା ଚାଲୁ କରନ୍ତୁ'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
