import type { ModuleId, UserRoleId } from '../types';

const ROLE_STORAGE_KEY = 'sahayata_hub_user_role_v1';

const VALID_ROLES: readonly UserRoleId[] = ['citizen', 'farmer', 'learner', 'elder', 'all'];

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
 * - 'citizen' -> 'helpdesk' (Unified HELPDESK: Kaushal, Rojgar Seba, Civic, Career & Schemes)
 * - 'farmer'  -> 'krishi'   (Krishi Mitra Hub including Mandi Price & Crop Monitor)
 * - 'learner' -> 'learner'  (Learner Hub for Teachers & Students)
 * - 'elder'   -> 'swasthya' (Swasthya Offline Health, Alarms & Emergency Care)
 * - 'all'     -> 'home'     (Main Dashboard with all modules)
 */
export function getDefaultModuleForRole(role: UserRoleId): ModuleId {
  switch (role) {
    case 'citizen':
      return 'helpdesk';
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
      case 'citizen':
        return 'ନାଗରିକ (Citizens)';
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
    case 'citizen':
      return 'Citizens';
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
