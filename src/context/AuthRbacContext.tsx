import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase';
import type { Language } from '../types';
import { normalizeAppLanguage, readStoredLanguage, storeLanguage } from '../i18n/trilingual';
import { setTeacherSessionUnlocked } from '../utils/teacherPin';
import { setAdminSessionUnlocked } from '../utils/adminPin';
import { clearUserProfile, saveUserProfile } from '../utils/roleStorage';
import { setActiveOfflineScope } from '../utils/offlineMaterialsDb';
import {
  SCHOOL_PROFILE_UPDATED_EVENT,
  loadMasterSchoolProfile,
  saveMasterSchoolProfile,
  type MasterSchoolProfile,
  type SchoolSectionId,
} from '../utils/schoolMasterSync';
import {
  isValidUdiseCode,
  persistActiveSchoolUdise,
  readActiveSchoolUdise,
  registerOrJoinSchoolWithTeacher,
  sanitizeUdiseInput,
  subscribeSharedSchoolProfile,
  subscribeSharedSchoolSectionsConfig,
  subscribeSharedSchoolStaff,
  type SchoolStaffMember,
} from '../utils/schoolTenantFirestore';

export type RbacRole = 'student' | 'teacher' | 'admin' | 'developer';
export type DevBypassRole = 'student' | 'teacher' | 'admin';

export const DEVELOPER_EMAIL = 'tripathyumakanta3@gmail.com';
// Developer Mode is strictly hidden from teachers and office staff unless enabled at build time.
export const ENABLE_DEV_MODE = import.meta.env.VITE_ENABLE_DEV_MODE === 'true';

export function isVerifiedDeveloperSession(session: VerifiedSession | null | undefined): boolean {
  if (!ENABLE_DEV_MODE || !session) return false;
  return (
    typeof session.email === 'string' &&
    session.email.trim().toLowerCase() === DEVELOPER_EMAIL &&
    session.emailVerified === true
  );
}

export function getDashboardPathForRole(_role: RbacRole): string {
  return '/';
}

export interface FeatureFlags {
  pdfIngestion: boolean;
  panchpadiPlans: boolean;
  joyfulLearning: boolean;
  doubtSolver: boolean;
  faceScanAttendance: boolean;
  omrScanner: boolean;
  mdmCalculator: boolean;
  smartBell: boolean;
}

export interface SchoolConfig {
  schoolId: string;
  nameEn: string;
  nameOr: string;
  taglineEn: string;
  taglineOr: string;
  academicYear: string;
  udiseCode: string;
  primaryColor: string;
  logoDataUrl: string | null;
  updatedAt: string;
  updatedBy: string;
}

export interface VerifiedSession {
  uid: string;
  schoolId: string;
  teacherId?: string;
  studentId?: string;
  rollNumber?: string;
  role: RbacRole;
  displayName: string;
  designation?: string;
  email?: string;
  emailVerified?: boolean;
  phone?: string;
  grade?: string;
  section?: string;
  preferredLanguage?: Language;
  mustResetPin?: boolean;
  authMethod: 'firebase_google' | 'firebase_email' | 'teacher_pin' | 'admin_pin' | 'dev_bypass';
}

export interface ActiveStudentIdentity {
  studentId: string;
  schoolId: string;
  teacherId: string;
  fullName: string;
  grade: string;
  section: string;
  rollNumber: string;
}

export const DEFAULT_SCHOOL_ID = '';
export const DEFAULT_TEACHER_ID = '';
export const DEFAULT_STUDENT_ID = '';
export const DEFAULT_STUDENT_IDENTITY: ActiveStudentIdentity = {
  studentId: '',
  schoolId: '',
  teacherId: '',
  fullName: '',
  grade: '',
  section: '',
  rollNumber: '',
};

export const IS_DEV_AUTH_OPTIONAL = false;

const TOKEN_STORAGE_KEY = 'sahayata_rbac_token_v1';

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  pdfIngestion: true,
  panchpadiPlans: true,
  joyfulLearning: true,
  doubtSolver: true,
  faceScanAttendance: true,
  omrScanner: true,
  mdmCalculator: true,
  smartBell: true,
};

export const DEFAULT_SCHOOL_CONFIG: SchoolConfig = {
  schoolId: '',
  nameEn: 'School Sahayak',
  nameOr: 'ସ୍କୁଲ୍ ସହାୟକ',
  taglineEn: 'Teachers & Office Management',
  taglineOr: 'ଶିକ୍ଷକ ଓ କାର୍ଯ୍ୟାଳୟ ପରିଚାଳନା',
  academicYear: '2026-27',
  udiseCode: '',
  primaryColor: '#065f46',
  logoDataUrl: null,
  updatedAt: '',
  updatedBy: 'system',
};

interface AuthRbacContextValue {
  authLoading: boolean;
  firebaseUser: User | null;
  isAuthenticated: boolean;
  needsSchoolLink: boolean;
  session: VerifiedSession | null;
  token: string | null;
  schoolId: string;
  schoolUdiseCode: string;
  schoolStaff: SchoolStaffMember[];
  teacherId: string;
  studentId: string;
  activeStudent: ActiveStudentIdentity;
  activeRole: RbacRole;
  setActiveRole: (role: RbacRole) => void;
  setActiveStudentIdentity: (identity: ActiveStudentIdentity) => void;
  schoolConfig: SchoolConfig;
  featureFlags: FeatureFlags;
  isVerifiedDeveloper: boolean;
  isDevAuthOptional: boolean;
  isDevBypassActive: boolean;
  devBypassRole: DevBypassRole;
  setDevBypassRole: (role: DevBypassRole) => void;
  setDevBypassActive: (active: boolean) => void;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
  refreshPublicConfig: (targetSchoolId?: string) => Promise<void>;
  refreshSession: () => Promise<void>;
  setSchoolConfigLocal: (next: SchoolConfig) => void;
  setFeatureFlagsLocal: (next: FeatureFlags) => void;
  signInWithEmailPassword: (
    email: string,
    password: string,
    schoolId?: string
  ) => Promise<VerifiedSession>;
  registerWithEmailPassword: (
    email: string,
    password: string,
    requestedRole: 'student' | 'teacher',
    meta: {
      displayName: string;
      schoolId?: string;
      grade?: string;
      section?: string;
      preferredLanguage?: Language;
    }
  ) => Promise<{ session: VerifiedSession; verificationEmailSent: boolean }>;
  registerOrJoinSchoolAccount: (input: {
    email: string;
    password: string;
    udiseCode: string;
    schoolName?: string;
    schoolNameOr?: string;
    academicYear?: string;
    teacherName: string;
    designation?: string;
    phone?: string;
    preferredLanguage?: Language;
    enabledSchoolSections?: Record<SchoolSectionId, boolean>;
    subSections?: string[];
  }) => Promise<{ udiseCode: string; schoolName: string; isNewSchool: boolean }>;
  linkCurrentUserToSchool: (input: {
    udiseCode: string;
    schoolName?: string;
    schoolNameOr?: string;
    academicYear?: string;
    teacherName: string;
    designation?: string;
    phone?: string;
    preferredLanguage?: Language;
    enabledSchoolSections?: Record<SchoolSectionId, boolean>;
    subSections?: string[];
  }) => Promise<{ udiseCode: string; schoolName: string; isNewSchool: boolean }>;
  sendPasswordReset: (email: string) => Promise<void>;
  signInWithGoogle: (schoolId?: string) => Promise<VerifiedSession>;
  syncPreferredLanguage: (nextLang: Language) => Promise<void>;
  completeForcedPinReset: (newPin: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthRbacContext = createContext<AuthRbacContextValue | null>(null);

function readStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getAuthHeaders(token: string | null): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function readUserSchoolMembership(uid: string): Promise<{
  schoolId: string;
  displayName: string;
  designation?: string;
  phone?: string;
  preferredLanguage?: Language;
  role: RbacRole;
} | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    const rawSchoolId = typeof d.schoolId === 'string' ? d.schoolId.trim() : '';
    const schoolId = isValidUdiseCode(rawSchoolId) ? rawSchoolId : '';
    let designation: string | undefined;
    let phone: string | undefined;
    if (schoolId) {
      try {
        const memberSnap = await getDoc(doc(db, 'schools', schoolId, 'users', uid));
        if (memberSnap.exists()) {
          const md = memberSnap.data() as Record<string, unknown>;
          if (typeof md.designation === 'string') designation = md.designation;
          if (typeof md.phone === 'string') phone = md.phone;
        }
      } catch {
        // Ignore if member doc not synced yet
      }
    }
    const rawLang = d.preferredLanguage;
    const preferredLanguage =
      rawLang === 'en' || rawLang === 'hi' || rawLang === 'or' ? rawLang : undefined;
    return {
      schoolId,
      displayName:
        typeof d.displayName === 'string' && d.displayName.trim()
          ? d.displayName.trim()
          : typeof d.fullName === 'string' && d.fullName.trim()
            ? d.fullName.trim()
            : '',
      designation,
      phone,
      preferredLanguage,
      role: 'teacher',
    };
  } catch {
    return null;
  }
}

export function AuthRbacProvider({ children }: { children: React.ReactNode }) {
  const [authLoading, setAuthLoading] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => readStoredToken());
  const [schoolId, setSchoolId] = useState<string>(() => readActiveSchoolUdise());
  const [schoolStaff, setSchoolStaff] = useState<SchoolStaffMember[]>([]);
  const [session, setSession] = useState<VerifiedSession | null>(null);
  const [schoolConfig, setSchoolConfig] = useState<SchoolConfig>(DEFAULT_SCHOOL_CONFIG);
  const [featureFlags, setFeatureFlags] = useState<FeatureFlags>(DEFAULT_FEATURE_FLAGS);
  const [devBypassRole, setDevBypassRoleState] = useState<DevBypassRole>('teacher');

  const isAuthenticated = Boolean(firebaseUser && session);
  const needsSchoolLink = Boolean(firebaseUser && !isValidUdiseCode(schoolId));
  const isVerifiedDeveloper = ENABLE_DEV_MODE && isVerifiedDeveloperSession(session);
  const activeRole: RbacRole = 'teacher';

  const applySessionFromUser = useCallback(
    async (user: User) => {
      try {
        const idToken = await user.getIdToken();
        storeToken(idToken);
        setToken(idToken);
      } catch {
        // Keep offline session
      }

      const membership = await readUserSchoolMembership(user.uid);
      const resolvedUdise =
        membership?.schoolId && isValidUdiseCode(membership.schoolId)
          ? membership.schoolId
          : '';

      const displayName =
        membership?.displayName ||
        user.displayName?.trim() ||
        user.email?.split('@')[0] ||
        'Teacher';
      const isGoogle = user.providerData.some((p) => p.providerId === 'google.com');

      const nextSession: VerifiedSession = {
        uid: user.uid,
        schoolId: resolvedUdise,
        teacherId: user.uid,
        role: 'teacher',
        displayName,
        designation: membership?.designation || 'Teacher / Staff',
        email: user.email || undefined,
        emailVerified: Boolean(user.emailVerified),
        phone: membership?.phone,
        preferredLanguage: membership?.preferredLanguage,
        mustResetPin: false,
        authMethod: isGoogle ? 'firebase_google' : 'firebase_email',
      };

      setSession(nextSession);
      setSchoolId(resolvedUdise);
      if (resolvedUdise) {
        persistActiveSchoolUdise(resolvedUdise);
      } else {
        persistActiveSchoolUdise('');
      }
      setTeacherSessionUnlocked(true);
      setAdminSessionUnlocked(false);

      if (membership?.preferredLanguage) {
        storeLanguage(normalizeAppLanguage(membership.preferredLanguage));
      }

      setActiveOfflineScope({
        schoolId: resolvedUdise || 'unlinked',
        role: 'teacher',
        teacherId: user.uid,
        studentId: '',
      });

      saveUserProfile({
        preferredRole: 'teacher',
        displayName,
        schoolOrClass: loadMasterSchoolProfile().schoolName || 'School Workspace',
      });
    },
    []
  );

  // Listen to Firebase Auth state changes
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setSession(null);
        setToken(null);
        storeToken(null);
        setSchoolStaff([]);
        setAuthLoading(false);
        return;
      }
      await applySessionFromUser(user);
      setAuthLoading(false);
    });
    return () => unsub();
  }, [applySessionFromUser]);

  // Real-time subscription to shared School Profile & Staff Directory for the linked 11-digit UDISE school
  useEffect(() => {
    if (!firebaseUser || !isValidUdiseCode(schoolId)) {
      setSchoolStaff([]);
      return;
    }

    const unsubProfile = subscribeSharedSchoolProfile(schoolId, (profile) => {
      setSchoolConfig((prev) => ({
        ...prev,
        schoolId,
        nameEn: profile.schoolName || prev.nameEn,
        nameOr: profile.schoolNameOr || prev.nameOr,
        udiseCode: profile.udiseCode || schoolId,
        academicYear: profile.academicYear || prev.academicYear,
        updatedAt: profile.updatedAt,
      }));
      const currentLocal = loadMasterSchoolProfile();
      if (
        currentLocal.schoolName !== profile.schoolName ||
        currentLocal.schoolNameOr !== profile.schoolNameOr ||
        currentLocal.udiseCode !== profile.udiseCode ||
        currentLocal.academicYear !== profile.academicYear
      ) {
        saveMasterSchoolProfile(
          {
            schoolName: profile.schoolName,
            schoolNameOr: profile.schoolNameOr || '',
            udiseCode: profile.udiseCode || schoolId,
            academicYear: profile.academicYear || '2026-27',
          },
          'firestore-school-profile'
        );
      }
    });

    const unsubStaff = subscribeSharedSchoolStaff(schoolId, (members) => {
      setSchoolStaff(members);
    });

    const unsubSections = subscribeSharedSchoolSectionsConfig(schoolId, (cfg) => {
      const currentLocal = loadMasterSchoolProfile();
      const prevSecJson = JSON.stringify(currentLocal.enabledSchoolSections || {});
      const nextSecJson = JSON.stringify(cfg.enabledSchoolSections);
      const prevSubsJson = JSON.stringify(currentLocal.subSections || ['A']);
      const nextSubsJson = JSON.stringify(cfg.subSections);
      if (prevSecJson !== nextSecJson || prevSubsJson !== nextSubsJson) {
        saveMasterSchoolProfile(
          {
            enabledSchoolSections: cfg.enabledSchoolSections,
            subSections: cfg.subSections,
          },
          'firestore-school-sections'
        );
      }
    });

    return () => {
      unsubProfile();
      unsubStaff();
      unsubSections();
    };
  }, [firebaseUser, schoolId]);

  // Keep schoolConfig aligned with instant local edits from School Setup tab
  useEffect(() => {
    const applyMasterProfile = (profile: MasterSchoolProfile) => {
      setSchoolConfig((prev) => ({
        ...prev,
        schoolId: profile.udiseCode || prev.schoolId,
        nameEn: profile.schoolName || prev.nameEn,
        nameOr: profile.schoolNameOr || prev.nameOr,
        udiseCode: profile.udiseCode || prev.udiseCode,
        academicYear: profile.academicYear || prev.academicYear,
      }));
    };
    const existing = loadMasterSchoolProfile();
    if (existing.updatedAt) {
      applyMasterProfile(existing);
    }
    const onProfileUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<MasterSchoolProfile>).detail;
      applyMasterProfile(detail ?? loadMasterSchoolProfile());
    };
    window.addEventListener(SCHOOL_PROFILE_UPDATED_EVENT, onProfileUpdated);
    return () => window.removeEventListener(SCHOOL_PROFILE_UPDATED_EVENT, onProfileUpdated);
  }, []);

  const setActiveRole = useCallback((_nextRole: RbacRole) => {
    // Platform is locked strictly to Teachers & Office Management.
    setTeacherSessionUnlocked(true);
  }, []);

  const setActiveStudentIdentity = useCallback((_identity: ActiveStudentIdentity) => {
    // Student Hub removed.
  }, []);

  const setDevBypassRole = useCallback((nextRole: DevBypassRole) => {
    setDevBypassRoleState(nextRole);
  }, []);

  const setDevBypassActive = useCallback((_active: boolean) => {
    // Disabled in production teacher workspace.
  }, []);

  const apiFetch = useCallback(
    async (input: string, init?: RequestInit): Promise<Response> => {
      let activeToken = token ?? readStoredToken();
      if (auth.currentUser) {
        try {
          activeToken = await auth.currentUser.getIdToken();
        } catch {
          // fallback to cached token
        }
      }
      const headers = new Headers(init?.headers);
      if (activeToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${activeToken}`);
      }
      if (schoolId && !headers.has('X-School-Id')) {
        headers.set('X-School-Id', schoolId);
      }
      if (firebaseUser?.uid && !headers.has('X-Teacher-Id')) {
        headers.set('X-Teacher-Id', firebaseUser.uid);
      }
      headers.set('X-Active-Role', 'teacher');
      return fetch(input, {
        ...init,
        headers,
        credentials: 'include',
      });
    },
    [token, schoolId, firebaseUser?.uid]
  );

  const refreshPublicConfig = useCallback(async () => {
    const local = loadMasterSchoolProfile();
    setSchoolConfig((prev) => ({
      ...prev,
      schoolId: schoolId || local.udiseCode || prev.schoolId,
      nameEn: local.schoolName || prev.nameEn,
      nameOr: local.schoolNameOr || prev.nameOr,
      udiseCode: local.udiseCode || schoolId || prev.udiseCode,
      academicYear: local.academicYear || prev.academicYear,
    }));
  }, [schoolId]);

  const refreshSession = useCallback(async () => {
    if (auth.currentUser) {
      await applySessionFromUser(auth.currentUser);
    }
  }, [applySessionFromUser]);

  const signInWithEmailPassword = useCallback(
    async (email: string, password: string): Promise<VerifiedSession> => {
      const cleanEmail = email.trim().toLowerCase();
      const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
      await applySessionFromUser(credential.user);
      const membership = await readUserSchoolMembership(credential.user.uid);
      return {
        uid: credential.user.uid,
        schoolId: membership?.schoolId || '',
        teacherId: credential.user.uid,
        role: 'teacher',
        displayName:
          membership?.displayName ||
          credential.user.displayName ||
          cleanEmail.split('@')[0] ||
          'Teacher',
        designation: membership?.designation || 'Teacher / Staff',
        email: credential.user.email || cleanEmail,
        emailVerified: Boolean(credential.user.emailVerified),
        phone: membership?.phone,
        preferredLanguage: membership?.preferredLanguage,
        authMethod: 'firebase_email',
      };
    },
    [applySessionFromUser]
  );

  const signInWithGoogle = useCallback(async (): Promise<VerifiedSession> => {
    const credential = await signInWithPopup(auth, googleProvider);
    await applySessionFromUser(credential.user);
    const membership = await readUserSchoolMembership(credential.user.uid);
    return {
      uid: credential.user.uid,
      schoolId: membership?.schoolId || '',
      teacherId: credential.user.uid,
      role: 'teacher',
      displayName:
        membership?.displayName ||
        credential.user.displayName ||
        credential.user.email?.split('@')[0] ||
        'Teacher',
      designation: membership?.designation || 'Teacher / Staff',
      email: credential.user.email || undefined,
      emailVerified: Boolean(credential.user.emailVerified),
      phone: membership?.phone,
      preferredLanguage: membership?.preferredLanguage,
      authMethod: 'firebase_google',
    };
  }, [applySessionFromUser]);

  const registerOrJoinSchoolAccount = useCallback(
    async (input: {
      email: string;
      password: string;
      udiseCode: string;
      schoolName?: string;
      schoolNameOr?: string;
      academicYear?: string;
      teacherName: string;
      designation?: string;
      phone?: string;
      preferredLanguage?: Language;
      enabledSchoolSections?: Record<SchoolSectionId, boolean>;
      subSections?: string[];
    }): Promise<{ udiseCode: string; schoolName: string; isNewSchool: boolean }> => {
      const cleanUdise = sanitizeUdiseInput(input.udiseCode);
      if (!isValidUdiseCode(cleanUdise)) {
        throw new Error('Please enter a valid 11-digit UDISE Code.');
      }
      const cleanEmail = input.email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('Please enter a valid email address.');
      }
      const cleanTeacherName = input.teacherName.trim();
      if (!cleanTeacherName) {
        throw new Error('Please enter your full name.');
      }

      const credential = await createUserWithEmailAndPassword(auth, cleanEmail, input.password);
      const user = credential.user;

      try {
        await updateProfile(user, { displayName: cleanTeacherName });
      } catch {
        // non-blocking
      }

      try {
        await sendEmailVerification(user);
      } catch {
        // non-blocking
      }

      const result = await registerOrJoinSchoolWithTeacher({
        user,
        udiseCode: cleanUdise,
        schoolName: input.schoolName,
        schoolNameOr: input.schoolNameOr,
        academicYear: input.academicYear,
        teacherName: cleanTeacherName,
        designation: input.designation,
        phone: input.phone,
        preferredLanguage: input.preferredLanguage ?? readStoredLanguage(),
        enabledSchoolSections: input.enabledSchoolSections,
        subSections: input.subSections,
      });

      setSchoolId(result.udiseCode);
      await applySessionFromUser(user);
      return result;
    },
    [applySessionFromUser]
  );

  const linkCurrentUserToSchool = useCallback(
    async (input: {
      udiseCode: string;
      schoolName?: string;
      schoolNameOr?: string;
      academicYear?: string;
      teacherName: string;
      designation?: string;
      phone?: string;
      preferredLanguage?: Language;
      enabledSchoolSections?: Record<SchoolSectionId, boolean>;
      subSections?: string[];
    }): Promise<{ udiseCode: string; schoolName: string; isNewSchool: boolean }> => {
      const user = auth.currentUser;
      if (!user) {
        throw new Error('Please sign in first to link your school.');
      }
      const result = await registerOrJoinSchoolWithTeacher({
        user,
        udiseCode: input.udiseCode,
        schoolName: input.schoolName,
        schoolNameOr: input.schoolNameOr,
        academicYear: input.academicYear,
        teacherName: input.teacherName,
        designation: input.designation,
        phone: input.phone,
        preferredLanguage: input.preferredLanguage ?? readStoredLanguage(),
        enabledSchoolSections: input.enabledSchoolSections,
        subSections: input.subSections,
      });

      setSchoolId(result.udiseCode);
      await applySessionFromUser(user);
      return result;
    },
    [applySessionFromUser]
  );

  const registerWithEmailPassword = useCallback(
    async (
      email: string,
      password: string,
      _requestedRole: 'student' | 'teacher',
      meta: {
        displayName: string;
        schoolId?: string;
        grade?: string;
        section?: string;
        preferredLanguage?: Language;
      }
    ): Promise<{ session: VerifiedSession; verificationEmailSent: boolean }> => {
      const udise = sanitizeUdiseInput(meta.schoolId || '');
      if (isValidUdiseCode(udise)) {
        const res = await registerOrJoinSchoolAccount({
          email,
          password,
          udiseCode: udise,
          schoolName: meta.displayName + "'s School",
          teacherName: meta.displayName,
          preferredLanguage: meta.preferredLanguage,
        });
        return {
          session: {
            uid: auth.currentUser?.uid || '',
            schoolId: res.udiseCode,
            teacherId: auth.currentUser?.uid || '',
            role: 'teacher',
            displayName: meta.displayName,
            email,
            authMethod: 'firebase_email',
          },
          verificationEmailSent: true,
        };
      }
      throw new Error('Please register using your 11-digit School UDISE Code.');
    },
    [registerOrJoinSchoolAccount]
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<void> => {
    await sendPasswordResetEmail(auth, email.trim().toLowerCase());
  }, []);

  const syncPreferredLanguage = useCallback(
    async (nextLang: Language): Promise<void> => {
      const cleanLang = normalizeAppLanguage(nextLang);
      storeLanguage(cleanLang);
      setSession((prev) => (prev ? { ...prev, preferredLanguage: cleanLang } : null));
      const activeUid = auth.currentUser?.uid;
      if (!activeUid) return;
      try {
        await updateDoc(doc(db, 'users', activeUid), {
          preferredLanguage: cleanLang,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking when offline
      }
    },
    []
  );

  const completeForcedPinReset = useCallback(async (_newPin: string): Promise<void> => {
    setTeacherSessionUnlocked(true);
  }, []);

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
    } catch {
      // ignore sign-out error
    }
    storeToken(null);
    setToken(null);
    setSession(null);
    setFirebaseUser(null);
    setSchoolId('');
    setSchoolStaff([]);
    persistActiveSchoolUdise('');
    setTeacherSessionUnlocked(false);
    setAdminSessionUnlocked(false);
    clearUserProfile();
    try {
      sessionStorage.removeItem('sahayata_open_smart_bell');
      sessionStorage.removeItem('sahayata_open_master_roster');
      localStorage.removeItem('sahayata_hub_learner_role_v1');
    } catch {
      // ignore
    }
    setSchoolConfig(DEFAULT_SCHOOL_CONFIG);
    setFeatureFlags(DEFAULT_FEATURE_FLAGS);
  }, []);

  const value = useMemo<AuthRbacContextValue>(
    () => ({
      authLoading,
      firebaseUser,
      isAuthenticated,
      needsSchoolLink,
      session,
      token,
      schoolId,
      schoolUdiseCode: schoolId,
      schoolStaff,
      teacherId: firebaseUser?.uid || '',
      studentId: '',
      activeStudent: DEFAULT_STUDENT_IDENTITY,
      activeRole,
      setActiveRole,
      setActiveStudentIdentity,
      schoolConfig,
      featureFlags,
      isVerifiedDeveloper,
      isDevAuthOptional: IS_DEV_AUTH_OPTIONAL,
      isDevBypassActive: false,
      devBypassRole,
      setDevBypassRole,
      setDevBypassActive,
      apiFetch,
      refreshPublicConfig,
      refreshSession,
      setSchoolConfigLocal: setSchoolConfig,
      setFeatureFlagsLocal: setFeatureFlags,
      signInWithEmailPassword,
      registerWithEmailPassword,
      registerOrJoinSchoolAccount,
      linkCurrentUserToSchool,
      sendPasswordReset,
      signInWithGoogle,
      syncPreferredLanguage,
      completeForcedPinReset,
      logout,
    }),
    [
      authLoading,
      firebaseUser,
      isAuthenticated,
      needsSchoolLink,
      session,
      token,
      schoolId,
      schoolStaff,
      activeRole,
      setActiveRole,
      setActiveStudentIdentity,
      schoolConfig,
      featureFlags,
      isVerifiedDeveloper,
      devBypassRole,
      setDevBypassRole,
      setDevBypassActive,
      apiFetch,
      refreshPublicConfig,
      refreshSession,
      signInWithEmailPassword,
      registerWithEmailPassword,
      registerOrJoinSchoolAccount,
      linkCurrentUserToSchool,
      sendPasswordReset,
      signInWithGoogle,
      syncPreferredLanguage,
      completeForcedPinReset,
      logout,
    ]
  );

  return <AuthRbacContext.Provider value={value}>{children}</AuthRbacContext.Provider>;
}

export function useAuthRbac(): AuthRbacContextValue {
  const ctx = useContext(AuthRbacContext);
  if (!ctx) {
    throw new Error('useAuthRbac must be used within AuthRbacProvider.');
  }
  return ctx;
}
