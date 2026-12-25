import type {
  AttendanceDailyRecord,
  OmrClassSection,
  OmrRosterStudent,
} from '../types';
import {
  getTotalEnrolment,
  type EnrolmentBreakdown,
  type MdmSectionId,
  type MdmStoreState,
} from './mdmEngine';

/**
 * Centralized Class & Module Synchronization Bus
 *
 * Single canonical hub enforcing zero-latency bidirectional sync across:
 * - Master Class & Student Roster Governance
 * - Smart Gate Face Scan & Manual Roll Call Attendance
 * - OMR Evaluation Scans & Subjective Evaluations
 * - Report Card Analysis & MDM Daily Calculations
 * - Teachers Hub, Students Hub, Timetable & Smart Bell
 */

export type EcosystemSyncScope =
  | 'roster'
  | 'attendance'
  | 'omr'
  | 'subjective'
  | 'reportcard'
  | 'timetable'
  | 'mdm'
  | 'circulars'
  | 'all';

export interface EcosystemSyncDetail {
  scope: EcosystemSyncScope;
  source?: string;
  classId?: string;
  className?: string;
  timestamp: number;
}

export const ECOSYSTEM_SYNC_EVENT = 'sahayata-ecosystem-sync';
const ECOSYSTEM_REV_STORAGE_KEY = 'sahayata_ecosystem_rev_v1';
const ECOSYSTEM_CHANNEL_NAME = 'sahayata_school_ecosystem_v1';

// Canonical storage keys shared with module stores
export const MASTER_ROSTERS_STORAGE_KEY = 'sahayata_hub_omr_class_rosters_v1';
export const MASTER_SCHOOL_PROFILE_KEY = 'sahayata_master_school_profile_v1';
export const SCHOOL_PROFILE_UPDATED_EVENT = 'sahayata-school-profile-updated';
export const OPEN_MASTER_ROSTER_EVENT = 'sahayata-open-master-roster';
const SMART_GATE_STUDENTS_KEY = 'sahayata_hub_smart_gate_students_v1';
const ATTENDANCE_RECORDS_KEY = 'sahayata_hub_attendance_records_v1';
const OMR_BATCH_KEY = 'sahayata_hub_omr_batch_v1';
const SUBJECTIVE_EVAL_KEY = 'sahayata_hub_subjective_evals_v1';
const MDM_STATE_KEY = 'sahayata_hub_mdm_v2';
const REPORT_CARD_STATE_KEY = 'sahayata_hub_report_card_v1';
const TIMETABLE_CONFIG_KEY = 'sahayata_timetable_config_v1';

export type SchoolSectionId =
  | 'balVatika'
  | 'primary'
  | 'upperPrimary'
  | 'secondary'
  | 'higherSecondary';

export interface SchoolSectionMeta {
  id: SchoolSectionId;
  labelEn: string;
  labelOr: string;
  shortEn: string;
  classesLabel: string;
  classNames: string[];
  isMdmEligible: boolean;
}

export const SCHOOL_SECTIONS: SchoolSectionMeta[] = [
  {
    id: 'balVatika',
    labelEn: 'Balvatika (Pre-Primary)',
    labelOr: 'ବାଲ୍‌ବାଟିକା (ପ୍ରି-ସ୍କୁଲ୍)',
    shortEn: 'Balvatika',
    classesLabel: 'BV / Nursery–UKG',
    classNames: ['Balvatika'],
    isMdmEligible: true,
  },
  {
    id: 'primary',
    labelEn: 'Primary (Classes 1–5)',
    labelOr: 'ପ୍ରାଥମିକ (ଶ୍ରେଣୀ ୧–୫)',
    shortEn: 'Primary',
    classesLabel: '1–5',
    classNames: ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'],
    isMdmEligible: true,
  },
  {
    id: 'upperPrimary',
    labelEn: 'Upper Primary (Classes 6–8)',
    labelOr: 'ଉଚ୍ଚ ପ୍ରାଥମିକ (ଶ୍ରେଣୀ ୬–୮)',
    shortEn: 'Upper Primary',
    classesLabel: '6–8',
    classNames: ['Class 6', 'Class 7', 'Class 8'],
    isMdmEligible: true,
  },
  {
    id: 'secondary',
    labelEn: 'Secondary (Classes 9–10)',
    labelOr: 'ମାଧ୍ୟମିକ (ଶ୍ରେଣୀ ୯–୧୦)',
    shortEn: 'Secondary',
    classesLabel: '9–10',
    classNames: ['Class 9', 'Class 10'],
    isMdmEligible: true,
  },
  {
    id: 'higherSecondary',
    labelEn: 'Higher Secondary (Classes 11–12)',
    labelOr: 'ଉଚ୍ଚ ମାଧ୍ୟମିକ (ଶ୍ରେଣୀ ୧୧–୧୨)',
    shortEn: 'Higher Secondary',
    classesLabel: '11–12',
    classNames: ['Class 11', 'Class 12'],
    isMdmEligible: false,
  },
];

export const DEFAULT_ENABLED_SCHOOL_SECTIONS: Record<SchoolSectionId, boolean> = {
  balVatika: true,
  primary: true,
  upperPrimary: true,
  secondary: true,
  higherSecondary: false,
};

export const AVAILABLE_SUB_SECTIONS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export interface SchoolSectionsCloudConfig {
  enabledSchoolSections: Record<SchoolSectionId, boolean>;
  subSections: string[];
  updatedAt: string;
}

export interface MasterSchoolProfile {
  schoolName: string;
  schoolNameOr?: string;
  udiseCode: string;
  academicYear: string;
  enabledSchoolSections?: Record<SchoolSectionId, boolean>;
  subSections?: string[];
  updatedAt: string;
}

const DEFAULT_MASTER_SCHOOL_PROFILE: MasterSchoolProfile = {
  schoolName: 'School Sahayak',
  schoolNameOr: 'ସ୍କୁଲ୍ ସହାୟକ',
  udiseCode: '',
  academicYear: '2026-27',
  enabledSchoolSections: { ...DEFAULT_ENABLED_SCHOOL_SECTIONS },
  subSections: ['A'],
  updatedAt: '',
};

export function normalizeSchoolSectionsMap(
  raw?: Partial<Record<SchoolSectionId, boolean>> | null
): Record<SchoolSectionId, boolean> {
  return {
    balVatika: raw?.balVatika !== undefined ? Boolean(raw.balVatika) : false,
    primary: raw?.primary !== undefined ? Boolean(raw.primary) : false,
    upperPrimary: raw?.upperPrimary !== undefined ? Boolean(raw.upperPrimary) : false,
    secondary: raw?.secondary !== undefined ? Boolean(raw.secondary) : false,
    higherSecondary: raw?.higherSecondary !== undefined ? Boolean(raw.higherSecondary) : false,
  };
}

export function normalizeSubSections(raw?: string[] | null): string[] {
  const cleaned = (raw ?? [])
    .map((s) => String(s || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3))
    .filter(Boolean);
  const unique = Array.from(new Set(cleaned));
  return unique.length > 0 ? unique : ['A'];
}

let isReconciling = false;
let broadcastChannelRef: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!broadcastChannelRef) {
    try {
      broadcastChannelRef = new BroadcastChannel(ECOSYSTEM_CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return broadcastChannelRef;
}

export function broadcastEcosystemSync(
  scope: EcosystemSyncScope,
  meta?: { source?: string; classId?: string; className?: string }
): void {
  if (typeof window === 'undefined') return;
  const detail: EcosystemSyncDetail = {
    scope,
    source: meta?.source,
    classId: meta?.classId,
    className: meta?.className,
    timestamp: Date.now(),
  };

  try {
    window.localStorage.setItem(ECOSYSTEM_REV_STORAGE_KEY, JSON.stringify(detail));
  } catch {
    // Ignore storage quota restrictions
  }

  window.dispatchEvent(new CustomEvent<EcosystemSyncDetail>(ECOSYSTEM_SYNC_EVENT, { detail }));

  try {
    const ch = getBroadcastChannel();
    ch?.postMessage(detail);
  } catch {
    // Ignore detached BroadcastChannel errors
  }

  // Legacy compatibility events so existing listeners stay immediately in sync
  if (scope === 'timetable' || scope === 'roster' || scope === 'all') {
    window.dispatchEvent(new CustomEvent('sahayata-timetable-updated'));
  }
  if (scope === 'attendance' || scope === 'all') {
    window.dispatchEvent(new CustomEvent('sahayata-attendance-updated'));
  }
  if (scope === 'mdm' || scope === 'all') {
    window.dispatchEvent(new CustomEvent('sahayata-mdm-updated'));
  }
}

export function dispatchOpenMasterRosterTab(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem('sahayata_open_master_roster', '1');
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(OPEN_MASTER_ROSTER_EVENT));
}

export function loadMasterSchoolProfile(): MasterSchoolProfile {
  if (typeof window === 'undefined') return { ...DEFAULT_MASTER_SCHOOL_PROFILE };
  try {
    const raw = localStorage.getItem(MASTER_SCHOOL_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MasterSchoolProfile>;
      const hasSectionConfig =
        parsed.enabledSchoolSections && typeof parsed.enabledSchoolSections === 'object';
      return {
        schoolName: (parsed.schoolName ?? DEFAULT_MASTER_SCHOOL_PROFILE.schoolName).trim() || DEFAULT_MASTER_SCHOOL_PROFILE.schoolName,
        schoolNameOr: parsed.schoolNameOr?.trim() || '',
        udiseCode: (parsed.udiseCode ?? '').trim(),
        academicYear: (parsed.academicYear ?? DEFAULT_MASTER_SCHOOL_PROFILE.academicYear).trim() || '2026-27',
        enabledSchoolSections: hasSectionConfig
          ? normalizeSchoolSectionsMap(parsed.enabledSchoolSections)
          : { ...DEFAULT_ENABLED_SCHOOL_SECTIONS },
        subSections: normalizeSubSections(parsed.subSections),
        updatedAt: parsed.updatedAt || '',
      };
    }
    // Seed from existing MDM profile if present
    const rawMdm = localStorage.getItem(MDM_STATE_KEY);
    if (rawMdm) {
      const mdm = JSON.parse(rawMdm) as {
        profile?: { schoolName?: string; udiseCode?: string };
      };
      if (mdm?.profile?.schoolName || mdm?.profile?.udiseCode) {
        return {
          schoolName: mdm.profile.schoolName?.trim() || DEFAULT_MASTER_SCHOOL_PROFILE.schoolName,
          schoolNameOr: '',
          udiseCode: mdm.profile.udiseCode?.trim() || '',
          academicYear: '2026-27',
          enabledSchoolSections: { ...DEFAULT_ENABLED_SCHOOL_SECTIONS },
          subSections: ['A'],
          updatedAt: '',
        };
      }
    }
  } catch {
    // fallback default
  }
  return { ...DEFAULT_MASTER_SCHOOL_PROFILE };
}

export function saveMasterSchoolProfile(
  patch: Partial<Omit<MasterSchoolProfile, 'updatedAt'>>,
  source = 'master-roster'
): MasterSchoolProfile {
  const prev = loadMasterSchoolProfile();
  const next: MasterSchoolProfile = {
    schoolName: (patch.schoolName !== undefined ? patch.schoolName : prev.schoolName).trim(),
    schoolNameOr: (patch.schoolNameOr !== undefined ? patch.schoolNameOr : prev.schoolNameOr ?? '').trim(),
    udiseCode: (patch.udiseCode !== undefined ? patch.udiseCode : prev.udiseCode).trim(),
    academicYear: (patch.academicYear !== undefined ? patch.academicYear : prev.academicYear).trim() || '2026-27',
    enabledSchoolSections:
      patch.enabledSchoolSections !== undefined
        ? normalizeSchoolSectionsMap(patch.enabledSchoolSections)
        : prev.enabledSchoolSections ?? { ...DEFAULT_ENABLED_SCHOOL_SECTIONS },
    subSections:
      patch.subSections !== undefined
        ? normalizeSubSections(patch.subSections)
        : prev.subSections ?? ['A'],
    updatedAt: new Date().toISOString(),
  };

  if (typeof window === 'undefined') return next;
  writeJsonSafe(MASTER_SCHOOL_PROFILE_KEY, next);

  // Propagate immediately to MDM state
  try {
    const rawMdm = localStorage.getItem(MDM_STATE_KEY);
    if (rawMdm) {
      const mdm = JSON.parse(rawMdm) as {
        profile?: { schoolName?: string; udiseCode?: string; [k: string]: unknown };
        [k: string]: unknown;
      };
      if (mdm && typeof mdm === 'object') {
        mdm.profile = {
          ...(mdm.profile ?? {}),
          schoolName: next.schoolName || mdm.profile?.schoolName || '',
          udiseCode: next.udiseCode,
        };
        writeJsonSafe(MDM_STATE_KEY, mdm);
      }
    }
  } catch {
    // ignore MDM propagation errors
  }

  // Propagate immediately to Report Card Analysis state if loaded
  try {
    const rawRc = localStorage.getItem(REPORT_CARD_STATE_KEY);
    if (rawRc) {
      const rc = JSON.parse(rawRc) as {
        metadata?: { schoolName?: string; academicYear?: string; udiseCode?: string; [k: string]: unknown };
        [k: string]: unknown;
      };
      if (rc?.metadata) {
        rc.metadata = {
          ...rc.metadata,
          schoolName: next.schoolName || rc.metadata.schoolName || '',
          academicYear: next.academicYear || rc.metadata.academicYear || '',
          udiseCode: next.udiseCode,
        };
        writeJsonSafe(REPORT_CARD_STATE_KEY, rc);
      }
    }
  } catch {
    // ignore Report Card propagation errors
  }

  window.dispatchEvent(new CustomEvent<MasterSchoolProfile>(SCHOOL_PROFILE_UPDATED_EVENT, { detail: next }));
  broadcastEcosystemSync('all', { source });
  return next;
}

export function subscribeEcosystemSync(
  scopes: EcosystemSyncScope[],
  handler: (detail: EcosystemSyncDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const scopeSet = new Set<EcosystemSyncScope>(scopes);
  const matches = (detail: EcosystemSyncDetail) =>
    scopeSet.has('all') || detail.scope === 'all' || scopeSet.has(detail.scope);

  let lastTs = 0;
  const invoke = (detail: EcosystemSyncDetail) => {
    if (!matches(detail)) return;
    if (detail.timestamp && detail.timestamp === lastTs) return;
    lastTs = detail.timestamp || Date.now();
    handler(detail);
  };

  const onWindowEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<EcosystemSyncDetail>).detail;
    if (detail) invoke(detail);
    else invoke({ scope: 'all', timestamp: Date.now() });
  };

  const onStorage = (ev: StorageEvent) => {
    if (ev.key === ECOSYSTEM_REV_STORAGE_KEY && ev.newValue) {
      try {
        const parsed = JSON.parse(ev.newValue) as EcosystemSyncDetail;
        invoke(parsed);
        return;
      } catch {
        // Fallback generic sync
      }
    }
    if (
      ev.key === MASTER_ROSTERS_STORAGE_KEY ||
      ev.key === SMART_GATE_STUDENTS_KEY
    ) {
      invoke({ scope: 'roster', timestamp: Date.now() });
    } else if (ev.key === MASTER_SCHOOL_PROFILE_KEY) {
      invoke({ scope: 'all', timestamp: Date.now() });
    } else if (ev.key === ATTENDANCE_RECORDS_KEY) {
      invoke({ scope: 'attendance', timestamp: Date.now() });
    } else if (ev.key === OMR_BATCH_KEY) {
      invoke({ scope: 'omr', timestamp: Date.now() });
    } else if (ev.key === SUBJECTIVE_EVAL_KEY) {
      invoke({ scope: 'subjective', timestamp: Date.now() });
    } else if (ev.key === TIMETABLE_CONFIG_KEY) {
      invoke({ scope: 'timetable', timestamp: Date.now() });
    } else if (ev.key === MDM_STATE_KEY) {
      invoke({ scope: 'mdm', timestamp: Date.now() });
    }
  };

  const onChannelMessage = (ev: MessageEvent<EcosystemSyncDetail>) => {
    if (ev.data && typeof ev.data === 'object') {
      invoke(ev.data);
    }
  };

  window.addEventListener(ECOSYSTEM_SYNC_EVENT, onWindowEvent);
  window.addEventListener('storage', onStorage);
  const channel = getBroadcastChannel();
  channel?.addEventListener('message', onChannelMessage);

  return () => {
    window.removeEventListener(ECOSYSTEM_SYNC_EVENT, onWindowEvent);
    window.removeEventListener('storage', onStorage);
    channel?.removeEventListener('message', onChannelMessage);
  };
}

// ============================================================================
// CLASS & MDM SECTION NORMALIZATION
// ============================================================================

const ROMAN_TO_CLASS_NUM_ALL: Record<string, number> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
  IX: 9,
  X: 10,
  XI: 11,
  XII: 12,
};

export function parseClassNumberAny(raw?: string): number | null {
  if (!raw) return null;
  let cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/^CLASS\s+/i, '')
    .replace(/^STD\.?\s+/i, '')
    .replace(/^GRADE\s+/i, '')
    .replace(/(\d+)(ST|ND|RD|TH)\b/i, '$1')
    .trim();
  if (/^\+2\s*(1ST|FIRST|I\b)/i.test(cleaned)) return 11;
  if (/^\+2\s*(2ND|SECOND|II\b)/i.test(cleaned)) return 12;
  cleaned = cleaned.split(/[\s\-_(]/)[0]?.trim() || '';
  if (!cleaned) return null;
  if (/^\d+$/.test(cleaned)) {
    const n = parseInt(cleaned, 10);
    return n >= 1 && n <= 12 ? n : null;
  }
  return ROMAN_TO_CLASS_NUM_ALL[cleaned] ?? null;
}

export function inferSchoolSectionFromClassName(className: string): SchoolSectionId {
  const low = className.toLowerCase();
  if (/bal\s*vatika|balbatika|nursery|lkg|ukg|pre[\s-]*primary/.test(low)) return 'balVatika';
  if (/higher\s*secondary|\+2|11th|12th|class\s*11\b|class\s*12\b|class\s*xi\b|class\s*xii\b/.test(low)) {
    return 'higherSecondary';
  }
  const parsed = parseClassNumberAny(className);
  if (parsed !== null) {
    if (parsed <= 5) return 'primary';
    if (parsed <= 8) return 'upperPrimary';
    if (parsed <= 10) return 'secondary';
    return 'higherSecondary';
  }
  const match = low.match(/\d+/);
  const num = match ? Number(match[0]) : 9;
  if (num <= 5) return 'primary';
  if (num <= 8) return 'upperPrimary';
  if (num <= 10) return 'secondary';
  return 'higherSecondary';
}

export function inferMdmSectionFromClassName(className: string): MdmSectionId | null {
  const schoolSec = inferSchoolSectionFromClassName(className);
  return schoolSec === 'higherSecondary' ? null : schoolSec;
}

/**
 * Generates class/section entries for all selected School Sections and Sub-Sections
 * without any fixed 10-class limit, preserving existing classes and student rosters.
 */
export function buildClassesForSectionsAndSubSections(
  sections: Record<SchoolSectionId, boolean>,
  subSections: string[],
  academicYear: string,
  schoolId?: string,
  existing: OmrClassSection[] = []
): OmrClassSection[] {
  const cleanYear = academicYear.trim() || '2026-27';
  const cleanSubs = normalizeSubSections(subSections);
  const now = new Date().toISOString();

  const existingById = new Map<string, OmrClassSection>();
  const existingByNameSec = new Map<string, OmrClassSection>();
  for (const cls of existing) {
    if (!cls || !cls.id) continue;
    existingById.set(cls.id, cls);
    const key = `${cls.className.trim().toLowerCase()}::${(cls.section.trim() || 'A').toLowerCase()}`;
    existingByNameSec.set(key, cls);
  }

  const nextMap = new Map<string, OmrClassSection>();
  // Keep any existing classes whose school section is still enabled
  for (const cls of existing) {
    if (!cls || !cls.id) continue;
    const sec = inferSchoolSectionFromClassName(cls.className);
    if (sections[sec]) {
      nextMap.set(cls.id, cls);
    }
  }

  // Add missing generated classes for all enabled sections x selected sub-sections
  for (const secMeta of SCHOOL_SECTIONS) {
    if (!sections[secMeta.id]) continue;
    for (const className of secMeta.classNames) {
      for (const sub of cleanSubs) {
        const id = normalizeClassId(className, sub);
        const nameKey = `${className.trim().toLowerCase()}::${sub.toLowerCase()}`;
        const found = existingById.get(id) ?? existingByNameSec.get(nameKey);
        if (found) {
          nextMap.set(found.id, found);
        } else if (!nextMap.has(id)) {
          nextMap.set(id, {
            id,
            schoolId: schoolId || undefined,
            className,
            section: sub,
            academicYear: cleanYear,
            rollDigits: 3,
            students: [],
            createdAt: now,
            updatedAt: now,
          });
        }
      }
    }
  }

  return Array.from(nextMap.values()).sort((a, b) =>
    `${a.className}-${a.section}`.localeCompare(`${b.className}-${b.section}`, undefined, {
      numeric: true,
    })
  );
}

/**
 * Scales an existing EnrolmentBreakdown to match a new total student count
 * while preserving SC/ST/Others Boys/Girls ratios cleanly (zero NaN, exact sum).
 */
export function scaleEnrolmentBreakdown(
  prev: EnrolmentBreakdown,
  targetTotal: number
): EnrolmentBreakdown {
  const cleanTarget = Math.max(0, Math.round(Number.isFinite(targetTotal) ? targetTotal : 0));
  const currentTotal = getTotalEnrolment(prev);
  if (cleanTarget === currentTotal) return prev;
  if (cleanTarget === 0) {
    return { scBoys: 0, scGirls: 0, stBoys: 0, stGirls: 0, othersBoys: 0, othersGirls: 0 };
  }
  if (currentTotal === 0) {
    const boys = Math.ceil(cleanTarget / 2);
    const girls = cleanTarget - boys;
    return { scBoys: 0, scGirls: 0, stBoys: 0, stGirls: 0, othersBoys: boys, othersGirls: girls };
  }

  const keys: Array<keyof EnrolmentBreakdown> = [
    'scBoys',
    'scGirls',
    'stBoys',
    'stGirls',
    'othersBoys',
    'othersGirls',
  ];
  const next: EnrolmentBreakdown = {
    scBoys: 0,
    scGirls: 0,
    stBoys: 0,
    stGirls: 0,
    othersBoys: 0,
    othersGirls: 0,
  };
  let assigned = 0;
  for (const k of keys) {
    const val = Math.floor((prev[k] / currentTotal) * cleanTarget);
    next[k] = val;
    assigned += val;
  }
  let remainder = cleanTarget - assigned;
  const orderByWeight = [...keys].sort((a, b) => prev[b] - prev[a]);
  let i = 0;
  while (remainder > 0) {
    next[orderByWeight[i % orderByWeight.length]] += 1;
    remainder -= 1;
    i += 1;
  }
  return next;
}

/**
 * Derives MDM-eligible enabled sections (Balvatika, Primary, Upper Primary, Secondary)
 * and exact deduplicated enrollment totals from primary School Setup rosters & profile.
 * Higher Secondary (Classes 11-12) is intentionally excluded from MDM.
 */
export function deriveMdmSectionStateFromSchoolSetup(
  rosters: OmrClassSection[],
  profile?: MasterSchoolProfile
): {
  enabledSections: Record<MdmSectionId, boolean>;
  enrolmentTotals: Record<MdmSectionId, number>;
  hasAnyMdmSection: boolean;
} {
  const deduped = new Map<string, OmrClassSection>();
  for (const cls of rosters) {
    if (!cls || !cls.id) continue;
    const prev = deduped.get(cls.id);
    if (!prev || (cls.updatedAt || '') >= (prev.updatedAt || '')) {
      deduped.set(cls.id, cls);
    }
  }

  const enrolmentTotals: Record<MdmSectionId, number> = {
    balVatika: 0,
    primary: 0,
    upperPrimary: 0,
    secondary: 0,
  };
  const enabledSections: Record<MdmSectionId, boolean> = {
    balVatika: false,
    primary: false,
    upperPrimary: false,
    secondary: false,
  };

  if (deduped.size > 0) {
    for (const cls of deduped.values()) {
      const mdmSec = inferMdmSectionFromClassName(cls.className);
      if (!mdmSec) continue; // Higher Secondary (11-12) excluded from MDM
      enabledSections[mdmSec] = true;
      enrolmentTotals[mdmSec] += Array.isArray(cls.students) ? cls.students.length : 0;
    }
  } else if (profile?.enabledSchoolSections) {
    enabledSections.balVatika = Boolean(profile.enabledSchoolSections.balVatika);
    enabledSections.primary = Boolean(profile.enabledSchoolSections.primary);
    enabledSections.upperPrimary = Boolean(profile.enabledSchoolSections.upperPrimary);
    enabledSections.secondary = Boolean(profile.enabledSchoolSections.secondary);
  }

  const hasAnyMdmSection = Object.values(enabledSections).some(Boolean);
  return { enabledSections, enrolmentTotals, hasAnyMdmSection };
}

/**
 * Real-time non-destructive sync from primary School Setup (profile + classes + rosters)
 * into MDM state. Updates ONLY School Name, UDISE, active MDM sections, and enrolment totals,
 * while strictly preserving ALL MDM operational metadata (cook/CCH list, bank account,
 * HM/SMC details, funds, riceStock, laddoo, rates, sectionNorms, page2, daily entries, setupLock).
 * Returns the exact same `prev` reference if nothing changed.
 */
export function syncPrimarySchoolSetupToMdmState(
  prev: MdmStoreState,
  rosters: OmrClassSection[],
  profile?: MasterSchoolProfile
): MdmStoreState {
  const { enabledSections, enrolmentTotals } = deriveMdmSectionStateFromSchoolSetup(
    rosters,
    profile
  );

  // If primary School Setup has neither classes nor explicit section config, leave prev untouched.
  const hasSourceData =
    rosters.length > 0 || Boolean(profile?.enabledSchoolSections && Object.values(profile.enabledSchoolSections).some(Boolean));
  if (!hasSourceData) return prev;

  const mdmKeys: MdmSectionId[] = ['balVatika', 'primary', 'upperPrimary', 'secondary'];
  let changed = false;

  const nextEnabled: Record<MdmSectionId, boolean> = { ...prev.enabledSections };
  for (const key of mdmKeys) {
    if (Boolean(prev.enabledSections[key]) !== enabledSections[key]) {
      nextEnabled[key] = enabledSections[key];
      changed = true;
    }
  }

  const nextEnrolment: Record<MdmSectionId, EnrolmentBreakdown> = { ...prev.enrolment };
  if (rosters.length > 0) {
    for (const key of mdmKeys) {
      const targetTotal = enabledSections[key] ? enrolmentTotals[key] : 0;
      const currentTotal = getTotalEnrolment(prev.enrolment[key]);
      if (targetTotal !== currentTotal) {
        nextEnrolment[key] = scaleEnrolmentBreakdown(prev.enrolment[key], targetTotal);
        changed = true;
      }
    }
  }

  let nextProfile = prev.profile;
  if (profile) {
    const cleanSchoolName = profile.schoolName?.trim();
    const cleanUdise = profile.udiseCode?.trim();
    const nameChanged = Boolean(cleanSchoolName && cleanSchoolName !== prev.profile.schoolName);
    const udiseChanged = Boolean(cleanUdise && cleanUdise !== prev.profile.udiseCode);
    if (nameChanged || udiseChanged) {
      nextProfile = {
        ...prev.profile,
        schoolName: cleanSchoolName || prev.profile.schoolName,
        udiseCode: cleanUdise || prev.profile.udiseCode,
      };
      changed = true;
    }
  }

  if (!changed) return prev;

  return {
    ...prev,
    profile: nextProfile,
    enabledSections: nextEnabled,
    enrolment: nextEnrolment,
  };
}

export function normalizeClassId(className: string, section = 'A'): string {
  const numMatch = className.match(/\d+/);
  const clsPart = numMatch
    ? numMatch[0]
    : className.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'cls';
  const secPart = (section.trim() || 'A').toLowerCase().replace(/[^a-z0-9]+/g, '');
  return `cls-${clsPart}-${secPart || 'a'}`;
}

export function normalizeRollKey(roll: string | undefined): string {
  const raw = String(roll ?? '').trim();
  const digits = raw.replace(/\D/g, '');
  if (!digits) return raw.toLowerCase();
  return String(parseInt(digits, 10));
}

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ============================================================================
// CANONICAL MASTER ROSTER <-> SMART GATE BIDIRECTIONAL RECONCILIATION
// ============================================================================

interface RawSmartGateStudent {
  id: string;
  name: string;
  rollNo: string;
  className: string;
  classSection?: string;
  section: MdmSectionId;
  photoDataUrl: string;
  uploadedPhotoUrl?: string;
  descriptor: number[];
  registeredAt: string;
  parentName?: string;
  parentPhone?: string;
  permanent?: true;
  excludeFromAutoCleanup?: true;
}

function readJsonArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeJsonSafe(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota restrictions
  }
}

/**
 * Mirrors Master Roster student changes into Smart Gate student registry
 * while strictly preserving existing Face Scan descriptors and photos.
 */
export function mirrorMasterRosterToSmartGate(rosters: OmrClassSection[]): void {
  if (isReconciling || typeof window === 'undefined') return;
  isReconciling = true;
  try {
    const existingGate = readJsonArray<RawSmartGateStudent>(SMART_GATE_STUDENTS_KEY);
    const byId = new Map<string, RawSmartGateStudent>();
    const byClassRoll = new Map<string, RawSmartGateStudent>();

    for (const s of existingGate) {
      byId.set(s.id, s);
      const key = `${s.className.trim().toLowerCase()}::${normalizeRollKey(s.rollNo)}`;
      byClassRoll.set(key, s);
    }

    const updatedList: RawSmartGateStudent[] = [...existingGate];
    let changed = false;

    for (const cls of rosters) {
      const mdmSection: MdmSectionId = inferMdmSectionFromClassName(cls.className) ?? 'secondary';
      for (const stu of cls.students) {
        const cleanName = stu.name.trim();
        if (!cleanName) continue;
        const cleanRoll = String(stu.rollNumber || '').trim();
        const key = `${cls.className.trim().toLowerCase()}::${normalizeRollKey(cleanRoll)}`;
        const match = byId.get(stu.id) ?? byClassRoll.get(key);

        if (match) {
          const nextPhone = stu.parentContact?.trim() || match.parentPhone;
          const nextParent = stu.guardianName?.trim() || match.parentName;
          const nextSection = cls.section.trim() || match.classSection || 'A';
          if (
            match.name !== cleanName ||
            match.rollNo !== cleanRoll ||
            match.className !== cls.className.trim() ||
            match.classSection !== nextSection ||
            match.parentPhone !== nextPhone ||
            match.parentName !== nextParent
          ) {
            match.name = cleanName;
            match.rollNo = cleanRoll;
            match.className = cls.className.trim();
            match.classSection = nextSection;
            match.section = mdmSection;
            match.parentPhone = nextPhone;
            match.parentName = nextParent;
            changed = true;
          }
        } else {
          const created: RawSmartGateStudent = {
            id: stu.id || `stu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: cleanName,
            rollNo: cleanRoll || '1',
            className: cls.className.trim(),
            classSection: cls.section.trim() || 'A',
            section: mdmSection,
            photoDataUrl: '',
            descriptor: [],
            registeredAt: new Date().toISOString(),
            parentName: stu.guardianName?.trim() || undefined,
            parentPhone: stu.parentContact?.trim() || undefined,
            permanent: true,
            excludeFromAutoCleanup: true,
          };
          updatedList.push(created);
          byId.set(created.id, created);
          byClassRoll.set(key, created);
          changed = true;
        }
      }
    }

    if (changed) {
      writeJsonSafe(SMART_GATE_STUDENTS_KEY, updatedList.slice(0, 300));
      window.dispatchEvent(new CustomEvent('sahayata-smart-gate-updated'));
    }
  } finally {
    isReconciling = false;
  }
}

/**
 * Mirrors Smart Gate enrolled students & guardian updates back into the
 * canonical Master Class & Student Roster store (creating missing classes cleanly).
 */
export function mirrorSmartGateStudentsToMasterRoster(
  students: Array<{
    id: string;
    name: string;
    rollNo: string;
    className: string;
    classSection?: string;
    parentName?: string;
    parentPhone?: string;
  }>
): void {
  if (isReconciling || typeof window === 'undefined') return;
  isReconciling = true;
  try {
    const rosters = readJsonArray<OmrClassSection>(MASTER_ROSTERS_STORAGE_KEY);
    let changed = false;
    const now = new Date().toISOString();

    for (const s of students) {
      const clsName = (s.className || '').trim();
      const stuName = (s.name || '').trim();
      if (!clsName || !stuName) continue;
      const section = (s.classSection || 'A').trim() || 'A';

      let targetClass = rosters.find(
        (c) =>
          c.className.trim().toLowerCase() === clsName.toLowerCase() &&
          (c.section.trim() || 'A').toLowerCase() === section.toLowerCase()
      );
      if (!targetClass) {
        targetClass = {
          id: normalizeClassId(clsName, section),
          className: clsName,
          section,
          academicYear: '2026-27',
          rollDigits: 3,
          students: [],
          createdAt: now,
          updatedAt: now,
        };
        rosters.push(targetClass);
        changed = true;
      }

      const rollKey = normalizeRollKey(s.rollNo);
      const existingStu = targetClass.students.find(
        (st) => st.id === s.id || (rollKey && normalizeRollKey(st.rollNumber) === rollKey)
      );

      if (existingStu) {
        const nextParent = s.parentName?.trim() || existingStu.guardianName;
        const nextPhone = s.parentPhone?.trim() || existingStu.parentContact;
        if (
          existingStu.name !== stuName ||
          existingStu.guardianName !== nextParent ||
          existingStu.parentContact !== nextPhone
        ) {
          existingStu.name = stuName;
          existingStu.guardianName = nextParent;
          existingStu.parentContact = nextPhone;
          targetClass.updatedAt = now;
          changed = true;
        }
      } else {
        targetClass.students.push({
          id: s.id || `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          rollNumber: String(s.rollNo || targetClass.students.length + 1).trim(),
          name: stuName,
          guardianName: s.parentName?.trim() || undefined,
          parentContact: s.parentPhone?.trim() || undefined,
        });
        targetClass.updatedAt = now;
        changed = true;
      }
    }

    if (changed) {
      rosters.sort((a, b) =>
        `${a.className}-${a.section}`.localeCompare(`${b.className}-${b.section}`, undefined, {
          numeric: true,
        })
      );
      writeJsonSafe(MASTER_ROSTERS_STORAGE_KEY, rosters);
    }
  } finally {
    isReconciling = false;
  }
}

/**
 * Loads the canonical Master Class Rosters strictly deduplicated by unique classId.
 * Does NOT resurrect deleted classes from legacy Smart Gate caches.
 */
export function loadMasterRosters(): OmrClassSection[] {
  const raw = readJsonArray<OmrClassSection>(MASTER_ROSTERS_STORAGE_KEY);
  const byId = new Map<string, OmrClassSection>();
  for (const cls of raw) {
    if (!cls || !cls.id) continue;
    const prev = byId.get(cls.id);
    if (!prev || (cls.updatedAt || '') >= (prev.updatedAt || '')) {
      byId.set(cls.id, cls);
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    `${a.className}-${a.section}`.localeCompare(`${b.className}-${b.section}`, undefined, {
      numeric: true,
    })
  );
}

/**
 * Deprecated no-op: MDM is decoupled from class-level rosters and manages its own
 * active sections and enrollment independently in MDM School Setup.
 */
export function syncMasterRosterCountsToMdm(_rosters: OmrClassSection[]): void {
  // Intentionally decoupled — do not overwrite MDM enabledSections or enrolment.
}

function pruneDeletedClassFromSmartGate(className: string, section: string): void {
  if (typeof window === 'undefined') return;
  const clsLow = className.trim().toLowerCase();
  const secLow = (section.trim() || 'A').toLowerCase();
  const existing = readJsonArray<RawSmartGateStudent>(SMART_GATE_STUDENTS_KEY);
  const filtered = existing.filter(
    (s) =>
      !(
        s.className.trim().toLowerCase() === clsLow &&
        (s.classSection?.trim() || 'A').toLowerCase() === secLow
      )
  );
  if (filtered.length !== existing.length) {
    writeJsonSafe(SMART_GATE_STUDENTS_KEY, filtered);
    window.dispatchEvent(new CustomEvent('sahayata-smart-gate-updated'));
  }
}

function pruneDeletedStudentFromSmartGate(
  studentId: string,
  className: string,
  rollNo: string
): void {
  if (typeof window === 'undefined') return;
  const clsLow = className.trim().toLowerCase();
  const rollKey = normalizeRollKey(rollNo);
  const existing = readJsonArray<RawSmartGateStudent>(SMART_GATE_STUDENTS_KEY);
  const filtered = existing.filter((s) => {
    if (studentId && s.id === studentId) return false;
    if (
      rollKey &&
      s.className.trim().toLowerCase() === clsLow &&
      normalizeRollKey(s.rollNo) === rollKey
    ) {
      return false;
    }
    return true;
  });
  if (filtered.length !== existing.length) {
    writeJsonSafe(SMART_GATE_STUDENTS_KEY, filtered);
    window.dispatchEvent(new CustomEvent('sahayata-smart-gate-updated'));
  }
}

/**
 * Saves Master Class Rosters, syncs bidirectionally to Smart Gate, MDM & backend API,
 * and broadcasts zero-latency updates across all modules and tabs.
 */
export function saveMasterRosters(
  rosters: OmrClassSection[],
  source = 'master-registry'
): OmrClassSection[] {
  const sorted = [...rosters].sort((a, b) =>
    `${a.className}-${a.section}`.localeCompare(`${b.className}-${b.section}`, undefined, {
      numeric: true,
    })
  );
  writeJsonSafe(MASTER_ROSTERS_STORAGE_KEY, sorted);
  mirrorMasterRosterToSmartGate(sorted);

  // Best-effort non-blocking server persistence (offline-first)
  if (typeof fetch !== 'undefined') {
    void fetch('/api/omr/rosters', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rosters: sorted }),
    }).catch(() => {
      // offline cache remains authoritative until reconnect
    });
  }

  broadcastEcosystemSync('roster', { source });
  return sorted;
}

export function upsertMasterClass(input: {
  id?: string;
  schoolId?: string;
  className: string;
  section: string;
  academicYear?: string;
  rollDigits?: 2 | 3 | 4 | 5;
}): OmrClassSection[] {
  const rosters = loadMasterRosters();
  const cleanName = input.className.trim();
  const cleanSec = input.section.trim() || 'A';
  if (!cleanName) return rosters;

  const now = new Date().toISOString();
  const targetId = input.id || normalizeClassId(cleanName, cleanSec);
  const idx = rosters.findIndex(
    (c) =>
      c.id === targetId ||
      (c.className.trim().toLowerCase() === cleanName.toLowerCase() &&
        (c.section.trim() || 'A').toLowerCase() === cleanSec.toLowerCase())
  );

  if (idx >= 0) {
    rosters[idx] = {
      ...rosters[idx],
      schoolId: input.schoolId || rosters[idx].schoolId,
      className: cleanName,
      section: cleanSec,
      academicYear: input.academicYear?.trim() || rosters[idx].academicYear || '2026-27',
      rollDigits: input.rollDigits || rosters[idx].rollDigits || 3,
      updatedAt: now,
    };
  } else {
    rosters.push({
      id: targetId,
      schoolId: input.schoolId,
      className: cleanName,
      section: cleanSec,
      academicYear: input.academicYear?.trim() || '2026-27',
      rollDigits: input.rollDigits || 3,
      students: [],
      createdAt: now,
      updatedAt: now,
    });
  }
  return saveMasterRosters(rosters, 'master-class-upsert');
}

export function deleteMasterClass(classId: string): OmrClassSection[] {
  const current = loadMasterRosters();
  const removed = current.find((c) => c.id === classId);
  const rosters = current.filter((c) => c.id !== classId);
  if (removed) {
    pruneDeletedClassFromSmartGate(removed.className, removed.section || 'A');
  }
  return saveMasterRosters(rosters, 'master-class-delete');
}

export function upsertMasterStudent(
  classId: string,
  student: Omit<OmrRosterStudent, 'id'> & { id?: string }
): OmrClassSection[] {
  const rosters = loadMasterRosters();
  const cls = rosters.find((c) => c.id === classId);
  if (!cls || !student.name.trim()) return rosters;

  const cleanRoll = String(student.rollNumber || cls.students.length + 1).trim();
  const rollKey = normalizeRollKey(cleanRoll);
  const idx = cls.students.findIndex(
    (s) =>
      (student.id && s.id === student.id) ||
      (student.uid && (s.uid === student.uid || s.id === student.uid)) ||
      (rollKey && normalizeRollKey(s.rollNumber) === rollKey)
  );

  const nextStudent: OmrRosterStudent = {
    id: student.id || (idx >= 0 ? cls.students[idx].id : `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
    uid: student.uid || (idx >= 0 ? cls.students[idx].uid : undefined),
    userId: student.userId || student.admissionNo?.trim() || (idx >= 0 ? cls.students[idx].userId : undefined),
    schoolId: student.schoolId || cls.schoolId || (idx >= 0 ? cls.students[idx].schoolId : undefined),
    rollNumber: cleanRoll,
    name: student.name.trim(),
    guardianName: student.guardianName?.trim() || undefined,
    parentContact: student.parentContact?.replace(/[^\d+]/g, '').slice(0, 16) || undefined,
    admissionNo: student.admissionNo?.trim() || student.userId?.trim() || undefined,
  };

  if (idx >= 0) {
    cls.students[idx] = nextStudent;
  } else {
    cls.students.push(nextStudent);
  }
  cls.students.sort((a, b) => {
    const numA = parseInt(String(a.rollNumber || '').replace(/\D/g, ''), 10);
    const numB = parseInt(String(b.rollNumber || '').replace(/\D/g, ''), 10);
    if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) return numA - numB;
    const rollCmp = a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true });
    if (rollCmp !== 0) return rollCmp;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
  cls.updatedAt = new Date().toISOString();

  return saveMasterRosters(rosters, 'master-student-upsert');
}

export function removeMasterStudent(classId: string, studentId: string): OmrClassSection[] {
  const rosters = loadMasterRosters();
  const cls = rosters.find((c) => c.id === classId);
  if (!cls) return rosters;
  const targetStu = cls.students.find((s) => s.id === studentId);
  cls.students = cls.students.filter((s) => s.id !== studentId);
  cls.updatedAt = new Date().toISOString();
  if (targetStu) {
    pruneDeletedStudentFromSmartGate(targetStu.id, cls.className, targetStu.rollNumber);
  }
  return saveMasterRosters(rosters, 'master-student-remove');
}

/**
 * Deprecated no-op: MDM attendance is decoupled from class-level rosters and
 * accepts manual section sub-totals only for sections active in MDM School Setup.
 */
export function syncTodayManualAttendanceToMdm(_records: AttendanceDailyRecord[]): void {
  // Intentionally decoupled — do not overwrite manual MDM section sub-totals.
}

const ROMAN_TO_CLASS_NUM: Record<string, number> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
  IX: 9,
  X: 10,
};

/**
 * Extracts a canonical class number (1..10) from labels such as:
 * "Class X", "Class 10", "Class 10 - A", "10th", "IX-B", "6", "Class VI".
 */
export function parseClassNumber1To10(raw?: string): number | null {
  if (!raw) return null;
  let cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/^CLASS\s+/i, '')
    .replace(/^STD\.?\s+/i, '')
    .replace(/^GRADE\s+/i, '')
    .replace(/(\d+)(ST|ND|RD|TH)\b/i, '$1')
    .trim();
  // Strip trailing section markers like "- A", " A", "(A)"
  cleaned = cleaned.split(/[\s\-_(]/)[0]?.trim() || '';
  if (!cleaned) return null;
  if (/^\d+$/.test(cleaned)) {
    const n = parseInt(cleaned, 10);
    return n >= 1 && n <= 10 ? n : null;
  }
  return ROMAN_TO_CLASS_NUM[cleaned] ?? null;
}

/**
 * Normalizes any Class 1–10 label to exact canonical format: "Class 1" .. "Class 10".
 */
export function normalizeBellClassLabel(raw?: string): string | null {
  const num = parseClassNumber1To10(raw);
  return num ? `Class ${num}` : null;
}

/**
 * Checks whether two class labels refer to the same canonical class (e.g., "Class X" === "Class 10").
 */
export function canonicalClassMatches(a?: string, b?: string): boolean {
  const numA = parseClassNumber1To10(a);
  const numB = parseClassNumber1To10(b);
  if (numA !== null && numB !== null) return numA === numB;
  return (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
}

/**
 * Returns strictly deduplicated canonical classes from Class 1 through Class 10
 * for Smart Bell selectors and Smart TV class binding (zero Roman/Arabic duplicates).
 */
export function getCanonicalClasses1To10(extraClasses: string[] = []): string[] {
  const activeNums = new Set<number>();
  for (let n = 1; n <= 10; n++) {
    activeNums.add(n);
  }
  for (const c of extraClasses) {
    const num = parseClassNumber1To10(c);
    if (num) activeNums.add(num);
  }
  return Array.from(activeNums)
    .sort((a, b) => a - b)
    .map((n) => `Class ${n}`);
}

/**
 * Returns a deduplicated, naturally sorted list of all active school classes
 * combining Master Class Registry, Smart Gate, Timetable Config, and optional extras.
 */
export function getUnifiedSchoolClassNames(extraClasses: string[] = []): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (name: string | undefined) => {
    const clean = (name || '').trim();
    if (!clean) return;
    const low = clean.toLowerCase();
    if (seen.has(low)) return;
    seen.add(low);
    out.push(clean);
  };

  for (const cls of readJsonArray<OmrClassSection>(MASTER_ROSTERS_STORAGE_KEY)) {
    add(cls.className);
  }
  for (const s of readJsonArray<RawSmartGateStudent>(SMART_GATE_STUDENTS_KEY)) {
    add(s.className);
  }
  try {
    const rawTt = localStorage.getItem(TIMETABLE_CONFIG_KEY);
    if (rawTt) {
      const parsed = JSON.parse(rawTt) as { classes?: string[] };
      if (Array.isArray(parsed.classes)) {
        for (const c of parsed.classes) add(c);
      }
    }
  } catch {
    // ignore
  }
  for (const c of extraClasses) add(c);

  return out.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export interface ClassEcosystemStats {
  enrolledCount: number;
  faceScanReadyCount: number;
  todayPresentCount: number;
  omrEvaluatedCount: number;
  subjectiveEvaluatedCount: number;
}

export function getClassEcosystemStats(cls: OmrClassSection): ClassEcosystemStats {
  const cLow = cls.className.trim().toLowerCase();
  const gateStudents = readJsonArray<RawSmartGateStudent>(SMART_GATE_STUDENTS_KEY);
  const matchingGate = gateStudents.filter((s) => s.className.trim().toLowerCase() === cLow);
  const faceScanReadyCount = matchingGate.filter(
    (s) => Array.isArray(s.descriptor) && s.descriptor.length > 0
  ).length;

  const todayIso = getLocalTodayIso();
  const attendanceRecords = readJsonArray<AttendanceDailyRecord>(ATTENDANCE_RECORDS_KEY);
  const todayAtt = attendanceRecords.find(
    (r) => r.date === todayIso && (r.classId === cls.id || r.grade.trim().toLowerCase() === cLow)
  );
  const todayPresentCount = todayAtt ? todayAtt.presentCount + todayAtt.lateCount : 0;

  const omrBatch = readJsonArray<{ className?: string; classId?: string; grade?: string }>(OMR_BATCH_KEY);
  const omrEvaluatedCount = omrBatch.filter(
    (o) =>
      o.classId === cls.id ||
      (o.className || o.grade || '').trim().toLowerCase() === cLow
  ).length;

  const subjEvals = readJsonArray<{ className?: string; grade?: string }>(SUBJECTIVE_EVAL_KEY);
  const subjectiveEvaluatedCount = subjEvals.filter(
    (e) => (e.className || e.grade || '').trim().toLowerCase() === cLow
  ).length;

  return {
    enrolledCount: cls.students.length,
    faceScanReadyCount,
    todayPresentCount,
    omrEvaluatedCount,
    subjectiveEvaluatedCount,
  };
}
