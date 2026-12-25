import {
  saveSharedModuleDoc,
  subscribeSharedModuleDoc,
  isValidUdiseCode,
  type SharedModuleSubcollection,
} from './schoolTenantFirestore';
import {
  broadcastEcosystemSync,
  subscribeEcosystemSync,
  type EcosystemSyncScope,
} from './schoolMasterSync';

interface SyncBinding {
  id: string;
  storageKey: string;
  subcollection: SharedModuleSubcollection;
  docId: string;
  scope: EcosystemSyncScope;
}

const SYNC_BINDINGS: SyncBinding[] = [
  {
    id: 'attendance',
    storageKey: 'sahayata_hub_attendance_records_v1',
    subcollection: 'attendance',
    docId: 'records',
    scope: 'attendance',
  },
  {
    id: 'mdm',
    storageKey: 'sahayata_hub_mdm_v2',
    subcollection: 'mdm',
    docId: 'state',
    scope: 'mdm',
  },
  {
    id: 'omr-exams',
    storageKey: 'sahayata_hub_omr_exams_v1',
    subcollection: 'omrExams',
    docId: 'state',
    scope: 'omr',
  },
  {
    id: 'omr-batch',
    storageKey: 'sahayata_hub_omr_batch_v1',
    subcollection: 'omrResults',
    docId: 'batch',
    scope: 'omr',
  },
  {
    id: 'subjective',
    storageKey: 'sahayata_hub_subjective_evals_v1',
    subcollection: 'subjectiveEvals',
    docId: 'state',
    scope: 'subjective',
  },
  {
    id: 'progress-cards',
    storageKey: 'sahayata_hub_report_card_v1',
    subcollection: 'progressCards',
    docId: 'state',
    scope: 'reportcard',
  },
  {
    id: 'timetable',
    storageKey: 'sahayata_timetable_config_v1',
    subcollection: 'moduleState',
    docId: 'timetable',
    scope: 'timetable',
  },
];

/**
 * Starts a centralized bidirectional real-time bridge between local module caches
 * and Firestore under schools/{udiseCode}/... so every authenticated teacher at
 * the same school shares Attendance, MDM, OMR, Evaluations, Progress Cards, and Timetable live.
 */
export function startSchoolRealtimeBridge(
  udiseCode: string,
  currentUid: string
): () => void {
  if (typeof window === 'undefined' || !isValidUdiseCode(udiseCode) || !currentUid) {
    return () => {};
  }

  const lastPushedMap = new Map<string, string>();
  const debounceTimers = new Map<string, number>();
  const applyingRemote = new Set<string>();
  const unsubs: Array<() => void> = [];

  // 1. Inbound: Listen to remote school updates from other teachers
  for (const binding of SYNC_BINDINGS) {
    const unsub = subscribeSharedModuleDoc<unknown>(
      udiseCode,
      binding.subcollection,
      binding.docId,
      (payload, meta) => {
        // Ignore our own echoes when already applied
        const serialized = JSON.stringify(payload);
        if (meta.updatedByUid === currentUid && lastPushedMap.get(binding.id) === serialized) {
          return;
        }
        const currentRaw = localStorage.getItem(binding.storageKey);
        if (currentRaw === serialized) return;

        applyingRemote.add(binding.id);
        lastPushedMap.set(binding.id, serialized);
        try {
          localStorage.setItem(binding.storageKey, serialized);
          broadcastEcosystemSync(binding.scope, {
            source: `firestore-bridge-${binding.id}`,
          });
        } catch {
          // ignore storage quota errors
        } finally {
          window.setTimeout(() => applyingRemote.delete(binding.id), 150);
        }
      }
    );
    unsubs.push(unsub);
  }

  // 2. Outbound: Debounce local module updates and push to shared school Firestore
  const schedulePush = (binding: SyncBinding) => {
    if (applyingRemote.has(binding.id)) return;
    const raw = localStorage.getItem(binding.storageKey);
    if (!raw || raw === lastPushedMap.get(binding.id)) return;

    const existingTimer = debounceTimers.get(binding.id);
    if (existingTimer) window.clearTimeout(existingTimer);

    const timer = window.setTimeout(() => {
      debounceTimers.delete(binding.id);
      const latestRaw = localStorage.getItem(binding.storageKey);
      if (!latestRaw || latestRaw === lastPushedMap.get(binding.id)) return;
      try {
        const parsed = JSON.parse(latestRaw) as unknown;
        lastPushedMap.set(binding.id, latestRaw);
        void saveSharedModuleDoc(udiseCode, binding.subcollection, binding.docId, parsed);
      } catch {
        // ignore invalid JSON
      }
    }, 1200);
    debounceTimers.set(binding.id, timer);
  };

  const unsubEco = subscribeEcosystemSync(['all'], (detail) => {
    if (detail.source?.startsWith('firestore-bridge-')) return;
    for (const binding of SYNC_BINDINGS) {
      if (detail.scope === 'all' || detail.scope === binding.scope) {
        schedulePush(binding);
      }
    }
  });
  unsubs.push(unsubEco);

  const onMdm = () => {
    const b = SYNC_BINDINGS.find((x) => x.id === 'mdm');
    if (b) schedulePush(b);
  };
  const onAtt = () => {
    const b = SYNC_BINDINGS.find((x) => x.id === 'attendance');
    if (b) schedulePush(b);
  };
  const onTt = () => {
    const b = SYNC_BINDINGS.find((x) => x.id === 'timetable');
    if (b) schedulePush(b);
  };

  window.addEventListener('sahayata-mdm-updated', onMdm);
  window.addEventListener('sahayata-attendance-updated', onAtt);
  window.addEventListener('sahayata-timetable-updated', onTt);

  return () => {
    for (const t of debounceTimers.values()) window.clearTimeout(t);
    debounceTimers.clear();
    for (const u of unsubs) u();
    window.removeEventListener('sahayata-mdm-updated', onMdm);
    window.removeEventListener('sahayata-attendance-updated', onAtt);
    window.removeEventListener('sahayata-timetable-updated', onTt);
  };
}
