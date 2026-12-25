/**
 * School-Friendly Simple User ID ↔ Firebase Auth Email Utilities
 *
 * Allows students and teachers to sign in with short, easy-to-remember IDs
 * (e.g., "9a01", "rahul9a", "101") while transparently mapping non-email IDs
 * to `{userId}@{schoolCode}.school` for Firebase Auth.
 */

export function sanitizeSchoolCode(schoolId?: string | null): string {
  const raw = String(schoolId || 'school').trim().toLowerCase();
  const cleaned = raw
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 40);
  return cleaned || 'school';
}

export function sanitizeSimpleUserId(raw?: string | null): string {
  const trimmed = String(raw || '').trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.includes('@')) return trimmed;
  return trimmed
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9._-]+/g, '')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 48);
}

/**
 * Converts a simple User ID to `{userId}@{schoolCode}.school`.
 * If the input already contains `@`, it is returned normalized as-is.
 */
export function mapUserIdToFirebaseEmail(
  rawUserIdOrEmail: string,
  schoolId?: string | null
): string {
  const trimmed = String(rawUserIdOrEmail || '').trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.includes('@')) return trimmed;
  const cleanId = sanitizeSimpleUserId(trimmed);
  if (!cleanId) return '';
  return `${cleanId}@${sanitizeSchoolCode(schoolId)}.school`;
}

/**
 * Normalizes class values like "9", "IX", "class 9", "9th" into "Class 9".
 */
export function normalizeClassLabel(rawClass?: string | null): string {
  const trimmed = String(rawClass || '').trim();
  if (!trimmed) return '';
  const digits = trimmed.match(/\d+/);
  if (digits) {
    return `Class ${Number(digits[0])}`;
  }
  const romanMap: Record<string, number> = {
    i: 1,
    ii: 2,
    iii: 3,
    iv: 4,
    v: 5,
    vi: 6,
    vii: 7,
    viii: 8,
    ix: 9,
    x: 10,
    xi: 11,
    xii: 12,
  };
  const key = trimmed.toLowerCase().replace(/^class\s*/i, '').trim();
  if (romanMap[key]) return `Class ${romanMap[key]}`;
  return trimmed.slice(0, 32);
}

export function normalizeSectionLabel(rawSection?: string | null): string {
  const trimmed = String(rawSection || '').trim();
  if (!trimmed) return '';
  return trimmed
    .replace(/^sec(?:tion)?\.?\s*/i, '')
    .toUpperCase()
    .slice(0, 12);
}

/**
 * Generates a short school-friendly student User ID like "9a01".
 */
export function generateSimpleStudentUserId(
  className: string,
  section: string,
  rollNo: string,
  fallbackIndex = 1
): string {
  const normClass = normalizeClassLabel(className);
  const classPart = (normClass.match(/\d+/)?.[0] || normClass.replace(/[^a-z0-9]/gi, '') || 's').toLowerCase();
  const secPart = (normalizeSectionLabel(section).replace(/[^a-z0-9]/gi, '') || 'a').toLowerCase();
  const rawRoll = String(rollNo || '').replace(/\D/g, '');
  const rollNum = rawRoll ? parseInt(rawRoll, 10) : fallbackIndex;
  const rollPart = String(Math.max(1, rollNum)).padStart(2, '0');
  return sanitizeSimpleUserId(`${classPart}${secPart}${rollPart}`);
}

export type DefaultPasswordMode = '123456' | 'name123';

/**
 * Generates a simple default password (guaranteed >= 6 characters for Firebase Auth).
 */
export function generateSimpleDefaultPassword(
  fullName?: string,
  mode: DefaultPasswordMode = '123456'
): string {
  if (mode === 'name123' && fullName) {
    const first = fullName
      .trim()
      .split(/\s+/)[0]
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    if (first.length >= 2) {
      const candidate = `${first}123`;
      return candidate.length >= 6 ? candidate.slice(0, 24) : `${candidate}000`.slice(0, 6);
    }
  }
  return '123456';
}

export function getFirebaseAuthErrorLabel(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (raw.includes('auth/email-already-in-use')) {
    return 'auth/email-already-in-use — User ID already exists';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'auth/invalid-email — Invalid User ID format';
  }
  if (raw.includes('auth/weak-password')) {
    return 'auth/weak-password — Password must be at least 6 characters';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'auth/operation-not-allowed — Enable Email/Password in Firebase Auth Console';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'auth/too-many-requests — Rate limit hit, retry shortly';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'auth/network-request-failed — Check internet connection';
  }
  if (raw.includes('permission-denied') || raw.includes('PERMISSION_DENIED')) {
    return 'permission-denied — Firestore blocked write (ensure signed in as School Admin)';
  }
  return raw.slice(0, 140) || 'Unknown error';
}
