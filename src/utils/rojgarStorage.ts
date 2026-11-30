import tractorImg from '../assets/images/equip_tractor_1795251285673.jpg';
import harvesterImg from '../assets/images/equip_harvester_1795251250766.jpg';
import thresherImg from '../assets/images/equip_thresher_1795251249756.jpg';
import tillerImg from '../assets/images/equip_power_tiller_1795251249404.jpg';
import type { Language } from '../types';

export type UserRole = 'farmer' | 'laborer' | 'equipment_owner';

export type MachineryCategory =
  | 'tractor'
  | 'harvester'
  | 'thresher'
  | 'power_tiller'
  | 'sprayer'
  | 'transport';

export interface VillagePreset {
  id: string;
  nameEn: string;
  nameOr: string;
  districtEn: string;
  latitude: number;
  longitude: number;
}

export const ODISHA_VILLAGE_PRESETS: VillagePreset[] = [
  {
    id: 'burla',
    nameEn: 'Burla, Sambalpur',
    nameOr: 'ବୁର୍ଲା, ସମ୍ବଲପୁର',
    districtEn: 'Sambalpur',
    latitude: 21.5036,
    longitude: 83.8736,
  },
  {
    id: 'hirakud',
    nameEn: 'Hirakud, Sambalpur',
    nameOr: 'ହୀରାକୁଦ, ସମ୍ବଲପୁର',
    districtEn: 'Sambalpur',
    latitude: 21.5226,
    longitude: 83.8712,
  },
  {
    id: 'dhankauda',
    nameEn: 'Dhankauda, Sambalpur',
    nameOr: 'ଧନକଉଡ଼ା, ସମ୍ବଲପୁର',
    districtEn: 'Sambalpur',
    latitude: 21.4669,
    longitude: 83.9812,
  },
  {
    id: 'attabira',
    nameEn: 'Attabira, Bargarh',
    nameOr: 'ଅତାବିରା, ବରଗଡ଼',
    districtEn: 'Bargarh',
    latitude: 21.3665,
    longitude: 83.7764,
  },
  {
    id: 'rengali',
    nameEn: 'Rengali, Sambalpur',
    nameOr: 'ରେଙ୍ଗାଲି, ସମ୍ବଲପୁର',
    districtEn: 'Sambalpur',
    latitude: 21.6352,
    longitude: 84.0419,
  },
  {
    id: 'bargarh',
    nameEn: 'Bargarh Town, Bargarh',
    nameOr: 'ବରଗଡ଼ ଟାଉନ୍, ବରଗଡ଼',
    districtEn: 'Bargarh',
    latitude: 21.3335,
    longitude: 83.6194,
  },
  {
    id: 'jharsuguda',
    nameEn: 'Jharsuguda, Odisha',
    nameOr: 'ଝାରସୁଗୁଡ଼ା, ଓଡ଼ିଶା',
    districtEn: 'Jharsuguda',
    latitude: 21.8554,
    longitude: 84.0062,
  },
  {
    id: 'sonepur',
    nameEn: 'Sonepur, Subarnapur',
    nameOr: 'ସୋନପୁର, ସୁବର୍ଣ୍ଣପୁର',
    districtEn: 'Subarnapur',
    latitude: 20.8333,
    longitude: 83.9167,
  },
  {
    id: 'cuttack',
    nameEn: 'Cuttack Sadar, Cuttack',
    nameOr: 'କଟକ ସଦର, କଟକ',
    districtEn: 'Cuttack',
    latitude: 20.4625,
    longitude: 85.883,
  },
  {
    id: 'khordha',
    nameEn: 'Jatni, Khordha',
    nameOr: 'ଜଟଣୀ, ଖୋର୍ଦ୍ଧା',
    districtEn: 'Khordha',
    latitude: 20.1609,
    longitude: 85.7069,
  },
];

export const DEFAULT_COORDS = {
  latitude: ODISHA_VILLAGE_PRESETS[0].latitude,
  longitude: ODISHA_VILLAGE_PRESETS[0].longitude,
};

export interface UserProfile {
  id: string;
  role: UserRole;
  name: string;
  village: string;
  phone: string;
  latitude: number;
  longitude: number;
  operatingRadiusKm: number;
  verified: boolean;
  bio: string;
  skills?: string[];
  joinedAt: string;
}

export interface AcceptedWorker {
  workerId: string;
  workerName: string;
  workerPhone: string;
  village: string;
  acceptedAt: string;
}

export interface LaborJob {
  id: string;
  employerId: string;
  employerName: string;
  employerPhone: string;
  village: string;
  latitude: number;
  longitude: number;
  operatingRadiusKm: number;
  taskType: string;
  description: string;
  workDate: string; // YYYY-MM-DD
  workersNeeded: number;
  dailyWage: number;
  status: 'open' | 'filled' | 'completed';
  acceptedWorkers: AcceptedWorker[];
  createdAt: string;
}

export interface WorkerAvailability {
  id: string;
  workerId: string;
  workerName: string;
  workerPhone: string;
  village: string;
  latitude: number;
  longitude: number;
  operatingRadiusKm: number;
  primarySkill: string;
  teamSize: number;
  expectedWage: number;
  availableFrom: string; // YYYY-MM-DD
  availableTo: string; // YYYY-MM-DD
  isAvailableNow: boolean;
  note: string;
  createdAt: string;
}

export interface MachineryListing {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerPhone: string;
  village: string;
  latitude: number;
  longitude: number;
  operatingRadiusKm: number;
  category: MachineryCategory;
  title: string;
  specs: string;
  hourlyRate: number;
  dailyRate: number;
  imageUrl?: string;
  availableFrom: string; // YYYY-MM-DD
  availableTo: string; // YYYY-MM-DD
  blockedDates: string[]; // Owner-blocked YYYY-MM-DD dates
  available: boolean;
  createdAt: string;
}

export interface MachineryBooking {
  id: string;
  bookingCode: string;
  listingId: string;
  listingTitle: string;
  category: MachineryCategory;
  ownerId: string;
  ownerName: string;
  ownerPhone: string;
  farmerId: string;
  farmerName: string;
  farmerPhone: string;
  village: string;
  bookingDate: string; // YYYY-MM-DD
  rateMode: 'hourly' | 'daily';
  units: number;
  unitRate: number;
  totalCost: number;
  status: 'confirmed' | 'completed' | 'cancelled';
  notes: string;
  createdAt: string;
}

export interface TrustReview {
  id: string;
  engagementType: 'job' | 'rental';
  engagementId: string;
  engagementTitle: string;
  fromUserId: string;
  fromUserName: string;
  fromRole: UserRole;
  toUserId: string;
  toUserName: string;
  toRole: UserRole;
  rating: number; // 1 to 5
  tags: string[];
  comment: string;
  createdAt: string;
}

export interface PendingRatingItem {
  key: string;
  engagementType: 'job' | 'rental';
  engagementId: string;
  engagementTitle: string;
  engagementDate: string;
  targetUserId: string;
  targetUserName: string;
  targetRole: UserRole;
}

export interface RojgarStore {
  activeUserId: string;
  hasCompletedRegistration: boolean;
  profiles: UserProfile[];
  jobs: LaborJob[];
  workerAvailabilities: WorkerAvailability[];
  machinery: MachineryListing[];
  bookings: MachineryBooking[];
  reviews: TrustReview[];
}

const STORAGE_KEY = 'sahayata_hub_seva_bazaar_v3';
const LEGACY_STORAGE_KEY = 'sahayata_hub_seva_bazaar_v2';

export const EQUIPMENT_FALLBACK_IMAGES: Record<MachineryCategory, string> = {
  tractor: tractorImg,
  harvester: harvesterImg,
  thresher: thresherImg,
  power_tiller: tillerImg,
  sprayer: tillerImg,
  transport: tractorImg,
};

export const MACHINERY_CATEGORY_LABELS: Record<MachineryCategory, { en: string; or: string }> = {
  tractor: { en: 'Tractor & Rotavator', or: 'ଟ୍ରାକ୍ଟର ଓ ରୋଟାଭେଟର' },
  harvester: { en: 'Combine Harvester', or: 'କମ୍ବାଇନ୍ ହାର୍ଭେଷ୍ଟର' },
  thresher: { en: 'Paddy Thresher', or: 'ଧାନ ଅମଳ ଥ୍ରେସର' },
  power_tiller: { en: 'Power Tiller', or: 'ପାୱାର ଟିଲର' },
  sprayer: { en: 'Power Sprayer', or: 'ପାୱାର ସ୍ପ୍ରେୟର' },
  transport: { en: 'Agri Trolley / Transport', or: 'କୃଷି ଟ୍ରଲି / ପରିବହନ' },
};

export const TASK_TYPE_SUGGESTIONS: Array<{ en: string; or: string }> = [
  { en: 'Paddy Transplanting', or: 'ଧାନ ରୁଆ କାମ' },
  { en: 'Paddy Harvesting & Bundling', or: 'ଧାନ କଟା ଓ ବିଡ଼ା ବନ୍ଧା' },
  { en: 'Weeding & Bund Repair', or: 'ଘାସ ବଛା ଓ ହିଡ଼ ମରାମତି' },
  { en: 'Vegetable Picking & Sorting', or: 'ପନିପରିବା ତୋଳା ଓ ବଛା' },
  { en: 'Grain Bagging & Loading', or: 'ଧାନ ବସ୍ତା ବନ୍ଧା ଓ ଲୋଡିଂ' },
  { en: 'Irrigation Channel Clearing', or: 'ଜଳସେଚନ ନାଳ ସଫା' },
];

export const OPERATING_RADIUS_OPTIONS = [5, 10, 15, 25, 40, 60] as const;

export function getRoleLabel(role: UserRole, lang: Language): string {
  const isOr = lang === 'or';
  if (role === 'farmer') return isOr ? 'ଚାଷୀ (Farmer)' : 'Farmer';
  if (role === 'laborer') return isOr ? 'ଶ୍ରମିକ (Laborer)' : 'Laborer';
  return isOr ? 'ଯନ୍ତ୍ର ମାଲିକ (Equipment Owner)' : 'Equipment Owner';
}

export function resolveVillageCoords(villageText: string): { latitude: number; longitude: number } {
  const normalized = villageText.trim().toLowerCase();
  if (!normalized) return { ...DEFAULT_COORDS };

  const match = ODISHA_VILLAGE_PRESETS.find((preset) => {
    const firstToken = preset.nameEn.split(',')[0].trim().toLowerCase();
    return (
      normalized.includes(preset.id) ||
      normalized.includes(firstToken) ||
      normalized.includes(preset.districtEn.toLowerCase()) ||
      villageText.includes(preset.nameOr.split(',')[0].trim())
    );
  });

  if (match) {
    return { latitude: match.latitude, longitude: match.longitude };
  }
  return { ...DEFAULT_COORDS };
}

/**
 * Haversine great-circle distance in kilometers (rounded to 1 decimal place).
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lon1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lon2)
  ) {
    return 0;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Checks whether an item falls inside the geo-fenced matching zone.
 * A listing/job matches if distance is within the user's radius AND within the listing's service radius.
 */
export function isWithinGeoMatch(
  distanceKm: number,
  userRadiusKm: number,
  itemRadiusKm?: number
): boolean {
  const effectiveRadius =
    typeof itemRadiusKm === 'number' && itemRadiusKm > 0
      ? Math.min(userRadiusKm, itemRadiusKm)
      : userRadiusKm;
  return distanceKm <= effectiveRadius + 0.05;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getNextDaysCalendar(count = 14): Array<{
  iso: string;
  dayShort: string;
  dayNum: string;
  monthShort: string;
}> {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return Array.from({ length: count }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() + idx);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return {
      iso: `${y}-${m}-${day}`,
      dayShort: idx === 0 ? 'Today' : days[d.getDay()],
      dayNum: String(d.getDate()),
      monthShort: months[d.getMonth()],
    };
  });
}

export function createRojgarId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getEquipmentBookedDates(
  listing: MachineryListing,
  bookings: MachineryBooking[]
): Set<string> {
  const set = new Set<string>(listing.blockedDates ?? []);
  bookings.forEach((b) => {
    if (b.listingId === listing.id && b.status === 'confirmed') {
      set.add(b.bookingDate);
    }
  });
  return set;
}

export function getSeedRojgarStore(): RojgarStore {
  const today = getTodayIso();
  const tomorrow = addDaysIso(1);
  const inTwoDays = addDaysIso(2);
  const inThreeDays = addDaysIso(3);
  const inTenDays = addDaysIso(10);
  const inTwoWeeks = addDaysIso(14);
  const twoDaysAgo = addDaysIso(-2);
  const fiveDaysAgo = addDaysIso(-5);

  const profiles: UserProfile[] = [
    {
      id: 'usr_farmer_ramesh',
      role: 'farmer',
      name: 'Ramesh Pradhan',
      village: 'Burla, Sambalpur',
      phone: '+91 94370 11204',
      latitude: 21.5036,
      longitude: 83.8736,
      operatingRadiusKm: 25,
      verified: true,
      bio: '6.5 acre irrigated paddy & vegetable grower near Burla canal. Pays daily cash or UPI same evening.',
      skills: ['Paddy Farming', 'Vegetable Cultivation'],
      joinedAt: '2024-11-12',
    },
    {
      id: 'usr_farmer_manoj',
      role: 'farmer',
      name: 'Manoj Behera',
      village: 'Dhankauda, Sambalpur',
      phone: '+91 99371 88420',
      latitude: 21.4669,
      longitude: 83.9812,
      operatingRadiusKm: 20,
      verified: true,
      bio: 'Kharif paddy & pulses farmer in Dhankauda block. Timely wages and morning tea provided.',
      skills: ['Kharif Paddy', 'Pulses'],
      joinedAt: '2024-09-04',
    },
    {
      id: 'usr_laborer_sita',
      role: 'laborer',
      name: 'Sita Majhi',
      village: 'Hirakud, Sambalpur',
      phone: '+91 98612 45310',
      latitude: 21.5226,
      longitude: 83.8712,
      operatingRadiusKm: 15,
      verified: true,
      bio: 'Experienced paddy transplanting & harvesting team leader (4 women workers available on short notice).',
      skills: ['Paddy Transplanting', 'Harvesting', 'Weeding'],
      joinedAt: '2025-01-18',
    },
    {
      id: 'usr_laborer_bikash',
      role: 'laborer',
      name: 'Bikash Naik',
      village: 'Attabira, Bargarh',
      phone: '+91 82491 66702',
      latitude: 21.3665,
      longitude: 83.7764,
      operatingRadiusKm: 30,
      verified: true,
      bio: 'Skilled farm helper for grain bagging, bund maintenance, irrigation & sprayer operation.',
      skills: ['Grain Bagging', 'Irrigation', 'Spraying'],
      joinedAt: '2025-02-02',
    },
    {
      id: 'usr_owner_santosh',
      role: 'equipment_owner',
      name: 'Santosh Sahu',
      village: 'Hirakud, Sambalpur',
      phone: '+91 94375 90118',
      latitude: 21.5226,
      longitude: 83.8712,
      operatingRadiusKm: 25,
      verified: true,
      bio: 'Custom Hiring Center operator in Hirakud offering 50 HP tractors, rotavators & paddy threshers with trained drivers.',
      skills: ['Tractor Operator', 'Rotavator', 'Thresher'],
      joinedAt: '2024-07-20',
    },
    {
      id: 'usr_owner_pradeep',
      role: 'equipment_owner',
      name: 'Pradeep Patra',
      village: 'Bargarh Town, Bargarh',
      phone: '+91 93372 44190',
      latitude: 21.3335,
      longitude: 83.6194,
      operatingRadiusKm: 40,
      verified: true,
      bio: 'Fleet owner of Combine Harvesters & Power Tillers serving Attabira, Bargarh & Burla paddy belts.',
      skills: ['Combine Harvester', 'Power Tiller'],
      joinedAt: '2024-08-15',
    },
  ];

  const jobs: LaborJob[] = [
    {
      id: 'job_seed_1',
      employerId: 'usr_farmer_ramesh',
      employerName: 'Ramesh Pradhan',
      employerPhone: '+91 94370 11204',
      village: 'Burla, Sambalpur',
      latitude: 21.5036,
      longitude: 83.8736,
      operatingRadiusKm: 20,
      taskType: 'Paddy Harvesting & Bundling',
      description: '3 acres mature Swarna paddy ready for cutting and bundling. Same-day cash/UPI payout at 5 PM.',
      workDate: tomorrow,
      workersNeeded: 5,
      dailyWage: 480,
      status: 'open',
      acceptedWorkers: [
        {
          workerId: 'usr_laborer_bikash',
          workerName: 'Bikash Naik',
          workerPhone: '+91 82491 66702',
          village: 'Attabira, Bargarh',
          acceptedAt: today,
        },
      ],
      createdAt: today,
    },
    {
      id: 'job_seed_2',
      employerId: 'usr_farmer_manoj',
      employerName: 'Manoj Behera',
      employerPhone: '+91 99371 88420',
      village: 'Dhankauda, Sambalpur',
      latitude: 21.4669,
      longitude: 83.9812,
      operatingRadiusKm: 18,
      taskType: 'Weeding & Bund Repair',
      description: '2 acres vegetable field weeding and channel repair. Start 7:00 AM; breakfast & tea included.',
      workDate: inTwoDays,
      workersNeeded: 4,
      dailyWage: 430,
      status: 'open',
      acceptedWorkers: [],
      createdAt: today,
    },
    {
      id: 'job_seed_3',
      employerId: 'usr_farmer_ramesh',
      employerName: 'Ramesh Pradhan',
      employerPhone: '+91 94370 11204',
      village: 'Burla, Sambalpur',
      latitude: 21.5036,
      longitude: 83.8736,
      operatingRadiusKm: 15,
      taskType: 'Paddy Transplanting',
      description: '2.5 acres nursery pulling and line transplanting completed smoothly with Hirakud crew.',
      workDate: twoDaysAgo,
      workersNeeded: 2,
      dailyWage: 450,
      status: 'completed',
      acceptedWorkers: [
        {
          workerId: 'usr_laborer_sita',
          workerName: 'Sita Majhi',
          workerPhone: '+91 98612 45310',
          village: 'Hirakud, Sambalpur',
          acceptedAt: fiveDaysAgo,
        },
      ],
      createdAt: fiveDaysAgo,
    },
  ];

  const workerAvailabilities: WorkerAvailability[] = [
    {
      id: 'avail_seed_1',
      workerId: 'usr_laborer_sita',
      workerName: 'Sita Majhi',
      workerPhone: '+91 98612 45310',
      village: 'Hirakud, Sambalpur',
      latitude: 21.5226,
      longitude: 83.8712,
      operatingRadiusKm: 15,
      primarySkill: 'Paddy Transplanting & Harvesting',
      teamSize: 4,
      expectedWage: 450,
      availableFrom: today,
      availableTo: inTenDays,
      isAvailableNow: true,
      note: '4-member women farming group ready for morning shifts within 15 km of Hirakud & Burla.',
      createdAt: today,
    },
    {
      id: 'avail_seed_2',
      workerId: 'usr_laborer_bikash',
      workerName: 'Bikash Naik',
      workerPhone: '+91 82491 66702',
      village: 'Attabira, Bargarh',
      latitude: 21.3665,
      longitude: 83.7764,
      operatingRadiusKm: 30,
      primarySkill: 'Grain Bagging, Bund Repair & Spraying',
      teamSize: 2,
      expectedWage: 480,
      availableFrom: tomorrow,
      availableTo: inTwoWeeks,
      isAvailableNow: true,
      note: 'Have own bicycle & battery sprayer; ready for Burla, Attabira & Dhankauda farms.',
      createdAt: today,
    },
  ];

  const machinery: MachineryListing[] = [
    {
      id: 'eq_tractor_1',
      ownerId: 'usr_owner_santosh',
      ownerName: 'Santosh Sahu',
      ownerPhone: '+91 94375 90118',
      village: 'Hirakud, Sambalpur',
      latitude: 21.5226,
      longitude: 83.8712,
      operatingRadiusKm: 25,
      category: 'tractor',
      title: 'Mahindra 575 DI Tractor + 6ft Rotavator',
      specs: '47 HP · Diesel & trained driver included · Ideal for wet puddling & deep ploughing',
      hourlyRate: 850,
      dailyRate: 5200,
      imageUrl: tractorImg,
      availableFrom: today,
      availableTo: inTwoWeeks,
      blockedDates: [inThreeDays],
      available: true,
      createdAt: today,
    },
    {
      id: 'eq_thresher_1',
      ownerId: 'usr_owner_santosh',
      ownerName: 'Santosh Sahu',
      ownerPhone: '+91 94375 90118',
      village: 'Hirakud, Sambalpur',
      latitude: 21.5226,
      longitude: 83.8712,
      operatingRadiusKm: 20,
      category: 'thresher',
      title: 'Multi-Crop Paddy Thresher (Tractor PTO)',
      specs: 'Clean grain separation · Zero-loss blower · 18–22 quintal/hour throughput',
      hourlyRate: 700,
      dailyRate: 4400,
      imageUrl: thresherImg,
      availableFrom: today,
      availableTo: inTwoWeeks,
      blockedDates: [],
      available: true,
      createdAt: today,
    },
    {
      id: 'eq_tiller_1',
      ownerId: 'usr_owner_pradeep',
      ownerName: 'Pradeep Patra',
      ownerPhone: '+91 93372 44190',
      village: 'Attabira, Bargarh',
      latitude: 21.3665,
      longitude: 83.7764,
      operatingRadiusKm: 28,
      category: 'power_tiller',
      title: 'VST Shakti 13 HP Power Tiller',
      specs: 'Compact rotary tiller · Best for vegetable beds & small bunded plots',
      hourlyRate: 450,
      dailyRate: 2600,
      imageUrl: tillerImg,
      availableFrom: today,
      availableTo: inTwoWeeks,
      blockedDates: [],
      available: true,
      createdAt: today,
    },
    {
      id: 'eq_harvester_1',
      ownerId: 'usr_owner_pradeep',
      ownerName: 'Pradeep Patra',
      ownerPhone: '+91 93372 44190',
      village: 'Bargarh Town, Bargarh',
      latitude: 21.3335,
      longitude: 83.6194,
      operatingRadiusKm: 40,
      category: 'harvester',
      title: 'Kubota Track Combine Harvester',
      specs: 'Rubber-track muddy-field ready · 1 acre in 50 mins · Operator & helper included',
      hourlyRate: 2200,
      dailyRate: 14500,
      imageUrl: harvesterImg,
      availableFrom: today,
      availableTo: inTwoWeeks,
      blockedDates: [inTwoDays],
      available: true,
      createdAt: today,
    },
  ];

  const bookings: MachineryBooking[] = [
    {
      id: 'bk_seed_completed_1',
      bookingCode: 'BZ-4182',
      listingId: 'eq_tractor_1',
      listingTitle: 'Mahindra 575 DI Tractor + 6ft Rotavator',
      category: 'tractor',
      ownerId: 'usr_owner_santosh',
      ownerName: 'Santosh Sahu',
      ownerPhone: '+91 94375 90118',
      farmerId: 'usr_farmer_ramesh',
      farmerName: 'Ramesh Pradhan',
      farmerPhone: '+91 94370 11204',
      village: 'Burla, Sambalpur',
      bookingDate: twoDaysAgo,
      rateMode: 'hourly',
      units: 3,
      unitRate: 850,
      totalCost: 2550,
      status: 'completed',
      notes: '3 hours wet puddling completed on east plot.',
      createdAt: fiveDaysAgo,
    },
    {
      id: 'bk_seed_confirmed_2',
      bookingCode: 'BZ-4290',
      listingId: 'eq_thresher_1',
      listingTitle: 'Multi-Crop Paddy Thresher (Tractor PTO)',
      category: 'thresher',
      ownerId: 'usr_owner_santosh',
      ownerName: 'Santosh Sahu',
      ownerPhone: '+91 94375 90118',
      farmerId: 'usr_farmer_manoj',
      farmerName: 'Manoj Behera',
      farmerPhone: '+91 99371 88420',
      village: 'Dhankauda, Sambalpur',
      bookingDate: tomorrow,
      rateMode: 'hourly',
      units: 4,
      unitRate: 700,
      totalCost: 2800,
      status: 'confirmed',
      notes: 'Morning 8 AM at Dhankauda threshing yard.',
      createdAt: today,
    },
  ];

  const reviews: TrustReview[] = [
    {
      id: 'rev_seed_1',
      engagementType: 'job',
      engagementId: 'job_seed_3',
      engagementTitle: 'Paddy Transplanting',
      fromUserId: 'usr_laborer_sita',
      fromUserName: 'Sita Majhi',
      fromRole: 'laborer',
      toUserId: 'usr_farmer_ramesh',
      toUserName: 'Ramesh Pradhan',
      toRole: 'farmer',
      rating: 5,
      tags: ['Prompt Pay', 'Fair Wage'],
      comment: 'Paid full ₹450 cash immediately at 5 PM and arranged drinking water near the field.',
      createdAt: twoDaysAgo,
    },
    {
      id: 'rev_seed_2',
      engagementType: 'rental',
      engagementId: 'bk_seed_completed_1',
      engagementTitle: 'Mahindra 575 DI Tractor + 6ft Rotavator',
      fromUserId: 'usr_owner_santosh',
      fromUserName: 'Santosh Sahu',
      fromRole: 'equipment_owner',
      toUserId: 'usr_farmer_ramesh',
      toUserName: 'Ramesh Pradhan',
      toRole: 'farmer',
      rating: 5,
      tags: ['Prompt Pay', 'Clear Work'],
      comment: 'Field access was clear and UPI settlement was done right after puddling finished.',
      createdAt: twoDaysAgo,
    },
    {
      id: 'rev_seed_3',
      engagementType: 'job',
      engagementId: 'job_seed_3',
      engagementTitle: 'Paddy Transplanting',
      fromUserId: 'usr_farmer_manoj',
      fromUserName: 'Manoj Behera',
      fromRole: 'farmer',
      toUserId: 'usr_laborer_sita',
      toUserName: 'Sita Majhi',
      toRole: 'laborer',
      rating: 5,
      tags: ['On Time', 'Skilled Work'],
      comment: 'Very neat line transplanting and disciplined 4-member team.',
      createdAt: fiveDaysAgo,
    },
    {
      id: 'rev_seed_4',
      engagementType: 'rental',
      engagementId: 'bk_seed_completed_1',
      engagementTitle: 'Mahindra 575 DI Tractor + 6ft Rotavator',
      fromUserId: 'usr_farmer_manoj',
      fromUserName: 'Manoj Behera',
      fromRole: 'farmer',
      toUserId: 'usr_owner_santosh',
      toUserName: 'Santosh Sahu',
      toRole: 'equipment_owner',
      rating: 5,
      tags: ['Clean Machine', 'On Time'],
      comment: 'Reached at 7 AM sharp. Rotavator blades were sharp and finished 2 acres quickly.',
      createdAt: fiveDaysAgo,
    },
  ];

  return {
    activeUserId: 'usr_farmer_ramesh',
    hasCompletedRegistration: false,
    profiles,
    jobs,
    workerAvailabilities,
    machinery,
    bookings,
    reviews,
  };
}

function normalizeRole(raw: string | undefined): UserRole {
  if (raw === 'farmer' || raw === 'laborer' || raw === 'equipment_owner') return raw;
  if (raw === 'employer') return 'farmer';
  if (raw === 'worker') return 'laborer';
  return 'farmer';
}

export function loadRojgarStore(): RojgarStore {
  const seed = getSeedRojgarStore();
  if (typeof window === 'undefined') return seed;

  try {
    const rawV3 = window.localStorage.getItem(STORAGE_KEY);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as Partial<RojgarStore>;
      if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
        const profiles = parsed.profiles.map((p) => {
          const fallbackCoords = resolveVillageCoords(p.village ?? '');
          return {
            ...p,
            role: normalizeRole(p.role),
            latitude: typeof p.latitude === 'number' ? p.latitude : fallbackCoords.latitude,
            longitude: typeof p.longitude === 'number' ? p.longitude : fallbackCoords.longitude,
            operatingRadiusKm:
              typeof p.operatingRadiusKm === 'number' && p.operatingRadiusKm >= 1
                ? p.operatingRadiusKm
                : 25,
          };
        });

        const jobs = (Array.isArray(parsed.jobs) ? parsed.jobs : seed.jobs).map((j) => {
          const fallbackCoords = resolveVillageCoords(j.village ?? '');
          return {
            ...j,
            latitude: typeof j.latitude === 'number' ? j.latitude : fallbackCoords.latitude,
            longitude: typeof j.longitude === 'number' ? j.longitude : fallbackCoords.longitude,
            operatingRadiusKm:
              typeof j.operatingRadiusKm === 'number' && j.operatingRadiusKm >= 1
                ? j.operatingRadiusKm
                : 20,
          };
        });

        const workerAvailabilities = (
          Array.isArray(parsed.workerAvailabilities)
            ? parsed.workerAvailabilities
            : seed.workerAvailabilities
        ).map((a) => {
          const fallbackCoords = resolveVillageCoords(a.village ?? '');
          return {
            ...a,
            latitude: typeof a.latitude === 'number' ? a.latitude : fallbackCoords.latitude,
            longitude: typeof a.longitude === 'number' ? a.longitude : fallbackCoords.longitude,
            operatingRadiusKm:
              typeof a.operatingRadiusKm === 'number' && a.operatingRadiusKm >= 1
                ? a.operatingRadiusKm
                : 20,
          };
        });

        const machinery = (Array.isArray(parsed.machinery) ? parsed.machinery : seed.machinery).map(
          (m) => {
            const fallbackCoords = resolveVillageCoords(m.village ?? '');
            return {
              ...m,
              latitude: typeof m.latitude === 'number' ? m.latitude : fallbackCoords.latitude,
              longitude: typeof m.longitude === 'number' ? m.longitude : fallbackCoords.longitude,
              operatingRadiusKm:
                typeof m.operatingRadiusKm === 'number' && m.operatingRadiusKm >= 1
                  ? m.operatingRadiusKm
                  : 25,
              imageUrl: m.imageUrl || EQUIPMENT_FALLBACK_IMAGES[m.category],
              blockedDates: Array.isArray(m.blockedDates) ? m.blockedDates : [],
            };
          }
        );

        const reviews = (Array.isArray(parsed.reviews) ? parsed.reviews : seed.reviews).map(
          (r) => ({
            ...r,
            fromRole: normalizeRole(r.fromRole),
            toRole: normalizeRole(r.toRole),
          })
        );

        return {
          activeUserId:
            typeof parsed.activeUserId === 'string' &&
            profiles.some((p) => p.id === parsed.activeUserId)
              ? parsed.activeUserId
              : profiles[0].id,
          hasCompletedRegistration: Boolean(parsed.hasCompletedRegistration),
          profiles,
          jobs,
          workerAvailabilities,
          machinery,
          bookings: Array.isArray(parsed.bookings) ? parsed.bookings : seed.bookings,
          reviews,
        };
      }
    }

    // One-time clean fallback check for legacy v2 users
    const rawV2 = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawV2) {
      return seed;
    }
  } catch {
    // Fallback cleanly to seed
  }
  return seed;
}

export function saveRojgarStore(store: RojgarStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota issues
  }
}

export function getUserRatingSummary(
  userId: string,
  reviews: TrustReview[]
): { averageRating: number; reviewCount: number; mutuallyVerifiedCount: number } {
  const received = reviews.filter((r) => r.toUserId === userId);
  if (received.length === 0) {
    return { averageRating: 0, reviewCount: 0, mutuallyVerifiedCount: 0 };
  }
  const sum = received.reduce((acc, r) => acc + r.rating, 0);
  const averageRating = Math.round((sum / received.length) * 10) / 10;

  let mutuallyVerifiedCount = 0;
  received.forEach((rev) => {
    const reciprocal = reviews.some(
      (other) =>
        other.engagementType === rev.engagementType &&
        other.engagementId === rev.engagementId &&
        other.fromUserId === userId &&
        other.toUserId === rev.fromUserId
    );
    if (reciprocal) mutuallyVerifiedCount += 1;
  });

  return { averageRating, reviewCount: received.length, mutuallyVerifiedCount };
}

export function hasReviewedEngagement(
  reviews: TrustReview[],
  engagementType: 'job' | 'rental',
  engagementId: string,
  fromUserId: string,
  toUserId: string
): boolean {
  return reviews.some(
    (r) =>
      r.engagementType === engagementType &&
      r.engagementId === engagementId &&
      r.fromUserId === fromUserId &&
      r.toUserId === toUserId
  );
}

export function getPendingRatingsForUser(
  activeUser: UserProfile,
  store: RojgarStore
): PendingRatingItem[] {
  const pending: PendingRatingItem[] = [];

  // 1. Completed Labor Jobs
  store.jobs
    .filter((j) => j.status === 'completed')
    .forEach((job) => {
      if (job.employerId === activeUser.id) {
        job.acceptedWorkers.forEach((aw) => {
          if (aw.workerId === activeUser.id) return;
          if (!hasReviewedEngagement(store.reviews, 'job', job.id, activeUser.id, aw.workerId)) {
            pending.push({
              key: `job_${job.id}_${aw.workerId}`,
              engagementType: 'job',
              engagementId: job.id,
              engagementTitle: job.taskType,
              engagementDate: job.workDate,
              targetUserId: aw.workerId,
              targetUserName: aw.workerName,
              targetRole: 'laborer',
            });
          }
        });
      } else if (job.acceptedWorkers.some((aw) => aw.workerId === activeUser.id)) {
        if (!hasReviewedEngagement(store.reviews, 'job', job.id, activeUser.id, job.employerId)) {
          pending.push({
            key: `job_${job.id}_${job.employerId}`,
            engagementType: 'job',
            engagementId: job.id,
            engagementTitle: job.taskType,
            engagementDate: job.workDate,
            targetUserId: job.employerId,
            targetUserName: job.employerName,
            targetRole: 'farmer',
          });
        }
      }
    });

  // 2. Completed Equipment Bookings
  store.bookings
    .filter((b) => b.status === 'completed')
    .forEach((bk) => {
      if (bk.farmerId === activeUser.id && bk.ownerId !== activeUser.id) {
        if (!hasReviewedEngagement(store.reviews, 'rental', bk.id, activeUser.id, bk.ownerId)) {
          pending.push({
            key: `rental_${bk.id}_${bk.ownerId}`,
            engagementType: 'rental',
            engagementId: bk.id,
            engagementTitle: bk.listingTitle,
            engagementDate: bk.bookingDate,
            targetUserId: bk.ownerId,
            targetUserName: bk.ownerName,
            targetRole: 'equipment_owner',
          });
        }
      } else if (bk.ownerId === activeUser.id && bk.farmerId !== activeUser.id) {
        if (!hasReviewedEngagement(store.reviews, 'rental', bk.id, activeUser.id, bk.farmerId)) {
          pending.push({
            key: `rental_${bk.id}_${bk.farmerId}`,
            engagementType: 'rental',
            engagementId: bk.id,
            engagementTitle: bk.listingTitle,
            engagementDate: bk.bookingDate,
            targetUserId: bk.farmerId,
            targetUserName: bk.farmerName,
            targetRole: 'farmer',
          });
        }
      }
    });

  return pending;
}
