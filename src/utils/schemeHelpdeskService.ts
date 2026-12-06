import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_CITIZEN_PROFILE,
  type CitizenEligibilityProfile,
  type CitizenGender,
  type CitizenOccupation,
  type CitizenResidence,
  type CitizenSocialCategory,
  type IncomeBracket,
} from '../data/governmentSchemes';

export type SchemeInquiryStatus =
  | 'FLAGGED_FOR_REVIEW'
  | 'ELIGIBILITY_MATCHED'
  | 'ASSISTANCE_SCHEDULED'
  | 'COMPLETED';

export type InquiryContactChannel = 'PHONE_CALL' | 'WHATSAPP' | 'CSC_VISIT';

export interface SchemeHelpdeskInquiry {
  id: string;
  referenceCode: string;
  applicantName: string;
  phone: string;
  district: string;
  blockOrTown: string;
  age: number;
  gender: CitizenGender;
  occupation: CitizenOccupation;
  residence: CitizenResidence;
  incomeBracket: IncomeBracket;
  socialCategory: CitizenSocialCategory;
  hasRationCardOrBpl: boolean;
  ownsAgriculturalLand: boolean;
  isIncomeTaxPayer: boolean;
  flaggedSchemeIds: string[];
  matchedSchemeIds: string[];
  readyDocumentIds: string[];
  preferredChannel: InquiryContactChannel;
  status: SchemeInquiryStatus;
  notes: string;
  flaggedAt: string;
  updatedAt: string;
}

const PROFILE_STORAGE_KEY = 'sahayata_scheme_citizen_profile_v1';
const DOC_CHECKLIST_STORAGE_KEY = 'sahayata_scheme_doc_checklist_v1';
const INQUIRIES_STORAGE_KEY = 'sahayata_scheme_inquiries_v1';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function sanitizeDocId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (cleaned.length >= 1 && SAFE_ID_REGEX.test(cleaned)) return cleaned;
  return `inq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function truncateStr(val: string | undefined | null, maxLen: number, fallback = ''): string {
  const trimmed = String(val ?? '').trim();
  return (trimmed.length > 0 ? trimmed : fallback).slice(0, maxLen);
}

function clampInt(val: number, min: number, max: number, fallback: number): number {
  const n = Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val.length >= 10) return val;
  return new Date().toISOString();
}

export function generateInquiryReferenceCode(): string {
  const now = new Date();
  const yr = now.getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `SHD-${yr}-${rand}`;
}

export function loadLocalCitizenProfile(): CitizenEligibilityProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CITIZEN_PROFILE };
    const parsed = JSON.parse(raw) as Partial<CitizenEligibilityProfile>;
    return {
      ...DEFAULT_CITIZEN_PROFILE,
      ...parsed,
      age: clampInt(Number(parsed.age ?? DEFAULT_CITIZEN_PROFILE.age), 1, 110, 34),
    };
  } catch {
    return { ...DEFAULT_CITIZEN_PROFILE };
  }
}

export function saveLocalCitizenProfile(profile: CitizenEligibilityProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalReadyDocuments(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(DOC_CHECKLIST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalReadyDocuments(docMap: Record<string, boolean>): void {
  try {
    localStorage.setItem(DOC_CHECKLIST_STORAGE_KEY, JSON.stringify(docMap));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalSchemeInquiries(): SchemeHelpdeskInquiry[] {
  try {
    const raw = localStorage.getItem(INQUIRIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SchemeHelpdeskInquiry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalSchemeInquiries(inquiries: SchemeHelpdeskInquiry[]): void {
  try {
    localStorage.setItem(INQUIRIES_STORAGE_KEY, JSON.stringify(inquiries.slice(0, 60)));
  } catch {
    // Ignore storage quota errors
  }
}

function sanitizeInquiryPayload(
  teacherId: string,
  inquiry: SchemeHelpdeskInquiry,
  isCreate: boolean
): Record<string, unknown> {
  const validGenders: CitizenGender[] = ['female', 'male', 'other'];
  const validOccupations: CitizenOccupation[] = [
    'farmer',
    'landless_agri_worker',
    'student',
    'artisan_worker',
    'homemaker',
    'salaried_private',
    'senior_retired',
    'unemployed',
  ];
  const validResidences: CitizenResidence[] = ['rural', 'urban'];
  const validIncomes: IncomeBracket[] = ['below_1l', '1l_to_2_5l', '2_5l_to_5l', 'above_5l'];
  const validCategories: CitizenSocialCategory[] = ['general', 'obc_sebc', 'sc', 'st', 'minority'];
  const validChannels: InquiryContactChannel[] = ['PHONE_CALL', 'WHATSAPP', 'CSC_VISIT'];
  const validStatuses: SchemeInquiryStatus[] = [
    'FLAGGED_FOR_REVIEW',
    'ELIGIBILITY_MATCHED',
    'ASSISTANCE_SCHEDULED',
    'COMPLETED',
  ];

  const cleanFlagged = (inquiry.flaggedSchemeIds || [])
    .map((s) => truncateStr(s, 60))
    .filter(Boolean)
    .slice(0, 20);
  const cleanMatched = (inquiry.matchedSchemeIds || [])
    .map((s) => truncateStr(s, 60))
    .filter(Boolean)
    .slice(0, 20);
  const cleanDocs = (inquiry.readyDocumentIds || [])
    .map((s) => truncateStr(s, 60))
    .filter(Boolean)
    .slice(0, 30);

  const payload: Record<string, unknown> = {
    teacherId,
    referenceCode: truncateStr(inquiry.referenceCode, 32, generateInquiryReferenceCode()),
    applicantName: truncateStr(inquiry.applicantName, 120, 'Citizen Applicant'),
    phone: truncateStr(inquiry.phone, 24, ''),
    district: truncateStr(inquiry.district, 80, 'Khordha'),
    blockOrTown: truncateStr(inquiry.blockOrTown, 100, ''),
    age: clampInt(inquiry.age, 1, 110, 34),
    gender: validGenders.includes(inquiry.gender) ? inquiry.gender : 'female',
    occupation: validOccupations.includes(inquiry.occupation) ? inquiry.occupation : 'farmer',
    residence: validResidences.includes(inquiry.residence) ? inquiry.residence : 'rural',
    incomeBracket: validIncomes.includes(inquiry.incomeBracket) ? inquiry.incomeBracket : 'below_1l',
    socialCategory: validCategories.includes(inquiry.socialCategory)
      ? inquiry.socialCategory
      : 'obc_sebc',
    hasRationCardOrBpl: Boolean(inquiry.hasRationCardOrBpl),
    ownsAgriculturalLand: Boolean(inquiry.ownsAgriculturalLand),
    isIncomeTaxPayer: Boolean(inquiry.isIncomeTaxPayer),
    flaggedSchemeIds: cleanFlagged,
    matchedSchemeIds: cleanMatched,
    readyDocumentIds: cleanDocs,
    preferredChannel: validChannels.includes(inquiry.preferredChannel)
      ? inquiry.preferredChannel
      : 'PHONE_CALL',
    status: validStatuses.includes(inquiry.status) ? inquiry.status : 'FLAGGED_FOR_REVIEW',
    notes: truncateStr(inquiry.notes, 500, ''),
    flaggedAt: truncateStr(inquiry.flaggedAt, 40, new Date().toISOString()),
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    payload.createdAt = serverTimestamp();
  }

  return payload;
}

/**
 * Subscribe to the signed-in user's flagged Government Scheme inquiries in Firestore.
 */
export function subscribeSchemeInquiries(
  teacherId: string,
  onUpdate: (items: SchemeHelpdeskInquiry[]) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/schemeInquiries`;
  const q = query(
    collection(db, path),
    where('teacherId', '==', teacherId),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SchemeHelpdeskInquiry[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          referenceCode: String(d.referenceCode ?? snap.id),
          applicantName: String(d.applicantName ?? 'Citizen Applicant'),
          phone: String(d.phone ?? ''),
          district: String(d.district ?? 'Khordha'),
          blockOrTown: String(d.blockOrTown ?? ''),
          age: Number(d.age ?? 34),
          gender: (d.gender as CitizenGender) ?? 'female',
          occupation: (d.occupation as CitizenOccupation) ?? 'farmer',
          residence: (d.residence as CitizenResidence) ?? 'rural',
          incomeBracket: (d.incomeBracket as IncomeBracket) ?? 'below_1l',
          socialCategory: (d.socialCategory as CitizenSocialCategory) ?? 'obc_sebc',
          hasRationCardOrBpl: Boolean(d.hasRationCardOrBpl),
          ownsAgriculturalLand: Boolean(d.ownsAgriculturalLand),
          isIncomeTaxPayer: Boolean(d.isIncomeTaxPayer),
          flaggedSchemeIds: Array.isArray(d.flaggedSchemeIds)
            ? d.flaggedSchemeIds.map(String)
            : [],
          matchedSchemeIds: Array.isArray(d.matchedSchemeIds)
            ? d.matchedSchemeIds.map(String)
            : [],
          readyDocumentIds: Array.isArray(d.readyDocumentIds)
            ? d.readyDocumentIds.map(String)
            : [],
          preferredChannel: (d.preferredChannel as InquiryContactChannel) ?? 'PHONE_CALL',
          status: (d.status as SchemeInquiryStatus) ?? 'FLAGGED_FOR_REVIEW',
          notes: String(d.notes ?? ''),
          flaggedAt: String(d.flaggedAt ?? toIsoString(d.createdAt)),
          updatedAt: toIsoString(d.updatedAt),
        };
      });
      items.sort((a, b) => b.flaggedAt.localeCompare(a.flaggedAt));
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

/**
 * Create or update a flagged Government Scheme eligibility inquiry in Firestore.
 */
export async function upsertSchemeInquiryToFirestore(
  teacherId: string,
  inquiry: SchemeHelpdeskInquiry,
  isExistingInCloud = false
): Promise<void> {
  const safeId = sanitizeDocId(inquiry.id);
  const path = `teachers/${teacherId}/schemeInquiries/${safeId}`;
  try {
    const docRef = doc(db, `teachers/${teacherId}/schemeInquiries`, safeId);
    if (isExistingInCloud) {
      const updatePayload = sanitizeInquiryPayload(teacherId, inquiry, false);
      delete updatePayload.teacherId;
      delete updatePayload.referenceCode;
      delete updatePayload.flaggedAt;
      await updateDoc(docRef, updatePayload);
    } else {
      const createPayload = sanitizeInquiryPayload(teacherId, inquiry, true);
      await setDoc(docRef, createPayload);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isExistingInCloud ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteSchemeInquiryFromFirestore(
  teacherId: string,
  inquiryId: string
): Promise<void> {
  const safeId = sanitizeDocId(inquiryId);
  const path = `teachers/${teacherId}/schemeInquiries/${safeId}`;
  try {
    await deleteDoc(doc(db, `teachers/${teacherId}/schemeInquiries`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
