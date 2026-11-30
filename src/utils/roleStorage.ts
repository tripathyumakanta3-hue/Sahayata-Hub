import type { ModuleId, UserRoleId } from '../types';

const ROLE_STORAGE_KEY = 'sahayata_hub_user_role_v1';

const VALID_ROLES: readonly UserRoleId[] = ['farmer', 'learner', 'elder', 'all'];

export function loadSavedUserRole(): UserRoleId | null {
  try {
    const raw = localStorage.getItem(ROLE_STORAGE_KEY);
    if (!raw) return null;
    if ((VALID_ROLES as readonly string[]).includes(raw)) {
      return raw as UserRoleId;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveUserRole(role: UserRoleId): void {
  try {
    localStorage.setItem(ROLE_STORAGE_KEY, role);
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSavedUserRole(): void {
  try {
    localStorage.removeItem(ROLE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Maps each user profile role to its dedicated landing module:
 * - 'farmer'  -> 'krishi'   (Krishi Mitra Hub including Bazaar & Seva Marketplace)
 * - 'learner' -> 'learner'  (Learner Hub for Teachers & Students)
 * - 'elder'   -> 'swasthya' (Swasthya Offline Health, Alarms & Emergency Care)
 * - 'all'     -> 'home'     (Main Dashboard with all 9 modules)
 */
export function getDefaultModuleForRole(role: UserRoleId): ModuleId {
  switch (role) {
    case 'farmer':
      return 'krishi';
    case 'learner':
      return 'learner';
    case 'elder':
      return 'swasthya';
    case 'all':
    default:
      return 'home';
  }
}

export function getRoleDisplayLabel(role: UserRoleId, lang: 'en' | 'or'): string {
  if (lang === 'or') {
    switch (role) {
      case 'farmer':
        return 'ଚାଷୀ (Farmer)';
      case 'learner':
        return 'ଶିକ୍ଷକ / ଛାତ୍ର';
      case 'elder':
        return 'ବୟସ୍କ ନାଗରିକ';
      case 'all':
        return 'ସମସ୍ତ ସେବା';
    }
  }
  switch (role) {
    case 'farmer':
      return 'Farmer';
    case 'learner':
      return 'Teacher / Student';
    case 'elder':
      return 'Citizen Elder';
    case 'all':
      return 'Explore All Features';
  }
}
