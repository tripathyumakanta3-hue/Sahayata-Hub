import type { Language, UserProfilePreferences, UserRoleId } from '../types';

const PROFILE_STORAGE_KEY = 'learner_hub_user_profile_v1';
const LEARNER_ROLE_STORAGE_KEY = 'sahayata_hub_learner_role_v1';

const DEFAULT_PROFILE: UserProfilePreferences = {
  preferredRole: 'student',
  displayName: '',
  schoolOrClass: 'School Sahayak',
  contactInfo: '',
  updatedAt: '',
};

function normalizeRole(raw: unknown): UserRoleId {
  if (raw === 'developer') return 'developer';
  if (raw === 'admin') return 'admin';
  if (raw === 'teacher') return 'teacher';
  return 'student';
}

export function loadUserProfile(): UserProfilePreferences {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserProfilePreferences>;
      return {
        preferredRole: normalizeRole(parsed.preferredRole),
        displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
        schoolOrClass:
          typeof parsed.schoolOrClass === 'string' && parsed.schoolOrClass.trim()
            ? parsed.schoolOrClass
            : 'School Sahayak',
        contactInfo: typeof parsed.contactInfo === 'string' ? parsed.contactInfo : '',
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    }
    const legacyLearnerTab = localStorage.getItem(LEARNER_ROLE_STORAGE_KEY);
    if (legacyLearnerTab === 'teachers') {
      return { ...DEFAULT_PROFILE, preferredRole: 'teacher' };
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_PROFILE };
}

export function saveUserProfile(
  updates: Partial<UserProfilePreferences>
): UserProfilePreferences {
  const current = loadUserProfile();
  const next: UserProfilePreferences = {
    preferredRole: updates.preferredRole ?? current.preferredRole,
    displayName:
      updates.displayName !== undefined ? updates.displayName.trim() : current.displayName,
    schoolOrClass:
      updates.schoolOrClass !== undefined
        ? updates.schoolOrClass.trim() || 'School Sahayak'
        : current.schoolOrClass,
    contactInfo:
      updates.contactInfo !== undefined ? updates.contactInfo.trim() : current.contactInfo,
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
    if (next.preferredRole === 'teacher' || next.preferredRole === 'student') {
      localStorage.setItem(
        LEARNER_ROLE_STORAGE_KEY,
        next.preferredRole === 'teacher' ? 'teachers' : 'students'
      );
    }
  } catch {
    // ignore storage errors
  }
  return next;
}

export function clearUserProfile(): void {
  try {
    localStorage.removeItem(PROFILE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function getRoleDisplayLabel(role: UserRoleId, lang: Language): string {
  if (lang === 'or') {
    if (role === 'developer') return 'ଡେଭଲପର୍ (Developer)';
    if (role === 'admin') return 'ପ୍ରଶାସକ (Admin)';
    if (role === 'teacher') return 'ଶିକ୍ଷକ (Teacher)';
    return 'ଛାତ୍ରଛାତ୍ରୀ (Student)';
  }
  if (lang === 'hi') {
    if (role === 'developer') return 'डेवलपर (Developer)';
    if (role === 'admin') return 'प्रशासक (Admin)';
    if (role === 'teacher') return 'शिक्षक (Teacher)';
    return 'छात्र (Student)';
  }
  if (role === 'developer') return 'Developer';
  if (role === 'admin') return 'Administrator';
  if (role === 'teacher') return 'Teacher';
  return 'Student';
}
