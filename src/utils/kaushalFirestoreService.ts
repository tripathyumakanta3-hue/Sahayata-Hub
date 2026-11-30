import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { getTodayIso } from './rojgarStorage';
import {
  getTradeMeta,
  KAUSHAL_DEFAULT_COORDS,
  type KaushalProfile,
  type KaushalRequestMode,
  type KaushalRequestStatus,
  type KaushalReview,
  type KaushalRole,
  type KaushalServiceRequest,
  type KaushalStore,
  type KaushalUrgency,
  type TradeCategory,
} from './kaushalStorage';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const ISO_DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

function sanitizeDocId(rawId: string, prefix: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (cleaned.length >= 1 && SAFE_ID_REGEX.test(cleaned)) return cleaned;
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function truncateStr(val: string | undefined | null, maxLen: number, fallback = ''): string {
  const trimmed = String(val ?? '').trim();
  return (trimmed.length > 0 ? trimmed : fallback).slice(0, maxLen);
}

function sanitizePhone(phone: string | undefined | null): string {
  const cleaned = String(phone ?? '').trim().slice(0, 24);
  return cleaned.length >= 6 ? cleaned : '+91 90000 00000';
}

function sanitizeDateIso(val: string | undefined | null): string {
  const str = String(val ?? '').trim().slice(0, 10);
  return ISO_DATE_REGEX.test(str) ? str : getTodayIso();
}

function clampInt(val: number, min: number, max: number, fallback: number): number {
  const num = Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, num));
}

function clampCoord(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  const clamped = Math.max(min, Math.min(max, val));
  return Math.round(clamped * 1000000) / 1000000;
}

function sanitizeTrade(cat: string | undefined): TradeCategory {
  const valid: TradeCategory[] = [
    'electrical',
    'plumbing',
    'mechanical',
    'home_improvement',
    'household',
  ];
  return valid.includes(cat as TradeCategory) ? (cat as TradeCategory) : 'plumbing';
}

function sanitizeRole(role: string | undefined): KaushalRole {
  return role === 'provider' ? 'provider' : 'seeker';
}

function sanitizeMode(mode: string | undefined): KaushalRequestMode {
  if (mode === 'quote_request' || mode === 'emergency_broadcast') return mode;
  return 'direct_booking';
}

function sanitizeUrgency(urgency: string | undefined): KaushalUrgency {
  if (urgency === 'emergency' || urgency === 'same_day') return urgency;
  return 'scheduled';
}

function sanitizeStatus(status: string | undefined): KaushalRequestStatus {
  const valid: KaushalRequestStatus[] = [
    'open',
    'quoted',
    'booked',
    'in_progress',
    'completed',
    'cancelled',
  ];
  return valid.includes(status as KaushalRequestStatus)
    ? (status as KaushalRequestStatus)
    : 'open';
}

function timestampToDateIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString().slice(0, 10);
  if (typeof val === 'string' && val.length >= 10) return val.slice(0, 10);
  return getTodayIso();
}

function sanitizeCloudPhotoUrls(photos: string[] | undefined): string[] {
  if (!Array.isArray(photos)) return [];
  return photos
    .map((url) => String(url ?? '').trim())
    .filter((url) => url.length > 0 && url.length <= 300 && !url.startsWith('data:'))
    .slice(0, 4);
}

export interface KaushalCloudCallbacks {
  onProfiles: (profiles: KaushalProfile[]) => void;
  onRequests: (requests: KaushalServiceRequest[]) => void;
  onReviews: (reviews: KaushalReview[]) => void;
}

export function subscribeToKaushalCollections(
  teacherId: string,
  callbacks: KaushalCloudCallbacks
): Unsubscribe {
  const base = `teachers/${teacherId}`;

  const qProfiles = query(
    collection(db, `${base}/kaushalProfiles`),
    where('teacherId', '==', teacherId)
  );
  const qRequests = query(
    collection(db, `${base}/kaushalRequests`),
    where('teacherId', '==', teacherId)
  );
  const qReviews = query(
    collection(db, `${base}/kaushalReviews`),
    where('teacherId', '==', teacherId)
  );

  const unsubProfiles = onSnapshot(
    qProfiles,
    (snap) => {
      const items: KaushalProfile[] = snap.docs.map((d) => {
        const data = d.data();
        const tradeCategory = sanitizeTrade(data.tradeCategory);
        const role = sanitizeRole(data.role);
        const rawPhotos = Array.isArray(data.portfolioPhotos)
          ? data.portfolioPhotos.map(String)
          : [];
        return {
          id: d.id,
          role,
          name: String(data.name ?? ''),
          phone: String(data.phone ?? ''),
          locality: String(data.locality ?? ''),
          latitude:
            typeof data.latitude === 'number'
              ? data.latitude
              : KAUSHAL_DEFAULT_COORDS.latitude,
          longitude:
            typeof data.longitude === 'number'
              ? data.longitude
              : KAUSHAL_DEFAULT_COORDS.longitude,
          serviceRadiusKm:
            typeof data.serviceRadiusKm === 'number' ? data.serviceRadiusKm : 15,
          tradeCategory,
          tradeSpecialty: String(data.tradeSpecialty ?? ''),
          dailyRate: typeof data.dailyRate === 'number' ? data.dailyRate : 700,
          visitFee: typeof data.visitFee === 'number' ? data.visitFee : 150,
          experienceYears: typeof data.experienceYears === 'number' ? data.experienceYears : 3,
          portfolioPhotos:
            rawPhotos.length > 0
              ? rawPhotos
              : role === 'provider'
              ? [getTradeMeta(tradeCategory).defaultPhoto]
              : [],
          availableNow: Boolean(data.availableNow),
          verified: Boolean(data.verified),
          bio: String(data.bio ?? ''),
          joinedAt: timestampToDateIso(data.createdAt),
        };
      });
      callbacks.onProfiles(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `${base}/kaushalProfiles`)
  );

  const unsubRequests = onSnapshot(
    qRequests,
    (snap) => {
      const items: KaushalServiceRequest[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          requestCode: String(data.requestCode ?? 'KH-1000'),
          requestMode: sanitizeMode(data.requestMode),
          urgency: sanitizeUrgency(data.urgency),
          seekerId: String(data.seekerId ?? ''),
          seekerName: String(data.seekerName ?? ''),
          seekerPhone: String(data.seekerPhone ?? ''),
          locality: String(data.locality ?? ''),
          latitude:
            typeof data.latitude === 'number'
              ? data.latitude
              : KAUSHAL_DEFAULT_COORDS.latitude,
          longitude:
            typeof data.longitude === 'number'
              ? data.longitude
              : KAUSHAL_DEFAULT_COORDS.longitude,
          tradeCategory: sanitizeTrade(data.tradeCategory),
          title: String(data.title ?? ''),
          description: String(data.description ?? ''),
          preferredDate: sanitizeDateIso(data.preferredDate),
          assignedProviderId:
            typeof data.assignedProviderId === 'string' && data.assignedProviderId.length > 0
              ? data.assignedProviderId
              : undefined,
          assignedProviderName:
            typeof data.assignedProviderName === 'string' && data.assignedProviderName.length > 0
              ? data.assignedProviderName
              : undefined,
          assignedProviderPhone:
            typeof data.assignedProviderPhone === 'string' &&
            data.assignedProviderPhone.length > 0
              ? data.assignedProviderPhone
              : undefined,
          notifiedProviderIds: Array.isArray(data.notifiedProviderIds)
            ? data.notifiedProviderIds.map(String)
            : [],
          estimatedArrivalMins:
            typeof data.estimatedArrivalMins === 'number' ? data.estimatedArrivalMins : 25,
          quotedAmount: typeof data.quotedAmount === 'number' ? data.quotedAmount : 0,
          status: sanitizeStatus(data.status),
          createdAt: timestampToDateIso(data.createdAt),
        };
      });
      callbacks.onRequests(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `${base}/kaushalRequests`)
  );

  const unsubReviews = onSnapshot(
    qReviews,
    (snap) => {
      const items: KaushalReview[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          requestId: String(data.requestId ?? ''),
          requestTitle: String(data.requestTitle ?? ''),
          tradeCategory: sanitizeTrade(data.tradeCategory),
          fromUserId: String(data.fromUserId ?? ''),
          fromUserName: String(data.fromUserName ?? ''),
          toUserId: String(data.toUserId ?? ''),
          toUserName: String(data.toUserName ?? ''),
          rating: typeof data.rating === 'number' ? data.rating : 5,
          tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
          comment: String(data.comment ?? ''),
          createdAt: timestampToDateIso(data.createdAt),
        };
      });
      callbacks.onReviews(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `${base}/kaushalReviews`)
  );

  return () => {
    unsubProfiles();
    unsubRequests();
    unsubReviews();
  };
}

function buildProfileDoc(teacherId: string, profile: KaushalProfile) {
  return {
    teacherId,
    role: sanitizeRole(profile.role),
    name: truncateStr(profile.name, 120, 'Member'),
    phone: sanitizePhone(profile.phone),
    locality: truncateStr(profile.locality, 140, 'Ichhapur, Sambalpur'),
    latitude: clampCoord(profile.latitude, -90, 90, KAUSHAL_DEFAULT_COORDS.latitude),
    longitude: clampCoord(profile.longitude, -180, 180, KAUSHAL_DEFAULT_COORDS.longitude),
    serviceRadiusKm: clampInt(profile.serviceRadiusKm, 1, 150, 15),
    tradeCategory: sanitizeTrade(profile.tradeCategory),
    tradeSpecialty: truncateStr(profile.tradeSpecialty, 100),
    dailyRate: clampInt(profile.dailyRate, 0, 50000, 700),
    visitFee: clampInt(profile.visitFee, 0, 10000, 150),
    experienceYears: clampInt(profile.experienceYears, 0, 60, 3),
    portfolioPhotos: sanitizeCloudPhotoUrls(profile.portfolioPhotos),
    availableNow: Boolean(profile.availableNow),
    verified: Boolean(profile.verified),
    bio: truncateStr(profile.bio, 350),
  };
}

function buildRequestDoc(teacherId: string, req: KaushalServiceRequest) {
  const payload: Record<string, unknown> = {
    teacherId,
    requestCode: truncateStr(req.requestCode, 24, 'KH-1000'),
    requestMode: sanitizeMode(req.requestMode),
    urgency: sanitizeUrgency(req.urgency),
    seekerId: sanitizeDocId(req.seekerId, 'usr'),
    seekerName: truncateStr(req.seekerName, 120, 'Customer'),
    seekerPhone: sanitizePhone(req.seekerPhone),
    locality: truncateStr(req.locality, 140, 'Ichhapur, Sambalpur'),
    latitude: clampCoord(req.latitude, -90, 90, KAUSHAL_DEFAULT_COORDS.latitude),
    longitude: clampCoord(req.longitude, -180, 180, KAUSHAL_DEFAULT_COORDS.longitude),
    tradeCategory: sanitizeTrade(req.tradeCategory),
    title: truncateStr(req.title, 140, 'Service Request'),
    description: truncateStr(req.description, 450),
    preferredDate: sanitizeDateIso(req.preferredDate),
    notifiedProviderIds: (req.notifiedProviderIds ?? [])
      .map((id) => sanitizeDocId(id, 'pro'))
      .slice(0, 25),
    estimatedArrivalMins: clampInt(req.estimatedArrivalMins, 5, 480, 25),
    quotedAmount: clampInt(req.quotedAmount, 0, 200000, 0),
    status: sanitizeStatus(req.status),
  };
  if (req.assignedProviderId) {
    payload.assignedProviderId = sanitizeDocId(req.assignedProviderId, 'pro');
  }
  if (req.assignedProviderName) {
    payload.assignedProviderName = truncateStr(req.assignedProviderName, 120);
  }
  if (req.assignedProviderPhone) {
    payload.assignedProviderPhone = sanitizePhone(req.assignedProviderPhone);
  }
  return payload;
}

function buildReviewDoc(teacherId: string, rev: KaushalReview) {
  return {
    teacherId,
    requestId: sanitizeDocId(rev.requestId, 'req'),
    requestTitle: truncateStr(rev.requestTitle, 140, 'Completed Service'),
    tradeCategory: sanitizeTrade(rev.tradeCategory),
    fromUserId: sanitizeDocId(rev.fromUserId, 'usr'),
    fromUserName: truncateStr(rev.fromUserName, 120, 'Customer'),
    toUserId: sanitizeDocId(rev.toUserId, 'pro'),
    toUserName: truncateStr(rev.toUserName, 120, 'Professional'),
    rating: clampInt(rev.rating, 1, 5, 5),
    tags: (rev.tags ?? []).map((t) => truncateStr(t, 40)).filter(Boolean).slice(0, 6),
    comment: truncateStr(rev.comment, 400),
  };
}

export async function seedKaushalStoreToCloud(
  teacherId: string,
  store: KaushalStore
): Promise<void> {
  const base = `teachers/${teacherId}`;
  try {
    const batch = writeBatch(db);
    store.profiles.forEach((p) => {
      const id = sanitizeDocId(p.id, 'kh_usr');
      batch.set(doc(db, `${base}/kaushalProfiles/${id}`), {
        ...buildProfileDoc(teacherId, p),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    store.requests.forEach((r) => {
      const id = sanitizeDocId(r.id, 'kh_req');
      batch.set(doc(db, `${base}/kaushalRequests/${id}`), {
        ...buildRequestDoc(teacherId, r),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    store.reviews.forEach((rev) => {
      if (rev.fromUserId === rev.toUserId) return;
      const id = sanitizeDocId(rev.id, 'kh_rev');
      batch.set(doc(db, `${base}/kaushalReviews/${id}`), {
        ...buildReviewDoc(teacherId, rev),
        createdAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${base}/kaushalProfiles`);
  }
}

export async function saveKaushalProfileCloud(
  teacherId: string,
  profile: KaushalProfile,
  isExisting: boolean
): Promise<void> {
  const id = sanitizeDocId(profile.id, 'kh_usr');
  const path = `teachers/${teacherId}/kaushalProfiles/${id}`;
  try {
    const payload = buildProfileDoc(teacherId, profile);
    if (isExisting) {
      await updateDoc(doc(db, path), {
        role: payload.role,
        name: payload.name,
        phone: payload.phone,
        locality: payload.locality,
        latitude: payload.latitude,
        longitude: payload.longitude,
        serviceRadiusKm: payload.serviceRadiusKm,
        tradeCategory: payload.tradeCategory,
        tradeSpecialty: payload.tradeSpecialty,
        dailyRate: payload.dailyRate,
        visitFee: payload.visitFee,
        experienceYears: payload.experienceYears,
        portfolioPhotos: payload.portfolioPhotos,
        availableNow: payload.availableNow,
        bio: payload.bio,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, path), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function createKaushalRequestCloud(
  teacherId: string,
  req: KaushalServiceRequest
): Promise<void> {
  const id = sanitizeDocId(req.id, 'kh_req');
  const path = `teachers/${teacherId}/kaushalRequests/${id}`;
  try {
    await setDoc(doc(db, path), {
      ...buildRequestDoc(teacherId, req),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateKaushalRequestCloud(
  teacherId: string,
  requestId: string,
  updates: {
    assignedProviderId?: string;
    assignedProviderName?: string;
    assignedProviderPhone?: string;
    estimatedArrivalMins?: number;
    quotedAmount?: number;
    status: KaushalRequestStatus;
  }
): Promise<void> {
  const id = sanitizeDocId(requestId, 'kh_req');
  const path = `teachers/${teacherId}/kaushalRequests/${id}`;
  try {
    const payload: Record<string, unknown> = {
      status: sanitizeStatus(updates.status),
      updatedAt: serverTimestamp(),
    };
    if (updates.assignedProviderId) {
      payload.assignedProviderId = sanitizeDocId(updates.assignedProviderId, 'pro');
      payload.assignedProviderName = truncateStr(updates.assignedProviderName, 120);
      payload.assignedProviderPhone = sanitizePhone(updates.assignedProviderPhone);
    }
    if (typeof updates.estimatedArrivalMins === 'number') {
      payload.estimatedArrivalMins = clampInt(updates.estimatedArrivalMins, 5, 480, 25);
    }
    if (typeof updates.quotedAmount === 'number') {
      payload.quotedAmount = clampInt(updates.quotedAmount, 0, 200000, 0);
    }
    await updateDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createKaushalReviewCloud(
  teacherId: string,
  review: KaushalReview
): Promise<void> {
  if (review.fromUserId === review.toUserId) return;
  const id = sanitizeDocId(review.id, 'kh_rev');
  const path = `teachers/${teacherId}/kaushalReviews/${id}`;
  try {
    await setDoc(doc(db, path), {
      ...buildReviewDoc(teacherId, review),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
