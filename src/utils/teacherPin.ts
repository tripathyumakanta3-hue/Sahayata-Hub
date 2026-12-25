const TEACHER_PIN_STORAGE_KEY = 'learner_hub_teacher_pin_v1';
const TEACHER_SESSION_UNLOCK_KEY = 'learner_hub_teacher_unlocked_v1';
const PIN_CHANGE_EVENT = 'learner_hub:teacher_pin_changed';

export function isValidFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

export function hasTeacherPinConfigured(): boolean {
  try {
    const raw = localStorage.getItem(TEACHER_PIN_STORAGE_KEY);
    return typeof raw === 'string' && isValidFourDigitPin(raw);
  } catch {
    return false;
  }
}

export function getTeacherPin(): string | null {
  try {
    const raw = localStorage.getItem(TEACHER_PIN_STORAGE_KEY);
    return typeof raw === 'string' && isValidFourDigitPin(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function isTeacherPortalUnlockedSession(): boolean {
  try {
    if (!hasTeacherPinConfigured()) return false;
    return sessionStorage.getItem(TEACHER_SESSION_UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export function setTeacherSessionUnlocked(unlocked: boolean): void {
  try {
    if (unlocked) {
      sessionStorage.setItem(TEACHER_SESSION_UNLOCK_KEY, '1');
    } else {
      sessionStorage.removeItem(TEACHER_SESSION_UNLOCK_KEY);
    }
    window.dispatchEvent(new CustomEvent(PIN_CHANGE_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function saveTeacherPin(pin: string): boolean {
  const cleaned = pin.trim();
  if (!isValidFourDigitPin(cleaned)) return false;
  try {
    localStorage.setItem(TEACHER_PIN_STORAGE_KEY, cleaned);
    sessionStorage.setItem(TEACHER_SESSION_UNLOCK_KEY, '1');
    window.dispatchEvent(new CustomEvent(PIN_CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function verifyTeacherPin(enteredPin: string): boolean {
  const stored = getTeacherPin();
  if (!stored) return false;
  const ok = enteredPin.trim() === stored;
  if (ok) {
    setTeacherSessionUnlocked(true);
  }
  return ok;
}

export function clearTeacherPin(): void {
  try {
    localStorage.removeItem(TEACHER_PIN_STORAGE_KEY);
    sessionStorage.removeItem(TEACHER_SESSION_UNLOCK_KEY);
    window.dispatchEvent(new CustomEvent(PIN_CHANGE_EVENT));
  } catch {
    // ignore
  }
}

export function subscribeTeacherPinChanges(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener(PIN_CHANGE_EVENT, handler);
  return () => window.removeEventListener(PIN_CHANGE_EVENT, handler);
}
