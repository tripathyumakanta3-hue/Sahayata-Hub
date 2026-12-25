import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import {
  DEFAULT_FEATURE_FLAGS,
  DEFAULT_SCHOOL_ID,
  DEVELOPER_EMAIL,
  LOCKOUT_MS,
  MAX_PIN_ATTEMPTS,
  appendAuditLog,
  createDefaultSchoolConfig,
  ensureSchoolBucket,
  hashPin,
  isVerifiedDeveloperEmail,
  isVerifiedDeveloperSession,
  loadTenantStore,
  mutateTenantStore,
  requireAuth,
  requireDeveloper,
  requireProvisioningAdmin,
  requireRole,
  sanitizeLogoDataUrl,
  sanitizeSafeColor,
  sanitizeSchoolId,
  sanitizeString,
  signSessionToken,
  toPublicUser,
  verifyFirebaseIdToken,
  verifyPinHash,
  type AppRole,
  type FeatureFlags,
  type TenantUserRecord,
} from './rbacAuth.ts';

const DEV_CONFIG_FILE = path.resolve(process.cwd(), 'data', 'developer-system-config.json');

interface DeveloperSystemConfig {
  defaultPromptPrefixEn: string;
  defaultPromptPrefixHi: string;
  defaultPromptPrefixOr: string;
  ragTopK: number;
  strictLanguageEnforcement: boolean;
  updatedAt: string;
  updatedBy: string;
}

const DEFAULT_DEV_SYSTEM_CONFIG: DeveloperSystemConfig = {
  defaultPromptPrefixEn:
    'Respond strictly in clear, accessible English aligned with BSE Odisha and NCERT classrooms.',
  defaultPromptPrefixHi:
    'Strictly respond in clear, natural Hindi (हिन्दी / Devanagari), preserving technical formulas in brackets when helpful.',
  defaultPromptPrefixOr:
    'Strictly respond in clear, natural Odia (ଓଡ଼ିଆ), preserving technical formulas in brackets when helpful.',
  ragTopK: 6,
  strictLanguageEnforcement: true,
  updatedAt: new Date().toISOString(),
  updatedBy: DEVELOPER_EMAIL,
};

async function loadDevSystemConfig(): Promise<DeveloperSystemConfig> {
  try {
    const raw = await fs.readFile(DEV_CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DeveloperSystemConfig>;
    return {
      ...DEFAULT_DEV_SYSTEM_CONFIG,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_DEV_SYSTEM_CONFIG };
  }
}

async function saveDevSystemConfig(next: DeveloperSystemConfig): Promise<void> {
  await fs.mkdir(path.dirname(DEV_CONFIG_FILE), { recursive: true });
  const tmp = `${DEV_CONFIG_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(next, null, 2), 'utf8');
  await fs.rename(tmp, DEV_CONFIG_FILE);
}

const VALID_FLAGS: Array<keyof FeatureFlags> = [
  'pdfIngestion',
  'panchpadiPlans',
  'joyfulLearning',
  'doubtSolver',
  'faceScanAttendance',
  'omrScanner',
  'mdmCalculator',
  'smartBell',
];

function setSessionCookie(res: Response, token: string): void {
  res.cookie('sahayata_session', token, {
    httpOnly: true,
    sameSite: 'none',
    secure: true,
    maxAge: 12 * 60 * 60 * 1000,
    path: '/',
  });
}

function clearSessionCookie(res: Response): void {
  res.clearCookie('sahayata_session', {
    httpOnly: true,
    sameSite: 'none',
    secure: true,
    path: '/',
  });
}

// Simple per-IP in-memory rate limiter for auth endpoints
const authRateWindow = new Map<string, { count: number; resetAt: number }>();
function checkAuthRateLimit(ip: string, maxPerMin = 20): boolean {
  const now = Date.now();
  const entry = authRateWindow.get(ip);
  if (!entry || now > entry.resetAt) {
    authRateWindow.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= maxPerMin;
}

export function registerAuthAndAdminRoutes(app: Express): void {
  // --------------------------------------------------------------------------
  // PUBLIC SCHOOL BRANDING & FLAGS (NON-PII ONLY)
  // --------------------------------------------------------------------------
  app.get('/api/school/public-config', async (req: Request, res: Response) => {
    try {
      const schoolId = sanitizeSchoolId(req.query.schoolId || req.authSession?.schoolId);
      const store = await loadTenantStore();
      const bucket = store.schools[schoolId];
      res.json({
        schoolId,
        config: bucket?.config ?? createDefaultSchoolConfig(schoolId),
        featureFlags: bucket?.featureFlags ?? { ...DEFAULT_FEATURE_FLAGS },
      });
    } catch {
      res.json({
        schoolId: DEFAULT_SCHOOL_ID,
        config: createDefaultSchoolConfig(DEFAULT_SCHOOL_ID),
        featureFlags: { ...DEFAULT_FEATURE_FLAGS },
      });
    }
  });

  // --------------------------------------------------------------------------
  // AUTH: CURRENT SESSION
  // --------------------------------------------------------------------------
  app.get('/api/auth/me', async (req: Request, res: Response) => {
    if (!req.authSession) {
      res.json({ authenticated: false, session: null });
      return;
    }
    const store = await loadTenantStore();
    const bucket = store.schools[req.authSession.schoolId] ?? store.schools[DEFAULT_SCHOOL_ID];
    res.json({
      authenticated: true,
      session: req.authSession,
      schoolConfig: bucket?.config ?? createDefaultSchoolConfig(req.authSession.schoolId),
      featureFlags: bucket?.featureFlags ?? { ...DEFAULT_FEATURE_FLAGS },
    });
  });

  // --------------------------------------------------------------------------
  // AUTH: EXCHANGE VERIFIED FIREBASE ID TOKEN FOR SCOPED RBAC SESSION
  // Supports Email + Password (sign-in & registration) and verified Google SSO:
  //   - Developer: Exclusively verified tripathyumakanta3@gmail.com (email_verified == true)
  //   - Registration guardrail: Public signup ONLY permits 'student' or 'teacher'
  //   - Admin: Assigned ONLY by existing admin or verified developer
  // --------------------------------------------------------------------------
  app.post('/api/auth/firebase-exchange', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp, 25)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute and try again.' });
      return;
    }

    try {
      const body = (req.body ?? {}) as {
        idToken?: unknown;
        requestedRole?: unknown;
        isRegister?: unknown;
        schoolId?: unknown;
        displayName?: unknown;
        grade?: unknown;
        section?: unknown;
      };

      const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
      if (!idToken) {
        res.status(400).json({ error: 'Missing Firebase authentication token.' });
        return;
      }

      const rawRequestedRole = sanitizeString(body.requestedRole, 16).toLowerCase();
      const isRegister = body.isRegister === true;

      const schoolId = sanitizeSchoolId(body.schoolId);
      const verified = await verifyFirebaseIdToken(idToken);
      const isOwnerDeveloper = isVerifiedDeveloperEmail(
        verified.email,
        Boolean(verified.emailVerified)
      );

      // Strict anti-escalation: reject ANY non-owner attempt to claim 'developer'
      if (rawRequestedRole === 'developer' && !isOwnerDeveloper) {
        res.status(403).json({
          error: 'Forbidden: The developer role is locked exclusively to the verified application owner.',
          code: 'DEVELOPER_LOCK',
        });
        return;
      }

      // Public registration guardrail: ONLY allow student or teacher (unless verified owner developer)
      if (isRegister && !isOwnerDeveloper) {
        if (rawRequestedRole !== 'student' && rawRequestedRole !== 'teacher') {
          res.status(403).json({
            error: 'Public registration only allows Student or Teacher accounts. Admin accounts must be assigned by an existing Administrator or Developer.',
            code: 'ROLE_ESCALATION_BLOCKED',
          });
          return;
        }
      }

      const result = await mutateTenantStore((store) => {
        const bucket = ensureSchoolBucket(store, schoolId);
        let user = bucket.users.find(
          (u) =>
            u.uid === verified.uid ||
            (verified.email && u.email && u.email.toLowerCase() === verified.email.toLowerCase())
        );

        if (user && (!user.active || user.suspended)) {
          return { error: 'This account has been suspended or deactivated by the school administrator.', status: 403 as const };
        }

        const authMethod: 'firebase_google' | 'firebase_email' =
          verified.provider === 'google.com' ? 'firebase_google' : 'firebase_email';

        // Strict server-assigned role resolution
        let assignedRole: AppRole;
        if (isOwnerDeveloper) {
          assignedRole = 'developer';
        } else if (user) {
          // Never allow stale DB row to grant developer to a non-owner email
          assignedRole = user.role === 'developer' ? 'student' : user.role;
        } else if (isRegister) {
          assignedRole = rawRequestedRole === 'teacher' ? 'teacher' : 'student';
        } else if (rawRequestedRole === 'admin') {
          return {
            error: 'This account is not authorized as an Administrator. Ask an existing Admin or Developer to grant access.',
            status: 403 as const,
          };
        } else {
          // Auto-provision standard authenticated sign-in safely as student (never admin/developer)
          assignedRole = rawRequestedRole === 'teacher' ? 'teacher' : 'student';
        }

        const nowIso = new Date().toISOString();
        const fallbackName =
          sanitizeString(body.displayName, 100) ||
          verified.name ||
          verified.email?.split('@')[0] ||
          'User';

        if (!user) {
          user = {
            uid: verified.uid,
            schoolId,
            role: assignedRole,
            displayName: fallbackName,
            email: verified.email || '',
            phone: '',
            userCode:
              assignedRole === 'developer'
                ? 'DEV-OWNER'
                : assignedRole === 'admin'
                  ? `ADM-${Math.floor(100 + Math.random() * 900)}`
                  : assignedRole === 'teacher'
                    ? `TCH-${Math.floor(100 + Math.random() * 900)}`
                    : `STU-${Math.floor(1000 + Math.random() * 9000)}`,
            grade: sanitizeString(body.grade, 24) || 'Class 10',
            section: sanitizeString(body.section, 8) || 'A',
            active: true,
            suspended: false,
            mustResetPin: false,
            pinHash: '',
            pinSalt: '',
            failedAttempts: 0,
            lockedUntil: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          bucket.users.push(user);
        } else {
          user.updatedAt = nowIso;
          if (isOwnerDeveloper) user.role = 'developer';
          if (body.displayName) user.displayName = sanitizeString(body.displayName, 100) || user.displayName;
          if (verified.email && !user.email) user.email = verified.email;
          if (body.grade && assignedRole === 'student') user.grade = sanitizeString(body.grade, 24);
          if (body.section && assignedRole === 'student') user.section = sanitizeString(body.section, 8);
        }

        appendAuditLog(store, schoolId, {
          actorUid: user.uid,
          actorRole: assignedRole,
          actorName: user.displayName,
          action: isRegister ? 'AUTH_REGISTER' : 'AUTH_LOGIN',
          target: `role:${assignedRole}`,
          details: `${isRegister ? 'Registered' : 'Signed in'} via ${authMethod}`,
        });

        return {
          status: 200 as const,
          user: toPublicUser(user),
          assignedRole,
          emailVerified: Boolean(verified.emailVerified),
          authMethod,
          schoolConfig: bucket.config,
          featureFlags: bucket.featureFlags,
        };
      });

      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      const token = signSessionToken({
        uid: result.user.uid,
        schoolId: result.user.schoolId,
        role: result.assignedRole,
        displayName: result.user.displayName,
        email: result.user.email || undefined,
        emailVerified: result.emailVerified,
        grade: result.user.grade || undefined,
        section: result.user.section || undefined,
        mustResetPin: result.user.mustResetPin,
        authMethod: result.authMethod,
      });

      setSessionCookie(res, token);
      res.json({
        ok: true,
        token,
        session: {
          uid: result.user.uid,
          schoolId: result.user.schoolId,
          role: result.assignedRole,
          displayName: result.user.displayName,
          email: result.user.email,
          emailVerified: result.emailVerified,
          grade: result.user.grade,
          section: result.user.section,
          mustResetPin: result.user.mustResetPin,
          authMethod: result.authMethod,
        },
        schoolConfig: result.schoolConfig,
        featureFlags: result.featureFlags,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Firebase token verification failed.';
      res.status(401).json({ error: msg });
    }
  });

  // --------------------------------------------------------------------------
  // AUTH: TEACHER SCHOOL-SCOPED ID + PIN LOGIN (WITH LOCKOUT & MUST-RESET)
  // --------------------------------------------------------------------------
  app.post('/api/auth/teacher-pin-login', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp, 15)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }

    const body = (req.body ?? {}) as {
      schoolId?: unknown;
      identifier?: unknown; // User ID or Email
      pin?: unknown;
    };
    const schoolId = sanitizeSchoolId(body.schoolId);
    const identifier = sanitizeString(body.identifier, 120).toLowerCase();
    const pin = typeof body.pin === 'string' ? body.pin.trim() : '';

    if (!identifier || !/^\d{4,8}$/.test(pin)) {
      res.status(400).json({ error: 'Enter your School Teacher ID / Email and 4–8 digit PIN.' });
      return;
    }

    const outcome = await mutateTenantStore((store) => {
      const bucket = ensureSchoolBucket(store, schoolId);
      const user = bucket.users.find(
        (u) =>
          u.role === 'teacher' &&
          (u.userCode.toLowerCase() === identifier || u.email.toLowerCase() === identifier)
      );

      if (!user) {
        return { error: 'Invalid Teacher ID/Email or PIN.', status: 401 as const };
      }
      if (!user.active || user.suspended) {
        return { error: 'This teacher account is suspended or deactivated. Contact your Administrator.', status: 403 as const };
      }
      if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
        const minsLeft = Math.max(
          1,
          Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 60_000)
        );
        return {
          error: `Account locked due to repeated failed attempts. Try again in ${minsLeft} minute(s) or ask Admin to unlock.`,
          status: 423 as const,
        };
      }
      if (!user.pinHash || !user.pinSalt) {
        return {
          error: 'No PIN has been issued for this Teacher account. Please contact your School Administrator.',
          status: 403 as const,
        };
      }

      if (!verifyPinHash(pin, user.pinHash, user.pinSalt)) {
        user.failedAttempts += 1;
        if (user.failedAttempts >= MAX_PIN_ATTEMPTS) {
          user.lockedUntil = new Date(Date.now() + LOCKOUT_MS).toISOString();
          appendAuditLog(store, schoolId, {
            actorUid: user.uid,
            actorRole: 'teacher',
            actorName: user.displayName,
            action: 'ACCOUNT_LOCKED',
            target: user.userCode,
            details: `Locked after ${MAX_PIN_ATTEMPTS} failed PIN attempts`,
          });
          return {
            error: `Account locked for 15 minutes after ${MAX_PIN_ATTEMPTS} failed attempts.`,
            status: 423 as const,
          };
        }
        const left = MAX_PIN_ATTEMPTS - user.failedAttempts;
        return {
          error: `Incorrect PIN. ${left} attempt(s) remaining before temporary lockout.`,
          status: 401 as const,
        };
      }

      user.failedAttempts = 0;
      user.lockedUntil = null;
      user.updatedAt = new Date().toISOString();

      appendAuditLog(store, schoolId, {
        actorUid: user.uid,
        actorRole: 'teacher',
        actorName: user.displayName,
        action: 'AUTH_LOGIN',
        target: user.userCode,
        details: 'Teacher authenticated via school-scoped PIN',
      });

      return {
        status: 200 as const,
        user: toPublicUser(user),
        schoolConfig: bucket.config,
        featureFlags: bucket.featureFlags,
      };
    });

    if ('error' in outcome) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    const token = signSessionToken({
      uid: outcome.user.uid,
      schoolId: outcome.user.schoolId,
      role: 'teacher',
      displayName: outcome.user.displayName,
      email: outcome.user.email || undefined,
      mustResetPin: outcome.user.mustResetPin,
      authMethod: 'teacher_pin',
    });

    setSessionCookie(res, token);
    res.json({
      ok: true,
      token,
      session: {
        uid: outcome.user.uid,
        schoolId: outcome.user.schoolId,
        role: 'teacher',
        displayName: outcome.user.displayName,
        email: outcome.user.email,
        mustResetPin: outcome.user.mustResetPin,
        authMethod: 'teacher_pin',
      },
      schoolConfig: outcome.schoolConfig,
      featureFlags: outcome.featureFlags,
    });
  });

  // --------------------------------------------------------------------------
  // AUTH: TEACHER FORCED PIN RESET (AUTHENTICATED)
  // --------------------------------------------------------------------------
  app.post('/api/auth/change-pin', requireAuth, async (req: Request, res: Response) => {
    const session = req.authSession!;
    const body = (req.body ?? {}) as { newPin?: unknown };
    const newPin = typeof body.newPin === 'string' ? body.newPin.trim() : '';

    if (!/^\d{6,8}$/.test(newPin)) {
      res.status(400).json({ error: 'New secure PIN must be 6 to 8 digits.' });
      return;
    }
    if (/^(\d)\1+$/.test(newPin) || ['123456', '654321', '000000', '111111'].includes(newPin)) {
      res.status(400).json({ error: 'Choose a stronger PIN (avoid repeated or sequential digits).' });
      return;
    }

    const updated = await mutateTenantStore((store) => {
      const bucket = ensureSchoolBucket(store, session.schoolId);
      const user = bucket.users.find((u) => u.uid === session.uid);
      if (!user) return null;
      const { hash, salt } = hashPin(newPin);
      user.pinHash = hash;
      user.pinSalt = salt;
      user.mustResetPin = false;
      user.failedAttempts = 0;
      user.lockedUntil = null;
      user.updatedAt = new Date().toISOString();

      appendAuditLog(store, session.schoolId, {
        actorUid: session.uid,
        actorRole: session.role,
        actorName: session.displayName,
        action: 'PIN_CHANGED',
        target: user.userCode || user.uid,
        details: 'User completed secure PIN reset',
      });
      return toPublicUser(user);
    });

    if (!updated) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }

    const freshToken = signSessionToken({
      uid: session.uid,
      schoolId: session.schoolId,
      role: session.role,
      displayName: session.displayName,
      email: session.email,
      phone: session.phone,
      grade: session.grade,
      section: session.section,
      mustResetPin: false,
      authMethod: session.authMethod,
    });
    setSessionCookie(res, freshToken);
    res.json({ ok: true, token: freshToken, mustResetPin: false });
  });

  // --------------------------------------------------------------------------
  // AUTH: CLEAN LOGOUT
  // --------------------------------------------------------------------------
  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    const session = req.authSession;
    if (session) {
      await mutateTenantStore((store) => {
        appendAuditLog(store, session.schoolId, {
          actorUid: session.uid,
          actorRole: session.role,
          actorName: session.displayName,
          action: 'AUTH_LOGOUT',
          target: session.uid,
          details: 'Session ended and cookie cleared',
        });
      }).catch(() => undefined);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // --------------------------------------------------------------------------
  // ADMIN ONLY: SCHOOL CONFIG BRANDING
  // --------------------------------------------------------------------------
  app.get('/api/admin/school-config', requireRole(['admin']), async (req: Request, res: Response) => {
    const schoolId = req.authSession!.schoolId;
    const store = await loadTenantStore();
    const bucket = ensureSchoolBucket(store, schoolId);
    res.json({
      schoolId,
      config: bucket.config,
      featureFlags: bucket.featureFlags,
    });
  });

  app.put('/api/admin/school-config', requireRole(['admin']), async (req: Request, res: Response) => {
    try {
      const session = req.authSession!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const logoDataUrl =
        body.logoDataUrl !== undefined ? sanitizeLogoDataUrl(body.logoDataUrl) : undefined;

      const updatedConfig = await mutateTenantStore((store) => {
        const bucket = ensureSchoolBucket(store, session.schoolId);
        const cur = bucket.config;
        bucket.config = {
          schoolId: session.schoolId,
          nameEn: sanitizeString(body.nameEn, 100) || cur.nameEn,
          nameOr: sanitizeString(body.nameOr, 120) || cur.nameOr,
          taglineEn: sanitizeString(body.taglineEn, 140) || cur.taglineEn,
          taglineOr: sanitizeString(body.taglineOr, 160) || cur.taglineOr,
          academicYear: sanitizeString(body.academicYear, 20) || cur.academicYear,
          udiseCode:
            body.udiseCode !== undefined
              ? sanitizeString(body.udiseCode, 20).replace(/[^0-9A-Za-z-]/g, '')
              : cur.udiseCode,
          primaryColor:
            body.primaryColor !== undefined ? sanitizeSafeColor(body.primaryColor) : cur.primaryColor,
          logoDataUrl: logoDataUrl !== undefined ? logoDataUrl : cur.logoDataUrl,
          updatedAt: new Date().toISOString(),
          updatedBy: session.displayName,
        };

        appendAuditLog(store, session.schoolId, {
          actorUid: session.uid,
          actorRole: 'admin',
          actorName: session.displayName,
          action: 'SCHOOL_CONFIG_UPDATED',
          target: session.schoolId,
          details: `Updated branding (${bucket.config.nameEn}, AY ${bucket.config.academicYear})`,
        });
        return bucket.config;
      });

      res.json({ ok: true, config: updatedConfig });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid school config.' });
    }
  });

  // --------------------------------------------------------------------------
  // ADMIN ONLY: MODULE FEATURE FLAGS
  // --------------------------------------------------------------------------
  app.put('/api/admin/feature-flags', requireRole(['admin']), async (req: Request, res: Response) => {
    const session = req.authSession!;
    const body = (req.body ?? {}) as Partial<Record<keyof FeatureFlags, unknown>>;

    const updatedFlags = await mutateTenantStore((store) => {
      const bucket = ensureSchoolBucket(store, session.schoolId);
      const changed: string[] = [];
      for (const flag of VALID_FLAGS) {
        if (typeof body[flag] === 'boolean' && body[flag] !== bucket.featureFlags[flag]) {
          bucket.featureFlags[flag] = body[flag] as boolean;
          changed.push(`${flag}=${body[flag]}`);
        }
      }
      if (changed.length > 0) {
        appendAuditLog(store, session.schoolId, {
          actorUid: session.uid,
          actorRole: 'admin',
          actorName: session.displayName,
          action: 'FEATURE_FLAGS_UPDATED',
          target: session.schoolId,
          details: changed.join(', '),
        });
      }
      return bucket.featureFlags;
    });

    res.json({ ok: true, featureFlags: updatedFlags });
  });

  // --------------------------------------------------------------------------
  // ADMIN ONLY: USER & ROLE MANAGEMENT (+ BULK CSV IMPORT + PIN RESET/UNLOCK)
  // --------------------------------------------------------------------------
  app.get('/api/admin/users', requireRole(['admin']), async (req: Request, res: Response) => {
    const schoolId = req.authSession!.schoolId;
    const store = await loadTenantStore();
    const bucket = ensureSchoolBucket(store, schoolId);
    res.json({
      schoolId,
      users: bucket.users.map(toPublicUser),
    });
  });

  app.post('/api/admin/users', requireProvisioningAdmin, async (req: Request, res: Response) => {
    const session = req.authSession!;
    const body = (req.body ?? {}) as {
      role?: unknown;
      displayName?: unknown;
      email?: unknown;
      phone?: unknown;
      userCode?: unknown;
      grade?: unknown;
      section?: unknown;
      initialPin?: unknown;
    };

    const role = sanitizeString(body.role, 16).toLowerCase() as AppRole;
    if (role === 'developer') {
      res.status(403).json({
        error: 'Forbidden: Nobody can create or assign the developer role.',
        code: 'DEVELOPER_LOCK',
      });
      return;
    }
    if (!['student', 'teacher', 'admin'].includes(role)) {
      res.status(400).json({ error: 'Role must be student, teacher, or admin.' });
      return;
    }
    const displayName = sanitizeString(body.displayName, 100);
    if (displayName.length < 2) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    const email = sanitizeString(body.email, 140).toLowerCase();
    const rawPhone = sanitizeString(body.phone, 20).replace(/\D/g, '');
    const phone =
      rawPhone.length === 10
        ? `+91${rawPhone}`
        : rawPhone.length === 12 && rawPhone.startsWith('91')
          ? `+${rawPhone}`
          : '';
    const userCode =
      sanitizeString(body.userCode, 32).toUpperCase() ||
      `${role === 'teacher' ? 'TCH' : role === 'admin' ? 'ADM' : 'STU'}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;

    const initialPin = typeof body.initialPin === 'string' ? body.initialPin.trim() : '';
    if (role === 'teacher' && initialPin && !/^\d{6,8}$/.test(initialPin)) {
      res.status(400).json({ error: 'Teacher initial PIN must be 6–8 digits.' });
      return;
    }

    const created = await mutateTenantStore((store) => {
      const bucket = ensureSchoolBucket(store, session.schoolId);
      const duplicate = bucket.users.find(
        (u) =>
          (email && u.email && u.email.toLowerCase() === email) ||
          (userCode && u.userCode.toUpperCase() === userCode)
      );
      if (duplicate) {
        return { error: `A user with that email or ID (${userCode}) already exists.` };
      }
      const nowIso = new Date().toISOString();
      const creds = initialPin ? hashPin(initialPin) : { hash: '', salt: '' };
      const record: TenantUserRecord = {
        uid: `usr-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        schoolId: session.schoolId,
        role,
        displayName,
        email,
        phone,
        userCode,
        grade: role === 'student' ? sanitizeString(body.grade, 24) || 'Class 10' : '',
        section: role === 'student' ? sanitizeString(body.section, 8) || 'A' : '',
        active: true,
        suspended: false,
        mustResetPin: Boolean(initialPin),
        pinHash: creds.hash,
        pinSalt: creds.salt,
        failedAttempts: 0,
        lockedUntil: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      bucket.users.unshift(record);
      appendAuditLog(store, session.schoolId, {
        actorUid: session.uid,
        actorRole: 'admin',
        actorName: session.displayName,
        action: 'USER_CREATED',
        target: `${record.role}:${record.userCode}`,
        details: `Created ${record.role} account for ${record.displayName}`,
      });
      return { user: toPublicUser(record) };
    });

    if ('error' in created) {
      res.status(409).json(created);
      return;
    }
    res.status(201).json({ ok: true, user: created.user });
  });

  app.post('/api/admin/users/bulk-import', requireProvisioningAdmin, async (req: Request, res: Response) => {
    const session = req.authSession!;
    const rows = Array.isArray((req.body ?? {}).rows) ? (req.body.rows as Array<Record<string, unknown>>) : [];
    if (rows.length === 0 || rows.length > 300) {
      res.status(400).json({ error: 'Provide between 1 and 300 CSV rows to import.' });
      return;
    }

    const stats = await mutateTenantStore((store) => {
      const bucket = ensureSchoolBucket(store, session.schoolId);
      let added = 0;
      let skipped = 0;
      const nowIso = new Date().toISOString();

      for (const r of rows) {
        const displayName = sanitizeString(r.displayName || r.name, 100);
        const rawRole = sanitizeString(r.role, 16).toLowerCase();
        if (rawRole === 'developer') {
          skipped += 1;
          continue;
        }
        const role: AppRole =
          rawRole === 'teacher' ? 'teacher' : rawRole === 'admin' ? 'admin' : 'student';
        if (displayName.length < 2) {
          skipped += 1;
          continue;
        }
        const email = sanitizeString(r.email, 140).toLowerCase();
        const rawPhone = sanitizeString(r.phone, 20).replace(/\D/g, '');
        const phone =
          rawPhone.length === 10
            ? `+91${rawPhone}`
            : rawPhone.length === 12 && rawPhone.startsWith('91')
              ? `+${rawPhone}`
              : '';
        const userCode =
          sanitizeString(r.userCode || r.id, 32).toUpperCase() ||
          `${role === 'teacher' ? 'TCH' : role === 'admin' ? 'ADM' : 'STU'}-${crypto
            .randomBytes(2)
            .toString('hex')
            .toUpperCase()}`;

        const exists = bucket.users.some(
          (u) =>
            (email && u.email && u.email.toLowerCase() === email) ||
            u.userCode.toUpperCase() === userCode
        );
        if (exists) {
          skipped += 1;
          continue;
        }

        bucket.users.push({
          uid: `usr-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
          schoolId: session.schoolId,
          role,
          displayName,
          email,
          phone,
          userCode,
          grade: role === 'student' ? sanitizeString(r.grade, 24) || 'Class 10' : '',
          section: role === 'student' ? sanitizeString(r.section, 8) || 'A' : '',
          active: true,
          suspended: false,
          mustResetPin: false,
          pinHash: '',
          pinSalt: '',
          failedAttempts: 0,
          lockedUntil: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        added += 1;
      }

      appendAuditLog(store, session.schoolId, {
        actorUid: session.uid,
        actorRole: 'admin',
        actorName: session.displayName,
        action: 'BULK_USER_IMPORT',
        target: session.schoolId,
        details: `Imported ${added} user(s), skipped ${skipped}`,
      });
      return { added, skipped };
    });

    res.json({ ok: true, ...stats });
  });

  app.patch('/api/admin/users/:uid', requireProvisioningAdmin, async (req: Request, res: Response) => {
    const session = req.authSession!;
    const targetUid = sanitizeString(req.params.uid, 128);
    const body = (req.body ?? {}) as {
      role?: unknown;
      active?: unknown;
      suspended?: unknown;
      unlock?: unknown;
      grade?: unknown;
      section?: unknown;
    };

    if (body.role !== undefined && String(body.role).trim().toLowerCase() === 'developer') {
      res.status(403).json({
        error: 'Forbidden: Cannot promote any user to the developer role.',
        code: 'DEVELOPER_LOCK',
      });
      return;
    }

    const updated = await mutateTenantStore((store) => {
      const bucket = ensureSchoolBucket(store, session.schoolId);
      const user = bucket.users.find((u) => u.uid === targetUid);
      if (!user) return null;

      if (user.role === 'developer' && !isVerifiedDeveloperSession(session)) {
        return { forbidden: true as const };
      }

      if (body.role !== undefined && ['student', 'teacher', 'admin'].includes(String(body.role))) {
        user.role = body.role as AppRole;
      }
      if (typeof body.active === 'boolean') user.active = body.active;
      if (typeof body.suspended === 'boolean') user.suspended = body.suspended;
      if (body.unlock === true) {
        user.failedAttempts = 0;
        user.lockedUntil = null;
      }
      if (typeof body.grade === 'string') user.grade = sanitizeString(body.grade, 24);
      if (typeof body.section === 'string') user.section = sanitizeString(body.section, 8);
      user.updatedAt = new Date().toISOString();

      appendAuditLog(store, session.schoolId, {
        actorUid: session.uid,
        actorRole: session.role,
        actorName: session.displayName,
        action: 'USER_UPDATED',
        target: user.userCode || user.uid,
        details: `role=${user.role}, active=${user.active}, suspended=${user.suspended}${body.unlock ? ', unlocked' : ''}`,
      });
      return toPublicUser(user);
    });

    if (updated && 'forbidden' in updated) {
      res.status(403).json({ error: 'Only the verified developer owner can modify the developer account.' });
      return;
    }

    if (!updated) {
      res.status(404).json({ error: 'User not found in this school tenant.' });
      return;
    }
    res.json({ ok: true, user: updated });
  });

  app.post('/api/admin/users/:uid/reset-pin', requireProvisioningAdmin, async (req: Request, res: Response) => {
    const session = req.authSession!;
    const targetUid = sanitizeString(req.params.uid, 128);
    const body = (req.body ?? {}) as { temporaryPin?: unknown };
    const tempPin = typeof body.temporaryPin === 'string' ? body.temporaryPin.trim() : '';

    if (!/^\d{6,8}$/.test(tempPin)) {
      res.status(400).json({ error: 'Temporary PIN must be 6 to 8 digits.' });
      return;
    }

    const updated = await mutateTenantStore((store) => {
      const bucket = ensureSchoolBucket(store, session.schoolId);
      const user = bucket.users.find((u) => u.uid === targetUid);
      if (!user) return null;
      const { hash, salt } = hashPin(tempPin);
      user.pinHash = hash;
      user.pinSalt = salt;
      user.mustResetPin = true;
      user.failedAttempts = 0;
      user.lockedUntil = null;
      user.updatedAt = new Date().toISOString();

      appendAuditLog(store, session.schoolId, {
        actorUid: session.uid,
        actorRole: 'admin',
        actorName: session.displayName,
        action: 'FORCED_PIN_RESET',
        target: user.userCode || user.uid,
        details: `Admin issued temporary PIN reset (mustResetPin=true) for ${user.displayName}`,
      });
      return toPublicUser(user);
    });

    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ ok: true, user: updated });
  });

  // --------------------------------------------------------------------------
  // ADMIN ONLY: TENANT ANALYTICS & IMMUTABLE AUDIT LOGS
  // --------------------------------------------------------------------------
  app.get('/api/admin/analytics', requireRole(['admin']), async (req: Request, res: Response) => {
    const schoolId = req.authSession!.schoolId;
    const store = await loadTenantStore();
    const bucket = ensureSchoolBucket(store, schoolId);
    const students = bucket.users.filter((u) => u.role === 'student' && u.active).length;
    const teachers = bucket.users.filter((u) => u.role === 'teacher' && u.active).length;
    const admins = bucket.users.filter((u) => u.role === 'admin' && u.active).length;
    const publishedChapters = bucket.chapters.filter((c) => c.status === 'published').length;
    const draftChapters = bucket.chapters.filter((c) => c.status !== 'published').length;
    const lockedUsers = bucket.users.filter(
      (u) => u.lockedUntil && new Date(u.lockedUntil).getTime() > Date.now()
    ).length;

    res.json({
      schoolId,
      counts: {
        students,
        teachers,
        admins,
        publishedChapters,
        draftChapters,
        auditEvents: bucket.auditLogs.length,
        lockedUsers,
      },
      featureFlags: bucket.featureFlags,
    });
  });

  app.get('/api/admin/audit-logs', requireRole(['admin']), async (req: Request, res: Response) => {
    const schoolId = req.authSession!.schoolId;
    const store = await loadTenantStore();
    const bucket = ensureSchoolBucket(store, schoolId);
    res.json({
      schoolId,
      immutable: true,
      logs: bucket.auditLogs.slice(0, 150),
    });
  });

  // --------------------------------------------------------------------------
  // PUBLISHED CHAPTERS: STUDENT READ-ONLY (PUBLISHED ONLY) vs TEACHER ALL
  // --------------------------------------------------------------------------
  app.get('/api/school/chapters', requireAuth, async (req: Request, res: Response) => {
    const session = req.authSession!;
    const className = sanitizeString(req.query.className, 32);
    const subject = sanitizeString(req.query.subject, 80);

    const store = await loadTenantStore();
    const bucket = ensureSchoolBucket(store, session.schoolId);

    const chapters = bucket.chapters.filter((ch) => {
      if (session.role === 'student' && ch.status !== 'published') return false;
      if (className && ch.className.toLowerCase() !== className.toLowerCase()) return false;
      if (subject && ch.subject.toLowerCase() !== subject.toLowerCase()) return false;
      return true;
    });

    // For students, strip LO authoring codes so LO codes stay strictly scoped to Panchpadi Teacher module
    const safeChapters =
      session.role === 'student'
        ? chapters.map(({ loCodes: _hiddenLo, ...rest }) => rest)
        : chapters;

    res.json({
      schoolId: session.schoolId,
      role: session.role,
      chapters: safeChapters,
    });
  });

  // --------------------------------------------------------------------------
  // DEVELOPER ONLY: SYSTEM & AI PROMPT CONFIGURATION
  // --------------------------------------------------------------------------
  app.get('/api/developer/system-config', requireDeveloper, async (_req: Request, res: Response) => {
    const config = await loadDevSystemConfig();
    res.json({ ok: true, config, ownerEmail: DEVELOPER_EMAIL });
  });

  app.put('/api/developer/system-config', requireDeveloper, async (req: Request, res: Response) => {
    const session = req.authSession!;
    const body = (req.body ?? {}) as Partial<DeveloperSystemConfig>;
    const current = await loadDevSystemConfig();
    const ragTopKNum = Number(body.ragTopK);
    const next: DeveloperSystemConfig = {
      defaultPromptPrefixEn:
        typeof body.defaultPromptPrefixEn === 'string' && body.defaultPromptPrefixEn.trim()
          ? sanitizeString(body.defaultPromptPrefixEn, 800)
          : current.defaultPromptPrefixEn,
      defaultPromptPrefixHi:
        typeof body.defaultPromptPrefixHi === 'string' && body.defaultPromptPrefixHi.trim()
          ? sanitizeString(body.defaultPromptPrefixHi, 800)
          : current.defaultPromptPrefixHi,
      defaultPromptPrefixOr:
        typeof body.defaultPromptPrefixOr === 'string' && body.defaultPromptPrefixOr.trim()
          ? sanitizeString(body.defaultPromptPrefixOr, 800)
          : current.defaultPromptPrefixOr,
      ragTopK: Number.isFinite(ragTopKNum)
        ? Math.max(2, Math.min(15, Math.round(ragTopKNum)))
        : current.ragTopK,
      strictLanguageEnforcement:
        typeof body.strictLanguageEnforcement === 'boolean'
          ? body.strictLanguageEnforcement
          : current.strictLanguageEnforcement,
      updatedAt: new Date().toISOString(),
      updatedBy: session.email || DEVELOPER_EMAIL,
    };
    await saveDevSystemConfig(next);
    await mutateTenantStore((store) => {
      appendAuditLog(store, session.schoolId, {
        actorUid: session.uid,
        actorRole: 'developer',
        actorName: session.displayName,
        action: 'SYSTEM_CONFIG_UPDATED',
        target: 'ai-prompt-config',
        details: `Updated trilingual AI prompt config (ragTopK=${next.ragTopK})`,
      });
    });
    res.json({ ok: true, config: next });
  });
}
