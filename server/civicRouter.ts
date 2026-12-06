import type { Express, Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type CivicCategoryId =
  | 'sanitation'
  | 'roads'
  | 'streetlights'
  | 'water_supply'
  | 'drainage'
  | 'public_safety';

export type CivicLocalityType = 'urban_municipal' | 'rural_panchayat';

export type CivicSeverity = 'low' | 'medium' | 'high' | 'urgent';

export type CivicAuthorityType =
  | 'MUNICIPAL_CORPORATION'
  | 'GRAM_PANCHAYAT'
  | 'UTILITY_BOARD';

export type CivicStatus =
  | 'SUBMITTED'
  | 'ROUTED'
  | 'ACKNOWLEDGED'
  | 'CREW_DISPATCHED'
  | 'IN_PROGRESS'
  | 'RESOLVED';

export interface CivicGeoLocation {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  source: 'gps' | 'manual_district';
  capturedAt: string;
}

export interface CivicAuthorityAssignment {
  authorityId: string;
  authorityName: string;
  authorityNameOr: string;
  authorityType: CivicAuthorityType;
  department: string;
  departmentOr: string;
  officerTitle: string;
  helpline: string;
  slaHours: number;
  slaDeadlineIso: string;
  dispatchChannel: 'LOCAL_AUTHORITY_API_SIM' | 'EXTERNAL_WEBHOOK_API';
  dispatchReceiptId: string;
  dispatchHttpStatus: number;
  routedAt: string;
  routingReason: string;
}

export interface CivicTimelineEvent {
  id: string;
  status: CivicStatus;
  actor: string;
  note: string;
  timestamp: string;
}

export interface CivicReportRecord {
  id: string;
  trackingCode: string;
  category: CivicCategoryId;
  severity: CivicSeverity;
  title: string;
  description: string;
  localityType: CivicLocalityType;
  district: string;
  wardOrPanchayat: string;
  landmark: string;
  reporterName: string;
  reporterPhone: string;
  geo: CivicGeoLocation;
  photoId: string | null;
  photoUrl: string | null;
  photoMimeType: string | null;
  status: CivicStatus;
  assignedCrew: string;
  citizenConfirmedResolution: boolean;
  escalationCount: number;
  authority: CivicAuthorityAssignment;
  timeline: CivicTimelineEvent[];
  createdAt: string;
  updatedAt: string;
}

interface AuthorityDirectoryEntry {
  authorityId: string;
  authorityType: CivicAuthorityType;
  authorityName: string;
  authorityNameOr: string;
  jurisdictionLabel: string;
  helpline: string;
  supportedCategories: CivicCategoryId[];
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'civic-reports-store.json');
const PHOTOS_DIR = path.resolve(DATA_DIR, 'civic-photos');

const VALID_CATEGORIES = new Set<CivicCategoryId>([
  'sanitation',
  'roads',
  'streetlights',
  'water_supply',
  'drainage',
  'public_safety',
]);

const VALID_LOCALITY_TYPES = new Set<CivicLocalityType>([
  'urban_municipal',
  'rural_panchayat',
]);

const VALID_SEVERITIES = new Set<CivicSeverity>(['low', 'medium', 'high', 'urgent']);

const VALID_STATUSES = new Set<CivicStatus>([
  'SUBMITTED',
  'ROUTED',
  'ACKNOWLEDGED',
  'CREW_DISPATCHED',
  'IN_PROGRESS',
  'RESOLVED',
]);

const STATUS_SEQUENCE: CivicStatus[] = [
  'SUBMITTED',
  'ROUTED',
  'ACKNOWLEDGED',
  'CREW_DISPATCHED',
  'IN_PROGRESS',
  'RESOLVED',
];

const ALLOWED_IMAGE_MIMES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_STORED_REPORTS = 150;

const ODISHA_MUNICIPAL_BODIES: Record<
  string,
  { id: string; name: string; nameOr: string; helpline: string }
> = {
  Khordha: {
    id: 'bmc-odisha',
    name: 'Bhubaneswar Municipal Corporation (BMC)',
    nameOr: 'ଭୁବନେଶ୍ୱର ମହାନଗର ନିଗମ (BMC)',
    helpline: '1929',
  },
  Cuttack: {
    id: 'cmc-odisha',
    name: 'Cuttack Municipal Corporation (CMC)',
    nameOr: 'କଟକ ମହାନଗର ନିଗମ (CMC)',
    helpline: '1800-345-8289',
  },
  Ganjam: {
    id: 'bemc-odisha',
    name: 'Berhampur Municipal Corporation (BeMC)',
    nameOr: 'ବ୍ରହ୍ମପୁର ମହାନଗର ନିଗମ (BeMC)',
    helpline: '1800-345-6774',
  },
  Sambalpur: {
    id: 'smc-odisha',
    name: 'Sambalpur Municipal Corporation (SMC)',
    nameOr: 'ସମ୍ବଲପୁର ମହାନଗର ନିଗମ (SMC)',
    helpline: '0663-2403435',
  },
  Sundargarh: {
    id: 'rmc-odisha',
    name: 'Rourkela Municipal Corporation (RMC)',
    nameOr: 'ରାଉରକେଲା ମହାନଗର ନିଗମ (RMC)',
    helpline: '1800-345-6724',
  },
  Puri: {
    id: 'puri-municipality',
    name: 'Puri Municipality',
    nameOr: 'ପୁରୀ ପୌରପାଳିକା',
    helpline: '06752-222051',
  },
  Balasore: {
    id: 'balasore-municipality',
    name: 'Balasore Municipality',
    nameOr: 'ବାଲେଶ୍ୱର ପୌରପାଳିକା',
    helpline: '06782-262041',
  },
  Subarnapur: {
    id: 'sonepur-municipality',
    name: 'Sonepur Municipality (Subarnapur)',
    nameOr: 'ସୋନପୁର ପୌରପାଳିକା (ସୁବର୍ଣ୍ଣପୁର)',
    helpline: '06654-220232',
  },
};

const TPCODL_BOARD = {
  id: 'tpcodl-utility',
  name: 'TPCODL Electricity & Streetlight Utility Board',
  nameOr: 'TPCODL ବିଦ୍ୟୁତ୍ ଓ ଷ୍ଟ୍ରିଟ୍‌ଲାଇଟ୍ ବୋର୍ଡ',
  helpline: '1912',
};

const TPNODL_BOARD = {
  id: 'tpnodl-utility',
  name: 'TPNODL North Odisha Power Utility Board',
  nameOr: 'TPNODL ଉତ୍ତର ଓଡ଼ିଶା ବିଦ୍ୟୁତ୍ ବୋର୍ଡ',
  helpline: '1912',
};

const TPSODL_BOARD = {
  id: 'tpsodl-utility',
  name: 'TPSODL South Odisha Power Utility Board',
  nameOr: 'TPSODL ଦକ୍ଷିଣ ଓଡ଼ିଶା ବିଦ୍ୟୁତ୍ ବୋର୍ଡ',
  helpline: '1912',
};

const TPWODL_BOARD = {
  id: 'tpwodl-utility',
  name: 'TPWODL West Odisha Power Utility Board',
  nameOr: 'TPWODL ପଶ୍ଚିମ ଓଡ଼ିଶା ବିଦ୍ୟୁତ୍ ବୋର୍ଡ',
  helpline: '1912',
};

const ODISHA_DISCOM_BY_DISTRICT: Record<
  string,
  { id: string; name: string; nameOr: string; helpline: string }
> = {
  Angul: TPCODL_BOARD,
  Balangir: TPWODL_BOARD,
  Bolangir: TPWODL_BOARD,
  Balasore: TPNODL_BOARD,
  Bargarh: TPWODL_BOARD,
  Bhadrak: TPNODL_BOARD,
  Boudh: TPSODL_BOARD,
  Cuttack: TPCODL_BOARD,
  Deogarh: TPWODL_BOARD,
  Dhenkanal: TPCODL_BOARD,
  Gajapati: TPSODL_BOARD,
  Ganjam: TPSODL_BOARD,
  Jagatsinghpur: TPCODL_BOARD,
  Jajpur: TPNODL_BOARD,
  Jharsuguda: TPWODL_BOARD,
  Kalahandi: TPWODL_BOARD,
  Kandhamal: TPSODL_BOARD,
  Kendrapara: TPCODL_BOARD,
  Keonjhar: TPNODL_BOARD,
  Khordha: TPCODL_BOARD,
  Koraput: TPSODL_BOARD,
  Malkangiri: TPSODL_BOARD,
  Mayurbhanj: TPNODL_BOARD,
  Nabarangpur: TPSODL_BOARD,
  Nayagarh: TPCODL_BOARD,
  Nuapada: TPWODL_BOARD,
  Puri: TPCODL_BOARD,
  Rayagada: TPSODL_BOARD,
  Sambalpur: TPWODL_BOARD,
  Subarnapur: TPWODL_BOARD,
  Sundargarh: TPWODL_BOARD,
};

const AUTHORITY_DIRECTORY: AuthorityDirectoryEntry[] = [
  {
    authorityId: 'bmc-odisha',
    authorityType: 'MUNICIPAL_CORPORATION',
    authorityName: 'Bhubaneswar Municipal Corporation (BMC)',
    authorityNameOr: 'ଭୁବନେଶ୍ୱର ମହାନଗର ନିଗମ (BMC)',
    jurisdictionLabel: 'Khordha Urban Wards 1–67',
    helpline: '1929',
    supportedCategories: ['sanitation', 'roads', 'drainage', 'public_safety'],
  },
  {
    authorityId: 'cmc-odisha',
    authorityType: 'MUNICIPAL_CORPORATION',
    authorityName: 'Cuttack Municipal Corporation (CMC)',
    authorityNameOr: 'କଟକ ମହାନଗର ନିଗମ (CMC)',
    jurisdictionLabel: 'Cuttack Urban Wards 1–59',
    helpline: '1800-345-8289',
    supportedCategories: ['sanitation', 'roads', 'drainage', 'public_safety'],
  },
  {
    authorityId: 'odisha-panchayat-raj',
    authorityType: 'GRAM_PANCHAYAT',
    authorityName: 'District Panchayat Samiti & Gram Panchayat Cell',
    authorityNameOr: 'ପଞ୍ଚାୟତ ସମିତି ଓ ଗ୍ରାମ ପଞ୍ଚାୟତ ସେଲ୍',
    jurisdictionLabel: 'Rural Gram Panchayats across Odisha Districts',
    helpline: '1800-345-6770',
    supportedCategories: ['sanitation', 'roads', 'drainage', 'public_safety'],
  },
  {
    authorityId: 'tpcodl-utility',
    authorityType: 'UTILITY_BOARD',
    authorityName: 'TPCODL / TPNODL / TPSODL / TPWODL Power Boards',
    authorityNameOr: 'ଓଡ଼ିଶା ବିଦ୍ୟୁତ୍ ଓ ଷ୍ଟ୍ରିଟ୍‌ଲାଇଟ୍ ବୋର୍ଡ',
    jurisdictionLabel: 'Statewide Streetlight & Feeder Fault Operations',
    helpline: '1912',
    supportedCategories: ['streetlights'],
  },
  {
    authorityId: 'watco-rwss-utility',
    authorityType: 'UTILITY_BOARD',
    authorityName: 'WATCO Urban & RWSS Rural Water Utility Board',
    authorityNameOr: 'WATCO ସହରୀ ଓ RWSS ଗ୍ରାମୀଣ ଜଳ ଯୋଗାଣ ବୋର୍ଡ',
    jurisdictionLabel: '24x7 Drink-From-Tap & Rural Piped Water Network',
    helpline: '1800-345-6783',
    supportedCategories: ['water_supply'],
  },
];

let reportsStore: CivicReportRecord[] = [];
let storeInitialized = false;
const sseClients = new Set<Response>();

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isValidPhotoId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{8,64}$/.test(id);
}

function isValidReportId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{4,64}$/.test(id);
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4Match) return false;
  const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

function getSafeExternalWebhookUrl(): string | null {
  const raw = (process.env.CIVIC_AUTHORITY_WEBHOOK_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    if (isPrivateOrLocalHostname(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function resolveAuthorityRouting(params: {
  category: CivicCategoryId;
  localityType: CivicLocalityType;
  district: string;
  wardOrPanchayat: string;
  severity: CivicSeverity;
  nowIso: string;
}): CivicAuthorityAssignment {
  const { category, localityType, district, wardOrPanchayat, severity, nowIso } = params;

  const baseSlaMap: Record<CivicSeverity, number> = {
    urgent: 6,
    high: 18,
    medium: 48,
    low: 72,
  };
  const slaHours = baseSlaMap[severity] ?? 48;
  const slaDeadlineIso = new Date(
    new Date(nowIso).getTime() + slaHours * 3600 * 1000
  ).toISOString();

  const receiptCode = `DSP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  // 1. Utility Board routing for Streetlights & Water Supply
  if (category === 'streetlights') {
    const discom = ODISHA_DISCOM_BY_DISTRICT[district] || {
      id: 'tpcodl-utility',
      name: `${district} Power & Streetlight Utility Board`,
      nameOr: `${district} ବିଦ୍ୟୁତ୍ ଓ ଷ୍ଟ୍ରିଟ୍‌ଲାଇଟ୍ ବୋର୍ଡ`,
      helpline: '1912',
    };
    return {
      authorityId: discom.id,
      authorityName: discom.name,
      authorityNameOr: discom.nameOr,
      authorityType: 'UTILITY_BOARD',
      department: 'Streetlight & Feeder Maintenance Cell',
      departmentOr: 'ଷ୍ଟ୍ରିଟ୍‌ଲାଇଟ୍ ଓ ଫିଡର୍ ରକ୍ଷଣାବେକ୍ଷଣ ସେଲ୍',
      officerTitle: 'Junior Electrical Engineer (Utility Desk)',
      helpline: discom.helpline,
      slaHours,
      slaDeadlineIso,
      dispatchChannel: 'LOCAL_AUTHORITY_API_SIM',
      dispatchReceiptId: receiptCode,
      dispatchHttpStatus: 202,
      routedAt: nowIso,
      routingReason: `Auto-routed streetlight/power fault in ${district} (${wardOrPanchayat || 'Local Zone'}) to regional DISCOM Utility Board.`,
    };
  }

  if (category === 'water_supply') {
    const isUrban = localityType === 'urban_municipal';
    return {
      authorityId: isUrban ? 'watco-urban-utility' : 'rwss-rural-utility',
      authorityName: isUrban
        ? `WATCO Urban Water Utility Board (${district})`
        : `RWSS Rural Water Supply & Sanitation Board (${district})`,
      authorityNameOr: isUrban
        ? `WATCO ସହରୀ ଜଳ ଯୋଗାଣ ବୋର୍ଡ (${district})`
        : `RWSS ଗ୍ରାମୀଣ ଜଳ ଯୋଗାଣ ବୋର୍ଡ (${district})`,
      authorityType: 'UTILITY_BOARD',
      department: isUrban ? 'Urban Pipeline & Leak Response Unit' : 'Rural Piped Water & Tube-Well Cell',
      departmentOr: isUrban ? 'ସହରୀ ପାଇପଲାଇନ୍ ମରାମତି ୟୁନିଟ୍' : 'ଗ୍ରାମୀଣ ଜଳ ଯୋଗାଣ ଓ ନଳକୂପ ସେଲ୍',
      officerTitle: 'Assistant Executive Engineer (Water Utility)',
      helpline: '1800-345-6783',
      slaHours,
      slaDeadlineIso,
      dispatchChannel: 'LOCAL_AUTHORITY_API_SIM',
      dispatchReceiptId: receiptCode,
      dispatchHttpStatus: 202,
      routedAt: nowIso,
      routingReason: `Auto-routed ${isUrban ? 'urban' : 'rural'} water supply grievance to ${isUrban ? 'WATCO' : 'RWSS'} Utility Board.`,
    };
  }

  // 2. Rural Gram Panchayat routing
  if (localityType === 'rural_panchayat') {
    const gpName = wardOrPanchayat ? `${wardOrPanchayat} Gram Panchayat` : `${district} Gram Panchayat Cell`;
    const deptByCategory: Record<CivicCategoryId, { en: string; or: string; officer: string }> = {
      sanitation: {
        en: 'Swachh Bharat Gramin & Waste Unit',
        or: 'ସ୍ୱଚ୍ଛ ଭାରତ ଗ୍ରାମୀଣ ଓ ପରିମଳ ୟୁନିଟ୍',
        officer: 'Panchayat Executive Officer (PEO)',
      },
      roads: {
        en: 'Rural Works & Panchayat Road Wing',
        or: 'ଗ୍ରାମ୍ୟ ଉନ୍ନୟନ ଓ ପଞ୍ଚାୟତ ରାସ୍ତା ବିଭାଗ',
        officer: 'Block Assistant Engineer (RD/PR)',
      },
      drainage: {
        en: 'Village Drainage & Storm-Water Cell',
        or: 'ଗ୍ରାମ୍ୟ ନାଳ ଓ ଜଳ ନିଷ୍କାସନ ସେଲ୍',
        officer: 'Panchayat Technical Assistant',
      },
      public_safety: {
        en: 'Panchayat Samiti Civic Safety Desk',
        or: 'ପଞ୍ଚାୟତ ସମିତି ନାଗରିକ ସୁରକ୍ଷା ଡେସ୍କ',
        officer: 'Block Development Officer (BDO) Desk',
      },
      streetlights: {
        en: 'Panchayat Streetlight Cell',
        or: 'ପଞ୍ଚାୟତ ଷ୍ଟ୍ରିଟ୍‌ଲାଇଟ୍ ସେଲ୍',
        officer: 'Panchayat Executive Officer (PEO)',
      },
      water_supply: {
        en: 'Rural Water Cell',
        or: 'ଗ୍ରାମୀଣ ଜଳ ସେଲ୍',
        officer: 'RWSS Junior Engineer',
      },
    };
    const dept = deptByCategory[category];
    return {
      authorityId: `gp-${district.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      authorityName: `${gpName} & ${district} Panchayat Samiti`,
      authorityNameOr: `${wardOrPanchayat || district} ଗ୍ରାମ ପଞ୍ଚାୟତ ଓ ପଞ୍ଚାୟତ ସମିତି`,
      authorityType: 'GRAM_PANCHAYAT',
      department: dept.en,
      departmentOr: dept.or,
      officerTitle: dept.officer,
      helpline: '1800-345-6770',
      slaHours,
      slaDeadlineIso,
      dispatchChannel: 'LOCAL_AUTHORITY_API_SIM',
      dispatchReceiptId: receiptCode,
      dispatchHttpStatus: 202,
      routedAt: nowIso,
      routingReason: `Auto-routed rural ${category.replace('_', ' ')} report to ${gpName} under ${district} Panchayat Samiti.`,
    };
  }

  // 3. Urban Municipal Corporation / Municipality routing
  const municipal = ODISHA_MUNICIPAL_BODIES[district] || {
    id: `ulb-${district.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name: `${district} Municipality (ULB)`,
    nameOr: `${district} ପୌରପାଳିକା (ULB)`,
    helpline: '1929',
  };

  const urbanDept: Record<CivicCategoryId, { en: string; or: string; officer: string }> = {
    sanitation: {
      en: 'Sanitation & Solid Waste Management Wing',
      or: 'ପରିମଳ ଓ ବର୍ଜ୍ୟବସ୍ତୁ ପରିଚାଳନା ବିଭାଗ',
      officer: 'Sanitary Inspector (Ward Zone)',
    },
    roads: {
      en: 'Municipal Civil Engineering & Roads Division',
      or: 'ପୌର ସିଭିଲ୍ ଇଞ୍ଜିନିୟରିଂ ଓ ରାସ୍ତା ବିଭାଗ',
      officer: 'Municipal Assistant Engineer (Roads)',
    },
    drainage: {
      en: 'Storm-Water & Urban Drainage Division',
      or: 'ବର୍ଷାଜଳ ଓ ସହରୀ ନାଳ ନିଷ୍କାସନ ବିଭାଗ',
      officer: 'Drainage Division Engineer',
    },
    public_safety: {
      en: 'Civic Enforcement & Public Safety Cell',
      or: 'ନାଗରିକ ସୁରକ୍ଷା ଓ ପ୍ରବର୍ତ୍ତନ ସେଲ୍',
      officer: 'Zonal Deputy Commissioner Desk',
    },
    streetlights: {
      en: 'Municipal Electrical Wing',
      or: 'ପୌର ବିଦ୍ୟୁତ୍ ବିଭାଗ',
      officer: 'Electrical Engineer',
    },
    water_supply: {
      en: 'Municipal Water Wing',
      or: 'ପୌର ଜଳ ବିଭାଗ',
      officer: 'Water Works Engineer',
    },
  };
  const dept = urbanDept[category];

  return {
    authorityId: municipal.id,
    authorityName: municipal.name,
    authorityNameOr: municipal.nameOr,
    authorityType: 'MUNICIPAL_CORPORATION',
    department: dept.en,
    departmentOr: dept.or,
    officerTitle: dept.officer,
    helpline: municipal.helpline,
    slaHours,
    slaDeadlineIso,
    dispatchChannel: 'LOCAL_AUTHORITY_API_SIM',
    dispatchReceiptId: receiptCode,
    dispatchHttpStatus: 202,
    routedAt: nowIso,
    routingReason: `Auto-routed urban ${category.replace('_', ' ')} grievance in ${wardOrPanchayat || district} to ${municipal.name}.`,
  };
}

function buildSeedReports(): CivicReportRecord[] {
  const now = Date.now();
  const t1 = new Date(now - 5 * 3600 * 1000).toISOString();
  const t1Ack = new Date(now - 3.5 * 3600 * 1000).toISOString();
  const t1Crew = new Date(now - 1.2 * 3600 * 1000).toISOString();

  const t2 = new Date(now - 14 * 3600 * 1000).toISOString();
  const t2Ack = new Date(now - 11 * 3600 * 1000).toISOString();
  const t2Prog = new Date(now - 4 * 3600 * 1000).toISOString();

  const t3 = new Date(now - 26 * 3600 * 1000).toISOString();
  const t3Res = new Date(now - 6 * 3600 * 1000).toISOString();

  const auth1 = resolveAuthorityRouting({
    category: 'sanitation',
    localityType: 'urban_municipal',
    district: 'Khordha',
    wardOrPanchayat: 'Ward 24, Saheed Nagar',
    severity: 'high',
    nowIso: t1,
  });

  const auth2 = resolveAuthorityRouting({
    category: 'streetlights',
    localityType: 'rural_panchayat',
    district: 'Cuttack',
    wardOrPanchayat: 'Niali Gram Panchayat',
    severity: 'medium',
    nowIso: t2,
  });

  const auth3 = resolveAuthorityRouting({
    category: 'roads',
    localityType: 'rural_panchayat',
    district: 'Puri',
    wardOrPanchayat: 'Pipili Block — Teisipur GP',
    severity: 'high',
    nowIso: t3,
  });

  return [
    {
      id: 'civic-seed-bmc-01',
      trackingCode: 'CIV-2026-8421',
      category: 'sanitation',
      severity: 'high',
      title: 'Overflowing community waste bin near market lane',
      description:
        'Garbage collection point beside the vegetable market lane has been overflowing for 48 hours, blocking pedestrian access and causing foul odor.',
      localityType: 'urban_municipal',
      district: 'Khordha',
      wardOrPanchayat: 'Ward 24, Saheed Nagar',
      landmark: 'Near Saheed Nagar Daily Market Gate 2',
      reporterName: 'Subhashree Mohanty',
      reporterPhone: '98610-XXXXX',
      geo: {
        latitude: 20.2909,
        longitude: 85.8456,
        accuracyMeters: 14,
        source: 'gps',
        capturedAt: t1,
      },
      photoId: null,
      photoUrl: null,
      photoMimeType: null,
      status: 'CREW_DISPATCHED',
      assignedCrew: 'BMC Swachhata Compactor Unit #09',
      citizenConfirmedResolution: false,
      escalationCount: 0,
      authority: auth1,
      timeline: [
        {
          id: 'ev-1a',
          status: 'SUBMITTED',
          actor: 'Citizen Portal',
          note: 'Geo-tagged grievance submitted with locality coordinates.',
          timestamp: t1,
        },
        {
          id: 'ev-1b',
          status: 'ROUTED',
          actor: 'Sahayata Routing Engine',
          note: `Dispatched to ${auth1.authorityName} (${auth1.dispatchReceiptId}).`,
          timestamp: t1,
        },
        {
          id: 'ev-1c',
          status: 'ACKNOWLEDGED',
          actor: auth1.officerTitle,
          note: 'Verified ward boundary and queued for afternoon lifting shift.',
          timestamp: t1Ack,
        },
        {
          id: 'ev-1d',
          status: 'CREW_DISPATCHED',
          actor: auth1.officerTitle,
          note: 'Assigned BMC Swachhata Compactor Unit #09. ETA 45 minutes.',
          timestamp: t1Crew,
        },
      ],
      createdAt: t1,
      updatedAt: t1Crew,
    },
    {
      id: 'civic-seed-tpcodl-02',
      trackingCode: 'CIV-2026-8394',
      category: 'streetlights',
      severity: 'medium',
      title: 'Four consecutive LED streetlights out on school approach road',
      description:
        'Poles #14 to #17 along the High School road have been dark since yesterday evening after a feeder trip.',
      localityType: 'rural_panchayat',
      district: 'Cuttack',
      wardOrPanchayat: 'Niali Gram Panchayat',
      landmark: 'Niali Nodal High School Crossing',
      reporterName: 'Ramesh Chandra Panda',
      reporterPhone: '94370-XXXXX',
      geo: {
        latitude: 20.1432,
        longitude: 86.0581,
        accuracyMeters: 22,
        source: 'gps',
        capturedAt: t2,
      },
      photoId: null,
      photoUrl: null,
      photoMimeType: null,
      status: 'IN_PROGRESS',
      assignedCrew: 'TPCODL Line Fault Van C-12',
      citizenConfirmedResolution: false,
      escalationCount: 0,
      authority: auth2,
      timeline: [
        {
          id: 'ev-2a',
          status: 'SUBMITTED',
          actor: 'Citizen Portal',
          note: 'Geo-tagged streetlight outage report logged.',
          timestamp: t2,
        },
        {
          id: 'ev-2b',
          status: 'ROUTED',
          actor: 'Sahayata Routing Engine',
          note: `Routed directly to ${auth2.authorityName} (${auth2.dispatchReceiptId}).`,
          timestamp: t2,
        },
        {
          id: 'ev-2c',
          status: 'ACKNOWLEDGED',
          actor: auth2.officerTitle,
          note: 'Feeder timer fault detected; replacement LED drivers issued from store.',
          timestamp: t2Ack,
        },
        {
          id: 'ev-2d',
          status: 'IN_PROGRESS',
          actor: 'TPCODL Line Fault Van C-12',
          note: 'Technicians on site replacing relay switch and testing pole phase.',
          timestamp: t2Prog,
        },
      ],
      createdAt: t2,
      updatedAt: t2Prog,
    },
    {
      id: 'civic-seed-gp-03',
      trackingCode: 'CIV-2026-8312',
      category: 'roads',
      severity: 'high',
      title: 'Deep water-filled pothole near primary health centre culvert',
      description:
        'Culvert edge eroded after heavy rain creating a hazard for ambulances and two-wheelers.',
      localityType: 'rural_panchayat',
      district: 'Puri',
      wardOrPanchayat: 'Pipili Block — Teisipur GP',
      landmark: 'Teisipur PHC Main Culvert',
      reporterName: 'Prakash Sahoo',
      reporterPhone: '70081-XXXXX',
      geo: {
        latitude: 20.1118,
        longitude: 85.8314,
        accuracyMeters: 18,
        source: 'gps',
        capturedAt: t3,
      },
      photoId: null,
      photoUrl: null,
      photoMimeType: null,
      status: 'RESOLVED',
      assignedCrew: 'Block Rural Works Patch Team #04',
      citizenConfirmedResolution: true,
      escalationCount: 0,
      authority: auth3,
      timeline: [
        {
          id: 'ev-3a',
          status: 'SUBMITTED',
          actor: 'Citizen Portal',
          note: 'Geo-tagged road damage report submitted.',
          timestamp: t3,
        },
        {
          id: 'ev-3b',
          status: 'ROUTED',
          actor: 'Sahayata Routing Engine',
          note: `Dispatched to ${auth3.authorityName} (${auth3.dispatchReceiptId}).`,
          timestamp: t3,
        },
        {
          id: 'ev-3c',
          status: 'RESOLVED',
          actor: auth3.officerTitle,
          note: 'Culvert shoulder filled with compacted stone aggregate and cold-mix bitumen. Verified clear.',
          timestamp: t3Res,
        },
      ],
      createdAt: t3,
      updatedAt: t3Res,
    },
  ];
}

async function ensureStoreLoaded(): Promise<void> {
  if (storeInitialized) return;
  storeInitialized = true;
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.mkdir(PHOTOS_DIR, { recursive: true });
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      reportsStore = parsed as CivicReportRecord[];
      return;
    }
  } catch {
    // Seed initial realistic Odisha civic records on first boot
  }
  reportsStore = buildSeedReports();
  await persistStore();
}

async function persistStore(): Promise<void> {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const trimmed = reportsStore.slice(0, MAX_STORED_REPORTS);
    await fs.writeFile(STORE_PATH, JSON.stringify(trimmed, null, 2), 'utf8');
  } catch (err) {
    console.warn('[CivicRouter] Could not persist civic store:', err);
  }
}

function broadcastSseEvent(eventType: string, payload: unknown): void {
  const frame = `event: ${eventType}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

async function saveValidatedPhoto(
  photoDataUrl: string
): Promise<{ photoId: string; photoUrl: string; mimeType: string } | null> {
  const match = photoDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error('Only JPEG, PNG, or WebP photo uploads are accepted.');
  }
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const ext = ALLOWED_IMAGE_MIMES[rawMime];
  if (!ext) {
    throw new Error('Unsupported photo format.');
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_PHOTO_BYTES) {
    throw new Error('Photo must be smaller than 2 MB.');
  }

  await fs.mkdir(PHOTOS_DIR, { recursive: true });
  const photoId = `civ_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
  const filename = `${photoId}${ext}`;
  const targetPath = path.resolve(PHOTOS_DIR, filename);
  if (!targetPath.startsWith(PHOTOS_DIR + path.sep)) {
    throw new Error('Invalid storage path.');
  }

  await fs.writeFile(targetPath, buffer);
  return {
    photoId,
    photoUrl: `/api/civic/photos/${photoId}`,
    mimeType,
  };
}

async function dispatchToOptionalExternalWebhook(
  report: CivicReportRecord
): Promise<{ dispatched: boolean; status: number }> {
  const webhookUrl = getSafeExternalWebhookUrl();
  if (!webhookUrl) {
    return { dispatched: false, status: 202 };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'SahayataHub-CivicRouter/1.0',
      },
      body: JSON.stringify({
        service_request_id: report.trackingCode,
        category: report.category,
        severity: report.severity,
        title: report.title,
        description: report.description,
        district: report.district,
        ward_or_panchayat: report.wardOrPanchayat,
        lat: report.geo.latitude,
        long: report.geo.longitude,
        authority_id: report.authority.authorityId,
        authority_name: report.authority.authorityName,
        requested_datetime: report.createdAt,
      }),
      signal: controller.signal,
    });
    return { dispatched: resp.ok, status: resp.status };
  } catch {
    return { dispatched: false, status: 202 };
  } finally {
    clearTimeout(timeout);
  }
}

export function registerCivicRouterRoutes(app: Express): void {
  // 1. Directory of Local Authorities & Routing Queue Metrics
  app.get('/api/civic/authorities', async (_req: Request, res: Response) => {
    await ensureStoreLoaded();
    const byType = {
      MUNICIPAL_CORPORATION: 0,
      GRAM_PANCHAYAT: 0,
      UTILITY_BOARD: 0,
    };
    for (const r of reportsStore) {
      byType[r.authority.authorityType] = (byType[r.authority.authorityType] || 0) + 1;
    }
    res.json({
      authorities: AUTHORITY_DIRECTORY,
      webhookConfigured: Boolean(getSafeExternalWebhookUrl()),
      countsByAuthorityType: byType,
      totalReports: reportsStore.length,
    });
  });

  // 2. List all Civic Issue Reports
  app.get('/api/civic/reports', async (req: Request, res: Response) => {
    await ensureStoreLoaded();
    const authorityType = clampString(req.query.authorityType, 40);
    const status = clampString(req.query.status, 30);
    const category = clampString(req.query.category, 30);

    let list = [...reportsStore];
    if (authorityType && authorityType !== 'ALL') {
      list = list.filter((r) => r.authority.authorityType === authorityType);
    }
    if (status && status !== 'ALL') {
      list = list.filter((r) => r.status === status);
    }
    if (category && category !== 'ALL') {
      list = list.filter((r) => r.category === category);
    }
    res.json({
      reports: list,
      total: list.length,
      webhookConfigured: Boolean(getSafeExternalWebhookUrl()),
    });
  });

  // 3. Real-Time SSE Stream for Grievance Status Updates
  app.get('/api/civic/stream', async (req: Request, res: Response) => {
    await ensureStoreLoaded();
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    sseClients.add(res);
    res.write(
      `event: connected\ndata: ${JSON.stringify({
        connectedAt: new Date().toISOString(),
        reportCount: reportsStore.length,
      })}\n\n`
    );

    const heartbeat = setInterval(() => {
      try {
        res.write(`: keepalive ${Date.now()}\n\n`);
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // 4. Submit Geo-Tagged Civic Issue Report & Auto-Route to Relevant Authority
  app.post('/api/civic/reports', async (req: Request, res: Response) => {
    try {
      await ensureStoreLoaded();
      const body = (req.body || {}) as Record<string, unknown>;

      const category = clampString(body.category, 32) as CivicCategoryId;
      if (!VALID_CATEGORIES.has(category)) {
        return res.status(400).json({ error: 'Invalid civic issue category.' });
      }

      const localityType = (clampString(body.localityType, 32) || 'urban_municipal') as CivicLocalityType;
      if (!VALID_LOCALITY_TYPES.has(localityType)) {
        return res.status(400).json({ error: 'Invalid locality type.' });
      }

      const severity = (clampString(body.severity, 20) || 'medium') as CivicSeverity;
      if (!VALID_SEVERITIES.has(severity)) {
        return res.status(400).json({ error: 'Invalid severity level.' });
      }

      const title = clampString(body.title, 140);
      const description = clampString(body.description, 1000);
      const district = clampString(body.district, 60) || 'Khordha';
      const wardOrPanchayat = clampString(body.wardOrPanchayat, 100);
      const landmark = clampString(body.landmark, 120);
      const reporterName = clampString(body.reporterName, 80) || 'Citizen Reporter';
      const reporterPhone = clampString(body.reporterPhone, 24);

      if (title.length < 4) {
        return res.status(400).json({ error: 'Please provide a brief issue title (at least 4 characters).' });
      }
      if (description.length < 10) {
        return res.status(400).json({ error: 'Please describe the civic issue in at least 10 characters.' });
      }

      const rawGeo = (body.geo || {}) as Record<string, unknown>;
      const latitude = Number(rawGeo.latitude);
      const longitude = Number(rawGeo.longitude);
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        return res.status(400).json({ error: 'Valid GPS coordinates are required for geo-tagged reporting.' });
      }
      const accuracyMeters =
        rawGeo.accuracyMeters !== null &&
        rawGeo.accuracyMeters !== undefined &&
        Number.isFinite(Number(rawGeo.accuracyMeters))
          ? Math.max(0, Math.min(50000, Math.round(Number(rawGeo.accuracyMeters))))
          : null;
      const geoSource = rawGeo.source === 'gps' ? 'gps' : 'manual_district';
      const nowIso = new Date().toISOString();
      const capturedAt = clampString(rawGeo.capturedAt, 40) || nowIso;

      let savedPhoto: { photoId: string; photoUrl: string; mimeType: string } | null = null;
      if (typeof body.photoDataUrl === 'string' && body.photoDataUrl.trim().length > 0) {
        savedPhoto = await saveValidatedPhoto(body.photoDataUrl.trim());
      }

      const authority = resolveAuthorityRouting({
        category,
        localityType,
        district,
        wardOrPanchayat,
        severity,
        nowIso,
      });

      const id = `civ_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
      const trackingCode = `CIV-${new Date().getFullYear()}-${String(1000 + crypto.randomInt(0, 9000))}`;

      const report: CivicReportRecord = {
        id,
        trackingCode,
        category,
        severity,
        title,
        description,
        localityType,
        district,
        wardOrPanchayat: wardOrPanchayat || (localityType === 'urban_municipal' ? 'Central Ward' : 'Main Gram Panchayat'),
        landmark,
        reporterName,
        reporterPhone,
        geo: {
          latitude: Number(latitude.toFixed(6)),
          longitude: Number(longitude.toFixed(6)),
          accuracyMeters,
          source: geoSource,
          capturedAt,
        },
        photoId: savedPhoto?.photoId ?? null,
        photoUrl: savedPhoto?.photoUrl ?? null,
        photoMimeType: savedPhoto?.mimeType ?? null,
        status: 'ROUTED',
        assignedCrew: '',
        citizenConfirmedResolution: false,
        escalationCount: 0,
        authority,
        timeline: [
          {
            id: `ev_${crypto.randomBytes(4).toString('hex')}`,
            status: 'SUBMITTED',
            actor: reporterName,
            note: `Geo-tagged grievance submitted at ${latitude.toFixed(4)}°N, ${longitude.toFixed(4)}°E${savedPhoto ? ' with photo evidence' : ''}.`,
            timestamp: nowIso,
          },
          {
            id: `ev_${crypto.randomBytes(4).toString('hex')}`,
            status: 'ROUTED',
            actor: 'Sahayata Routing Engine',
            note: `${authority.routingReason} Receipt: ${authority.dispatchReceiptId}.`,
            timestamp: nowIso,
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const webhookResult = await dispatchToOptionalExternalWebhook(report);
      if (webhookResult.dispatched) {
        report.authority.dispatchChannel = 'EXTERNAL_WEBHOOK_API';
        report.authority.dispatchHttpStatus = webhookResult.status;
      }

      reportsStore = [report, ...reportsStore].slice(0, MAX_STORED_REPORTS);
      await persistStore();
      broadcastSseEvent('report_created', { report });

      res.status(201).json({ report });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not submit civic grievance.',
      });
    }
  });

  // 5. Authority Dashboard Status Update / Citizen Escalation / Resolution Confirmation
  app.post('/api/civic/reports/:id/status', async (req: Request, res: Response) => {
    await ensureStoreLoaded();
    const reportId = clampString(req.params.id, 64);
    if (!isValidReportId(reportId)) {
      return res.status(400).json({ error: 'Invalid grievance ID.' });
    }

    const idx = reportsStore.findIndex((r) => r.id === reportId);
    if (idx === -1) {
      return res.status(404).json({ error: 'Civic grievance not found.' });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const action = clampString(body.action, 32) || 'update_status';
    const current = reportsStore[idx];
    const nowIso = new Date().toISOString();

    if (action === 'escalate') {
      const note =
        clampString(body.note, 300) ||
        'Citizen requested priority escalation and SLA reminder to supervisory officer.';
      const updated: CivicReportRecord = {
        ...current,
        escalationCount: Math.min(10, current.escalationCount + 1),
        updatedAt: nowIso,
        timeline: [
          ...current.timeline.slice(-14),
          {
            id: `ev_${crypto.randomBytes(4).toString('hex')}`,
            status: current.status,
            actor: 'Citizen Follow-Up',
            note,
            timestamp: nowIso,
          },
        ],
      };
      reportsStore[idx] = updated;
      await persistStore();
      broadcastSseEvent('report_updated', { report: updated });
      return res.json({ report: updated });
    }

    if (action === 'confirm_resolution') {
      const updated: CivicReportRecord = {
        ...current,
        citizenConfirmedResolution: true,
        updatedAt: nowIso,
        timeline: [
          ...current.timeline.slice(-14),
          {
            id: `ev_${crypto.randomBytes(4).toString('hex')}`,
            status: 'RESOLVED',
            actor: 'Citizen Verification',
            note: 'Citizen confirmed on-ground issue resolution.',
            timestamp: nowIso,
          },
        ],
      };
      reportsStore[idx] = updated;
      await persistStore();
      broadcastSseEvent('report_updated', { report: updated });
      return res.json({ report: updated });
    }

    const nextStatus = clampString(body.status, 32) as CivicStatus;
    if (!VALID_STATUSES.has(nextStatus)) {
      return res.status(400).json({ error: 'Invalid grievance status.' });
    }
    const actor = clampString(body.actor, 80) || current.authority.officerTitle;
    const assignedCrew = clampString(body.assignedCrew, 100) || current.assignedCrew;
    const note =
      clampString(body.note, 350) ||
      `Status updated to ${nextStatus.replace('_', ' ')} by ${actor}.`;

    const updated: CivicReportRecord = {
      ...current,
      status: nextStatus,
      assignedCrew,
      updatedAt: nowIso,
      timeline: [
        ...current.timeline.slice(-14),
        {
          id: `ev_${crypto.randomBytes(4).toString('hex')}`,
          status: nextStatus,
          actor,
          note,
          timestamp: nowIso,
        },
      ],
    };
    reportsStore[idx] = updated;
    await persistStore();
    broadcastSseEvent('report_updated', { report: updated });
    return res.json({ report: updated });
  });

  // 6. Trigger Next Authority Workflow Step (for live real-time status demo/testing)
  app.post('/api/civic/reports/:id/simulate-step', async (req: Request, res: Response) => {
    await ensureStoreLoaded();
    const reportId = clampString(req.params.id, 64);
    if (!isValidReportId(reportId)) {
      return res.status(400).json({ error: 'Invalid grievance ID.' });
    }
    const idx = reportsStore.findIndex((r) => r.id === reportId);
    if (idx === -1) {
      return res.status(404).json({ error: 'Civic grievance not found.' });
    }

    const current = reportsStore[idx];
    const currentStepIdx = STATUS_SEQUENCE.indexOf(current.status);
    if (currentStepIdx === -1 || currentStepIdx >= STATUS_SEQUENCE.length - 1) {
      return res.json({ report: current, alreadyResolved: true });
    }

    const nextStatus = STATUS_SEQUENCE[currentStepIdx + 1];
    const nowIso = new Date().toISOString();
    const defaultCrew =
      current.assignedCrew ||
      (current.authority.authorityType === 'UTILITY_BOARD'
        ? `${current.district} Utility Rapid Response Van #03`
        : current.authority.authorityType === 'GRAM_PANCHAYAT'
        ? `${current.wardOrPanchayat} Field Maintenance Squad`
        : `${current.district} Municipal Field Crew #07`);

    const stepNotes: Record<CivicStatus, string> = {
      SUBMITTED: 'Report logged.',
      ROUTED: `Routed to ${current.authority.authorityName}.`,
      ACKNOWLEDGED: `Officer acknowledged grievance #${current.trackingCode} and verified GPS coordinates.`,
      CREW_DISPATCHED: `Assigned ${defaultCrew} to site (${current.geo.latitude.toFixed(4)}°N, ${current.geo.longitude.toFixed(4)}°E).`,
      IN_PROGRESS: `${defaultCrew} arrived at landmark and started remedial work.`,
      RESOLVED: `Remedial work completed by ${defaultCrew} and marked resolved pending citizen verification.`,
    };

    const updated: CivicReportRecord = {
      ...current,
      status: nextStatus,
      assignedCrew:
        nextStatus === 'CREW_DISPATCHED' || nextStatus === 'IN_PROGRESS' || nextStatus === 'RESOLVED'
          ? defaultCrew
          : current.assignedCrew,
      updatedAt: nowIso,
      timeline: [
        ...current.timeline.slice(-14),
        {
          id: `ev_${crypto.randomBytes(4).toString('hex')}`,
          status: nextStatus,
          actor: current.authority.officerTitle,
          note: stepNotes[nextStatus],
          timestamp: nowIso,
        },
      ],
    };

    reportsStore[idx] = updated;
    await persistStore();
    broadcastSseEvent('report_updated', { report: updated });
    res.json({ report: updated });
  });

  // 7. Serve Uploaded Geo-Tagged Photo Safely (Confined Directory + Strict Headers)
  app.get('/api/civic/photos/:photoId', async (req: Request, res: Response) => {
    const photoId = clampString(req.params.photoId, 64);
    if (!isValidPhotoId(photoId)) {
      return res.status(400).json({ error: 'Invalid photo ID.' });
    }

    const candidates: Array<{ ext: string; mime: string }> = [
      { ext: '.jpg', mime: 'image/jpeg' },
      { ext: '.png', mime: 'image/png' },
      { ext: '.webp', mime: 'image/webp' },
    ];

    for (const candidate of candidates) {
      const targetPath = path.resolve(PHOTOS_DIR, `${photoId}${candidate.ext}`);
      if (!targetPath.startsWith(PHOTOS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid photo path.' });
      }
      try {
        const data = await fs.readFile(targetPath);
        res.setHeader('Content-Type', candidate.mime);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'");
        res.setHeader('Cache-Control', 'private, max-age=86400');
        return res.send(data);
      } catch {
        // Try next extension
      }
    }

    return res.status(404).json({ error: 'Evidence photo not found.' });
  });
}
