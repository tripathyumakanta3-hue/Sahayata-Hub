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
  fetchPersistedClassRosters,
  loadLocalClassRosters,
  saveLocalClassRosters,
  syncClassRostersToServer,
} from '../utils/omrRosterStore';
import {
  subscribeTeacherClassesWithStudents,
  syncTeacherClassesDiffToFirestore,
} from '../utils/omrFirestoreService';

interface SharedClassRosterContextValue {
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

const SharedClassRosterContext = createContext<SharedClassRosterContextValue | null>(null);

export const SharedClassRosterProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user, authReady, profileReady } = useFirebaseAuth();

  const [rosters, setRosters] = useState<OmrClassSection[]>(() => loadLocalClassRosters());
  const [activeClassId, setActiveClassIdState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_ACTIVE_CLASS_KEY);
      if (saved !== null) return saved;
    } catch {
      // Ignore storage read errors
    }
    return loadLocalClassRosters()[0]?.id ?? '';
  });
  const [cloudClassesLoaded, setCloudClassesLoaded] = useState(false);
  const [cloudFromCache, setCloudFromCache] = useState(false);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);

  const prevCloudRostersRef = useRef<OmrClassSection[]>([]);

  const setActiveClassId = useCallback((nextId: string) => {
    setActiveClassIdState(nextId);
    try {
      localStorage.setItem(STORAGE_ACTIVE_CLASS_KEY, nextId);
    } catch {
      // Ignore storage write errors
    }
  }, []);

  // Load local/server rosters when signed out; switch to real-time Firestore listeners when signed in
  useEffect(() => {
    if (!authReady) return;

    if (!user) {
      setCloudClassesLoaded(false);
      setCloudFromCache(false);
      setCloudSyncError(null);
      prevCloudRostersRef.current = [];

      let cancelled = false;
      void fetchPersistedClassRosters().then((loaded) => {
        if (!cancelled && loaded.length > 0) {
          setRosters(loaded);
          setActiveClassIdState((prev) => {
            if (prev === '') return '';
            if (loaded.some((c) => c.id === prev)) return prev;
            return loaded[0].id;
          });
        }
      });

      return () => {
        cancelled = true;
      };
    }

    if (!profileReady) return;

    setCloudSyncError(null);
    const teacherId = user.uid;

    const unsubClasses = subscribeTeacherClassesWithStudents(
      teacherId,
      (cloudClasses, fromCache) => {
        prevCloudRostersRef.current = cloudClasses;
        setRosters(cloudClasses);
        setCloudClassesLoaded(true);
        setCloudFromCache(fromCache);
        if (cloudClasses.length > 0) {
          saveLocalClassRosters(cloudClasses);
          setActiveClassIdState((prev) => {
            if (prev === '') return '';
            if (cloudClasses.some((c) => c.id === prev)) return prev;
            return cloudClasses[0].id;
          });
        }
      },
      (err) => {
        setCloudSyncError(err.message);
      }
    );

    return () => {
      unsubClasses();
    };
  }, [authReady, profileReady, user]);

  const updateRosters = useCallback(
    (nextRosters: OmrClassSection[]) => {
      const prevSnapshot = user ? prevCloudRostersRef.current : rosters;
      setRosters(nextRosters);
      saveLocalClassRosters(nextRosters);
      setCloudSyncError(null);

      if (user && profileReady) {
        prevCloudRostersRef.current = nextRosters;
        void syncTeacherClassesDiffToFirestore(user.uid, prevSnapshot, nextRosters).catch((err) => {
          setCloudSyncError(
            err instanceof Error ? err.message : 'Failed to sync shared classes to cloud.'
          );
        });
      } else {
        void syncClassRostersToServer(nextRosters);
      }
    },
    [profileReady, rosters, user]
  );

  const importLocalRostersToCloud = useCallback(async (): Promise<OmrClassSection[]> => {
    if (!user || !profileReady) return rosters;
    setCloudSyncError(null);
    const localCached = loadLocalClassRosters();
    const toUpload = localCached.length > 0 ? localCached : buildDefaultClassRosters();
    const prevSnapshot = prevCloudRostersRef.current;
    prevCloudRostersRef.current = toUpload;
    setRosters(toUpload);
    await syncTeacherClassesDiffToFirestore(user.uid, prevSnapshot, toUpload);
    if (toUpload[0]) {
      setActiveClassId(toUpload[0].id);
    }
    return toUpload;
  }, [profileReady, rosters, setActiveClassId, user]);

  const clearCloudSyncError = useCallback(() => setCloudSyncError(null), []);

  const totalStudentsCount = useMemo(
    () => rosters.reduce((sum, cls) => sum + cls.students.length, 0),
    [rosters]
  );

  const value = useMemo<SharedClassRosterContextValue>(
    () => ({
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
