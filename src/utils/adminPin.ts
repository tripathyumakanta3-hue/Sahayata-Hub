const ADMIN_PIN_STORAGE_KEY = 'ichhapur_admin_pin_v1';
const ADMIN_SESSION_UNLOCK_KEY = 'ichhapur_admin_unlocked_v1';
const ADMIN_PIN_CHANGE_EVENT = 'ichhapur:admin_pin_changed';

export function isValidAdminPin(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

export function hasAdminPinConfigured(): boolean {
  try {
    const raw = localStorage.getItem(ADMIN_PIN_STORAGE_KEY);
    return typeof raw === 'string' && isValidAdminPin(raw);
  } catch {
    return false;
  }
}

function getAdminPin(): string | null {
  try {
    const raw = localStorage.getItem(ADMIN_PIN_STORAGE_KEY);
    return typeof raw === 'string' && isValidAdminPin(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function isAdminPortalUnlockedSession(): boolean {
  try {
    if (!hasAdminPinConfigured()) return false;
    return sessionStorage.getItem(ADMIN_SESSION_UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAdminSessionUnlocked(unlocked: boolean): void {
  try {
    if (unlocked) {
      sessionStorage.setItem(ADMIN_SESSION_UNLOCK_KEY, '1');
    } else {
      sessionStorage.removeItem(ADMIN_SESSION_UNLOCK_KEY);
    }
    window.dispatchEvent(new CustomEvent(ADMIN_PIN_CHANGE_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function saveAdminPin(pin: string): boolean {
  const cleaned = pin.trim();
  if (!isValidAdminPin(cleaned)) return false;
  try {
    localStorage.setItem(ADMIN_PIN_STORAGE_KEY, cleaned);
    sessionStorage.setItem(ADMIN_SESSION_UNLOCK_KEY, '1');
    window.dispatchEvent(new CustomEvent(ADMIN_PIN_CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function verifyAdminPin(enteredPin: string): boolean {
  const stored = getAdminPin();
  if (!stored) return false;
  const ok = enteredPin.trim() === stored;
  if (ok) {
    setAdminSessionUnlocked(true);
  }
  return ok;
}

export function clearAdminPin(): void {
  try {
    localStorage.removeItem(ADMIN_PIN_STORAGE_KEY);
    sessionStorage.removeItem(ADMIN_SESSION_UNLOCK_KEY);
    window.dispatchEvent(new CustomEvent(ADMIN_PIN_CHANGE_EVENT));
  } catch {
    // ignore
  }
}

export function subscribeAdminPinChanges(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener(ADMIN_PIN_CHANGE_EVENT, handler);
  return () => window.removeEventListener(ADMIN_PIN_CHANGE_EVENT, handler);
}
