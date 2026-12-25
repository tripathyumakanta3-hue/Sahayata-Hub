import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { OmrClassSection } from '../types';
import { useFirebaseAuth } from './FirebaseAuthContext';
import {
  buildDefaultClassRosters,
  loadLocalClassRosters,
  saveLocalClassRosters,
} from '../utils/omrRosterStore';
import {
  broadcastEcosystemSync,
  loadMasterRosters,
  saveMasterRosters,
  subscribeEcosystemSync,
} from '../utils/schoolMasterSync';
import {
  deleteSharedSchoolClass,
  isValidUdiseCode,
  readActiveSchoolUdise,
  saveSharedSchoolClass,
  sortRosterStudents,
  subscribeSharedSchoolClasses,
} from '../utils/schoolTenantFirestore';

interface SharedClassRosterContextValue {
  schoolId: string;
  rosters: OmrClassSection[];
  activeClassId: string;
  setActiveClassId: (classId: string) => void;
  updateRosters: (nextRosters: OmrClassSection[]) => void;
  importLocalRostersToCloud: () => Promise<OmrClassSection[]>;
  cloudClassesLoaded: boolean;
  cloudFromCache: boolean;
  cloudSyncError: string | null;
  clearCloudSyncError: () => void;
  totalStudentsCount: number;
}

const STORAGE_ACTIVE_CLASS_KEY = 'sahayata_hub_shared_active_class_id_v1';
const SMART_GATE_STUDENTS_KEY = 'sahayata_hub_smart_gate_students_v1';

const SharedClassRosterContext = createContext<SharedClassRosterContextValue | null>(null);

function deduplicateClassesById(list: OmrClassSection[]): OmrClassSection[] {
  const map = new Map<string, OmrClassSection>();
  for (const cls of list) {
    if (!cls || !cls.id) continue;
    const prev = map.get(cls.id);
    if (!prev || (cls.updatedAt || '') >= (prev.updatedAt || '')) {
      map.set(cls.id, {
        ...cls,
        students: sortRosterStudents(Array.isArray(cls.students) ? cls.students : []),
      });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    `${a.className}-${a.section}`.localeCompare(`${b.className}-${b.section}`, undefined, {
      numeric: true,
    })
  );
}

function overwriteLocalRosterAndPruneSmartGate(authoritative: OmrClassSection[]): void {
  if (typeof window === 'undefined') return;
  try {
    // Save authoritative cloud list directly (never resurrect deleted classes from local cache)
    localStorage.setItem('sahayata_hub_omr_class_rosters_v1', JSON.stringify(authoritative));

    // Also prune deleted classes/students from Smart Gate cache
    const rawGate = localStorage.getItem(SMART_GATE_STUDENTS_KEY);
    if (rawGate) {
      const parsed = JSON.parse(rawGate);
      if (Array.isArray(parsed)) {
        const validClassSet = new Set(
          authoritative.map(
            (c) => `${c.className.trim().toLowerCase()}::${(c.section.trim() || 'A').toLowerCase()}`
          )
        );
        const validIds = new Set<string>();
        const validClassRoll = new Set<string>();
        for (const c of authoritative) {
          const cLow = c.className.trim().toLowerCase();
          for (const s of c.students) {
            if (s.id) validIds.add(s.id);
            validClassRoll.add(`${cLow}::${String(s.rollNumber || '').trim().toLowerCase()}`);
          }
        }
        const pruned = parsed.filter((st: Record<string, unknown>) => {
          const cName = String(st.className || '').trim().toLowerCase();
          const sec = String(st.classSection || 'A').trim().toLowerCase();
          if (!validClassSet.has(`${cName}::${sec}`)) return false;
          const sid = String(st.id || '');
          const roll = String(st.rollNo || '').trim().toLowerCase();
          return validIds.has(sid) || validClassRoll.has(`${cName}::${roll}`);
        });
        if (pruned.length !== parsed.length) {
          localStorage.setItem(SMART_GATE_STUDENTS_KEY, JSON.stringify(pruned));
          window.dispatchEvent(new CustomEvent('sahayata-smart-gate-updated'));
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

export const SharedClassRosterProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user, authReady } = useFirebaseAuth();

  const [schoolId, setSchoolId] = useState<string>(() => readActiveSchoolUdise());
  const [rosters, setRosters] = useState<OmrClassSection[]>(() =>
    deduplicateClassesById(loadMasterRosters())
  );
  const [activeClassId, setActiveClassIdState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_ACTIVE_CLASS_KEY);
      if (saved !== null) return saved;
    } catch {
      // ignore
    }
    return loadLocalClassRosters()[0]?.id ?? '';
  });

  const [cloudClassesLoaded, setCloudClassesLoaded] = useState(false);
  const [cloudFromCache, setCloudFromCache] = useState(false);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);

  const prevClassesRef = useRef<OmrClassSection[]>(rosters);
  const skipLocalEchoRef = useRef(false);

  const setActiveClassId = useCallback((nextId: string) => {
    setActiveClassIdState(nextId);
    try {
      localStorage.setItem(STORAGE_ACTIVE_CLASS_KEY, nextId);
    } catch {
      // ignore
    }
  }, []);

  // Track active 11-digit UDISE Code changes from AuthRbacContext
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncSchool = () => {
      const next = readActiveSchoolUdise();
      setSchoolId((prev) => (prev === next ? prev : next));
    };
    const onSchoolEvent = (ev: Event) => {
      const custom = ev as CustomEvent<{ schoolId?: string }>;
      const clean = (custom.detail?.schoolId ?? readActiveSchoolUdise()).trim();
      setSchoolId((prev) => (prev === clean ? prev : clean));
    };
    window.addEventListener('sahayata-school-changed', onSchoolEvent);
    window.addEventListener('storage', syncSchool);
    return () => {
      window.removeEventListener('sahayata-school-changed', onSchoolEvent);
      window.removeEventListener('storage', syncSchool);
    };
  }, []);

  // Subscribe to authoritative real-time Firestore classes under schools/{udiseCode}/classes
  useEffect(() => {
    if (!authReady) return;
    if (!user || !isValidUdiseCode(schoolId)) {
      setCloudClassesLoaded(false);
      setCloudFromCache(false);
      setCloudSyncError(null);
      return;
    }

    setCloudSyncError(null);
    const unsub = subscribeSharedSchoolClasses(
      schoolId,
      (cloudClasses, fromCache) => {
        const deduped = deduplicateClassesById(cloudClasses);
        prevClassesRef.current = deduped;
        setRosters(deduped);
        setCloudClassesLoaded(true);
        setCloudFromCache(fromCache);

        // Overwrite local mirror authoritatively so deletions propagate cleanly everywhere
        skipLocalEchoRef.current = true;
        overwriteLocalRosterAndPruneSmartGate(deduped);
        broadcastEcosystemSync('roster', { source: 'firestore-authoritative' });
        window.setTimeout(() => {
          skipLocalEchoRef.current = false;
        }, 0);
      },
      (err) => {
        setCloudSyncError(err.message);
      }
    );

    return () => unsub();
  }, [authReady, user, schoolId]);

  // Keep in sync with local ecosystem updates (only when not echoing a cloud snapshot)
  useEffect(() => {
    return subscribeEcosystemSync(['roster'], (detail) => {
      if (skipLocalEchoRef.current || detail.source === 'firestore-authoritative') return;
      if (detail.source === 'shared-roster-context') return;
      const latest = deduplicateClassesById(loadMasterRosters());
      setRosters(latest);
    });
  }, []);

  // Keep activeClassId pointed at an existing class (while allowing explicit '' unlink)
  useEffect(() => {
    setActiveClassIdState((prev) => {
      if (prev === '') return '';
      if (rosters.length === 0) return '';
      if (rosters.some((c) => c.id === prev)) return prev;
      return rosters[0].id;
    });
  }, [rosters]);

  const updateRosters = useCallback(
    (nextRosters: OmrClassSection[]) => {
      const normalized = deduplicateClassesById(
        nextRosters.map((cls) => ({
          ...cls,
          schoolId: schoolId || cls.schoolId,
          students: sortRosterStudents(
            cls.students.map((s) => ({ ...s, schoolId: schoolId || s.schoolId }))
          ),
        }))
      );

      const prevSnapshot = prevClassesRef.current;
      prevClassesRef.current = normalized;
      setRosters(normalized);
      setCloudSyncError(null);

      // Update local cache & broadcast immediately (zero-latency UI across all tabs/modules)
      overwriteLocalRosterAndPruneSmartGate(normalized);
      saveMasterRosters(normalized, 'shared-roster-context');

      // Sync exact diffs to shared school Firestore database (deletes propagate to all teachers!)
      if (user && isValidUdiseCode(schoolId)) {
        const nextIds = new Set(normalized.map((c) => c.id));
        const prevMap = new Map(prevSnapshot.map((c) => [c.id, JSON.stringify(c)]));

        for (const cls of normalized) {
          if (prevMap.get(cls.id) !== JSON.stringify(cls)) {
            void saveSharedSchoolClass(schoolId, cls).catch((err) => {
              setCloudSyncError(
                err instanceof Error ? err.message : 'Failed to sync class update.'
              );
            });
          }
        }
        for (const oldCls of prevSnapshot) {
          if (!nextIds.has(oldCls.id)) {
            void deleteSharedSchoolClass(schoolId, oldCls.id).catch((err) => {
              setCloudSyncError(
                err instanceof Error ? err.message : 'Failed to delete class from cloud.'
              );
            });
          }
        }
      }
    },
    [schoolId, user]
  );

  const importLocalRostersToCloud = useCallback(async (): Promise<OmrClassSection[]> => {
    if (!user || !isValidUdiseCode(schoolId)) return rosters;
    const localCached = loadLocalClassRosters();
    const toUpload = (localCached.length > 0 ? localCached : buildDefaultClassRosters()).map(
      (cls) => ({
        ...cls,
        schoolId,
        students: sortRosterStudents(cls.students.map((s) => ({ ...s, schoolId }))),
      })
    );
    updateRosters(toUpload);
    return toUpload;
  }, [rosters, schoolId, updateRosters, user]);

  const clearCloudSyncError = useCallback(() => setCloudSyncError(null), []);

  const totalStudentsCount = useMemo(
    () => rosters.reduce((sum, cls) => sum + cls.students.length, 0),
    [rosters]
  );

  const value = useMemo<SharedClassRosterContextValue>(
    () => ({
      schoolId,
      rosters,
      activeClassId,
      setActiveClassId,
      updateRosters,
      importLocalRostersToCloud,
      cloudClassesLoaded,
      cloudFromCache,
      cloudSyncError,
      clearCloudSyncError,
      totalStudentsCount,
    }),
    [
      schoolId,
      rosters,
      activeClassId,
      setActiveClassId,
      updateRosters,
      importLocalRostersToCloud,
      cloudClassesLoaded,
      cloudFromCache,
      cloudSyncError,
      clearCloudSyncError,
      totalStudentsCount,
    ]
  );

  return (
    <SharedClassRosterContext.Provider value={value}>
      {children}
    </SharedClassRosterContext.Provider>
  );
};

export function useSharedClassRosters(): SharedClassRosterContextValue {
  const ctx = useContext(SharedClassRosterContext);
  if (!ctx) {
    throw new Error('useSharedClassRosters must be used within a SharedClassRosterProvider');
  }
  return ctx;
}
