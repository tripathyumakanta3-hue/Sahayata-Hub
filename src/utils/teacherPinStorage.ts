export const DEFAULT_TEACHER_PIN = '1234';

const PIN_STORAGE_KEY = 'sahayata_teacher_pin_v1';
const SESSION_UNLOCK_KEY = 'sahayata_teacher_portal_unlocked_session_v1';

export function isValidTeacherPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function getStoredTeacherPin(): string {
  try {
    const saved = localStorage.getItem(PIN_STORAGE_KEY);
    if (saved && isValidTeacherPin(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access failures in private/restricted browsers
  }
  return DEFAULT_TEACHER_PIN;
}

export function isUsingDefaultTeacherPin(): boolean {
  return getStoredTeacherPin() === DEFAULT_TEACHER_PIN;
}

export function verifyTeacherPin(candidate: string): boolean {
  if (!isValidTeacherPin(candidate)) return false;
  return candidate === getStoredTeacherPin();
}

export function saveCustomTeacherPin(newPin: string): boolean {
  if (!isValidTeacherPin(newPin)) return false;
  try {
    localStorage.setItem(PIN_STORAGE_KEY, newPin);
    return true;
  } catch {
    return false;
  }
}

export function resetTeacherPinToDefault(): void {
  try {
    localStorage.setItem(PIN_STORAGE_KEY, DEFAULT_TEACHER_PIN);
  } catch {
    // Ignore storage access failures
  }
}

export function isTeacherPortalUnlockedInSession(): boolean {
  try {
    return sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export function setTeacherPortalUnlockedInSession(unlocked: boolean): void {
  try {
    if (unlocked) {
      sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
    } else {
      sessionStorage.removeItem(SESSION_UNLOCK_KEY);
    }
  } catch {
    // Ignore storage access failures
  }
}
