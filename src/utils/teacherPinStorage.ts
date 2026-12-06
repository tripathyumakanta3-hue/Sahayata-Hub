export const DEFAULT_TEACHER_PIN = '1234';

const PIN_STORAGE_KEY = 'sahayata_teacher_pin_v1';
const SESSION_UNLOCK_KEY = 'sahayata_teacher_portal_unlocked_session_v1';
const PERSISTENT_UNLOCK_KEY = 'sahayata_teacher_portal_unlock_state_v2';

// Keep Teacher Portal unlocked across PWA resumes/offline reloads for up to 12 hours
// unless the teacher explicitly taps "Lock Portal".
const UNLOCK_TTL_MS = 12 * 60 * 60 * 1000;

interface PersistedUnlockPayload {
  unlocked: boolean;
  unlockedAt: number;
}

export interface PinVerificationResult {
  valid: boolean;
  persisted: boolean;
  error?: string;
}

export interface PinSaveResult {
  saved: boolean;
  persistedToDevice: boolean;
  error?: string;
}

// In-memory mirrors guarantee PIN verification and unlock state NEVER break
// even when localStorage/sessionStorage are full, blocked, or cleared in PWA/private mode.
let inMemoryPin: string | null = null;
let inMemoryUnlocked = false;
let inMemoryUnlockedAt = 0;

function getStorage(kind: 'local' | 'session'): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    const store = kind === 'local' ? window.localStorage : window.sessionStorage;
    return store ?? null;
  } catch {
    return null;
  }
}

function safeReadStorage(kind: 'local' | 'session', key: string): string | null {
  try {
    const store = getStorage(kind);
    if (!store) return null;
    const raw = store.getItem(key);
    return typeof raw === 'string' ? raw : null;
  } catch {
    return null;
  }
}

function safeWriteStorage(kind: 'local' | 'session', key: string, value: string): boolean {
  try {
    const store = getStorage(kind);
    if (!store) return false;
    store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveStorage(kind: 'local' | 'session', key: string): boolean {
  try {
    const store = getStorage(kind);
    if (!store) return false;
    store.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function normalizePin(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim();
}

export function isValidTeacherPin(pin: string): boolean {
  return /^\d{4}$/.test(normalizePin(pin));
}

export function getStoredTeacherPin(): string {
  const fromStorage = normalizePin(safeReadStorage('local', PIN_STORAGE_KEY));
  if (isValidTeacherPin(fromStorage)) {
    inMemoryPin = fromStorage;
    return fromStorage;
  }

  if (inMemoryPin && isValidTeacherPin(inMemoryPin)) {
    return inMemoryPin;
  }

  return DEFAULT_TEACHER_PIN;
}

export function isUsingDefaultTeacherPin(): boolean {
  return getStoredTeacherPin() === DEFAULT_TEACHER_PIN;
}

export function verifyTeacherPin(candidate: string): boolean {
  try {
    const normalized = normalizePin(candidate);
    if (!isValidTeacherPin(normalized)) return false;
    return normalized === getStoredTeacherPin();
  } catch {
    return false;
  }
}

export function verifyTeacherPinDetailed(candidate: string): PinVerificationResult {
  try {
    const normalized = normalizePin(candidate);
    if (!isValidTeacherPin(normalized)) {
      return { valid: false, persisted: false };
    }

    const expected = getStoredTeacherPin();
    if (normalized !== expected) {
      return { valid: false, persisted: false };
    }

    const persisted = setTeacherPortalUnlockedInSession(true);
    return { valid: true, persisted };
  } catch (err) {
    return {
      valid: false,
      persisted: false,
      error: err instanceof Error ? err.message : 'Verification error',
    };
  }
}

export function saveCustomTeacherPinDetailed(newPin: string): PinSaveResult {
  const normalized = normalizePin(newPin);
  if (!isValidTeacherPin(normalized)) {
    return { saved: false, persistedToDevice: false, error: 'PIN must be 4 digits.' };
  }

  inMemoryPin = normalized;
  const persistedToDevice = safeWriteStorage('local', PIN_STORAGE_KEY, normalized);
  return { saved: true, persistedToDevice };
}

export function saveCustomTeacherPin(newPin: string): boolean {
  return saveCustomTeacherPinDetailed(newPin).saved;
}

export function resetTeacherPinToDefault(): void {
  inMemoryPin = DEFAULT_TEACHER_PIN;
  safeWriteStorage('local', PIN_STORAGE_KEY, DEFAULT_TEACHER_PIN);
}

function readPersistentUnlockPayload(): PersistedUnlockPayload | null {
  const raw = safeReadStorage('local', PERSISTENT_UNLOCK_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedUnlockPayload> | null;
    if (
      parsed &&
      parsed.unlocked === true &&
      typeof parsed.unlockedAt === 'number' &&
      Number.isFinite(parsed.unlockedAt)
    ) {
      return { unlocked: true, unlockedAt: parsed.unlockedAt };
    }
  } catch {
    // Corrupted JSON in storage — purge safely so future unlocks stay clean
    safeRemoveStorage('local', PERSISTENT_UNLOCK_KEY);
  }
  return null;
}

export function isTeacherPortalUnlockedInSession(): boolean {
  const now = Date.now();

  // 1. Check in-memory state first (fastest, works in offline/private/restricted webviews)
  if (inMemoryUnlocked) {
    if (inMemoryUnlockedAt > 0 && now - inMemoryUnlockedAt > UNLOCK_TTL_MS) {
      setTeacherPortalUnlockedInSession(false);
      return false;
    }
    return true;
  }

  // 2. Check active tab sessionStorage
  if (safeReadStorage('session', SESSION_UNLOCK_KEY) === '1') {
    inMemoryUnlocked = true;
    inMemoryUnlockedAt = now;
    return true;
  }

  // 3. Check timestamped localStorage unlock token (survives PWA backgrounding/offline reloads)
  const persisted = readPersistentUnlockPayload();
  if (persisted) {
    const age = now - persisted.unlockedAt;
    if (age >= 0 && age <= UNLOCK_TTL_MS) {
      inMemoryUnlocked = true;
      inMemoryUnlockedAt = persisted.unlockedAt;
      safeWriteStorage('session', SESSION_UNLOCK_KEY, '1');
      return true;
    }
    // Expired — clean up silently
    safeRemoveStorage('local', PERSISTENT_UNLOCK_KEY);
  }

  return false;
}

export function setTeacherPortalUnlockedInSession(unlocked: boolean): boolean {
  const now = Date.now();
  inMemoryUnlocked = unlocked;
  inMemoryUnlockedAt = unlocked ? now : 0;

  if (unlocked) {
    const sessionOk = safeWriteStorage('session', SESSION_UNLOCK_KEY, '1');
    const localOk = safeWriteStorage(
      'local',
      PERSISTENT_UNLOCK_KEY,
      JSON.stringify({ unlocked: true, unlockedAt: now } satisfies PersistedUnlockPayload)
    );
    return sessionOk || localOk;
  }

  const sessionCleared = safeRemoveStorage('session', SESSION_UNLOCK_KEY);
  const localCleared = safeRemoveStorage('local', PERSISTENT_UNLOCK_KEY);
  return sessionCleared || localCleared;
}
