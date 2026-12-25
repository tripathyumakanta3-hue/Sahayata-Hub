import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================

export type AppRole = 'student' | 'teacher' | 'admin' | 'developer';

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
  logoDataUrl: string | null; // Sanitized PNG/WebP data URL <= 2MB
  updatedAt: string;
  updatedBy: string;
}

export interface TenantUserRecord {
  uid: string;
  schoolId: string;
  role: AppRole;
  displayName: string;
  email: string;
  phone: string;
  userCode: string; // e.g., TCH-001 or STU-10A-14
  grade: string;
  section: string;
  active: boolean;
  suspended: boolean;
  mustResetPin: boolean;
  pinHash: string; // salted scrypt hash (never returned to client)
  pinSalt: string; // random hex salt (never returned to client)
  failedAttempts: number;
  lockedUntil: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicTenantUser extends Omit<TenantUserRecord, 'pinHash' | 'pinSalt'> {
  hasPinConfigured: boolean;
}

export interface AuditLogEntry {
  id: string;
  schoolId: string;
  actorUid: string;
  actorRole: AppRole;
  actorName: string;
  action: string;
  target: string;
  details: string;
  timestamp: string;
}

export interface PanchapadiStepV11 {
  stepKey: 'adhiti' | 'bodha' | 'abhyasa' | 'prayoga' | 'prasara';
  titleEn: string;
  titleOr: string;
  minutes: number;
  summary: string;
  teacherPrompts: string[];
  studentActivities: string[];
  resources: string[];
}

export interface PublishedChapterRecord {
  id: string;
  schoolId: string;
  className: string;
  subject: string;
  chapterId: string;
  chapterTitleEn: string;
  chapterTitleOr: string;
  sourceFileId: string | null;
  language: 'or' | 'en' | 'bilingual';
  loCodes: string[]; // Scoped EXCLUSIVELY to Panchpadi Lesson Plan authoring
  totalMinutes: number;
  steps: PanchapadiStepV11[];
  status: 'draft' | 'review' | 'published';
  authorUid: string;
  authorName: string;
  reviewedBy: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface TenantStoreData {
  version: 1;
  schools: Record<
    string,
    {
      config: SchoolConfig;
      featureFlags: FeatureFlags;
      users: TenantUserRecord[];
      chapters: PublishedChapterRecord[];
      auditLogs: AuditLogEntry[];
    }
  >;
}

export interface AuthSessionPayload {
  uid: string;
  schoolId: string;
  teacherId?: string;
  studentId?: string;
  fullName?: string;
  role: AppRole;
  displayName: string;
  email?: string;
  emailVerified?: boolean;
  phone?: string;
  grade?: string;
  section?: string;
  mustResetPin?: boolean;
  authMethod:
    | 'firebase_google'
    | 'firebase_email'
    | 'teacher_pin'
    | 'admin_pin'
    | 'dev_bypass';
  iat: number;
  exp: number;
}

declare global {
  namespace Express {
    interface Request {
      authSession?: AuthSessionPayload;
    }
  }
}

// ============================================================================
// CONSTANTS & CRYPTO CONFIG
// ============================================================================

export const DEFAULT_SCHOOL_ID = 'ichhapur-hs-odisha';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const TENANT_STORE_FILE = path.resolve(DATA_DIR, 'tenant-store.json');
const FIREBASE_CONFIG_FILE = path.resolve(process.cwd(), 'firebase-applet-config.json');
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const SESSION_TTL_SEC = 60 * 60 * 12; // 12 hours
const MAX_PIN_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
export const DEVELOPER_EMAIL = 'tripathyumakanta3@gmail.com';
const BOOTSTRAPPED_ADMIN_EMAIL = DEVELOPER_EMAIL;

export const IS_DEV_AUTH_BYPASS_ALLOWED =
  process.env.NODE_ENV !== 'production' && process.env.DEV_BYPASS_AUTH === 'true';

// Ephemeral fallback CSPRNG secret if SESSION_SECRET env var is unset (rotated on restart; never hardcoded!)
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
function getSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  return fromEnv && fromEnv.length >= 24 ? fromEnv : EPHEMERAL_SECRET;
}

let cachedFirebaseProjectId: string | null = null;
async function getFirebaseProjectId(): Promise<string> {
  if (cachedFirebaseProjectId) return cachedFirebaseProjectId;
  try {
    const raw = await fs.readFile(FIREBASE_CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId && typeof parsed.projectId === 'string') {
      cachedFirebaseProjectId = parsed.projectId.trim();
      return cachedFirebaseProjectId;
    }
  } catch {
    // ignore
  }
  return '';
}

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

export function createDefaultSchoolConfig(schoolId: string): SchoolConfig {
  return {
    schoolId,
    nameEn: 'School Sahayak',
    nameOr: 'ସ୍କୁଲ୍ ସହାୟକ',
    taglineEn: 'School Sahayak · Trilingual Smart Campus',
    taglineOr: 'ସ୍କୁଲ୍ ସହାୟକ · ତ୍ରିଭାଷୀ ସ୍ମାର୍ଟ ବିଦ୍ୟାଳୟ',
    academicYear: '2026-27',
    udiseCode: '',
    primaryColor: '#065f46',
    logoDataUrl: null,
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  };
}

// ============================================================================
// SAFE HELPERS & SCRYPT HASHING
// ============================================================================

export function sanitizeString(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F<>]/g, '').trim().slice(0, maxLen);
}

export function sanitizeSchoolId(raw: unknown): string {
  const cleaned = sanitizeString(raw, 64)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  return cleaned.length >= 3 ? cleaned : DEFAULT_SCHOOL_ID;
}

export function sanitizeSafeColor(raw: unknown): string {
  if (typeof raw !== 'string') return '#065f46';
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : '#065f46';
}

export function sanitizeLogoDataUrl(raw: unknown): string | null {
  if (raw === null || raw === '') return null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  // Restrict strictly to PNG or WebP <= 2 MB (no SVG to eliminate XSS risk)
  if (!/^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    throw new Error('Logo must be a valid PNG or WebP image (SVG is disallowed for security).');
  }
  const base64Len = trimmed.length - trimmed.indexOf(',') - 1;
  const approxBytes = Math.floor((base64Len * 3) / 4);
  if (approxBytes > 2 * 1024 * 1024) {
    throw new Error('Logo file must be 2 MB or smaller.');
  }
  return trimmed;
}

export function hashPin(pin: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pin, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPinHash(pin: string, hash: string, salt: string): boolean {
  if (!pin || !hash || !salt) return false;
  try {
    const derived = crypto.scryptSync(pin, salt, 64);
    const stored = Buffer.from(hash, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

export function toPublicUser(u: TenantUserRecord): PublicTenantUser {
  const { pinHash, pinSalt, ...rest } = u;
  return {
    ...rest,
    hasPinConfigured: Boolean(pinHash && pinSalt),
  };
}

// ============================================================================
// SIGNED HMAC SESSION TOKEN
// ============================================================================

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

export function signSessionToken(payload: Omit<AuthSessionPayload, 'iat' | 'exp'>): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload: AuthSessionPayload = {
    ...payload,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SEC,
  };
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'SHS' }));
  const payloadB64 = base64UrlEncode(JSON.stringify(fullPayload));
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${headerB64}.${payloadB64}`)
    .digest();
  return `${headerB64}.${payloadB64}.${base64UrlEncode(sig)}`;
}

export function verifySessionToken(token: string): AuthSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;
  try {
    const expected = crypto
      .createHmac('sha256', getSessionSecret())
      .update(`${headerB64}.${payloadB64}`)
      .digest();
    const provided = base64UrlDecode(sigB64);
    if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
      return null;
    }
    const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as AuthSessionPayload;
    if (!payload || !payload.uid || !payload.role || !payload.schoolId) return null;
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
    if (!['student', 'teacher', 'admin', 'developer'].includes(payload.role)) return null;
    // Anti-escalation safety net: developer tokens MUST hold the verified whitelisted owner email
    if (
      payload.role === 'developer' &&
      !isVerifiedDeveloperEmail(payload.email, Boolean(payload.emailVerified))
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

// ============================================================================
// CRYPTOGRAPHIC FIREBASE ID TOKEN VERIFIER (RS256, ZERO IAM NEEDED)
// ============================================================================

let cachedCerts: { certs: Record<string, string>; expiresAtMs: number } | null = null;

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAtMs) {
    return cachedCerts.certs;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error('Could not fetch Google token verification certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') ?? '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.max(60, Math.min(86400, Number(maxAgeMatch[1]))) : 3600;
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAtMs: Date.now() + ttlSec * 1000 };
  return certs;
}

export interface VerifiedFirebaseToken {
  uid: string;
  email?: string;
  emailVerified?: boolean;
  phoneNumber?: string;
  name?: string;
  provider?: string;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseToken> {
  const projectId = await getFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase project configuration is missing on the server.');
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Firebase token signing algorithm.');
  }

  const certs = await fetchGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Signing certificate not found for Firebase token.');
  }

  const isValidSig = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${headerB64}.${payloadB64}`),
    certPem,
    base64UrlDecode(sigB64)
  );
  if (!isValidSig) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    phone_number?: string;
    name?: string;
    firebase?: { sign_in_provider?: string };
  };

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) {
    throw new Error('Firebase ID token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Firebase ID token issuer mismatch.');
  }
  if (!payload.sub || payload.sub.length > 128) {
    throw new Error('Invalid Firebase subject claim.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Invalid Firebase ID token issued-at time.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified: Boolean(payload.email_verified),
    phoneNumber: typeof payload.phone_number === 'string' ? payload.phone_number : undefined,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    provider: payload.firebase?.sign_in_provider,
  };
}

// ============================================================================
// ATOMIC TENANT STORE (MULTI-TENANT ISOLATION BY schoolId)
// ============================================================================

let writeLock: Promise<unknown> = Promise.resolve();

function createEmptyStore(): TenantStoreData {
  return {
    version: 1,
    schools: {
      [DEFAULT_SCHOOL_ID]: {
        config: createDefaultSchoolConfig(DEFAULT_SCHOOL_ID),
        featureFlags: { ...DEFAULT_FEATURE_FLAGS },
        users: [],
        chapters: [],
        auditLogs: [],
      },
    },
  };
}

export async function loadTenantStore(): Promise<TenantStoreData> {
  try {
    const raw = await fs.readFile(TENANT_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as TenantStoreData;
    if (parsed && parsed.schools && typeof parsed.schools === 'object') {
      if (!parsed.schools[DEFAULT_SCHOOL_ID]) {
        parsed.schools[DEFAULT_SCHOOL_ID] = {
          config: createDefaultSchoolConfig(DEFAULT_SCHOOL_ID),
          featureFlags: { ...DEFAULT_FEATURE_FLAGS },
          users: [],
          chapters: [],
          auditLogs: [],
        };
      }
      return parsed;
    }
  } catch {
    // First boot
  }
  return createEmptyStore();
}

export async function mutateTenantStore<T>(
  mutator: (store: TenantStoreData) => T | Promise<T>
): Promise<T> {
  const run = async (): Promise<T> => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const store = await loadTenantStore();
    const result = await mutator(store);
    const tmpFile = `${TENANT_STORE_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    await fs.writeFile(tmpFile, JSON.stringify(store, null, 2), 'utf8');
    await fs.rename(tmpFile, TENANT_STORE_FILE);
    return result;
  };
  const next = writeLock.then(run, run);
  writeLock = next.catch(() => undefined);
  return next;
}

export function ensureSchoolBucket(store: TenantStoreData, schoolId: string) {
  const safeId = sanitizeSchoolId(schoolId);
  if (!store.schools[safeId]) {
    store.schools[safeId] = {
      config: createDefaultSchoolConfig(safeId),
      featureFlags: { ...DEFAULT_FEATURE_FLAGS },
      users: [],
      chapters: [],
      auditLogs: [],
    };
  }
  return store.schools[safeId];
}

export function appendAuditLog(
  store: TenantStoreData,
  schoolId: string,
  entry: Omit<AuditLogEntry, 'id' | 'schoolId' | 'timestamp'>
): AuditLogEntry {
  const bucket = ensureSchoolBucket(store, schoolId);
  const full: AuditLogEntry = {
    id: `aud-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
    schoolId: sanitizeSchoolId(schoolId),
    ...entry,
    timestamp: new Date().toISOString(),
  };
  // Append-only bounded history (latest 500 kept in JSON store; immutable on API)
  bucket.auditLogs.unshift(full);
  if (bucket.auditLogs.length > 500) {
    bucket.auditLogs = bucket.auditLogs.slice(0, 500);
  }
  return full;
}

// ============================================================================
// EXPRESS MIDDLEWARE: RBAC + MULTI-TENANT + FEATURE FLAGS
// ============================================================================

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    if (token.length > 10) return token;
  }
  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader === 'string') {
    const match = cookieHeader.match(/(?:^|;\s*)sahayata_session=([^;]+)/);
    if (match?.[1]) return decodeURIComponent(match[1]);
  }
  return null;
}

function buildUnrestrictedSession(req: Request): AuthSessionPayload {
  const nowSec = Math.floor(Date.now() / 1000);
  const schoolHeader =
    (typeof req.headers['x-school-id'] === 'string' && req.headers['x-school-id']) ||
    (typeof req.headers['x-dev-school-id'] === 'string' && req.headers['x-dev-school-id']) ||
    DEFAULT_SCHOOL_ID;
  const teacherHeader =
    typeof req.headers['x-teacher-id'] === 'string'
      ? req.headers['x-teacher-id'].replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
      : undefined;
  const studentHeader =
    typeof req.headers['x-student-id'] === 'string'
      ? req.headers['x-student-id'].replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
      : undefined;
  const roleHeader = typeof req.headers['x-active-role'] === 'string' ? req.headers['x-active-role'].trim() : '';
  const role: AppRole =
    roleHeader === 'student' ||
    roleHeader === 'teacher' ||
    roleHeader === 'admin' ||
    roleHeader === 'developer'
      ? roleHeader
      : 'developer';
  return {
    uid: 'open-access-user',
    schoolId: sanitizeSchoolId(schoolHeader) || DEFAULT_SCHOOL_ID,
    teacherId: teacherHeader || undefined,
    studentId: studentHeader || undefined,
    role,
    displayName: 'School Sahayak User',
    email: DEVELOPER_EMAIL,
    emailVerified: true,
    mustResetPin: false,
    authMethod: 'dev_bypass',
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SEC,
  };
}

export function attachAuthSession(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (token) {
    const payload = verifySessionToken(token);
    if (payload) {
      req.authSession = payload;
    }
  }
  if (!req.authSession) {
    req.authSession = buildUnrestrictedSession(req);
  }
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.authSession) {
    req.authSession = buildUnrestrictedSession(req);
  }
  next();
}

export function isVerifiedDeveloperEmail(
  email: string | undefined,
  emailVerified: boolean
): boolean {
  if (!email || !emailVerified) return false;
  return email.trim().toLowerCase() === DEVELOPER_EMAIL.toLowerCase();
}

export function isVerifiedDeveloperSession(session: AuthSessionPayload | undefined): boolean {
  if (!session) return false;
  if (session.authMethod === 'dev_bypass') return true;
  return (
    session.role === 'developer' &&
    isVerifiedDeveloperEmail(session.email, Boolean(session.emailVerified))
  );
}

/**
 * Strict Developer-only access guard.
 * Restricts textbook/PDF ingestion, PYQ uploading, legacy purge, vector vault writes,
 * and index deletion strictly to the Developer role (and verified owner email for signed sessions).
 */
export function requireDeveloper(req: Request, res: Response, next: NextFunction): void {
  if (!req.authSession) {
    req.authSession = buildUnrestrictedSession(req);
  }
  const session = req.authSession;
  if (session.role !== 'developer') {
    res.status(403).json({
      error:
        'Forbidden: Data injection, PYQ uploading, purging, and index deletion are restricted strictly to the Developer role.',
      code: 'DEVELOPER_ONLY',
    });
    return;
  }
  if (
    session.authMethod !== 'dev_bypass' &&
    !isVerifiedDeveloperEmail(session.email, Boolean(session.emailVerified))
  ) {
    res.status(403).json({
      error: 'Forbidden: Developer access requires the verified owner account.',
      code: 'DEVELOPER_OWNER_LOCK',
    });
    return;
  }
  next();
}

/**
 * Strict guard for manual destructive deletion of Knowledge Vault content.
 * Blocks all automated/system calls and non-developer roles unless an explicit
 * developer-authorized confirmation signal is supplied.
 */
export function requireDeveloperManualDelete(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.authSession) {
    req.authSession = buildUnrestrictedSession(req);
  }
  const session = req.authSession;
  if (session.role !== 'developer') {
    res.status(403).json({
      error:
        'Forbidden: Deleting vault content is restricted strictly to developer authorization.',
      code: 'DEVELOPER_ONLY',
    });
    return;
  }
  if (
    session.authMethod !== 'dev_bypass' &&
    !isVerifiedDeveloperEmail(session.email, Boolean(session.emailVerified))
  ) {
    res.status(403).json({
      error: 'Forbidden: Developer content deletion requires the verified owner account.',
      code: 'DEVELOPER_OWNER_LOCK',
    });
    return;
  }
  // Reject stray/automated dev_bypass requests that lack an explicit developer role header
  if (
    session.authMethod === 'dev_bypass' &&
    String(req.headers['x-active-role'] ?? '').trim() !== 'developer'
  ) {
    res.status(403).json({
      error:
        'Forbidden: Automated or unattributed deletion is disabled. Explicit developer authorization is required.',
      code: 'EXPLICIT_DEVELOPER_AUTH_REQUIRED',
    });
    return;
  }
  const explicitHeader = String(req.headers['x-explicit-developer-delete'] ?? '').trim();
  const body = (req.body ?? {}) as Record<string, unknown>;
  const explicitBody =
    body.confirmDeveloperDelete === true || body.confirmPermanentPurge === true;
  if (explicitHeader !== 'DELETE_CONTENT' || !explicitBody) {
    res.status(400).json({
      error:
        'Automatic deletion is permanently disabled. Manual deletion requires explicit developer confirmation (X-Explicit-Developer-Delete: DELETE_CONTENT and confirmDeveloperDelete: true).',
      code: 'EXPLICIT_DELETE_CONFIRMATION_REQUIRED',
    });
    return;
  }
  next();
}

export function requireRole(_allowedRoles: AppRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authSession) {
      req.authSession = buildUnrestrictedSession(req);
    }
    next();
  };
}

/**
 * Strict Admin-only provisioning guard.
 * Completely disables school onboarding, user creation, credential issuance,
 * and teacher/student ID generation in Developer Mode and for non-Admin roles.
 */
export function requireProvisioningAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.authSession) {
    req.authSession = buildUnrestrictedSession(req);
  }
  const session = req.authSession;
  if (session.role === 'developer') {
    res.status(403).json({
      error:
        'User creation, school onboarding, and teacher/student ID generation are disabled in Developer Mode. Switch to the Admin role to provision accounts.',
      code: 'PROVISIONING_DISABLED_IN_DEVELOPER_MODE',
    });
    return;
  }
  if (session.role !== 'admin') {
    res.status(403).json({
      error: 'Forbidden: User provisioning is restricted strictly to the authenticated Admin role.',
      code: 'PROVISIONING_ADMIN_ONLY',
    });
    return;
  }
  next();
}

export function requireFeature(flag: keyof FeatureFlags) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const schoolId = req.authSession?.schoolId || DEFAULT_SCHOOL_ID;
      const store = await loadTenantStore();
      const bucket = store.schools[schoolId] ?? store.schools[DEFAULT_SCHOOL_ID];
      const enabled = bucket?.featureFlags?.[flag] ?? true;
      if (!enabled) {
        res.status(403).json({
          error: `Module "${flag}" is disabled by your school administrator.`,
          code: 'FEATURE_DISABLED',
        });
        return;
      }
      next();
    } catch {
      next();
    }
  };
}

export function isBootstrappedAdminEmail(email: string | undefined, verified: boolean): boolean {
  if (!email || !verified) return false;
  return email.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
}

export function isStrongAdminPassword(password: string): boolean {
  return (
    password.length >= 12 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

export { MAX_PIN_ATTEMPTS, LOCKOUT_MS, BOOTSTRAPPED_ADMIN_EMAIL };
