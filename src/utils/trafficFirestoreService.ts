import {
  collection,
  deleteDoc,
  doc,
  getDoc,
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
import type {
  TrafficArrivalStatus,
  TrafficBusRoute,
  TrafficBusType,
  TrafficCrowdLevel,
  TrafficHazardType,
  TrafficIncident,
  TrafficIncidentStatus,
  TrafficSeverityLevel,
} from '../types';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function sanitizeDocId(rawId: string, prefix: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  if (cleaned.length >= 1 && SAFE_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function truncateStr(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.length >= 10) {
    return val;
  }
  return new Date().toISOString();
}

function clampInt(n: number, min: number, max: number): number {
  const v = Math.round(Number(n) || 0);
  return Math.max(min, Math.min(max, v));
}

function normalizeHazardType(val: unknown): TrafficHazardType {
  if (val === 'ACCIDENT' || val === 'ROADBLOCK' || val === 'WATERLOGGING' || val === 'FALLEN_TREE') {
    return val;
  }
  return 'ROADBLOCK';
}

function normalizeSeverity(val: unknown): TrafficSeverityLevel {
  if (val === 'LOW' || val === 'MODERATE' || val === 'HIGH' || val === 'CRITICAL') {
    return val;
  }
  return 'MODERATE';
}

function normalizeIncidentStatus(val: unknown): TrafficIncidentStatus {
  if (val === 'ACTIVE' || val === 'DISPATCHED' || val === 'RESOLVED') {
    return val;
  }
  return 'ACTIVE';
}

function normalizeBusType(val: unknown): TrafficBusType {
  return val === 'SCHOOL_BUS' ? 'SCHOOL_BUS' : 'PUBLIC_BUS';
}

function normalizeArrivalStatus(val: unknown): TrafficArrivalStatus {
  if (val === 'ON_TIME' || val === 'DELAYED' || val === 'CROWDED') {
    return val;
  }
  return 'ON_TIME';
}

function normalizeCrowdLevel(val: unknown): TrafficCrowdLevel {
  if (val === 'LOW' || val === 'MEDIUM' || val === 'FULL') {
    return val;
  }
  return 'MEDIUM';
}

export function subscribeTrafficIncidents(
  teacherId: string,
  onUpdate: (incidents: TrafficIncident[], fromCache: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/trafficIncidents`;
  const q = query(
    collection(db, 'teachers', teacherId, 'trafficIncidents'),
    where('teacherId', '==', teacherId)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const incidents: TrafficIncident[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            hazardType: normalizeHazardType(d.hazardType),
            severity: normalizeSeverity(d.severity),
            status: normalizeIncidentStatus(d.status),
            locationLabel: truncateStr(d.locationLabel, 180) || 'Reported Road Point',
            latitude: typeof d.latitude === 'number' ? d.latitude : undefined,
            longitude: typeof d.longitude === 'number' ? d.longitude : undefined,
            reporterRole: (d.reporterRole === 'VOLUNTEER' ? 'VOLUNTEER' : 'CITIZEN') as 'CITIZEN' | 'VOLUNTEER',
            description: truncateStr(d.description, 500),
            reportedAt: truncateStr(d.reportedAt, 40) || timestampToIso(d.createdAt),
            updatedAt: timestampToIso(d.updatedAt),
          };
        })
        .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));

      onUpdate(incidents, snapshot.metadata.fromCache);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function saveTrafficIncidentToFirestore(
  teacherId: string,
  incident: TrafficIncident
): Promise<void> {
  const incidentId = sanitizeDocId(incident.id, 'inc');
  const path = `teachers/${teacherId}/trafficIncidents/${incidentId}`;
  const ref = doc(db, 'teachers', teacherId, 'trafficIncidents', incidentId);

  const payload: Record<string, unknown> = {
    teacherId,
    hazardType: normalizeHazardType(incident.hazardType),
    severity: normalizeSeverity(incident.severity),
    status: normalizeIncidentStatus(incident.status),
    locationLabel: truncateStr(incident.locationLabel, 180) || 'Reported Road Point',
    reporterRole: incident.reporterRole === 'VOLUNTEER' ? 'VOLUNTEER' : 'CITIZEN',
    description: truncateStr(incident.description, 500),
    reportedAt: truncateStr(incident.reportedAt, 40) || new Date().toISOString(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof incident.latitude === 'number' && Number.isFinite(incident.latitude)) {
    payload.latitude = Math.max(-90, Math.min(90, incident.latitude));
  }
  if (typeof incident.longitude === 'number' && Number.isFinite(incident.longitude)) {
    payload.longitude = Math.max(-180, Math.min(180, incident.longitude));
  }

  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTrafficIncidentStatusInFirestore(
  teacherId: string,
  incidentId: string,
  status: TrafficIncidentStatus
): Promise<void> {
  const safeId = sanitizeDocId(incidentId, 'inc');
  const path = `teachers/${teacherId}/trafficIncidents/${safeId}`;
  const ref = doc(db, 'teachers', teacherId, 'trafficIncidents', safeId);

  try {
    await updateDoc(ref, {
      status: normalizeIncidentStatus(status),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTrafficIncidentFromFirestore(
  teacherId: string,
  incidentId: string
): Promise<void> {
  const safeId = sanitizeDocId(incidentId, 'inc');
  const path = `teachers/${teacherId}/trafficIncidents/${safeId}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacherId, 'trafficIncidents', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeTrafficBusRoutes(
  teacherId: string,
  onUpdate: (routes: TrafficBusRoute[], fromCache: boolean) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `teachers/${teacherId}/trafficBusRoutes`;
  const q = query(
    collection(db, 'teachers', teacherId, 'trafficBusRoutes'),
    where('teacherId', '==', teacherId)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const routes: TrafficBusRoute[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            routeCode: truncateStr(d.routeCode, 24) || 'BUS',
            routeName: truncateStr(d.routeName, 120) || 'Local Route',
            busType: normalizeBusType(d.busType),
            origin: truncateStr(d.origin, 100) || 'Start',
            destination: truncateStr(d.destination, 100) || 'End',
            nextStop: truncateStr(d.nextStop, 100) || 'Next Stop',
            scheduledTime: truncateStr(d.scheduledTime, 30) || '08:00 AM',
            etaMinutes: clampInt(Number(d.etaMinutes), 0, 180),
            arrivalStatus: normalizeArrivalStatus(d.arrivalStatus),
            crowdLevel: normalizeCrowdLevel(d.crowdLevel),
            seatsAvailable: clampInt(Number(d.seatsAvailable), 0, 120),
            schoolZoneName: d.schoolZoneName ? truncateStr(d.schoolZoneName, 120) : undefined,
            distanceToSchoolZoneM:
              typeof d.distanceToSchoolZoneM === 'number'
                ? clampInt(d.distanceToSchoolZoneM, 0, 10000)
                : undefined,
            updatedAt: timestampToIso(d.updatedAt),
          };
        })
        .sort((a, b) => a.routeCode.localeCompare(b.routeCode));

      onUpdate(routes, snapshot.metadata.fromCache);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function saveTrafficBusRouteToFirestore(
  teacherId: string,
  route: TrafficBusRoute
): Promise<void> {
  const routeId = sanitizeDocId(route.id, 'route');
  const path = `teachers/${teacherId}/trafficBusRoutes/${routeId}`;
  const ref = doc(db, 'teachers', teacherId, 'trafficBusRoutes', routeId);

  try {
    let existsAlready = false;
    try {
      const snap = await getDoc(ref);
      existsAlready = snap.exists();
    } catch {
      existsAlready = false;
    }

    const baseFields: Record<string, unknown> = {
      routeCode: truncateStr(route.routeCode, 24) || 'BUS-1',
      routeName: truncateStr(route.routeName, 120) || 'Local Route',
      busType: normalizeBusType(route.busType),
      origin: truncateStr(route.origin, 100) || 'Origin',
      destination: truncateStr(route.destination, 100) || 'Destination',
      nextStop: truncateStr(route.nextStop, 100) || 'Next Stop',
      scheduledTime: truncateStr(route.scheduledTime, 30) || '08:00 AM',
      etaMinutes: clampInt(route.etaMinutes, 0, 180),
      arrivalStatus: normalizeArrivalStatus(route.arrivalStatus),
      crowdLevel: normalizeCrowdLevel(route.crowdLevel),
      seatsAvailable: clampInt(route.seatsAvailable, 0, 120),
      updatedAt: serverTimestamp(),
    };

    if (route.schoolZoneName?.trim()) {
      baseFields.schoolZoneName = truncateStr(route.schoolZoneName, 120);
    }
    if (typeof route.distanceToSchoolZoneM === 'number' && Number.isFinite(route.distanceToSchoolZoneM)) {
      baseFields.distanceToSchoolZoneM = clampInt(route.distanceToSchoolZoneM, 0, 10000);
    }

    if (!existsAlready) {
      await setDoc(ref, {
        teacherId,
        ...baseFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, baseFields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTrafficBusRouteFromFirestore(
  teacherId: string,
  routeId: string
): Promise<void> {
  const safeId = sanitizeDocId(routeId, 'route');
  const path = `teachers/${teacherId}/trafficBusRoutes/${safeId}`;
  try {
    await deleteDoc(doc(db, 'teachers', teacherId, 'trafficBusRoutes', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncTrafficSeedBatchToFirestore(
  teacherId: string,
  incidents: TrafficIncident[],
  routes: TrafficBusRoute[],
  existingIncidentIds: Set<string>,
  existingRouteIds: Set<string>
): Promise<void> {
  const batch = writeBatch(db);
  let count = 0;

  for (const inc of incidents) {
    const id = sanitizeDocId(inc.id, 'inc');
    if (existingIncidentIds.has(id)) continue;
    const ref = doc(db, 'teachers', teacherId, 'trafficIncidents', id);
    const payload: Record<string, unknown> = {
      teacherId,
      hazardType: normalizeHazardType(inc.hazardType),
      severity: normalizeSeverity(inc.severity),
      status: normalizeIncidentStatus(inc.status),
      locationLabel: truncateStr(inc.locationLabel, 180) || 'Reported Road Point',
      reporterRole: inc.reporterRole === 'VOLUNTEER' ? 'VOLUNTEER' : 'CITIZEN',
      description: truncateStr(inc.description, 500),
      reportedAt: truncateStr(inc.reportedAt, 40) || new Date().toISOString(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (typeof inc.latitude === 'number' && Number.isFinite(inc.latitude)) {
      payload.latitude = Math.max(-90, Math.min(90, inc.latitude));
    }
    if (typeof inc.longitude === 'number' && Number.isFinite(inc.longitude)) {
      payload.longitude = Math.max(-180, Math.min(180, inc.longitude));
    }
    batch.set(ref, payload);
    count++;
  }

  for (const route of routes) {
    const id = sanitizeDocId(route.id, 'route');
    if (existingRouteIds.has(id)) continue;
    const ref = doc(db, 'teachers', teacherId, 'trafficBusRoutes', id);
    const payload: Record<string, unknown> = {
      teacherId,
      routeCode: truncateStr(route.routeCode, 24) || 'BUS-1',
      routeName: truncateStr(route.routeName, 120) || 'Local Route',
      busType: normalizeBusType(route.busType),
      origin: truncateStr(route.origin, 100) || 'Origin',
      destination: truncateStr(route.destination, 100) || 'Destination',
      nextStop: truncateStr(route.nextStop, 100) || 'Next Stop',
      scheduledTime: truncateStr(route.scheduledTime, 30) || '08:00 AM',
      etaMinutes: clampInt(route.etaMinutes, 0, 180),
      arrivalStatus: normalizeArrivalStatus(route.arrivalStatus),
      crowdLevel: normalizeCrowdLevel(route.crowdLevel),
      seatsAvailable: clampInt(route.seatsAvailable, 0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (route.schoolZoneName?.trim()) {
      payload.schoolZoneName = truncateStr(route.schoolZoneName, 120);
    }
    if (typeof route.distanceToSchoolZoneM === 'number' && Number.isFinite(route.distanceToSchoolZoneM)) {
      payload.distanceToSchoolZoneM = clampInt(route.distanceToSchoolZoneM, 0, 10000);
    }
    batch.set(ref, payload);
    count++;
  }

  if (count === 0) return;

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `teachers/${teacherId}/trafficIncidents`);
  }
}
