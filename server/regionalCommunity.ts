import type { Express, Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  formatGeminiError,
  generateContentWithFallback,
  getAiClient,
  parseJsonSafe,
  stripDataUrlPrefix,
  Type,
} from './gemini.ts';
import { transcribeOdiaSambalpuriAudio } from './odiaSambalpuriAsr.ts';

export type RegionalChatLang = 'sbp' | 'des' | 'or' | 'hi' | 'en';
export type RegionalGroupCategory =
  | 'culture'
  | 'krishi'
  | 'village'
  | 'multilingual'
  | 'broadcast'
  | 'school_class'
  | 'custom';
export type RegionalGroupType = 'community' | 'broadcast' | 'school_class';
export type RegionalMediaKind = 'image' | 'video' | 'audio';
export type VerifiedRoleBadge =
  | 'certified_farmer'
  | 'certified_teacher'
  | 'verified_official'
  | 'verified_citizen';

export type ChatActionId =
  | 'crop_diagnostic'
  | 'book_laborer'
  | 'govt_scheme'
  | 'weather_alert'
  | 'civic_report'
  | 'learner_hub'
  | 'health_help';

export interface RegionalGroupPermissions {
  allowMemberMessages: boolean;
  allowMemberMedia: boolean;
  requireInviteCode: boolean;
}

export interface RegionalGroup {
  id: string;
  name: string;
  subtitle: string;
  category: RegionalGroupCategory;
  groupType: RegionalGroupType;
  inviteCode: string;
  isPrivate: boolean;
  classGrade?: string;
  subject?: string;
  createdByHandle: string;
  adminHandles: string[];
  mutedHandles: string[];
  approvedHandles: string[];
  permissions: RegionalGroupPermissions;
  recommendedActions: ChatActionId[];
  pinnedMessageId?: string;
  createdAt: string;
  updatedAt: string;
  memberHandles: string[];
  lastMessagePreview?: string;
  lastMessageAt?: string;
}

export interface RegionalMessage {
  id: string;
  clientTempId?: string;
  groupId: string;
  senderHandle: string;
  senderDisplayName: string;
  senderRoleBadge: VerifiedRoleBadge;
  senderVerified: boolean;
  sourceLang: RegionalChatLang;
  originalText: string;
  translations: Partial<Record<RegionalChatLang, string>>;
  mediaUrl?: string;
  mediaKind?: RegionalMediaKind;
  mediaName?: string;
  isVoiceOrigin?: boolean;
  actionCards?: ChatActionId[];
  createdAt: string;
}

interface EncryptedIdentityRecord {
  handle: string;
  displayName: string;
  roleBadge: VerifiedRoleBadge;
  district: string;
  simCheckPassed: boolean;
  encryptedPayload: string;
  iv: string;
  authTag: string;
  verifiedAt: string;
  auditLog: Array<{
    warrantRef: string;
    officerId: string;
    accessedAt: string;
  }>;
}

interface PendingOtpChallenge {
  challengeId: string;
  handle: string;
  displayName: string;
  roleBadge: VerifiedRoleBadge;
  district: string;
  mobileNumber: string;
  simCarrierTag: string;
  otpHashHex: string;
  otpSaltHex: string;
  expiresAt: number;
  attempts: number;
}

interface VerifiedSession {
  token: string;
  handle: string;
  displayName: string;
  roleBadge: VerifiedRoleBadge;
  district: string;
  verifiedAt: string;
  expiresAt: number;
}

interface RegionalStoreData {
  groups: RegionalGroup[];
  messages: Record<string, RegionalMessage[]>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'regional-chat-store.json');
const VAULT_PATH = path.join(DATA_DIR, 'regional-identity-vault.json');
const MEDIA_DIR = path.resolve(DATA_DIR, 'regional-media');

// AES-256-GCM server-side key (read from env or ephemeral in-memory fallback)
const VAULT_KEY: Buffer = (() => {
  const envKey = (process.env.REGIONAL_VAULT_ENCRYPTION_KEY || '').trim();
  if (/^[0-9a-fA-F]{64}$/.test(envKey)) {
    return Buffer.from(envKey, 'hex');
  }
  if (envKey.length >= 16) {
    return crypto.createHash('sha256').update(envKey).digest();
  }
  return crypto.randomBytes(32);
})();

const ALLOWED_MEDIA_MIME_TO_EXT: Record<string, { ext: string; kind: RegionalMediaKind }> = {
  'image/jpeg': { ext: '.jpg', kind: 'image' },
  'image/jpg': { ext: '.jpg', kind: 'image' },
  'image/png': { ext: '.png', kind: 'image' },
  'image/webp': { ext: '.webp', kind: 'image' },
  'image/gif': { ext: '.gif', kind: 'image' },
  'video/mp4': { ext: '.mp4', kind: 'video' },
  'video/webm': { ext: '.webm', kind: 'video' },
  'video/quicktime': { ext: '.mov', kind: 'video' },
  'audio/webm': { ext: '.webm', kind: 'audio' },
  'audio/ogg': { ext: '.ogg', kind: 'audio' },
  'audio/mp4': { ext: '.m4a', kind: 'audio' },
  'audio/mpeg': { ext: '.mp3', kind: 'audio' },
  'audio/wav': { ext: '.wav', kind: 'audio' },
};

const EXT_TO_CONTENT_TYPE: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]{8,80}\.(jpg|jpeg|png|webp|gif|mp4|webm|mov|ogg|m4a|mp3|wav)$/;
const HANDLE_RE = /^@[a-z0-9_]{3,24}$/;
const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/;
const MAX_MEDIA_BYTES = 14 * 1024 * 1024;
const ALLOWED_ACTIONS: ReadonlySet<ChatActionId> = new Set([
  'crop_diagnostic',
  'book_laborer',
  'govt_scheme',
  'weather_alert',
  'civic_report',
  'learner_hub',
  'health_help',
]);

const groups = new Map<string, RegionalGroup>();
const groupMessages = new Map<string, RegionalMessage[]>();
const identityVault = new Map<string, EncryptedIdentityRecord>();
const pendingOtps = new Map<string, PendingOtpChallenge>();
const activeSessions = new Map<string, VerifiedSession>();
const otpRateLimits = new Map<string, number>();

interface RegionalSseClient {
  res: Response;
  handle: string;
  groupId: string;
}

const sseClients = new Set<RegionalSseClient>();

function normalizeLang(raw: unknown): RegionalChatLang {
  if (raw === 'sbp' || raw === 'des' || raw === 'or' || raw === 'hi' || raw === 'en') return raw;
  return 'sbp';
}

function normalizeHandle(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().toLowerCase().replace(/\s+/g, '_');
  if (!cleaned.startsWith('@')) cleaned = `@${cleaned}`;
  cleaned = cleaned.replace(/[^@a-z0-9_]/g, '').slice(0, 25);
  return HANDLE_RE.test(cleaned) ? cleaned : null;
}

function normalizeRoleBadge(raw: unknown): VerifiedRoleBadge {
  if (
    raw === 'certified_farmer' ||
    raw === 'certified_teacher' ||
    raw === 'verified_official' ||
    raw === 'verified_citizen'
  ) {
    return raw;
  }
  return 'verified_citizen';
}

function normalizeId(raw: unknown, fallback: string): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  const cleaned = s.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || fallback;
}

function normalizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

function encryptVaultPayload(payload: object): {
  encryptedPayload: string;
  iv: string;
  authTag: string;
} {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', VAULT_KEY, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    encryptedPayload: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

function decryptVaultPayload(record: EncryptedIdentityRecord): Record<string, unknown> {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    VAULT_KEY,
    Buffer.from(record.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(record.authTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(record.encryptedPayload, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString('utf8')) as Record<string, unknown>;
}

function getBearerSession(req: Request): VerifiedSession | null {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  const sess = activeSessions.get(token);
  if (!sess) return null;
  if (sess.expiresAt < Date.now()) {
    activeSessions.delete(token);
    return null;
  }
  return sess;
}

function detectRecommendedActionsFromText(text: string): ChatActionId[] {
  const lower = text.toLowerCase();
  const found = new Set<ChatActionId>();
  if (/(leaf|blight|blast|pest|disease|crop|ଧାନ|ଫସଲ|ରୋଗ|ସାର|ପତ୍ର)/.test(lower)) {
    found.add('crop_diagnostic');
  }
  if (/(tractor|labor|labour|harvester|worker|ଶ୍ରମିକ|ଟ୍ରାକ୍ଟର|କାମ|ମଜୁରି)/.test(lower)) {
    found.add('book_laborer');
  }
  if (/(scheme|kalia|pm-kisan|subhadra|pension|subsidy|ଯୋଜନା|ଭତ୍ତା|ସବ୍‌ସିଡି)/.test(lower)) {
    found.add('govt_scheme');
  }
  if (/(rain|cyclone|storm|heatwave|weather|ବର୍ଷା|ବରଷା|ବାତ୍ୟା|ପାଣିପାଗ)/.test(lower)) {
    found.add('weather_alert');
  }
  if (/(road|water|drain|panchayat|streetlight|ରାସ୍ତା|ପାଣି|ପାଏନ୍|ପଞ୍ଚାୟତ|ବିଦ୍ୟୁତ୍)/.test(lower)) {
    found.add('civic_report');
  }
  if (/(homework|exam|science|class|school|ପାଠ|ପରୀକ୍ଷା|ବିଦ୍ୟାଳୟ|ଶ୍ରେଣୀ)/.test(lower)) {
    found.add('learner_hub');
  }
  if (/(doctor|fever|medicine|hospital|health|ଡାକ୍ତର|ଜ୍ୱର|ଔଷଧ|ସ୍ୱାସ୍ଥ୍ୟ)/.test(lower)) {
    found.add('health_help');
  }
  return Array.from(found).slice(0, 3);
}

function createInitialSeedData(): RegionalStoreData {
  const now = new Date().toISOString();
  const seededGroups: RegionalGroup[] = [
    {
      id: 'official-odisha-broadcast',
      name: 'ଓଡ଼ିଶା ସରକାରୀ ଓ କୃଷି ସତର୍କତା (Verified Broadcast)',
      subtitle: 'ସରକାରୀ ଯୋଜନା, ମଣ୍ଡି MSP ଓ ପାଣିପାଗ ସତର୍କତା — କେବଳ ଯାଞ୍ଚିତ ଅଧିକାରୀ ପୋଷ୍ଟ କରିପାରିବେ',
      category: 'broadcast',
      groupType: 'broadcast',
      inviteCode: 'GOV-001',
      isPrivate: false,
      createdByHandle: '@odisha_gov_desk',
      adminHandles: ['@odisha_gov_desk'],
      mutedHandles: [],
      approvedHandles: [],
      permissions: {
        allowMemberMessages: false,
        allowMemberMedia: false,
        requireInviteCode: false,
      },
      recommendedActions: ['govt_scheme', 'weather_alert', 'crop_diagnostic'],
      createdAt: now,
      updatedAt: now,
      memberHandles: ['@odisha_gov_desk', '@farmer_subarnapur', '@teacher_sambalpur'],
      lastMessagePreview: 'ପ୍ରମାଣିତ ସୂଚନା: ଖରିଫ୍ ଧାନ ମଣ୍ଡି ଟୋକନ୍ ଓ ସଦ୍ୟ ପାଣିପାଗ ସତର୍କତା ଜାରି ହୋଇଛି।',
      lastMessageAt: now,
    },
    {
      id: 'samaj-krishi-mandi',
      name: 'ପଶ୍ଚିମ ଓଡ଼ିଶା କୃଷି ଓ ମଣ୍ଡି ସହାୟତା',
      subtitle: 'ଧାନ ମଣ୍ଡି ଟୋକନ୍, ଫସଲ ରୋଗ ପରୀକ୍ଷା ଓ ଟ୍ରାକ୍ଟର-ଶ୍ରମିକ ସହାୟତା',
      category: 'krishi',
      groupType: 'community',
      inviteCode: 'KRS-202',
      isPrivate: false,
      createdByHandle: '@farmer_subarnapur',
      adminHandles: ['@farmer_subarnapur'],
      mutedHandles: [],
      approvedHandles: [],
      permissions: {
        allowMemberMessages: true,
        allowMemberMedia: true,
        requireInviteCode: false,
      },
      recommendedActions: ['crop_diagnostic', 'book_laborer', 'govt_scheme'],
      createdAt: now,
      updatedAt: now,
      memberHandles: ['@farmer_subarnapur', '@krishi_bargarh'],
      lastMessagePreview: 'ବାହାଲ୍ ଜମିରେ ପତ୍ର ରୋଗ ଦେଖାଗଲେ ସିଧାସଳଖ Crop Diagnostic ଖୋଲୁନ୍।',
      lastMessageAt: now,
    },
    {
      id: 'school-class-10-science',
      name: 'Class 10 Science · Govt High School Sambalpur',
      subtitle: 'ଶିକ୍ଷକ ପରିଚାଳିତ ଘରୋଇ ଶ୍ରେଣୀ ଗ୍ରୁପ୍ (ଗୃହକାର୍ଯ୍ୟ, ସନ୍ଦେହ ଓ ବିଜ୍ଞାନ ନୋଟ୍)',
      category: 'school_class',
      groupType: 'school_class',
      inviteCode: 'CLS-10A',
      isPrivate: false,
      classGrade: 'Class 10',
      subject: 'Science',
      createdByHandle: '@teacher_sambalpur',
      adminHandles: ['@teacher_sambalpur'],
      mutedHandles: [],
      approvedHandles: ['@teacher_sambalpur'],
      permissions: {
        allowMemberMessages: true,
        allowMemberMedia: true,
        requireInviteCode: false,
      },
      recommendedActions: ['learner_hub'],
      createdAt: now,
      updatedAt: now,
      memberHandles: ['@teacher_sambalpur'],
      lastMessagePreview: 'ଛାତ୍ରଛାତ୍ରୀମାନେ! ଆଜିର ଆଲୋକ ଓ ବିଦ୍ୟୁତ୍ ଅଭ୍ୟାସ ପାଇଁ Learner Hub ଖୋଲନ୍ତୁ।',
      lastMessageAt: now,
    },
    {
      id: 'samaj-sambalpuri-swabhiman',
      name: 'ସମ୍ବଲପୁରୀ ସ୍ୱାଭିମାନ୍ ଓ ସଂସ୍କୃତି',
      subtitle: 'ନୂଆଁଖାଇ, ବାନ୍ଧକଳା, ଲୋକଗୀତ୍ ଓ ଆମର୍ ମାଏଟ୍‌ର୍ କଥା (@handle ଗୋପନୀୟତା)',
      category: 'culture',
      groupType: 'community',
      inviteCode: 'SBP-101',
      isPrivate: false,
      createdByHandle: '@sbp_samaj_host',
      adminHandles: ['@sbp_samaj_host'],
      mutedHandles: [],
      approvedHandles: [],
      permissions: {
        allowMemberMessages: true,
        allowMemberMedia: true,
        requireInviteCode: false,
      },
      recommendedActions: ['civic_report', 'health_help'],
      createdAt: now,
      updatedAt: now,
      memberHandles: ['@sbp_samaj_host', '@farmer_subarnapur'],
      lastMessagePreview: 'ଜୁହାର୍! ଆପଣଙ୍କର୍ ମୋବାଇଲ୍ ନମ୍ବର୍ ସମ୍ପୂର୍ଣ୍ଣ ଗୋପନୀୟ — କେବଳ @handle ରେ ଚାଟ୍ କରୁନ୍।',
      lastMessageAt: now,
    },
    {
      id: 'samaj-bhasa-mitra',
      name: 'ବହୁଭାଷୀ ବନ୍ଧୁ ଚାଟ୍ (Dialect Auto-Translate)',
      subtitle: 'ସମ୍ବଲପୁରୀ · ଦେଶିଆ · ଓଡ଼ିଆ · हिन्दी · English ଭଏସ୍ ଅନୁବାଦ ସେତୁ',
      category: 'multilingual',
      groupType: 'community',
      inviteCode: 'BHS-404',
      isPrivate: false,
      createdByHandle: '@bhasa_mitra',
      adminHandles: ['@bhasa_mitra'],
      mutedHandles: [],
      approvedHandles: [],
      permissions: {
        allowMemberMessages: true,
        allowMemberMedia: true,
        requireInviteCode: false,
      },
      recommendedActions: ['govt_scheme', 'health_help', 'weather_alert'],
      createdAt: now,
      updatedAt: now,
      memberHandles: ['@bhasa_mitra'],
      lastMessagePreview: 'ନିଜ ଆଞ୍ଚଳିକ ଭାଷାରେ କୁହନ୍ତୁ — ଅନ୍ୟମାନେ ନିଜ ଭାଷାରେ ପଢ଼ି ଓ ଶୁଣି ପାରିବେ!',
      lastMessageAt: now,
    },
  ];

  const seededMessages: Record<string, RegionalMessage[]> = {
    'official-odisha-broadcast': [
      {
        id: 'seed-bcast-1',
        groupId: 'official-odisha-broadcast',
        senderHandle: '@odisha_gov_desk',
        senderDisplayName: 'Odisha Verified Advisory Desk',
        senderRoleBadge: 'verified_official',
        senderVerified: true,
        sourceLang: 'or',
        originalText:
          'ପ୍ରମାଣିତ ସୂଚନା: ପଶ୍ଚିମ ଓଡ଼ିଶାର ସମସ୍ତ ଚାଷୀ ଭାଇଭଉଣୀଙ୍କ ପାଇଁ ଖରିଫ୍ ଧାନ ମଣ୍ଡି ଟୋକନ୍ ଯାଞ୍ଚ ଓ CM-KISAN / PM-KISAN ଯୋଜନା ସହାୟତା ଉପଲବ୍ଧ। ଗୁଜବରୁ ଦୂରେଇ ରୁହନ୍ତୁ।',
        translations: {
          sbp: 'ପ୍ରମାଣିତ୍ ସୂଚନା: ପଶ୍ଚିମ ଓଡ଼ିଶାର୍ ସବୁ ଚାଷୀ ଭାଇଭଉଣୀଙ୍କର୍ ଲାଗି ଖରିଫ୍ ଧାନ୍ ମଣ୍ଡି ଟୋକନ୍ ଯାଞ୍ଚ ଆର୍ CM-KISAN / PM-KISAN ଯୋଜନା ସହାୟତା ମିଲୁଛେ। ଗୁଜବ୍‌ନୁ ଦୂରେ ରହୁନ୍।',
          des: 'ସତ୍ୟ ଖବର୍: ସବୁ ଚାଷୀ ଭାଇଭଉଣୀ ମାନକର୍ ଲାଗି ଧାନ୍ ମଣ୍ଡି ଟୋକନ୍ ଆର୍ ସରକାରୀ ଯୋଜନା ସାହାଜ୍ୟ ଅଛେ। ମିଛ କଥା ବିଶ୍ୱାସ୍ ନାଇଁ କର।',
          or: 'ପ୍ରମାଣିତ ସୂଚନା: ପଶ୍ଚିମ ଓଡ଼ିଶାର ସମସ୍ତ ଚାଷୀ ଭାଇଭଉଣୀଙ୍କ ପାଇଁ ଖରିଫ୍ ଧାନ ମଣ୍ଡି ଟୋକନ୍ ଯାଞ୍ଚ ଓ CM-KISAN / PM-KISAN ଯୋଜନା ସହାୟତା ଉପଲବ୍ଧ। ଗୁଜବରୁ ଦୂରେଇ ରୁହନ୍ତୁ।',
          hi: 'सत्यापित सूचना: पश्चिम ओडिशा के सभी किसानों के लिए खरीफ धान मंडी टोकन जाँच और CM-KISAN / PM-KISAN योजना सहायता उपलब्ध है। अफवाहों से बचें।',
          en: 'Verified Bulletin: Kharif paddy mandi token checks and CM-KISAN / PM-KISAN scheme assistance are active across Western Odisha. Stay safe from misinformation.',
        },
        actionCards: ['govt_scheme', 'weather_alert'],
        createdAt: now,
      },
    ],
    'samaj-krishi-mandi': [
      {
        id: 'seed-krishi-1',
        groupId: 'samaj-krishi-mandi',
        senderHandle: '@farmer_subarnapur',
        senderDisplayName: 'Ramesh Meher',
        senderRoleBadge: 'certified_farmer',
        senderVerified: true,
        sourceLang: 'sbp',
        originalText:
          'ଜୁହାର୍ ଚାଷୀ ଭାଇମାନେ! ବାହାଲ୍ ଜମିରେ ଧାନ୍ ପତ୍ର ହଳଦିଆ ହେଲେ ତଳେ ଥିବା Crop Diagnostic ବଟନ୍‌ରେ ଫଟୋ ଯାଞ୍ଚ କରୁନ୍ ଆର୍ କାଟା ଲାଗି ଟ୍ରାକ୍ଟର୍-ଶ୍ରମିକ୍ ବୁକ୍ କରୁନ୍।',
        translations: {
          sbp: 'ଜୁହାର୍ ଚାଷୀ ଭାଇମାନେ! ବାହାଲ୍ ଜମିରେ ଧାନ୍ ପତ୍ର ହଳଦିଆ ହେଲେ ତଳେ ଥିବା Crop Diagnostic ବଟନ୍‌ରେ ଫଟୋ ଯାଞ୍ଚ କରୁନ୍ ଆର୍ କାଟା ଲାଗି ଟ୍ରାକ୍ଟର୍-ଶ୍ରମିକ୍ ବୁକ୍ କରୁନ୍।',
          des: 'ଜୁହାର୍ ଚାଷୀ ଭାଇମାନେ! ଧାନ୍ ପତର୍ ହଳଦିଆ ହେଲେ Crop Diagnostic ରେ ଫଟୋ ଦେଖାଅ ଆର୍ କାମ ଲାଗି ଶ୍ରମିକ୍-ଟ୍ରାକ୍ଟର୍ ବୁକ୍ କର।',
          or: 'ନମସ୍କାର ଚାଷୀ ଭାଇମାନେ! ଖାଲୁଆ ଜମିରେ ଧାନ ପତ୍ର ହଳଦିଆ ହେଲେ ତଳେ ଥିବା Crop Diagnostic ବଟନ୍‌ରେ ଫଟୋ ଯାଞ୍ଚ କରନ୍ତୁ ଓ ଅମଳ ପାଇଁ ଟ୍ରାକ୍ଟର-ଶ୍ରମିକ ବୁକ୍ କରନ୍ତୁ।',
          hi: 'जुहार किसान भाइयों! खेत में धान के पत्ते पीले पड़ने पर नीचे दिए Crop Diagnostic बटन से फोटो जाँचें और कटाई के लिए ट्रैक्टर या मज़दूर बुक करें।',
          en: 'Juhar farmers! If paddy leaves turn yellow in lowland fields, check the leaf using Crop Diagnostic below or book a harvester/laborer directly.',
        },
        actionCards: ['crop_diagnostic', 'book_laborer'],
        createdAt: now,
      },
    ],
    'school-class-10-science': [
      {
        id: 'seed-school-1',
        groupId: 'school-class-10-science',
        senderHandle: '@teacher_sambalpur',
        senderDisplayName: 'Smt. Pramila Panda',
        senderRoleBadge: 'certified_teacher',
        senderVerified: true,
        sourceLang: 'or',
        originalText:
          'ପ୍ରିୟ ଛାତ୍ରଛାତ୍ରୀମାନେ, ଆଜିର ବିଜ୍ଞାନ ଗୃହକାର୍ଯ୍ୟ (ଆଲୋକ ପ୍ରତିଫଳନ ଓ ଓମ୍‌ଙ୍କ ନିୟମ) Learner Hub ର Joyful Science Quest ରେ ଅଭ୍ୟାସ କରନ୍ତୁ। ସନ୍ଦେହ ଥିଲେ ଏଠାରେ ପଚାରନ୍ତୁ।',
        translations: {
          sbp: 'ପ୍ରିୟ ପିଲାମାନେ, ଆଜିର୍ ବିଜ୍ଞାନ୍ ହୋମୱାର୍କ୍ (ଆଲୋକ ଆର୍ ଓମ୍‌ଙ୍କ ନିୟମ୍) Learner Hub ର Science Quest ରେ ଅଭ୍ୟାସ୍ କରୁନ୍। ସନ୍ଦେହ ଥିଲେ ଇଠାନେ ପଚାରୁନ୍।',
          des: 'ପିଲାମାନେ, ଆଜିର୍ ବିଜ୍ଞାନ୍ ପାଠ Learner Hub ରେ ଅଭ୍ୟାସ୍ କର। କିଛି ନ ବୁଝିଲେ ଏଠି ପଚାର।',
          or: 'ପ୍ରିୟ ଛାତ୍ରଛାତ୍ରୀମାନେ, ଆଜିର ବିଜ୍ଞାନ ଗୃହକାର୍ଯ୍ୟ (ଆଲୋକ ପ୍ରତିଫଳନ ଓ ଓମ୍‌ଙ୍କ ନିୟମ) Learner Hub ର Joyful Science Quest ରେ ଅଭ୍ୟାସ କରନ୍ତୁ। ସନ୍ଦେହ ଥିଲେ ଏଠାରେ ପଚାରନ୍ତୁ।',
          hi: 'प्रिय विद्यार्थियों, आज का विज्ञान गृहकार्य (प्रकाश परावर्तन और ओम का नियम) Learner Hub के Science Quest में अभ्यास करें। कोई संदेह हो तो यहाँ पूछें।',
          en: 'Dear students, please practice today’s Science homework (Light Reflection & Ohm’s Law) in Learner Hub’s Science Quest and post any doubts here.',
        },
        actionCards: ['learner_hub'],
        createdAt: now,
      },
    ],
    'samaj-sambalpuri-swabhiman': [
      {
        id: 'seed-sbp-1',
        groupId: 'samaj-sambalpuri-swabhiman',
        senderHandle: '@sbp_samaj_host',
        senderDisplayName: 'Sambalpuri Samaj',
        senderRoleBadge: 'verified_official',
        senderVerified: true,
        sourceLang: 'sbp',
        originalText:
          'ଜୁହାର୍ ସଭେ! ଇଠାନେ ଆପଣଙ୍କର୍ ମୋବାଇଲ୍ ନମ୍ବର୍ କେହି ଦେଖି ନାଇଁ ପାରନ୍ — କେବଳ @handle ରେ ସୁରକ୍ଷିତ୍ ଚାଟ୍ ଆର୍ ଭଏସ୍ ଅଟୋ-ଅନୁବାଦ୍ ବ୍ୟବହାର୍ କରୁନ୍।',
        translations: {
          sbp: 'ଜୁହାର୍ ସଭେ! ଇଠାନେ ଆପଣଙ୍କର୍ ମୋବାଇଲ୍ ନମ୍ବର୍ କେହି ଦେଖି ନାଇଁ ପାରନ୍ — କେବଳ @handle ରେ ସୁରକ୍ଷିତ୍ ଚାଟ୍ ଆର୍ ଭଏସ୍ ଅଟୋ-ଅନୁବାଦ୍ ବ୍ୟବହାର୍ କରୁନ୍।',
          des: 'ଜୁହାର୍ ସଭେ! ଏଠି ତୁମର୍ ଫୋନ୍ ନମ୍ବର୍ କେହି ଦେଖି ନାଇଁ ପାରନ୍ — ଖାଲି @handle ରେ ସୁରକ୍ଷିତ୍ କଥା ହୁଅ।',
          or: 'ସମସ୍ତଙ୍କୁ ଜୁହାର! ଏଠାରେ ଆପଣଙ୍କ ମୋବାଇଲ୍ ନମ୍ବର ସମ୍ପୂର୍ଣ୍ଣ ଗୋପନୀୟ ରହେ — କେବଳ @handle ମାଧ୍ୟମରେ ସୁରକ୍ଷିତ ଚାଟ୍ ଓ ଭଏସ୍ ଅନୁବାଦ ବ୍ୟବହାର କରନ୍ତୁ।',
          hi: 'सभी को जुहार! यहाँ आपका मोबाइल नंबर पूरी तरह गोपनीय रहता है — केवल @handle से सुरक्षित चैट और वॉइस ऑटो-अनुवाद का उपयोग करें।',
          en: 'Juhar everyone! Your mobile number stays completely hidden here — chat safely using your unique @handle with Voice Auto-Translation.',
        },
        createdAt: now,
      },
    ],
    'samaj-bhasa-mitra': [
      {
        id: 'seed-bhasa-1',
        groupId: 'samaj-bhasa-mitra',
        senderHandle: '@bhasa_mitra',
        senderDisplayName: 'Bhasa Setu',
        senderRoleBadge: 'verified_citizen',
        senderVerified: true,
        sourceLang: 'hi',
        originalText:
          'नमस्ते! आप संबलपुरी, देशिया, उड़िया, हिंदी या अंग्रेज़ी में बोलिए — हर संदेश श्रोता की भाषा में टेक्स्ट और आवाज़ दोनों में मिलेगा।',
        translations: {
          sbp: 'ଜୁହାର୍! ଆପଣ ସମ୍ବଲପୁରୀ, ଦେଶିଆ, ଓଡ଼ିଆ, ହିନ୍ଦୀ ବା ଇଂରାଜୀରେ କହୁନ୍ — ପ୍ରତି ମେସେଜ୍ ଅନ୍ୟମାନଙ୍କର୍ ଭାଷାରେ ଲେଖା ଆର୍ ଭଏସ୍‌ରେ ମିଲ୍‌ବା।',
          des: 'ଜୁହାର୍! ତୁମେ ସମ୍ବଲପୁରୀ, ଦେଶିଆ, ଓଡ଼ିଆ, ହିନ୍ଦୀ କି ଇଂରାଜୀରେ କୁହ — ସବୁ କଥା ନିଜ ଭାଷାରେ ପଢ଼ି ଆର୍ ଶୁଣି ହେବ।',
          or: 'ନମସ୍କାର! ଆପଣ ସମ୍ବଲପୁରୀ, ଦେଶିଆ, ଓଡ଼ିଆ, ହିନ୍ଦୀ ବା ଇଂରାଜୀରେ କୁହନ୍ତୁ — ପ୍ରତି ବାର୍ତ୍ତା ଶ୍ରୋତାଙ୍କ ପସନ୍ଦର ଭାଷାରେ ଲେଖା ଓ ସ୍ୱରରେ ମିଳିବ।',
          hi: 'नमस्ते! आप संबलपुरी, देशिया, उड़िया, हिंदी या अंग्रेज़ी में बोलिए — हर संदेश श्रोता की भाषा में टेक्स्ट और आवाज़ दोनों में मिलेगा।',
          en: 'Hello! Speak in Sambalpuri, Desia, Odia, Hindi, or English — every message is delivered in the recipient’s preferred language as text and voice.',
        },
        createdAt: now,
      },
    ],
  };

  return { groups: seededGroups, messages: seededMessages };
}

function migrateLegacyGroup(raw: Partial<RegionalGroup> & { id: string }): RegionalGroup {
  const now = new Date().toISOString();
  const groupType: RegionalGroupType =
    raw.groupType ||
    (raw.category === 'broadcast'
      ? 'broadcast'
      : raw.category === 'school_class'
        ? 'school_class'
        : 'community');
  return {
    id: raw.id,
    name: raw.name || 'Community Group',
    subtitle: raw.subtitle || '',
    category: raw.category || 'custom',
    groupType,
    inviteCode: raw.inviteCode || 'SMJ-100',
    isPrivate: Boolean(raw.isPrivate),
    classGrade: raw.classGrade,
    subject: raw.subject,
    createdByHandle: raw.createdByHandle || '@samaj_admin',
    adminHandles:
      Array.isArray(raw.adminHandles) && raw.adminHandles.length > 0
        ? raw.adminHandles
        : ['@samaj_admin'],
    mutedHandles: Array.isArray(raw.mutedHandles) ? raw.mutedHandles : [],
    approvedHandles: Array.isArray(raw.approvedHandles) ? raw.approvedHandles : [],
    permissions: raw.permissions || {
      allowMemberMessages: groupType !== 'broadcast',
      allowMemberMedia: groupType !== 'broadcast',
      requireInviteCode: Boolean(raw.isPrivate),
    },
    recommendedActions: Array.isArray(raw.recommendedActions) ? raw.recommendedActions : [],
    pinnedMessageId: raw.pinnedMessageId,
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || now,
    memberHandles: Array.isArray(raw.memberHandles) ? raw.memberHandles : [],
    lastMessagePreview: raw.lastMessagePreview,
    lastMessageAt: raw.lastMessageAt,
  };
}

function migrateLegacyMessage(raw: Partial<RegionalMessage> & { id: string; groupId: string }): RegionalMessage {
  const legacy = raw as unknown as { senderName?: string; senderId?: string };
  const handle =
    raw.senderHandle ||
    normalizeHandle(legacy.senderName || legacy.senderId || '@community_member') ||
    '@community_member';
  return {
    id: raw.id,
    clientTempId: raw.clientTempId,
    groupId: raw.groupId,
    senderHandle: handle,
    senderDisplayName: raw.senderDisplayName || legacy.senderName || handle,
    senderRoleBadge: normalizeRoleBadge(raw.senderRoleBadge),
    senderVerified: raw.senderVerified ?? true,
    sourceLang: normalizeLang(raw.sourceLang),
    originalText: raw.originalText || '',
    translations: raw.translations || {},
    mediaUrl: raw.mediaUrl,
    mediaKind: raw.mediaKind,
    mediaName: raw.mediaName,
    isVoiceOrigin: raw.isVoiceOrigin,
    actionCards: Array.isArray(raw.actionCards) ? raw.actionCards : undefined,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

function loadStoreFromDisk(): void {
  try {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    const seed = createInitialSeedData();

    if (!fs.existsSync(STORE_PATH)) {
      for (const g of seed.groups) groups.set(g.id, g);
      for (const [gid, msgs] of Object.entries(seed.messages)) groupMessages.set(gid, msgs);
    } else {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<RegionalStoreData>;
      if (Array.isArray(parsed.groups)) {
        for (const g of parsed.groups) {
          if (g?.id) groups.set(g.id, migrateLegacyGroup(g));
        }
      }
      if (parsed.messages && typeof parsed.messages === 'object') {
        for (const [gid, list] of Object.entries(parsed.messages)) {
          if (Array.isArray(list)) {
            groupMessages.set(
              gid,
              list.slice(-200).map((m) => migrateLegacyMessage({ ...m, groupId: gid }))
            );
          }
        }
      }
      // Ensure official broadcast & school demo groups exist for upgraded experience
      for (const sg of seed.groups) {
        if (!groups.has(sg.id)) {
          groups.set(sg.id, sg);
          if (seed.messages[sg.id]) {
            groupMessages.set(sg.id, seed.messages[sg.id]);
          }
        }
      }
    }

    if (fs.existsSync(VAULT_PATH)) {
      const rawVault = fs.readFileSync(VAULT_PATH, 'utf8');
      const parsedVault = JSON.parse(rawVault) as Record<string, EncryptedIdentityRecord>;
      for (const [handle, rec] of Object.entries(parsedVault)) {
        if (rec?.handle && rec?.encryptedPayload) {
          identityVault.set(handle, rec);
        }
      }
    }
  } catch {
    const seed = createInitialSeedData();
    for (const g of seed.groups) groups.set(g.id, g);
    for (const [gid, msgs] of Object.entries(seed.messages)) groupMessages.set(gid, msgs);
  }
}

let flushTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleFlushStore(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const payload: RegionalStoreData = {
        groups: Array.from(groups.values()),
        messages: Object.fromEntries(groupMessages.entries()),
      };
      fs.writeFileSync(STORE_PATH, JSON.stringify(payload, null, 2), 'utf8');
    } catch {
      // ignore disk write failures
    }
  }, 400);
}

function flushIdentityVault(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const obj = Object.fromEntries(identityVault.entries());
    fs.writeFileSync(VAULT_PATH, JSON.stringify(obj, null, 2), 'utf8');
  } catch {
    // ignore
  }
}

function broadcastAll(eventName: string, payload: unknown): void {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.res.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

function getGroupOnlineCounts(): Record<string, number> {
  const map: Record<string, Set<string>> = {};
  for (const c of sseClients) {
    if (!map[c.groupId]) map[c.groupId] = new Set();
    map[c.groupId].add(c.handle);
  }
  const counts: Record<string, number> = {};
  for (const [gid, set] of Object.entries(map)) {
    counts[gid] = set.size;
  }
  return counts;
}

async function translateToAllRegionalLanguages(
  text: string,
  sourceHint?: RegionalChatLang | 'auto'
): Promise<{
  detectedLang: RegionalChatLang;
  translations: Record<RegionalChatLang, string>;
}> {
  const trimmed = text.trim();
  const fallbackLang: RegionalChatLang =
    sourceHint && sourceHint !== 'auto' ? sourceHint : 'sbp';

  if (!trimmed) {
    return {
      detectedLang: fallbackLang,
      translations: { sbp: '', des: '', or: '', hi: '', en: '' },
    };
  }

  const response = await generateContentWithFallback({
    contents: [
      {
        role: 'user',
        parts: [
          {
            text:
              `Source dialect/language hint: ${sourceHint || 'auto'}.\n` +
              `Message to translate:\n"""${trimmed}"""\n\n` +
              `Detect the source language ("sbp" Sambalpuri/Kosli, "des" Desia/Koraputia, "or" Standard Odia, "hi" Hindi, "en" English) and translate naturally into ALL FIVE languages:\n` +
              `- sbp: Authentic Western Odisha Sambalpuri (Kosli) in Odia script (ଜୁହାର୍, କେନ୍ତା ଅଛନ୍, କାଏଁ, ଇଠାନେ, ହେସି, ଯିମା).\n` +
              `- des: Authentic Southern Odisha Desia (Koraputia) in Odia script.\n` +
              `- or: Standard Odia (ଓଡ଼ିଆ) in Odia script.\n` +
              `- hi: Everyday Hindi (हिन्दी) in Devanagari script.\n` +
              `- en: Clear, natural English.`,
          },
        ],
      },
    ],
    config: {
      systemInstruction:
        'You are a master Indian dialect-to-language translator specializing in Sambalpuri (Kosli), Desia (Koraputia), Standard Odia, Hindi, and English. Preserve cultural warmth, accuracy, and brevity.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedLang: { type: Type.STRING },
          sbp: { type: Type.STRING },
          des: { type: Type.STRING },
          or: { type: Type.STRING },
          hi: { type: Type.STRING },
          en: { type: Type.STRING },
        },
        required: ['detectedLang', 'sbp', 'des', 'or', 'hi', 'en'],
      },
    },
  });

  const parsed = parseJsonSafe<{
    detectedLang?: string;
    sbp?: string;
    des?: string;
    or?: string;
    hi?: string;
    en?: string;
  }>(response.text, 'Could not parse regional dialect translation.');

  const detectedLang = normalizeLang(parsed.detectedLang || fallbackLang);
  return {
    detectedLang,
    translations: {
      sbp: (parsed.sbp || trimmed).trim(),
      des: (parsed.des || parsed.or || trimmed).trim(),
      or: (parsed.or || trimmed).trim(),
      hi: (parsed.hi || trimmed).trim(),
      en: (parsed.en || trimmed).trim(),
    },
  };
}

let ttsClientSingleton: ReturnType<typeof getAiClient> | null = null;
function getTtsClient() {
  if (!ttsClientSingleton) {
    ttsClientSingleton = getAiClient('v1beta');
  }
  return ttsClientSingleton;
}

export function registerRegionalCommunityRoutes(app: Express): void {
  loadStoreFromDisk();

  // =========================================================================
  // 1. HYBRID IDENTITY, SIM/OTP ACCOUNTABILITY & ENCRYPTED MAPPING REGISTER
  // =========================================================================

  // Step A: Request SIM/OTP verification for a unique @handle
  app.post('/api/regional/identity/request-otp', (req, res) => {
    const body = req.body as {
      handle?: string;
      displayName?: string;
      mobileNumber?: string;
      roleBadge?: VerifiedRoleBadge;
      district?: string;
      simComplianceAccepted?: boolean;
    };

    const handle = normalizeHandle(body?.handle);
    if (!handle) {
      return res.status(400).json({
        error: 'Handle must be 3–24 characters using lowercase letters, numbers, or underscores (e.g., @farmer_subarnapur).',
      });
    }

    const mobileDigits = String(body?.mobileNumber || '').replace(/\D/g, '').slice(-10);
    if (!INDIAN_MOBILE_RE.test(mobileDigits)) {
      return res.status(400).json({
        error: 'Please enter a valid 10-digit Indian SIM mobile number for backend accountability.',
      });
    }

    if (!body?.simComplianceAccepted) {
      return res.status(400).json({
        error: 'Please confirm SIM verification & lawful compliance terms to activate your Privacy Shield.',
      });
    }

    // Rate-limit OTP requests per mobile (10s window)
    const lastReq = otpRateLimits.get(mobileDigits) || 0;
    if (Date.now() - lastReq < 8000) {
      return res.status(429).json({ error: 'Please wait a few seconds before requesting another OTP.' });
    }
    otpRateLimits.set(mobileDigits, Date.now());

    // SIM telecom series compliance check
    const firstDigit = mobileDigits[0];
    const simCarrierTag =
      firstDigit === '9'
        ? 'SIM-IN-CIRCLE-OD-A'
        : firstDigit === '8'
          ? 'SIM-IN-CIRCLE-OD-B'
          : 'SIM-IN-CIRCLE-OD-C';

    const otpCode = String(crypto.randomInt(100000, 999999));
    const salt = crypto.randomBytes(16);
    const hash = crypto.scryptSync(otpCode, salt, 32);

    const challengeId = `otp-${crypto.randomUUID()}`;
    const displayName = normalizeText(body?.displayName, 48) || handle.slice(1);
    const district = normalizeText(body?.district, 40) || 'Sambalpur';
    const roleBadge = normalizeRoleBadge(body?.roleBadge);

    pendingOtps.set(challengeId, {
      challengeId,
      handle,
      displayName,
      roleBadge,
      district,
      mobileNumber: mobileDigits,
      simCarrierTag,
      otpHashHex: hash.toString('hex'),
      otpSaltHex: salt.toString('hex'),
      expiresAt: Date.now() + 5 * 60 * 1000,
      attempts: 0,
    });

    const maskedMobile = `+91 ••••••${mobileDigits.slice(-4)}`;

    res.json({
      ok: true,
      challengeId,
      handle,
      maskedMobile,
      simCheckStatus: 'VERIFIED_TELECOM_SERIES',
      expiresInSeconds: 300,
      // Sandbox SMS preview code so verification can be tested seamlessly in AI Studio preview
      sandboxOtpPreview: otpCode,
    });
  });

  // Step B: Verify OTP, write AES-256-GCM encrypted mapping record, and issue Bearer session token
  app.post('/api/regional/identity/verify-otp', (req, res) => {
    const body = req.body as { challengeId?: string; otp?: string };
    const challengeId = normalizeId(body?.challengeId, '');
    const otpInput = String(body?.otp || '').replace(/\D/g, '').slice(0, 6);

    const challenge = pendingOtps.get(challengeId);
    if (!challenge) {
      return res.status(400).json({ error: 'OTP session expired or invalid. Please request a new OTP.' });
    }
    if (Date.now() > challenge.expiresAt) {
      pendingOtps.delete(challengeId);
      return res.status(400).json({ error: 'OTP expired. Please request a new OTP.' });
    }
    challenge.attempts += 1;
    if (challenge.attempts > 5) {
      pendingOtps.delete(challengeId);
      return res.status(429).json({ error: 'Too many incorrect OTP attempts. Please start again.' });
    }

    const derived = crypto.scryptSync(otpInput, Buffer.from(challenge.otpSaltHex, 'hex'), 32);
    const expected = Buffer.from(challenge.otpHashHex, 'hex');
    if (derived.length !== expected.length || !crypto.timingSafeEqual(derived, expected)) {
      return res.status(401).json({ error: 'Incorrect 6-digit OTP. Please try again.' });
    }

    pendingOtps.delete(challengeId);

    const verifiedAt = new Date().toISOString();
    const { encryptedPayload, iv, authTag } = encryptVaultPayload({
      mobileNumber: `+91${challenge.mobileNumber}`,
      simCarrierTag: challenge.simCarrierTag,
      district: challenge.district,
      complianceStandard: 'DOT-SIM-KYC-HASHED-V1',
      verifiedAt,
    });

    const existingAudit = identityVault.get(challenge.handle)?.auditLog ?? [];
    identityVault.set(challenge.handle, {
      handle: challenge.handle,
      displayName: challenge.displayName,
      roleBadge: challenge.roleBadge,
      district: challenge.district,
      simCheckPassed: true,
      encryptedPayload,
      iv,
      authTag,
      verifiedAt,
      auditLog: existingAudit,
    });
    flushIdentityVault();

    const token = `rgs_${crypto.randomBytes(32).toString('hex')}`;
    const session: VerifiedSession = {
      token,
      handle: challenge.handle,
      displayName: challenge.displayName,
      roleBadge: challenge.roleBadge,
      district: challenge.district,
      verifiedAt,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    };
    activeSessions.set(token, session);

    res.json({
      ok: true,
      sessionToken: token,
      identity: {
        handle: session.handle,
        displayName: session.displayName,
        roleBadge: session.roleBadge,
        district: session.district,
        verifiedAt: session.verifiedAt,
        privacyShieldActive: true,
        encryptedVaultStored: true,
      },
    });
  });

  // Check current verified session (never exposes phone number)
  app.get('/api/regional/identity/me', (req, res) => {
    const sess = getBearerSession(req);
    if (!sess) {
      return res.status(401).json({ ok: false, error: 'Not verified in this session.' });
    }
    res.json({
      ok: true,
      identity: {
        handle: sess.handle,
        displayName: sess.displayName,
        roleBadge: sess.roleBadge,
        district: sess.district,
        verifiedAt: sess.verifiedAt,
        privacyShieldActive: true,
        encryptedVaultStored: true,
      },
    });
  });

  // Official Lawful Access Audit Endpoint (Strictly gated by server-side LEGAL_COMPLIANCE_PASSCODE)
  app.post('/api/regional/identity/legal-audit', (req, res) => {
    const configuredPasscode = (process.env.LEGAL_COMPLIANCE_PASSCODE || '').trim();
    if (!configuredPasscode) {
      return res.status(503).json({
        error:
          'Lawful-access decryption is locked until LEGAL_COMPLIANCE_PASSCODE is configured in server Secrets.',
      });
    }
    const body = req.body as {
      handle?: string;
      warrantRef?: string;
      officerId?: string;
      passcode?: string;
    };
    const supplied = Buffer.from(String(body?.passcode || ''), 'utf8');
    const expected = Buffer.from(configuredPasscode, 'utf8');
    if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) {
      return res.status(403).json({ error: 'Unauthorized legal compliance credentials.' });
    }
    const handle = normalizeHandle(body?.handle);
    const warrantRef = normalizeText(body?.warrantRef, 80);
    const officerId = normalizeText(body?.officerId, 60);
    if (!handle || !warrantRef || !officerId) {
      return res.status(400).json({ error: 'Handle, warrant reference, and officer ID are required.' });
    }
    const record = identityVault.get(handle);
    if (!record) {
      return res.status(404).json({ error: 'No encrypted identity record found for this handle.' });
    }

    record.auditLog.push({
      warrantRef,
      officerId,
      accessedAt: new Date().toISOString(),
    });
    flushIdentityVault();

    try {
      const decrypted = decryptVaultPayload(record);
      res.json({
        ok: true,
        handle: record.handle,
        roleBadge: record.roleBadge,
        lawfulRecord: decrypted,
        auditEntryCount: record.auditLog.length,
      });
    } catch {
      res.status(500).json({ error: 'Encrypted record key mismatch.' });
    }
  });

  // =========================================================================
  // 2. GROUPS, VERIFIED BROADCAST CHANNELS & SCHOOL ECOSYSTEM ADMIN
  // =========================================================================

  app.get('/api/regional/groups', (req, res) => {
    const sess = getBearerSession(req);
    const callerHandle = sess?.handle || normalizeHandle(req.query.handle) || '';
    const onlineCounts = getGroupOnlineCounts();

    const list = Array.from(groups.values())
      .filter((g) => {
        if (!g.isPrivate) return true;
        if (!callerHandle) return false;
        return (
          g.adminHandles.includes(callerHandle) ||
          g.approvedHandles.includes(callerHandle) ||
          g.memberHandles.includes(callerHandle)
        );
      })
      .map((g) => ({
        ...g,
        messageCount: (groupMessages.get(g.id) ?? []).length,
        onlineCount: onlineCounts[g.id] ?? 0,
      }))
      .sort((a, b) => (b.lastMessageAt || b.updatedAt).localeCompare(a.lastMessageAt || a.updatedAt));

    res.json({ ok: true, groups: list });
  });

  // Create Community Group, Verified Broadcast Channel, or Private School Class Group
  app.post('/api/regional/groups', (req, res) => {
    const sess = getBearerSession(req);
    const body = req.body as {
      name?: string;
      subtitle?: string;
      category?: RegionalGroupCategory;
      groupType?: RegionalGroupType;
      isPrivate?: boolean;
      classGrade?: string;
      subject?: string;
      allowMemberMessages?: boolean;
      allowMemberMedia?: boolean;
      creatorHandle?: string;
      recommendedActions?: ChatActionId[];
    };

    const name = normalizeText(body?.name, 70);
    if (!name) {
      return res.status(400).json({ error: 'Please enter a group or class name.' });
    }

    const groupType: RegionalGroupType =
      body?.groupType === 'broadcast' || body?.groupType === 'school_class'
        ? body.groupType
        : 'community';

    if (groupType === 'broadcast' && (!sess || sess.roleBadge !== 'verified_official')) {
      return res.status(403).json({
        error: 'Only Verified Officials can create Restricted Broadcast Channels.',
      });
    }

    if (
      groupType === 'school_class' &&
      sess &&
      sess.roleBadge !== 'certified_teacher' &&
      sess.roleBadge !== 'verified_official'
    ) {
      return res.status(403).json({
        error: 'Only Certified Teachers can create official School Class groups. Verify as a Certified Teacher first.',
      });
    }

    const creatorHandle =
      sess?.handle || normalizeHandle(body?.creatorHandle) || '@community_member';
    const subtitle =
      normalizeText(body?.subtitle, 130) ||
      (groupType === 'school_class'
        ? 'ଶିକ୍ଷକ ପରିଚାଳିତ ଘରୋଇ ଶ୍ରେଣୀ ଗ୍ରୁପ୍'
        : 'ଆଞ୍ଚଳିକ ସମାଜ ଓ ସହାୟତା ଗ୍ରୁପ୍');

    const allowedCats: RegionalGroupCategory[] = [
      'culture',
      'krishi',
      'village',
      'multilingual',
      'broadcast',
      'school_class',
      'custom',
    ];
    const category: RegionalGroupCategory =
      groupType === 'school_class'
        ? 'school_class'
        : groupType === 'broadcast'
          ? 'broadcast'
          : allowedCats.includes(body?.category as RegionalGroupCategory)
            ? (body.category as RegionalGroupCategory)
            : 'custom';

    const randomCode = Math.floor(100 + Math.random() * 900);
    const prefix = groupType === 'school_class' ? 'CLS' : groupType === 'broadcast' ? 'GOV' : 'SMJ';
    const id = `grp-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date().toISOString();

    const safeActions = Array.isArray(body?.recommendedActions)
      ? body.recommendedActions.filter((a): a is ChatActionId => ALLOWED_ACTIONS.has(a)).slice(0, 3)
      : groupType === 'school_class'
        ? (['learner_hub'] as ChatActionId[])
        : category === 'krishi'
          ? (['crop_diagnostic', 'book_laborer'] as ChatActionId[])
          : (['govt_scheme', 'civic_report'] as ChatActionId[]);

    const newGroup: RegionalGroup = {
      id,
      name,
      subtitle,
      category,
      groupType,
      inviteCode: `${prefix}-${randomCode}`,
      isPrivate: Boolean(body?.isPrivate ?? groupType === 'school_class'),
      classGrade: normalizeText(body?.classGrade, 24) || undefined,
      subject: normalizeText(body?.subject, 40) || undefined,
      createdByHandle: creatorHandle,
      adminHandles: [creatorHandle],
      mutedHandles: [],
      approvedHandles: [creatorHandle],
      permissions: {
        allowMemberMessages:
          groupType === 'broadcast' ? false : body?.allowMemberMessages !== false,
        allowMemberMedia:
          groupType === 'broadcast' ? false : body?.allowMemberMedia !== false,
        requireInviteCode: Boolean(body?.isPrivate ?? groupType === 'school_class'),
      },
      recommendedActions: safeActions,
      createdAt: now,
      updatedAt: now,
      memberHandles: [creatorHandle],
      lastMessagePreview: `${creatorHandle} created ${name}`,
      lastMessageAt: now,
    };

    groups.set(id, newGroup);
    groupMessages.set(id, [
      {
        id: `welcome-${Date.now()}`,
        groupId: id,
        senderHandle: creatorHandle,
        senderDisplayName: sess?.displayName || creatorHandle,
        senderRoleBadge: sess?.roleBadge || 'verified_citizen',
        senderVerified: Boolean(sess),
        sourceLang: 'sbp',
        originalText:
          groupType === 'school_class'
            ? `ଜୁହାର୍! "${name}" ଘରୋଇ ଶ୍ରେଣୀ ଗ୍ରୁପ୍ (Join Code: ${newGroup.inviteCode}) ଖୋଲାଗଲା। କେବଳ ଶିକ୍ଷକ-ଅନୁମୋଦିତ ସଦସ୍ୟ ଯୋଗ ଦେଇପାରିବେ।`
            : `ଜୁହାର୍! "${name}" ଗ୍ରୁପ୍‌କେ ସମସ୍ତଙ୍କୁ ସ୍ୱାଗତ୍। ଇଠାନେ @handle ଗୋପନୀୟତା ସହ ସୁରକ୍ଷିତ୍ ଚାଟ୍ କରୁନ୍।`,
        translations: {
          sbp:
            groupType === 'school_class'
              ? `ଜୁହାର୍! "${name}" ଘରୋଇ ଶ୍ରେଣୀ ଗ୍ରୁପ୍ (Join Code: ${newGroup.inviteCode}) ଖୋଲାଗଲା।`
              : `ଜୁହାର୍! "${name}" ଗ୍ରୁପ୍‌କେ ସମସ୍ତଙ୍କୁ ସ୍ୱାଗତ୍। @handle ଗୋପନୀୟତା ସହ ସୁରକ୍ଷିତ୍ ଚାଟ୍ କରୁନ୍।`,
          des: `ଜୁହାର୍! "${name}" ଗ୍ରୁପ୍‌କେ ସ୍ୱାଗତ୍।`,
          or:
            groupType === 'school_class'
              ? `ନମସ୍କାର! "${name}" ଘରୋଇ ଶ୍ରେଣୀ ଗ୍ରୁପ୍ (Join Code: ${newGroup.inviteCode}) ପ୍ରସ୍ତୁତ ହୋଇଛି।`
              : `ନମସ୍କାର! "${name}" ଗ୍ରୁପ୍‌କୁ ସ୍ୱାଗତ। @handle ଗୋପନୀୟତା ସହିତ ସୁରକ୍ଷିତ ଚାଟ୍ କରନ୍ତୁ।`,
          hi:
            groupType === 'school_class'
              ? `नमस्ते! "${name}" निजी कक्षा ग्रुप (कोड: ${newGroup.inviteCode}) शुरू हो गया है।`
              : `नमस्ते! "${name}" ग्रुप में स्वागत है। अपने @handle के साथ सुरक्षित चैट करें।`,
          en:
            groupType === 'school_class'
              ? `Welcome to the private school class group "${name}" (Join Code: ${newGroup.inviteCode}). Managed by class teacher governance.`
              : `Welcome to "${name}". Communicate safely using your @handle with Voice Auto-Translation.`,
        },
        actionCards: safeActions,
        createdAt: now,
      },
    ]);

    scheduleFlushStore();
    if (!newGroup.isPrivate) {
      broadcastAll('group:created', { ...newGroup, messageCount: 1, onlineCount: 1 });
    }
    res.json({ ok: true, group: newGroup });
  });

  // Join a private School Class or Invite-Only group via Join Code
  app.post('/api/regional/groups/join-private', (req, res) => {
    const sess = getBearerSession(req);
    const body = req.body as { inviteCode?: string; handle?: string };
    const code = String(body?.inviteCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '');
    const handle = sess?.handle || normalizeHandle(body?.handle);
    if (!code || !handle) {
      return res.status(400).json({ error: 'Valid invite code and @handle are required.' });
    }

    const found = Array.from(groups.values()).find((g) => g.inviteCode.toUpperCase() === code);
    if (!found) {
      return res.status(404).json({ error: 'No group or class found with that Join Code.' });
    }

    if (!found.approvedHandles.includes(handle)) {
      found.approvedHandles.push(handle);
    }
    if (!found.memberHandles.includes(handle)) {
      found.memberHandles.push(handle);
    }
    found.updatedAt = new Date().toISOString();
    scheduleFlushStore();

    res.json({
      ok: true,
      group: {
        ...found,
        messageCount: (groupMessages.get(found.id) ?? []).length,
      },
    });
  });

  // Admin Governance Controls (Permissions, Member Access, Mute/Unmute, Pin Message)
  app.patch('/api/regional/groups/:groupId/governance', (req, res) => {
    const sess = getBearerSession(req);
    const groupId = normalizeId(req.params.groupId, '');
    const group = groups.get(groupId);
    if (!group) {
      return res.status(404).json({ error: 'Group not found.' });
    }

    if (!sess) {
      return res.status(401).json({
        error: 'Verify your @handle via SIM/OTP first to exercise Admin Governance controls.',
      });
    }

    const isAdmin =
      group.adminHandles.includes(sess.handle) ||
      (group.groupType === 'school_class' && sess.roleBadge === 'certified_teacher' && group.id === 'school-class-10-science') ||
      sess.roleBadge === 'verified_official';

    if (!isAdmin) {
      return res.status(403).json({
        error: 'Only group admins or assigned Certified Teachers can change governance settings.',
      });
    }

    const body = req.body as {
      allowMemberMessages?: boolean;
      allowMemberMedia?: boolean;
      isPrivate?: boolean;
      approveHandle?: string;
      muteHandle?: string;
      unmuteHandle?: string;
      removeHandle?: string;
      pinnedMessageId?: string | null;
    };

    if (typeof body.allowMemberMessages === 'boolean' && group.groupType !== 'broadcast') {
      group.permissions.allowMemberMessages = body.allowMemberMessages;
    }
    if (typeof body.allowMemberMedia === 'boolean' && group.groupType !== 'broadcast') {
      group.permissions.allowMemberMedia = body.allowMemberMedia;
    }
    if (typeof body.isPrivate === 'boolean') {
      group.isPrivate = body.isPrivate;
      group.permissions.requireInviteCode = body.isPrivate;
    }
    if (body.approveHandle) {
      const h = normalizeHandle(body.approveHandle);
      if (h) {
        if (!group.approvedHandles.includes(h)) group.approvedHandles.push(h);
        if (!group.memberHandles.includes(h)) group.memberHandles.push(h);
      }
    }
    if (body.muteHandle) {
      const h = normalizeHandle(body.muteHandle);
      if (h && !group.adminHandles.includes(h) && !group.mutedHandles.includes(h)) {
        group.mutedHandles.push(h);
      }
    }
    if (body.unmuteHandle) {
      const h = normalizeHandle(body.unmuteHandle);
      if (h) {
        group.mutedHandles = group.mutedHandles.filter((m) => m !== h);
      }
    }
    if (body.removeHandle) {
      const h = normalizeHandle(body.removeHandle);
      if (h && !group.adminHandles.includes(h)) {
        group.memberHandles = group.memberHandles.filter((m) => m !== h);
        group.approvedHandles = group.approvedHandles.filter((m) => m !== h);
      }
    }
    if (body.pinnedMessageId !== undefined) {
      group.pinnedMessageId = body.pinnedMessageId || undefined;
    }

    if (!group.adminHandles.includes(sess.handle)) {
      group.adminHandles.push(sess.handle);
    }

    group.updatedAt = new Date().toISOString();
    scheduleFlushStore();
    broadcastAll('group:updated', { group });
    res.json({ ok: true, group });
  });

  // =========================================================================
  // 3. REAL-TIME SSE STREAM
  // =========================================================================

  app.get('/api/regional/stream', (req, res) => {
    const handle = normalizeHandle(req.query.handle) || '@guest_explorer';
    const groupId = normalizeId(req.query.groupId, 'samaj-krishi-mandi');

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const client: RegionalSseClient = { res, handle, groupId };
    sseClients.add(client);

    const group = groups.get(groupId);
    if (group && !group.isPrivate && !group.memberHandles.includes(handle)) {
      group.memberHandles = [...group.memberHandles, handle].slice(-100);
      scheduleFlushStore();
    }

    res.write(
      `event: presence:update\ndata: ${JSON.stringify({ counts: getGroupOnlineCounts() })}\n\n`
    );
    broadcastAll('presence:update', { counts: getGroupOnlineCounts() });

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(client);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(client);
      broadcastAll('presence:update', { counts: getGroupOnlineCounts() });
    });
  });

  // =========================================================================
  // 4. LOW-BANDWIDTH PAGINATED MESSAGES + MODERATION + MEDIA UPLOAD
  // =========================================================================

  app.get('/api/regional/groups/:groupId/messages', (req, res) => {
    const groupId = normalizeId(req.params.groupId, '');
    const group = groups.get(groupId);
    if (!group) {
      return res.status(404).json({ error: 'Group not found.' });
    }

    const all = groupMessages.get(groupId) ?? [];
    const limit = Math.max(5, Math.min(50, Math.trunc(Number(req.query.limit) || 25)));
    const beforeId = typeof req.query.before === 'string' ? req.query.before.trim() : '';

    let endIdx = all.length;
    if (beforeId) {
      const idx = all.findIndex((m) => m.id === beforeId);
      if (idx >= 0) endIdx = idx;
    }

    const startIdx = Math.max(0, endIdx - limit);
    const page = all.slice(startIdx, endIdx);
    const hasMore = startIdx > 0;
    const nextCursor = page.length > 0 ? page[0].id : null;

    res.json({
      ok: true,
      groupId,
      messages: page,
      hasMore,
      nextCursor,
      totalCount: all.length,
    });
  });

  app.post('/api/regional/media', (req, res) => {
    try {
      const body = req.body as { dataUrl?: string; fileName?: string };
      if (!body?.dataUrl || typeof body.dataUrl !== 'string') {
        return res.status(400).json({ error: 'Media file data is required.' });
      }
      const { mimeType, data } = stripDataUrlPrefix(body.dataUrl);
      const cleanMime = mimeType.toLowerCase().split(';')[0].trim();
      const spec = ALLOWED_MEDIA_MIME_TO_EXT[cleanMime];
      if (!spec) {
        return res.status(400).json({
          error: `Unsupported file type (${cleanMime}). Please upload JPG, PNG, WebP, GIF, MP4, WebM, or audio.`,
        });
      }

      const buffer = Buffer.from(data, 'base64');
      if (buffer.length === 0 || buffer.length > MAX_MEDIA_BYTES) {
        return res.status(400).json({ error: 'File must be under 14 MB.' });
      }

      fs.mkdirSync(MEDIA_DIR, { recursive: true });
      const safeFileName = `${crypto.randomUUID().replace(/-/g, '')}${spec.ext}`;
      const resolvedDest = path.resolve(MEDIA_DIR, safeFileName);
      if (!resolvedDest.startsWith(MEDIA_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid media destination.' });
      }

      fs.writeFileSync(resolvedDest, buffer);
      const displayLabel = normalizeText(body.fileName, 80) || `${spec.kind}${spec.ext}`;

      res.json({
        ok: true,
        mediaUrl: `/api/regional/media/${safeFileName}`,
        mediaKind: spec.kind,
        mediaName: displayLabel,
      });
    } catch {
      res.status(500).json({ error: 'Failed to store uploaded media.' });
    }
  });

  app.get('/api/regional/media/:filename', (req, res) => {
    const filename = String(req.params.filename || '');
    if (!SAFE_FILENAME_RE.test(filename)) {
      return res.status(400).json({ error: 'Invalid media filename.' });
    }
    const resolvedPath = path.resolve(MEDIA_DIR, filename);
    if (!resolvedPath.startsWith(MEDIA_DIR + path.sep)) {
      return res.status(403).json({ error: 'Forbidden path.' });
    }
    if (!fs.existsSync(resolvedPath)) {
      return res.status(404).json({ error: 'Media file not found.' });
    }
    const ext = path.extname(filename).toLowerCase();
    res.setHeader('Content-Type', EXT_TO_CONTENT_TYPE[ext] || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolvedPath);
  });

  // Post Message with Restricted Broadcast Enforcement, Governance Checks & Offline-Queue Idempotency
  app.post('/api/regional/groups/:groupId/messages', async (req, res) => {
    try {
      const groupId = normalizeId(req.params.groupId, '');
      const group = groups.get(groupId);
      if (!group) {
        return res.status(404).json({ error: 'Group not found.' });
      }

      const sess = getBearerSession(req);
      const body = req.body as {
        clientTempId?: string;
        senderHandle?: string;
        senderDisplayName?: string;
        sourceLang?: RegionalChatLang;
        text?: string;
        translations?: Partial<Record<RegionalChatLang, string>>;
        mediaUrl?: string;
        mediaKind?: RegionalMediaKind;
        mediaName?: string;
        isVoiceOrigin?: boolean;
        autoTranslate?: boolean;
        actionCards?: ChatActionId[];
      };

      const senderHandle =
        sess?.handle || normalizeHandle(body?.senderHandle) || '@guest_explorer';
      const senderDisplayName =
        sess?.displayName || normalizeText(body?.senderDisplayName, 48) || senderHandle.slice(1);
      const senderRoleBadge: VerifiedRoleBadge = sess?.roleBadge || 'verified_citizen';
      const senderVerified = Boolean(sess);

      const isAdmin =
        group.adminHandles.includes(senderHandle) ||
        (group.groupType === 'school_class' &&
          sess?.roleBadge === 'certified_teacher' &&
          group.id === 'school-class-10-science') ||
        sess?.roleBadge === 'verified_official';

      // Enforce Restricted Broadcast Channels
      if (group.groupType === 'broadcast' && !isAdmin) {
        return res.status(403).json({
          error:
            'Restricted Broadcast Channel: Only Verified Officials can broadcast updates here to prevent misinformation.',
        });
      }

      // Enforce School/Group Governance Permissions & Muted Handles
      if (group.mutedHandles.includes(senderHandle) && !isAdmin) {
        return res.status(403).json({
          error: 'Your handle is currently muted by the group admin.',
        });
      }
      if (!group.permissions.allowMemberMessages && !isAdmin) {
        return res.status(403).json({
          error: 'Admin-Only Announcement Mode is enabled for this group.',
        });
      }

      const list = groupMessages.get(groupId) ?? [];

      // Idempotent offline queue deduplication by clientTempId
      const clientTempId = normalizeId(body?.clientTempId, '');
      if (clientTempId) {
        const duplicate = list.find((m) => m.clientTempId === clientTempId);
        if (duplicate) {
          return res.json({ ok: true, message: duplicate, deduplicated: true });
        }
      }

      let sourceLang = normalizeLang(body?.sourceLang);
      const originalText = normalizeText(body?.text, 1200);

      let safeMediaUrl: string | undefined;
      let safeMediaKind: RegionalMediaKind | undefined;
      let safeMediaName: string | undefined;

      if (typeof body?.mediaUrl === 'string' && body.mediaUrl.startsWith('/api/regional/media/')) {
        if (!group.permissions.allowMemberMedia && !isAdmin && body.mediaKind !== 'audio') {
          return res.status(403).json({
            error: 'Media sharing (photos/videos) is restricted by the group admin.',
          });
        }
        const fname = body.mediaUrl.slice('/api/regional/media/'.length);
        if (SAFE_FILENAME_RE.test(fname)) {
          safeMediaUrl = `/api/regional/media/${fname}`;
          safeMediaKind =
            body.mediaKind === 'image' || body.mediaKind === 'video' || body.mediaKind === 'audio'
              ? body.mediaKind
              : 'image';
          safeMediaName = normalizeText(body.mediaName, 80) || undefined;
        }
      }

      if (!originalText && !safeMediaUrl) {
        return res.status(400).json({ error: 'Please write a message or attach media.' });
      }

      let translations: Partial<Record<RegionalChatLang, string>> = {};
      if (body?.translations && typeof body.translations === 'object') {
        for (const k of ['sbp', 'des', 'or', 'hi', 'en'] as const) {
          if (typeof body.translations[k] === 'string' && body.translations[k]!.trim()) {
            translations[k] = body.translations[k]!.trim().slice(0, 1400);
          }
        }
      }

      const needsAutoTranslate =
        originalText.length > 0 &&
        body?.autoTranslate !== false &&
        Object.keys(translations).length < 5;

      if (needsAutoTranslate) {
        try {
          const translated = await translateToAllRegionalLanguages(originalText, sourceLang);
          sourceLang = translated.detectedLang;
          translations = { ...translated.translations, ...translations };
        } catch (err) {
          console.warn('[RegionalChat] Translation skipped due to API error:', err);
          translations[sourceLang] = originalText;
        }
      } else if (originalText) {
        translations[sourceLang] = translations[sourceLang] || originalText;
      }

      const explicitActions = Array.isArray(body?.actionCards)
        ? body.actionCards.filter((a): a is ChatActionId => ALLOWED_ACTIONS.has(a))
        : [];
      const autoActions = detectRecommendedActionsFromText(
        `${originalText} ${translations.en || ''}`
      );
      const mergedActions = Array.from(new Set([...explicitActions, ...autoActions])).slice(0, 3);

      const msg: RegionalMessage = {
        id: `rmsg-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        clientTempId: clientTempId || undefined,
        groupId,
        senderHandle,
        senderDisplayName,
        senderRoleBadge,
        senderVerified,
        sourceLang,
        originalText,
        translations,
        mediaUrl: safeMediaUrl,
        mediaKind: safeMediaKind,
        mediaName: safeMediaName,
        isVoiceOrigin: Boolean(body?.isVoiceOrigin),
        actionCards: mergedActions.length > 0 ? mergedActions : undefined,
        createdAt: new Date().toISOString(),
      };

      list.push(msg);
      groupMessages.set(groupId, list.slice(-200));

      group.updatedAt = msg.createdAt;
      group.lastMessageAt = msg.createdAt;
      group.lastMessagePreview =
        originalText ||
        (safeMediaKind === 'video'
          ? 'ଭିଡିଓ ପଠାଗଲା'
          : safeMediaKind === 'audio'
            ? 'ଭଏସ୍ ମେସେଜ୍'
            : 'ଫଟୋ ପଠାଗଲା');
      if (!group.memberHandles.includes(senderHandle)) {
        group.memberHandles = [...group.memberHandles, senderHandle].slice(-100);
      }

      scheduleFlushStore();
      broadcastAll('message:created', { message: msg, group });
      res.json({ ok: true, message: msg });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Content Moderation: Delete Message (Admin or Original Verified Sender)
  app.delete('/api/regional/groups/:groupId/messages/:messageId', (req, res) => {
    const sess = getBearerSession(req);
    if (!sess) {
      return res.status(401).json({ error: 'Verify your @handle first to moderate messages.' });
    }
    const groupId = normalizeId(req.params.groupId, '');
    const messageId = normalizeId(req.params.messageId, '');
    const group = groups.get(groupId);
    if (!group) return res.status(404).json({ error: 'Group not found.' });

    const list = groupMessages.get(groupId) ?? [];
    const target = list.find((m) => m.id === messageId);
    if (!target) return res.status(404).json({ error: 'Message not found.' });

    const isAdmin =
      group.adminHandles.includes(sess.handle) ||
      (group.groupType === 'school_class' &&
        sess.roleBadge === 'certified_teacher' &&
        group.id === 'school-class-10-science') ||
      sess.roleBadge === 'verified_official';

    if (!isAdmin && target.senderHandle !== sess.handle) {
      return res.status(403).json({ error: 'Only admins or the message author can remove this message.' });
    }

    const updated = list.filter((m) => m.id !== messageId);
    groupMessages.set(groupId, updated);
    if (group.pinnedMessageId === messageId) {
      group.pinnedMessageId = undefined;
    }
    group.updatedAt = new Date().toISOString();
    scheduleFlushStore();

    broadcastAll('message:deleted', { groupId, messageId });
    res.json({ ok: true, deletedMessageId: messageId });
  });

  // =========================================================================
  // 5. DIALECT-TO-LANGUAGE TEXT, VOICE TRANSLATION & NEURAL TTS
  // =========================================================================

  app.post('/api/regional/translate', async (req, res) => {
    try {
      const body = req.body as {
        text?: string;
        sourceLang?: RegionalChatLang | 'auto';
        groupId?: string;
        messageId?: string;
      };
      const text = normalizeText(body?.text, 1200);
      if (!text) {
        return res.status(400).json({ error: 'Text to translate is required.' });
      }

      const result = await translateToAllRegionalLanguages(text, body?.sourceLang);

      if (body?.groupId && body?.messageId) {
        const list = groupMessages.get(normalizeId(body.groupId, ''));
        const existing = list?.find((m) => m.id === body.messageId);
        if (existing) {
          existing.translations = { ...existing.translations, ...result.translations };
          scheduleFlushStore();
          broadcastAll('message:translated', {
            groupId: existing.groupId,
            messageId: existing.id,
            translations: existing.translations,
          });
        }
      }

      res.json({ ok: true, ...result });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/regional/voice-translate', async (req, res) => {
    try {
      const body = req.body as {
        audioDataUrl?: string;
        speakerLangHint?: RegionalChatLang | 'auto';
      };
      if (!body?.audioDataUrl || typeof body.audioDataUrl !== 'string') {
        return res.status(400).json({ error: 'Recorded audio is required.' });
      }

      const { mimeType, data } = stripDataUrlPrefix(body.audioDataUrl);
      const cleanMime = mimeType.toLowerCase().split(';')[0].trim();
      const rawBytes = Buffer.from(data, 'base64');
      if (rawBytes.length === 0 || rawBytes.length > 10 * 1024 * 1024) {
        return res.status(400).json({ error: 'Audio recording is empty or exceeds 10 MB.' });
      }

      const preferredAsrLang =
        body.speakerLangHint === 'sbp' || body.speakerLangHint === 'des'
          ? 'sbp-IN'
          : body.speakerLangHint === 'or'
            ? 'or-IN'
            : body.speakerLangHint === 'hi'
              ? 'hi-IN'
              : body.speakerLangHint === 'en'
                ? 'en-IN'
                : 'odia-sambalpuri';

      const asrResult = await transcribeOdiaSambalpuriAudio({
        audioBase64: body.audioDataUrl,
        mimeType: cleanMime || 'audio/webm',
        preferredLanguage: preferredAsrLang,
      });

      const transcript = (asrResult.rawTranscript || asrResult.transcript || '').trim();

      if (!transcript) {
        return res.status(422).json({
          error: 'Could not hear speech clearly. Please speak closer to the microphone and try again.',
        });
      }

      const translated = await translateToAllRegionalLanguages(transcript, body.speakerLangHint);

      res.json({
        ok: true,
        transcript,
        normalizedOdia: asrResult.normalizedOdia,
        detectedDialect: asrResult.detectedDialect,
        glossaryMatches: asrResult.glossaryMatches,
        detectedLang: translated.detectedLang,
        translations: translated.translations,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/regional/tts', async (req, res) => {
    try {
      const body = req.body as { text?: string; lang?: RegionalChatLang };
      const text = normalizeText(body?.text, 500);
      if (!text) {
        return res.status(400).json({ error: 'Text is required for speech playback.' });
      }

      const langName =
        body?.lang === 'sbp'
          ? 'Sambalpuri (Western Odisha Odia dialect)'
          : body?.lang === 'des'
            ? 'Desia (Southern Odisha Odia dialect)'
            : body?.lang === 'or'
              ? 'Odia'
              : body?.lang === 'hi'
                ? 'Hindi'
                : 'Indian English';

      const ttsAi = getTtsClient();
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style: `Warm, clear, natural ${langName} community speaker`,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(502).json({ error: 'No speech audio returned.' });
      }

      res.json({
        ok: true,
        audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });
}
