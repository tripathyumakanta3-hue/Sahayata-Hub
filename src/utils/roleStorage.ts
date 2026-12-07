import type { ModuleId, UserIdType, UserOnboardingProfile, UserRoleId } from '../types';

const ONBOARDING_PROFILE_KEY = 'sahayata_hub_onboarding_profile_v1';
const ROLE_STORAGE_KEY = 'sahayata_hub_user_role_v1';
const LEARNER_ROLE_STORAGE_KEY = 'sahayata_hub_learner_role_v1';

export const CORE_USER_ROLES: readonly UserRoleId[] = [
  'farmer',
  'teacher',
  'student',
  'citizen',
];

// In-memory mirror guarantees onboarding state stays consistent in standalone PWA mode
// even if browser storage is temporarily restricted or throws quota errors.
let inMemoryProfile: UserOnboardingProfile | null = null;

function getStorage(kind: 'local' | 'session'): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function safeRead(kind: 'local' | 'session', key: string): string | null {
  try {
    const store = getStorage(kind);
    if (!store) return null;
    const raw = store.getItem(key);
    return typeof raw === 'string' ? raw : null;
  } catch {
    return null;
  }
}

function safeWrite(kind: 'local' | 'session', key: string, value: string): boolean {
  try {
    const store = getStorage(kind);
    if (!store) return false;
    store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemove(kind: 'local' | 'session', key: string): void {
  try {
    const store = getStorage(kind);
    store?.removeItem(key);
  } catch {
    // Ignore storage removal errors
  }
}

export function isValidUserRole(value: unknown): value is UserRoleId {
  return typeof value === 'string' && (CORE_USER_ROLES as readonly string[]).includes(value);
}

/**
 * Maps legacy role IDs (from older app versions) to the closest of the 4 core roles
 * so returning devices get a sensible default selection during mandatory onboarding.
 */
export function mapLegacyRoleHint(): UserRoleId | null {
  const raw = safeRead('local', ROLE_STORAGE_KEY);
  if (!raw) return null;
  if (isValidUserRole(raw)) return raw;
  if (raw === 'learner') {
    const learnerTab = safeRead('local', LEARNER_ROLE_STORAGE_KEY);
    return learnerTab === 'teachers' ? 'teacher' : 'student';
  }
  if (raw === 'elder' || raw === 'all') return 'citizen';
  return null;
}

export interface UserIdValidationResult {
  valid: boolean;
  normalized: string;
  idType: UserIdType | null;
  errorEn?: string;
  errorOr?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Validates and normalizes a unique User ID entered as either an email address
 * or a mobile phone number (10-digit Indian mobile or 10-15 digit international).
 */
export function validateUserId(rawInput: string): UserIdValidationResult {
  const trimmed = typeof rawInput === 'string' ? rawInput.trim() : '';

  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      idType: null,
      errorEn: 'Please enter your mobile number or email address.',
      errorOr: 'ଦୟାକରି ଆପଣଙ୍କର ମୋବାଇଲ୍ ନମ୍ବର କିମ୍ବା ଇମେଲ୍ ଠିକଣା ଦିଅନ୍ତୁ।',
    };
  }

  // Email check when '@' is present or letters exist
  if (trimmed.includes('@') || /[a-zA-Z]/.test(trimmed)) {
    const lowerEmail = trimmed.toLowerCase();
    if (EMAIL_PATTERN.test(lowerEmail) && lowerEmail.length <= 120) {
      return {
        valid: true,
        normalized: lowerEmail,
        idType: 'email',
      };
    }
    return {
      valid: false,
      normalized: '',
      idType: null,
      errorEn: 'Please enter a valid email address (e.g., name@example.com) or a 10-digit mobile number.',
      errorOr: 'ଦୟାକରି ଏକ ସଠିକ୍ ଇମେଲ୍ (ଯଥା: name@example.com) କିମ୍ବା ୧୦-ଅଙ୍କ ମୋବାଇଲ୍ ନମ୍ବର ଦିଅନ୍ତୁ।',
    };
  }

  // Mobile number check: strip spaces, hyphens, parentheses, and leading +91 / 0
  const digitsOnly = trimmed.replace(/[^\d]/g, '');
  let normalizedMobile = digitsOnly;

  if (normalizedMobile.length === 12 && normalizedMobile.startsWith('91')) {
    normalizedMobile = normalizedMobile.slice(2);
  } else if (normalizedMobile.length === 11 && normalizedMobile.startsWith('0')) {
    normalizedMobile = normalizedMobile.slice(1);
  }

  if (/^\d{10}$/.test(normalizedMobile)) {
    return {
      valid: true,
      normalized: `+91 ${normalizedMobile}`,
      idType: 'mobile',
    };
  }

  if (/^\d{11,15}$/.test(digitsOnly)) {
    return {
      valid: true,
      normalized: `+${digitsOnly}`,
      idType: 'mobile',
    };
  }

  return {
    valid: false,
    normalized: '',
    idType: null,
    errorEn: 'Enter a valid 10-digit mobile number (e.g., 9876543210) or an email address.',
    errorOr: 'ଦୟାକରି ଏକ ସଠିକ୍ ୧୦-ଅଙ୍କ ମୋବାଇଲ୍ ନମ୍ବର (ଯଥା: 9876543210) କିମ୍ବା ଇମେଲ୍ ଦିଅନ୍ତୁ।',
  };
}

function parseProfileJson(raw: string | null): UserOnboardingProfile | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<UserOnboardingProfile> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!isValidUserRole(parsed.role)) return null;
    if (typeof parsed.userId !== 'string' || !parsed.userId.trim()) return null;

    const checked = validateUserId(parsed.userId);
    if (!checked.valid || !checked.idType) return null;

    const nowIso = new Date().toISOString();
    return {
      role: parsed.role,
      userId: checked.normalized,
      userIdType: parsed.userIdType === 'email' || parsed.userIdType === 'mobile'
        ? parsed.userIdType
        : checked.idType,
      onboardedAt: typeof parsed.onboardedAt === 'string' ? parsed.onboardedAt : nowIso,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : nowIso,
    };
  } catch {
    // Corrupted JSON — clear safely so standalone PWA boot never crashes
    safeRemove('local', ONBOARDING_PROFILE_KEY);
    safeRemove('session', ONBOARDING_PROFILE_KEY);
    return null;
  }
}

export function loadOnboardingProfile(): UserOnboardingProfile | null {
  if (inMemoryProfile) {
    return inMemoryProfile;
  }

  const fromLocal = parseProfileJson(safeRead('local', ONBOARDING_PROFILE_KEY));
  if (fromLocal) {
    inMemoryProfile = fromLocal;
    safeWrite('session', ONBOARDING_PROFILE_KEY, JSON.stringify(fromLocal));
    return fromLocal;
  }

  const fromSession = parseProfileJson(safeRead('session', ONBOARDING_PROFILE_KEY));
  if (fromSession) {
    inMemoryProfile = fromSession;
    safeWrite('local', ONBOARDING_PROFILE_KEY, JSON.stringify(fromSession));
    return fromSession;
  }

  return null;
}

export function saveOnboardingProfile(
  role: UserRoleId,
  rawUserId: string
): { profile: UserOnboardingProfile | null; persisted: boolean; errorEn?: string; errorOr?: string } {
  if (!isValidUserRole(role)) {
    return {
      profile: null,
      persisted: false,
      errorEn: 'Please choose your role to continue.',
      errorOr: 'ଆଗକୁ ବଢ଼ିବା ପାଇଁ ଦୟାକରି ଆପଣଙ୍କର ଭୂମିକା ବାଛନ୍ତୁ।',
    };
  }

  const validation = validateUserId(rawUserId);
  if (!validation.valid || !validation.idType) {
    return {
      profile: null,
      persisted: false,
      errorEn: validation.errorEn,
      errorOr: validation.errorOr,
    };
  }

  const existing = loadOnboardingProfile();
  const nowIso = new Date().toISOString();
  const profile: UserOnboardingProfile = {
    role,
    userId: validation.normalized,
    userIdType: validation.idType,
    onboardedAt: existing?.onboardedAt ?? nowIso,
    updatedAt: nowIso,
  };

  inMemoryProfile = profile;
  const serialized = JSON.stringify(profile);
  const localOk = safeWrite('local', ONBOARDING_PROFILE_KEY, serialized);
  const sessionOk = safeWrite('session', ONBOARDING_PROFILE_KEY, serialized);

  // Sync legacy role key & Learner Hub sub-tab preference
  safeWrite('local', ROLE_STORAGE_KEY, role);
  if (role === 'teacher') {
    safeWrite('local', LEARNER_ROLE_STORAGE_KEY, 'teachers');
  } else if (role === 'student') {
    safeWrite('local', LEARNER_ROLE_STORAGE_KEY, 'students');
  }

  return {
    profile,
    persisted: localOk || sessionOk,
  };
}

export function updateSavedUserRole(role: UserRoleId): UserOnboardingProfile | null {
  const existing = loadOnboardingProfile();
  if (!existing) return null;
  const result = saveOnboardingProfile(role, existing.userId);
  return result.profile;
}

export function clearOnboardingProfile(): void {
  inMemoryProfile = null;
  safeRemove('local', ONBOARDING_PROFILE_KEY);
  safeRemove('session', ONBOARDING_PROFILE_KEY);
  safeRemove('local', ROLE_STORAGE_KEY);
}

/**
 * Maps each of the 4 onboarding roles to its primary landing module:
 * - 'farmer'  -> 'krishi'   (Krishi Mitra Hub)
 * - 'teacher' -> 'learner'  (Learner Hub -> Teacher Portal)
 * - 'student' -> 'learner'  (Learner Hub -> Student Portal)
 * - 'citizen' -> 'helpdesk' (Unified HELPDESK: Kaushal, Rojgar Seba, Civic, Career & Schemes)
 */
export function getDefaultModuleForRole(role: UserRoleId): ModuleId {
  switch (role) {
    case 'farmer':
      return 'krishi';
    case 'teacher':
    case 'student':
      return 'learner';
    case 'citizen':
    default:
      return 'helpdesk';
  }
}

export function getRoleDisplayLabel(role: UserRoleId, lang: 'en' | 'or'): string {
  if (lang === 'or') {
    switch (role) {
      case 'farmer':
        return 'ଚାଷୀ (Farmer)';
      case 'teacher':
        return 'ଶିକ୍ଷକ (Teacher)';
      case 'student':
        return 'ଛାତ୍ର (Student)';
      case 'citizen':
        return 'ନାଗରିକ (Citizen)';
    }
  }
  switch (role) {
    case 'farmer':
      return 'Farmer';
    case 'teacher':
      return 'Teacher';
    case 'student':
      return 'Student';
    case 'citizen':
      return 'Citizen';
  }
}
