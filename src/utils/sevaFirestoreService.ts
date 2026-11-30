import {
  collection,
  deleteDoc,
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
import {
  DEFAULT_COORDS,
  EQUIPMENT_FALLBACK_IMAGES,
  getTodayIso,
  type AcceptedWorker,
  type LaborJob,
  type MachineryBooking,
  type MachineryCategory,
  type MachineryListing,
  type RojgarStore,
  type TrustReview,
  type UserProfile,
  type UserRole,
  type WorkerAvailability,
} from './rojgarStorage';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const ISO_DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

function sanitizeDocId(rawId: string, prefix: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (cleaned.length >= 1 && SAFE_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function truncateStr(val: string | undefined | null, maxLen: number, fallback = ''): string {
  const trimmed = String(val ?? '').trim();
  const resolved = trimmed.length > 0 ? trimmed : fallback;
  return resolved.slice(0, maxLen);
}

function sanitizePhone(phone: string | undefined | null): string {
  const cleaned = String(phone ?? '').trim().slice(0, 24);
  if (cleaned.length >= 6) return cleaned;
  return '+91 90000 00000';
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

function sanitizeRole(role: string | undefined): UserRole {
  if (role === 'farmer' || role === 'laborer' || role === 'equipment_owner') return role;
  return 'farmer';
}

function sanitizeCategory(cat: string | undefined): MachineryCategory {
  const valid: MachineryCategory[] = [
    'tractor',
    'harvester',
    'thresher',
    'power_tiller',
    'sprayer',
    'transport',
  ];
  return valid.includes(cat as MachineryCategory) ? (cat as MachineryCategory) : 'tractor';
}

function timestampToDateIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString().slice(0, 10);
  }
  if (typeof val === 'string' && val.length >= 10) {
    return val.slice(0, 10);
  }
  return getTodayIso();
}

function sanitizeImageUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (trimmed.length === 0 || trimmed.length > 300) return undefined;
  if (trimmed.startsWith('data:')) return undefined;
  return trimmed;
}

export interface SevaCloudSnapshotCallbacks {
  onProfiles: (profiles: UserProfile[]) => void;
  onJobs: (jobs: LaborJob[]) => void;
  onAvailabilities: (avails: WorkerAvailability[]) => void;
  onMachinery: (machinery: MachineryListing[]) => void;
  onBookings: (bookings: MachineryBooking[]) => void;
  onReviews: (reviews: TrustReview[]) => void;
}

/**
 * Subscribe in real time to all 6 owner-isolated Seva & Bazaar collections.
 */
export function subscribeToSevaCollections(
  teacherId: string,
  callbacks: SevaCloudSnapshotCallbacks
): Unsubscribe {
  const base = `teachers/${teacherId}`;

  const qProfiles = query(
    collection(db, `${base}/sevaProfiles`),
    where('teacherId', '==', teacherId)
  );
  const qJobs = query(collection(db, `${base}/sevaJobs`), where('teacherId', '==', teacherId));
  const qAvails = query(
    collection(db, `${base}/sevaAvailabilities`),
    where('teacherId', '==', teacherId)
  );
  const qMachinery = query(
    collection(db, `${base}/sevaMachinery`),
    where('teacherId', '==', teacherId)
  );
  const qBookings = query(
    collection(db, `${base}/sevaBookings`),
    where('teacherId', '==', teacherId)
  );
  const qReviews = query(
    collection(db, `${base}/sevaReviews`),
    where('teacherId', '==', teacherId)
  );

  const unsubProfiles = onSnapshot(
    qProfiles,
    (snap) => {
      const items: UserProfile[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          role: sanitizeRole(data.role),
          name: String(data.name ?? ''),
          village: String(data.village ?? ''),
          phone: String(data.phone ?? ''),
          latitude: typeof data.latitude === 'number' ? data.latitude : DEFAULT_COORDS.latitude,
          longitude: typeof data.longitude === 'number' ? data.longitude : DEFAULT_COORDS.longitude,
          operatingRadiusKm:
            typeof data.operatingRadiusKm === 'number' ? data.operatingRadiusKm : 25,
          verified: Boolean(data.verified),
          bio: String(data.bio ?? ''),
          skills: Array.isArray(data.skills) ? data.skills.map(String) : [],
          joinedAt: timestampToDateIso(data.createdAt),
        };
      });
      callbacks.onProfiles(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `${base}/sevaProfiles`)
  );

  const unsubJobs = onSnapshot(
    qJobs,
    (snap) => {
      const items: LaborJob[] = snap.docs.map((d) => {
        const data = d.data();
        const acceptedWorkers: AcceptedWorker[] = Array.isArray(data.acceptedWorkers)
          ? data.acceptedWorkers.map((aw: Record<string, unknown>) => ({
              workerId: String(aw.workerId ?? ''),
              workerName: String(aw.workerName ?? ''),
              workerPhone: String(aw.workerPhone ?? ''),
              village: String(aw.village ?? ''),
              acceptedAt: String(aw.acceptedAt ?? getTodayIso()),
            }))
          : [];
        return {
          id: d.id,
          employerId: String(data.employerId ?? ''),
          employerName: String(data.employerName ?? ''),
          employerPhone: String(data.employerPhone ?? ''),
          village: String(data.village ?? ''),
          latitude: typeof data.latitude === 'number' ? data.latitude : DEFAULT_COORDS.latitude,
          longitude: typeof data.longitude === 'number' ? data.longitude : DEFAULT_COORDS.longitude,
          operatingRadiusKm:
            typeof data.operatingRadiusKm === 'number' ? data.operatingRadiusKm : 20,
          taskType: String(data.taskType ?? ''),
          description: String(data.description ?? ''),
          workDate: sanitizeDateIso(data.workDate),
          workersNeeded: typeof data.workersNeeded === 'number' ? data.workersNeeded : 1,
          dailyWage: typeof data.dailyWage === 'number' ? data.dailyWage : 450,
          status:
            data.status === 'filled' || data.status === 'completed' ? data.status : 'open',
          acceptedWorkers,
          createdAt: timestampToDateIso(data.createdAt),
        };
      });
      callbacks.onJobs(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `${base}/sevaJobs`)
  );

  const unsubAvails = onSnapshot(
    qAvails,
    (snap) => {
      const items: WorkerAvailability[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          workerId: String(data.workerId ?? ''),
          workerName: String(data.workerName ?? ''),
          workerPhone: String(data.workerPhone ?? ''),
          village: String(data.village ?? ''),
          latitude: typeof data.latitude === 'number' ? data.latitude : DEFAULT_COORDS.latitude,
          longitude: typeof data.longitude === 'number' ? data.longitude : DEFAULT_COORDS.longitude,
          operatingRadiusKm:
            typeof data.operatingRadiusKm === 'number' ? data.operatingRadiusKm : 20,
          primarySkill: String(data.primarySkill ?? ''),
          teamSize: typeof data.teamSize === 'number' ? data.teamSize : 1,
          expectedWage: typeof data.expectedWage === 'number' ? data.expectedWage : 450,
          availableFrom: sanitizeDateIso(data.availableFrom),
          availableTo: sanitizeDateIso(data.availableTo),
          isAvailableNow: Boolean(data.isAvailableNow),
          note: String(data.note ?? ''),
          createdAt: timestampToDateIso(data.createdAt),
        };
      });
      callbacks.onAvailabilities(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `${base}/sevaAvailabilities`)
  );

  const unsubMachinery = onSnapshot(
    qMachinery,
    (snap) => {
      const items: MachineryListing[] = snap.docs.map((d) => {
        const data = d.data();
        const category = sanitizeCategory(data.category);
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          ownerName: String(data.ownerName ?? ''),
          ownerPhone: String(data.ownerPhone ?? ''),
          village: String(data.village ?? ''),
          latitude: typeof data.latitude === 'number' ? data.latitude : DEFAULT_COORDS.latitude,
          longitude: typeof data.longitude === 'number' ? data.longitude : DEFAULT_COORDS.longitude,
          operatingRadiusKm:
            typeof data.operatingRadiusKm === 'number' ? data.operatingRadiusKm : 25,
          category,
          title: String(data.title ?? ''),
          specs: String(data.specs ?? ''),
          hourlyRate: typeof data.hourlyRate === 'number' ? data.hourlyRate : 750,
          dailyRate: typeof data.dailyRate === 'number' ? data.dailyRate : 4500,
          imageUrl:
            typeof data.imageUrl === 'string' && data.imageUrl.trim().length > 0
              ? data.imageUrl
              : EQUIPMENT_FALLBACK_IMAGES[category],
          availableFrom: sanitizeDateIso(data.availableFrom),
          availableTo: sanitizeDateIso(data.availableTo),
          blockedDates: Array.isArray(data.blockedDates) ? data.blockedDates.map(String) : [],
          available: Boolean(data.available),
          createdAt: timestampToDateIso(data.createdAt),
        };
      });
      callbacks.onMachinery(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `${base}/sevaMachinery`)
  );

  const unsubBookings = onSnapshot(
    qBookings,
    (snap) => {
      const items: MachineryBooking[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          bookingCode: String(data.bookingCode ?? 'BZ-0000'),
          listingId: String(data.listingId ?? ''),
          listingTitle: String(data.listingTitle ?? ''),
          category: sanitizeCategory(data.category),
          ownerId: String(data.ownerId ?? ''),
          ownerName: String(data.ownerName ?? ''),
          ownerPhone: String(data.ownerPhone ?? ''),
          farmerId: String(data.farmerId ?? ''),
          farmerName: String(data.farmerName ?? ''),
          farmerPhone: String(data.farmerPhone ?? ''),
          village: String(data.village ?? ''),
          bookingDate: sanitizeDateIso(data.bookingDate),
          rateMode: data.rateMode === 'daily' ? 'daily' : 'hourly',
          units: typeof data.units === 'number' ? data.units : 1,
          unitRate: typeof data.unitRate === 'number' ? data.unitRate : 750,
          totalCost: typeof data.totalCost === 'number' ? data.totalCost : 750,
          status:
            data.status === 'completed' || data.status === 'cancelled'
              ? data.status
              : 'confirmed',
          notes: String(data.notes ?? ''),
          createdAt: timestampToDateIso(data.createdAt),
        };
      });
      callbacks.onBookings(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `${base}/sevaBookings`)
  );

  const unsubReviews = onSnapshot(
    qReviews,
    (snap) => {
      const items: TrustReview[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          engagementType: data.engagementType === 'rental' ? 'rental' : 'job',
          engagementId: String(data.engagementId ?? ''),
          engagementTitle: String(data.engagementTitle ?? ''),
          fromUserId: String(data.fromUserId ?? ''),
          fromUserName: String(data.fromUserName ?? ''),
          fromRole: sanitizeRole(data.fromRole),
          toUserId: String(data.toUserId ?? ''),
          toUserName: String(data.toUserName ?? ''),
          toRole: sanitizeRole(data.toRole),
          rating: typeof data.rating === 'number' ? data.rating : 5,
          tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
          comment: String(data.comment ?? ''),
          createdAt: timestampToDateIso(data.createdAt),
        };
      });
      callbacks.onReviews(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `${base}/sevaReviews`)
  );

  return () => {
    unsubProfiles();
    unsubJobs();
    unsubAvails();
    unsubMachinery();
    unsubBookings();
    unsubReviews();
  };
}

function buildProfileDoc(teacherId: string, profile: UserProfile) {
  const skills = (profile.skills ?? [])
    .map((s) => truncateStr(s, 48))
    .filter(Boolean)
    .slice(0, 12);
  return {
    teacherId,
    role: sanitizeRole(profile.role),
    name: truncateStr(profile.name, 120, 'Member'),
    village: truncateStr(profile.village, 140, 'Burla, Sambalpur'),
    phone: sanitizePhone(profile.phone),
    latitude: clampCoord(profile.latitude, -90, 90, DEFAULT_COORDS.latitude),
    longitude: clampCoord(profile.longitude, -180, 180, DEFAULT_COORDS.longitude),
    operatingRadiusKm: clampInt(profile.operatingRadiusKm, 1, 150, 25),
    verified: Boolean(profile.verified),
    bio: truncateStr(profile.bio, 300),
    skills,
  };
}

function buildJobDoc(teacherId: string, job: LaborJob) {
  return {
    teacherId,
    employerId: sanitizeDocId(job.employerId, 'usr'),
    employerName: truncateStr(job.employerName, 120, 'Farmer'),
    employerPhone: sanitizePhone(job.employerPhone),
    village: truncateStr(job.village, 140, 'Burla, Sambalpur'),
    latitude: clampCoord(job.latitude, -90, 90, DEFAULT_COORDS.latitude),
    longitude: clampCoord(job.longitude, -180, 180, DEFAULT_COORDS.longitude),
    operatingRadiusKm: clampInt(job.operatingRadiusKm, 1, 150, 20),
    taskType: truncateStr(job.taskType, 100, 'Farm Work'),
    description: truncateStr(job.description, 400),
    workDate: sanitizeDateIso(job.workDate),
    workersNeeded: clampInt(job.workersNeeded, 1, 50, 1),
    dailyWage: clampInt(job.dailyWage, 100, 10000, 450),
    status: job.status === 'filled' || job.status === 'completed' ? job.status : 'open',
    acceptedWorkers: (job.acceptedWorkers ?? []).slice(0, 25).map((aw) => ({
      workerId: sanitizeDocId(aw.workerId, 'wrk'),
      workerName: truncateStr(aw.workerName, 120, 'Worker'),
      workerPhone: sanitizePhone(aw.workerPhone),
      village: truncateStr(aw.village, 140, 'Village'),
      acceptedAt: sanitizeDateIso(aw.acceptedAt),
    })),
  };
}

function buildAvailabilityDoc(teacherId: string, avail: WorkerAvailability) {
  return {
    teacherId,
    workerId: sanitizeDocId(avail.workerId, 'wrk'),
    workerName: truncateStr(avail.workerName, 120, 'Laborer'),
    workerPhone: sanitizePhone(avail.workerPhone),
    village: truncateStr(avail.village, 140, 'Burla, Sambalpur'),
    latitude: clampCoord(avail.latitude, -90, 90, DEFAULT_COORDS.latitude),
    longitude: clampCoord(avail.longitude, -180, 180, DEFAULT_COORDS.longitude),
    operatingRadiusKm: clampInt(avail.operatingRadiusKm, 1, 150, 20),
    primarySkill: truncateStr(avail.primarySkill, 100, 'Farm Labor'),
    teamSize: clampInt(avail.teamSize, 1, 25, 1),
    expectedWage: clampInt(avail.expectedWage, 100, 10000, 450),
    availableFrom: sanitizeDateIso(avail.availableFrom),
    availableTo: sanitizeDateIso(avail.availableTo),
    isAvailableNow: Boolean(avail.isAvailableNow),
    note: truncateStr(avail.note, 300),
  };
}

function buildMachineryDoc(teacherId: string, listing: MachineryListing) {
  const safeImg = sanitizeImageUrl(listing.imageUrl);
  const base: Record<string, unknown> = {
    teacherId,
    ownerId: sanitizeDocId(listing.ownerId, 'own'),
    ownerName: truncateStr(listing.ownerName, 120, 'Owner'),
    ownerPhone: sanitizePhone(listing.ownerPhone),
    village: truncateStr(listing.village, 140, 'Burla, Sambalpur'),
    latitude: clampCoord(listing.latitude, -90, 90, DEFAULT_COORDS.latitude),
    longitude: clampCoord(listing.longitude, -180, 180, DEFAULT_COORDS.longitude),
    operatingRadiusKm: clampInt(listing.operatingRadiusKm, 1, 150, 25),
    category: sanitizeCategory(listing.category),
    title: truncateStr(listing.title, 140, 'Farm Equipment'),
    specs: truncateStr(listing.specs, 300),
    hourlyRate: clampInt(listing.hourlyRate, 50, 50000, 750),
    dailyRate: clampInt(listing.dailyRate, 200, 200000, 4500),
    availableFrom: sanitizeDateIso(listing.availableFrom),
    availableTo: sanitizeDateIso(listing.availableTo),
    blockedDates: (listing.blockedDates ?? []).slice(0, 60).map((d) => sanitizeDateIso(d)),
    available: Boolean(listing.available),
  };
  if (safeImg) {
    base.imageUrl = safeImg;
  }
  return base;
}

function buildBookingDoc(teacherId: string, booking: MachineryBooking) {
  return {
    teacherId,
    bookingCode: truncateStr(booking.bookingCode, 24, 'BZ-1000'),
    listingId: sanitizeDocId(booking.listingId, 'eq'),
    listingTitle: truncateStr(booking.listingTitle, 140, 'Farm Equipment'),
    category: sanitizeCategory(booking.category),
    ownerId: sanitizeDocId(booking.ownerId, 'own'),
    ownerName: truncateStr(booking.ownerName, 120, 'Owner'),
    ownerPhone: sanitizePhone(booking.ownerPhone),
    farmerId: sanitizeDocId(booking.farmerId, 'frm'),
    farmerName: truncateStr(booking.farmerName, 120, 'Farmer'),
    farmerPhone: sanitizePhone(booking.farmerPhone),
    village: truncateStr(booking.village, 140, 'Burla, Sambalpur'),
    bookingDate: sanitizeDateIso(booking.bookingDate),
    rateMode: booking.rateMode === 'daily' ? 'daily' : 'hourly',
    units: clampInt(booking.units, 1, 30, 1),
    unitRate: clampInt(booking.unitRate, 50, 200000, 750),
    totalCost: clampInt(booking.totalCost, 50, 2000000, 750),
    status:
      booking.status === 'completed' || booking.status === 'cancelled'
        ? booking.status
        : 'confirmed',
    notes: truncateStr(booking.notes, 300),
  };
}

function buildReviewDoc(teacherId: string, review: TrustReview) {
  return {
    teacherId,
    engagementType: review.engagementType === 'rental' ? 'rental' : 'job',
    engagementId: sanitizeDocId(review.engagementId, 'eng'),
    engagementTitle: truncateStr(review.engagementTitle, 140, 'Service'),
    fromUserId: sanitizeDocId(review.fromUserId, 'usr'),
    fromUserName: truncateStr(review.fromUserName, 120, 'Member'),
    fromRole: sanitizeRole(review.fromRole),
    toUserId: sanitizeDocId(review.toUserId, 'usr'),
    toUserName: truncateStr(review.toUserName, 120, 'Member'),
    toRole: sanitizeRole(review.toRole),
    rating: clampInt(review.rating, 1, 5, 5),
    tags: (review.tags ?? []).map((t) => truncateStr(t, 40)).filter(Boolean).slice(0, 6),
    comment: truncateStr(review.comment, 400),
  };
}

/**
 * Seeds the user's cloud Seva & Bazaar collections once if empty.
 */
export async function seedSevaStoreToCloud(teacherId: string, store: RojgarStore): Promise<void> {
  const base = `teachers/${teacherId}`;
  try {
    const batch = writeBatch(db);

    store.profiles.forEach((p) => {
      const id = sanitizeDocId(p.id, 'usr');
      batch.set(doc(db, `${base}/sevaProfiles/${id}`), {
        ...buildProfileDoc(teacherId, p),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    store.jobs.forEach((j) => {
      const id = sanitizeDocId(j.id, 'job');
      batch.set(doc(db, `${base}/sevaJobs/${id}`), {
        ...buildJobDoc(teacherId, j),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    store.workerAvailabilities.forEach((a) => {
      const id = sanitizeDocId(a.id, 'avail');
      batch.set(doc(db, `${base}/sevaAvailabilities/${id}`), {
        ...buildAvailabilityDoc(teacherId, a),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    store.machinery.forEach((m) => {
      const id = sanitizeDocId(m.id, 'eq');
      batch.set(doc(db, `${base}/sevaMachinery/${id}`), {
        ...buildMachineryDoc(teacherId, m),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    store.bookings.forEach((b) => {
      const id = sanitizeDocId(b.id, 'bk');
      batch.set(doc(db, `${base}/sevaBookings/${id}`), {
        ...buildBookingDoc(teacherId, b),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    store.reviews.forEach((r) => {
      if (r.fromUserId === r.toUserId) return;
      const id = sanitizeDocId(r.id, 'rev');
      batch.set(doc(db, `${base}/sevaReviews/${id}`), {
        ...buildReviewDoc(teacherId, r),
        createdAt: serverTimestamp(),
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${base}/sevaProfiles`);
  }
}

export async function saveSevaProfileCloud(
  teacherId: string,
  profile: UserProfile,
  isExisting: boolean
): Promise<void> {
  const id = sanitizeDocId(profile.id, 'usr');
  const path = `teachers/${teacherId}/sevaProfiles/${id}`;
  try {
    const payload = buildProfileDoc(teacherId, profile);
    if (isExisting) {
      await updateDoc(doc(db, path), {
        role: payload.role,
        name: payload.name,
        village: payload.village,
        phone: payload.phone,
        latitude: payload.latitude,
        longitude: payload.longitude,
        operatingRadiusKm: payload.operatingRadiusKm,
        bio: payload.bio,
        skills: payload.skills,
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

export async function createSevaJobCloud(teacherId: string, job: LaborJob): Promise<void> {
  const id = sanitizeDocId(job.id, 'job');
  const path = `teachers/${teacherId}/sevaJobs/${id}`;
  try {
    await setDoc(doc(db, path), {
      ...buildJobDoc(teacherId, job),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSevaJobStatusCloud(
  teacherId: string,
  jobId: string,
  acceptedWorkers: AcceptedWorker[],
  status: 'open' | 'filled' | 'completed'
): Promise<void> {
  const id = sanitizeDocId(jobId, 'job');
  const path = `teachers/${teacherId}/sevaJobs/${id}`;
  try {
    await updateDoc(doc(db, path), {
      acceptedWorkers: acceptedWorkers.slice(0, 25).map((aw) => ({
        workerId: sanitizeDocId(aw.workerId, 'wrk'),
        workerName: truncateStr(aw.workerName, 120, 'Worker'),
        workerPhone: sanitizePhone(aw.workerPhone),
        village: truncateStr(aw.village, 140, 'Village'),
        acceptedAt: sanitizeDateIso(aw.acceptedAt),
      })),
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createSevaAvailabilityCloud(
  teacherId: string,
  avail: WorkerAvailability
): Promise<void> {
  const id = sanitizeDocId(avail.id, 'avail');
  const path = `teachers/${teacherId}/sevaAvailabilities/${id}`;
  try {
    await setDoc(doc(db, path), {
      ...buildAvailabilityDoc(teacherId, avail),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleSevaAvailabilityCloud(
  teacherId: string,
  availId: string,
  isAvailableNow: boolean
): Promise<void> {
  const id = sanitizeDocId(availId, 'avail');
  const path = `teachers/${teacherId}/sevaAvailabilities/${id}`;
  try {
    await updateDoc(doc(db, path), {
      isAvailableNow,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createSevaMachineryCloud(
  teacherId: string,
  listing: MachineryListing
): Promise<void> {
  const id = sanitizeDocId(listing.id, 'eq');
  const path = `teachers/${teacherId}/sevaMachinery/${id}`;
  try {
    await setDoc(doc(db, path), {
      ...buildMachineryDoc(teacherId, listing),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSevaMachineryBlockedDatesCloud(
  teacherId: string,
  listingId: string,
  blockedDates: string[],
  available: boolean
): Promise<void> {
  const id = sanitizeDocId(listingId, 'eq');
  const path = `teachers/${teacherId}/sevaMachinery/${id}`;
  try {
    await updateDoc(doc(db, path), {
      blockedDates: blockedDates.slice(0, 60).map((d) => sanitizeDateIso(d)),
      available,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createSevaBookingCloud(
  teacherId: string,
  booking: MachineryBooking
): Promise<void> {
  const id = sanitizeDocId(booking.id, 'bk');
  const path = `teachers/${teacherId}/sevaBookings/${id}`;
  try {
    await setDoc(doc(db, path), {
      ...buildBookingDoc(teacherId, booking),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSevaBookingStatusCloud(
  teacherId: string,
  bookingId: string,
  status: 'completed' | 'cancelled'
): Promise<void> {
  const id = sanitizeDocId(bookingId, 'bk');
  const path = `teachers/${teacherId}/sevaBookings/${id}`;
  try {
    await updateDoc(doc(db, path), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createSevaReviewCloud(
  teacherId: string,
  review: TrustReview
): Promise<void> {
  if (review.fromUserId === review.toUserId) return;
  const id = sanitizeDocId(review.id, 'rev');
  const path = `teachers/${teacherId}/sevaReviews/${id}`;
  try {
    await setDoc(doc(db, path), {
      ...buildReviewDoc(teacherId, review),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSevaJobCloud(teacherId: string, jobId: string): Promise<void> {
  const id = sanitizeDocId(jobId, 'job');
  const path = `teachers/${teacherId}/sevaJobs/${id}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
