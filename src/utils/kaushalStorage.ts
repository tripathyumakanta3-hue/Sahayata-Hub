import electricianPhoto from '../assets/images/kaushal_electrician_panel_1795344265864.jpg';
import plumberPhoto from '../assets/images/kaushal_plumber_fitting_1795344266856.jpg';
import mechanicPhoto from '../assets/images/kaushal_mechanic_workshop_1795344267995.jpg';
import carpenterPhoto from '../assets/images/kaushal_carpenter_craft_1795344267143.jpg';
import type { Language } from '../types';
import { addDaysIso, calculateDistanceKm, getTodayIso } from './rojgarStorage';

export type KaushalRole = 'seeker' | 'provider';

export type TradeCategory =
  | 'electrical'
  | 'plumbing'
  | 'mechanical'
  | 'home_improvement'
  | 'household';

export type KaushalRequestMode =
  | 'direct_booking'
  | 'quote_request'
  | 'emergency_broadcast';

export type KaushalUrgency = 'emergency' | 'same_day' | 'scheduled';

export type KaushalRequestStatus =
  | 'open'
  | 'quoted'
  | 'booked'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface LocalityPreset {
  id: string;
  nameEn: string;
  nameOr: string;
  latitude: number;
  longitude: number;
}

export const KAUSHAL_LOCALITY_PRESETS: LocalityPreset[] = [
  {
    id: 'ichhapur',
    nameEn: 'Ichhapur, Sambalpur',
    nameOr: 'ଇଚ୍ଛାପୁର, ସମ୍ବଲପୁର',
    latitude: 21.5112,
    longitude: 83.8842,
  },
  {
    id: 'burla',
    nameEn: 'Burla, Sambalpur',
    nameOr: 'ବୁର୍ଲା, ସମ୍ବଲପୁର',
    latitude: 21.5036,
    longitude: 83.8736,
  },
  {
    id: 'hirakud',
    nameEn: 'Hirakud, Sambalpur',
    nameOr: 'ହୀରାକୁଦ, ସମ୍ବଲପୁର',
    latitude: 21.5226,
    longitude: 83.8712,
  },
  {
    id: 'sambalpur',
    nameEn: 'Sambalpur Town',
    nameOr: 'ସମ୍ବଲପୁର ଟାଉନ୍',
    latitude: 21.4669,
    longitude: 83.9756,
  },
  {
    id: 'dhankauda',
    nameEn: 'Dhankauda, Sambalpur',
    nameOr: 'ଧନକଉଡ଼ା, ସମ୍ବଲପୁର',
    latitude: 21.4685,
    longitude: 83.9912,
  },
  {
    id: 'attabira',
    nameEn: 'Attabira, Bargarh',
    nameOr: 'ଅତାବିରା, ବରଗଡ଼',
    latitude: 21.3665,
    longitude: 83.7764,
  },
  {
    id: 'bargarh',
    nameEn: 'Bargarh Town',
    nameOr: 'ବରଗଡ଼ ଟାଉନ୍',
    latitude: 21.3335,
    longitude: 83.6194,
  },
  {
    id: 'rengali',
    nameEn: 'Rengali, Sambalpur',
    nameOr: 'ରେଙ୍ଗାଲି, ସମ୍ବଲପୁର',
    latitude: 21.6352,
    longitude: 84.0419,
  },
  {
    id: 'cuttack',
    nameEn: 'Cuttack City',
    nameOr: 'କଟକ ସହର',
    latitude: 20.4625,
    longitude: 85.883,
  },
  {
    id: 'bhubaneswar',
    nameEn: 'Bhubaneswar, Khordha',
    nameOr: 'ଭୁବନେଶ୍ୱର, ଖୋର୍ଦ୍ଧା',
    latitude: 20.2961,
    longitude: 85.8245,
  },
];

export const KAUSHAL_DEFAULT_COORDS = {
  latitude: KAUSHAL_LOCALITY_PRESETS[0].latitude,
  longitude: KAUSHAL_LOCALITY_PRESETS[0].longitude,
};

export const KAUSHAL_RADIUS_OPTIONS = [5, 10, 15, 20, 35, 50] as const;

export const TRADE_CATEGORIES: Array<{
  id: TradeCategory;
  labelEn: string;
  labelOr: string;
  subTradesEn: string;
  subTradesOr: string;
  defaultPhoto: string;
  specialties: string[];
}> = [
  {
    id: 'electrical',
    labelEn: 'Electrical',
    labelOr: 'ବିଦ୍ୟୁତ୍ ସେବା',
    subTradesEn: 'Electricians · Wiring · Inverter · Pump Motor',
    subTradesOr: 'ଇଲେକ୍ଟ୍ରିସିଆନ୍ · ୱାୟାରିଂ · ଇନଭର୍ଟର · ମୋଟର',
    defaultPhoto: electricianPhoto,
    specialties: [
      'Residential Electrician & MCB Panel',
      'Inverter, Stabilizer & Solar Wiring',
      'Submersible & Agricultural Pump Repair',
    ],
  },
  {
    id: 'plumbing',
    labelEn: 'Plumbing',
    labelOr: 'ପ୍ଲମ୍ବିଂ ସେବା',
    subTradesEn: 'Plumbers · Leak Repair · CPVC · Borewell Tank',
    subTradesOr: 'ପ୍ଲମ୍ବର · ପାଇପ୍ ମରାମତି · ଟ୍ୟାଙ୍କି · ବୋରୱେଲ୍',
    defaultPhoto: plumberPhoto,
    specialties: [
      'Emergency Leak & Pipeline Plumber',
      'Bathroom CPVC Fitting & Sanitaryware',
      'Overhead Tank & Motor Pipeline Setup',
    ],
  },
  {
    id: 'mechanical',
    labelEn: 'Mechanical & Auto',
    labelOr: 'ମେକାନିକ୍ ଓ ଗାଡ଼ି',
    subTradesEn: 'Car & Tractor Mechanics · Diesel Engine · 2-Wheeler',
    subTradesOr: 'କାର୍ ଓ ଟ୍ରାକ୍ଟର ମେକାନିକ୍ · ଡିଜେଲ ଇଞ୍ଜିନ୍ · ବାଇକ୍',
    defaultPhoto: mechanicPhoto,
    specialties: [
      'Car & Tractor Diesel Engine Mechanic',
      'Two-Wheeler & Auto Breakdown Repair',
      'Hydraulic & Farm Machinery Mechanic',
    ],
  },
  {
    id: 'home_improvement',
    labelEn: 'Home Improvement',
    labelOr: 'ଗୃହ ନିର୍ମାଣ ଓ ରଙ୍ଗ',
    subTradesEn: 'Painters · Carpenters · Masons · Tiling',
    subTradesOr: 'ପେଣ୍ଟର · ବଢ଼େଇ · ରାଜମିସ୍ତ୍ରୀ · ଟାଇଲ୍ସ',
    defaultPhoto: carpenterPhoto,
    specialties: [
      'Teak Wood Carpenter & Door Frames',
      'Interior & Exterior Wall Painter',
      'Mason, Plastering & Floor Tiling',
    ],
  },
  {
    id: 'household',
    labelEn: 'Household Services',
    labelOr: 'ଘରୋଇ ସେବା',
    subTradesEn: 'Cleaners · AC / Fridge / Appliance Repair',
    subTradesOr: 'ସଫେଇ · AC / ଫ୍ରିଜ୍ / ଯନ୍ତ୍ର ମରାମତି',
    defaultPhoto: electricianPhoto,
    specialties: [
      'AC, Refrigerator & Washing Machine Repair',
      'Deep Home & Water Tank Cleaning',
      'RO Water Purifier & Geyser Technician',
    ],
  },
];

export interface KaushalProfile {
  id: string;
  role: KaushalRole;
  name: string;
  phone: string;
  locality: string;
  latitude: number;
  longitude: number;
  serviceRadiusKm: number;
  tradeCategory: TradeCategory;
  tradeSpecialty: string;
  dailyRate: number;
  visitFee: number;
  experienceYears: number;
  portfolioPhotos: string[];
  availableNow: boolean;
  verified: boolean;
  bio: string;
  joinedAt: string;
}

export interface KaushalServiceRequest {
  id: string;
  requestCode: string;
  requestMode: KaushalRequestMode;
  urgency: KaushalUrgency;
  seekerId: string;
  seekerName: string;
  seekerPhone: string;
  locality: string;
  latitude: number;
  longitude: number;
  tradeCategory: TradeCategory;
  title: string;
  description: string;
  preferredDate: string;
  assignedProviderId?: string;
  assignedProviderName?: string;
  assignedProviderPhone?: string;
  notifiedProviderIds: string[];
  estimatedArrivalMins: number;
  quotedAmount: number;
  status: KaushalRequestStatus;
  createdAt: string;
}

export interface KaushalReview {
  id: string;
  requestId: string;
  requestTitle: string;
  tradeCategory: TradeCategory;
  fromUserId: string;
  fromUserName: string;
  toUserId: string;
  toUserName: string;
  rating: number;
  tags: string[];
  comment: string;
  createdAt: string;
}

export interface KaushalStore {
  activeUserId: string;
  hasCompletedOnboarding: boolean;
  profiles: KaushalProfile[];
  requests: KaushalServiceRequest[];
  reviews: KaushalReview[];
}

const STORAGE_KEY = 'sahayata_hub_kaushal_hub_v1';

export function createKaushalId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getTradeMeta(category: TradeCategory) {
  return TRADE_CATEGORIES.find((t) => t.id === category) ?? TRADE_CATEGORIES[0];
}

export function getKaushalRoleLabel(role: KaushalRole, lang: Language): string {
  if (role === 'provider') {
    return lang === 'or' ? 'ସେବା ପ୍ରଦାନକାରୀ (Professional)' : 'Service Provider';
  }
  return lang === 'or' ? 'ଗ୍ରାହକ (Service Seeker)' : 'Service Seeker';
}

export function resolveLocalityCoords(localityText: string): {
  latitude: number;
  longitude: number;
} {
  const normalized = localityText.trim().toLowerCase();
  if (!normalized) return { ...KAUSHAL_DEFAULT_COORDS };

  const match = KAUSHAL_LOCALITY_PRESETS.find((preset) => {
    const token = preset.nameEn.split(',')[0].trim().toLowerCase();
    return (
      normalized.includes(preset.id) ||
      normalized.includes(token) ||
      localityText.includes(preset.nameOr.split(',')[0].trim())
    );
  });

  return match
    ? { latitude: match.latitude, longitude: match.longitude }
    : { ...KAUSHAL_DEFAULT_COORDS };
}

/**
 * Estimates arrival time in minutes based on distance (km) and service urgency.
 */
export function estimateArrivalMinutes(distanceKm: number, urgency: KaushalUrgency): number {
  const travelMins = Math.round(distanceKm * 2.6);
  const prepBuffer = urgency === 'emergency' ? 8 : urgency === 'same_day' ? 20 : 35;
  return Math.max(10, Math.min(240, travelMins + prepBuffer));
}

export function getProviderTrustStats(
  providerId: string,
  reviews: KaushalReview[],
  requests: KaushalServiceRequest[]
): {
  averageRating: number;
  reviewCount: number;
  completedJobs: number;
} {
  const received = reviews.filter((r) => r.toUserId === providerId);
  const completedJobs = requests.filter(
    (req) => req.assignedProviderId === providerId && req.status === 'completed'
  ).length;

  if (received.length === 0) {
    return { averageRating: 0, reviewCount: 0, completedJobs };
  }
  const sum = received.reduce((acc, item) => acc + item.rating, 0);
  return {
    averageRating: Math.round((sum / received.length) * 10) / 10,
    reviewCount: received.length,
    completedJobs: Math.max(completedJobs, received.length),
  };
}

export function hasReviewedKaushalRequest(
  reviews: KaushalReview[],
  requestId: string,
  fromUserId: string
): boolean {
  return reviews.some((r) => r.requestId === requestId && r.fromUserId === fromUserId);
}

/**
 * Geo-fences registered providers for a given trade category and customer location.
 * A provider is notified if they offer that trade AND customer distance <= provider.serviceRadiusKm.
 */
export function findGeoMatchedProviders(
  profiles: KaushalProfile[],
  tradeCategory: TradeCategory,
  customerLat: number,
  customerLon: number
): Array<{ provider: KaushalProfile; distanceKm: number }> {
  return profiles
    .filter((p) => p.role === 'provider' && p.tradeCategory === tradeCategory)
    .map((provider) => ({
      provider,
      distanceKm: calculateDistanceKm(
        customerLat,
        customerLon,
        provider.latitude,
        provider.longitude
      ),
    }))
    .filter(({ provider, distanceKm }) => distanceKm <= provider.serviceRadiusKm + 0.05)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export function getSeedKaushalStore(): KaushalStore {
  const today = getTodayIso();
  const yesterday = addDaysIso(-1);
  const threeDaysAgo = addDaysIso(-3);

  const profiles: KaushalProfile[] = [
    {
      id: 'kh_seeker_ananya',
      role: 'seeker',
      name: 'Ananya Mishra',
      phone: '+91 94372 51094',
      locality: 'Ichhapur, Sambalpur',
      latitude: 21.5112,
      longitude: 83.8842,
      serviceRadiusKm: 20,
      tradeCategory: 'plumbing',
      tradeSpecialty: 'Homeowner & Resident',
      dailyRate: 0,
      visitFee: 0,
      experienceYears: 0,
      portfolioPhotos: [],
      availableNow: true,
      verified: true,
      bio: 'Resident in Ichhapur looking for reliable local tradespeople for home maintenance.',
      joinedAt: '2025-01-10',
    },
    {
      id: 'kh_pro_prakash_plumber',
      role: 'provider',
      name: 'Prakash Swain',
      phone: '+91 98614 22019',
      locality: 'Ichhapur, Sambalpur',
      latitude: 21.514,
      longitude: 83.881,
      serviceRadiusKm: 15,
      tradeCategory: 'plumbing',
      tradeSpecialty: 'Emergency Leak & Pipeline Plumber',
      dailyRate: 700,
      visitFee: 150,
      experienceYears: 9,
      portfolioPhotos: [plumberPhoto],
      availableNow: true,
      verified: true,
      bio: '24x7 emergency pipe leak repair, CPVC bathroom fitting, overhead tank float valves, and borewell motor lines in Ichhapur, Burla & Hirakud.',
      joinedAt: '2024-09-12',
    },
    {
      id: 'kh_pro_suresh_electrician',
      role: 'provider',
      name: 'Suresh Nayak',
      phone: '+91 94378 33410',
      locality: 'Burla, Sambalpur',
      latitude: 21.5036,
      longitude: 83.8736,
      serviceRadiusKm: 20,
      tradeCategory: 'electrical',
      tradeSpecialty: 'Residential Electrician & MCB Panel',
      dailyRate: 750,
      visitFee: 150,
      experienceYears: 11,
      portfolioPhotos: [electricianPhoto],
      availableNow: true,
      verified: true,
      bio: 'ITI-certified electrician for MCB boards, complete house rewiring, inverter setup, earthing, and submersible starter repair.',
      joinedAt: '2024-08-22',
    },
    {
      id: 'kh_pro_tapan_mechanic',
      role: 'provider',
      name: 'Tapan Behera',
      phone: '+91 99374 60812',
      locality: 'Dhankauda, Sambalpur',
      latitude: 21.4685,
      longitude: 83.9912,
      serviceRadiusKm: 25,
      tradeCategory: 'mechanical',
      tradeSpecialty: 'Car & Tractor Diesel Engine Mechanic',
      dailyRate: 950,
      visitFee: 200,
      experienceYears: 13,
      portfolioPhotos: [mechanicPhoto],
      availableNow: true,
      verified: true,
      bio: 'On-site roadside & farm breakdown mechanic for Mahindra/Swaraj tractors, diesel jeeps, cars, clutch overhauls, and hydraulic pumps.',
      joinedAt: '2024-07-05',
    },
    {
      id: 'kh_pro_kailash_carpenter',
      role: 'provider',
      name: 'Kailash Maharana',
      phone: '+91 93371 78245',
      locality: 'Sambalpur Town',
      latitude: 21.4669,
      longitude: 83.9756,
      serviceRadiusKm: 20,
      tradeCategory: 'home_improvement',
      tradeSpecialty: 'Teak Wood Carpenter, Painter & Mason',
      dailyRate: 900,
      visitFee: 150,
      experienceYears: 15,
      portfolioPhotos: [carpenterPhoto],
      availableNow: true,
      verified: true,
      bio: 'Custom teak doors, kitchen woodwork, weatherproof exterior painting, and neat tile/brickwork finishing with transparent daily or contract pricing.',
      joinedAt: '2024-06-14',
    },
    {
      id: 'kh_pro_biswajit_plumber',
      role: 'provider',
      name: 'Biswajit Mohanty',
      phone: '+91 82493 11590',
      locality: 'Hirakud, Sambalpur',
      latitude: 21.5226,
      longitude: 83.8712,
      serviceRadiusKm: 20,
      tradeCategory: 'plumbing',
      tradeSpecialty: 'Bathroom CPVC Fitting & Sanitaryware',
      dailyRate: 780,
      visitFee: 150,
      experienceYears: 8,
      portfolioPhotos: [plumberPhoto],
      availableNow: true,
      verified: true,
      bio: 'Specialist in concealed mixer valves, solar water heater plumbing, pressure booster pumps, and bathroom renovation.',
      joinedAt: '2024-11-01',
    },
    {
      id: 'kh_pro_mina_household',
      role: 'provider',
      name: 'Mina Sahoo & Appliance Care',
      phone: '+91 98619 54218',
      locality: 'Burla, Sambalpur',
      latitude: 21.5015,
      longitude: 83.8768,
      serviceRadiusKm: 15,
      tradeCategory: 'household',
      tradeSpecialty: 'AC, Fridge Repair & Deep Home Cleaning',
      dailyRate: 650,
      visitFee: 120,
      experienceYears: 6,
      portfolioPhotos: [electricianPhoto],
      availableNow: true,
      verified: true,
      bio: 'Trained local team for split AC servicing, fridge gas refill, washing machine motor repair, and mechanized kitchen/tank deep cleaning.',
      joinedAt: '2025-01-03',
    },
  ];

  const requests: KaushalServiceRequest[] = [
    {
      id: 'kh_req_seed_1',
      requestCode: 'KH-2041',
      requestMode: 'emergency_broadcast',
      urgency: 'emergency',
      seekerId: 'kh_seeker_ananya',
      seekerName: 'Ananya Mishra',
      seekerPhone: '+91 94372 51094',
      locality: 'Ichhapur, Sambalpur',
      latitude: 21.5112,
      longitude: 83.8842,
      tradeCategory: 'plumbing',
      title: 'Emergency Kitchen Pipe Burst in Ichhapur',
      description: 'Main CPVC elbow joint under kitchen sink burst. Need immediate shut-off valve replacement and pressure check.',
      preferredDate: today,
      assignedProviderId: 'kh_pro_prakash_plumber',
      assignedProviderName: 'Prakash Swain',
      assignedProviderPhone: '+91 98614 22019',
      notifiedProviderIds: ['kh_pro_prakash_plumber', 'kh_pro_biswajit_plumber'],
      estimatedArrivalMins: 15,
      quotedAmount: 450,
      status: 'booked',
      createdAt: today,
    },
    {
      id: 'kh_req_seed_2',
      requestCode: 'KH-1988',
      requestMode: 'direct_booking',
      urgency: 'scheduled',
      seekerId: 'kh_seeker_ananya',
      seekerName: 'Ananya Mishra',
      seekerPhone: '+91 94372 51094',
      locality: 'Ichhapur, Sambalpur',
      latitude: 21.5112,
      longitude: 83.8842,
      tradeCategory: 'electrical',
      title: 'MCB Distribution Board & Inverter Wiring',
      description: 'Replaced old fuse box with 8-way MCB panel and connected living room inverter line cleanly.',
      preferredDate: threeDaysAgo,
      assignedProviderId: 'kh_pro_suresh_electrician',
      assignedProviderName: 'Suresh Nayak',
      assignedProviderPhone: '+91 94378 33410',
      notifiedProviderIds: ['kh_pro_suresh_electrician'],
      estimatedArrivalMins: 22,
      quotedAmount: 750,
      status: 'completed',
      createdAt: threeDaysAgo,
    },
    {
      id: 'kh_req_seed_3',
      requestCode: 'KH-2019',
      requestMode: 'quote_request',
      urgency: 'same_day',
      seekerId: 'kh_seeker_ananya',
      seekerName: 'Ananya Mishra',
      seekerPhone: '+91 94372 51094',
      locality: 'Ichhapur, Sambalpur',
      latitude: 21.5112,
      longitude: 83.8842,
      tradeCategory: 'home_improvement',
      title: 'Teak Main Door Alignment & Varnish Polish',
      description: 'Front teak door hinges loosening in monsoon moisture; needs planing, brass hinge refit, and melamine polish.',
      preferredDate: yesterday,
      assignedProviderId: 'kh_pro_kailash_carpenter',
      assignedProviderName: 'Kailash Maharana',
      assignedProviderPhone: '+91 93371 78245',
      notifiedProviderIds: ['kh_pro_kailash_carpenter'],
      estimatedArrivalMins: 35,
      quotedAmount: 900,
      status: 'completed',
      createdAt: yesterday,
    },
  ];

  const reviews: KaushalReview[] = [
    {
      id: 'kh_rev_seed_1',
      requestId: 'kh_req_seed_2',
      requestTitle: 'MCB Distribution Board & Inverter Wiring',
      tradeCategory: 'electrical',
      fromUserId: 'kh_seeker_ananya',
      fromUserName: 'Ananya Mishra',
      toUserId: 'kh_pro_suresh_electrician',
      toUserName: 'Suresh Nayak',
      rating: 5,
      tags: ['On-Time Arrival', 'Quality Work', 'Transparent Pricing'],
      comment: 'Neat color-coded MCB labeling and tested every room socket before leaving. Zero hidden charges.',
      createdAt: threeDaysAgo,
    },
    {
      id: 'kh_rev_seed_2',
      requestId: 'kh_req_seed_prev_plumb',
      requestTitle: 'Overhead Tank Valve & Leak Repair',
      tradeCategory: 'plumbing',
      fromUserId: 'kh_seeker_demo_2',
      fromUserName: 'Debasis Panda',
      toUserId: 'kh_pro_prakash_plumber',
      toUserName: 'Prakash Swain',
      rating: 5,
      tags: ['Emergency Ready', 'On-Time Arrival'],
      comment: 'Reached Ichhapur in 15 minutes during a Sunday pipe leak and fixed it cleanly with genuine CPVC parts.',
      createdAt: threeDaysAgo,
    },
    {
      id: 'kh_rev_seed_3',
      requestId: 'kh_req_seed_prev_mech',
      requestTitle: 'Tractor Hydraulic Pump & Clutch Tune',
      tradeCategory: 'mechanical',
      fromUserId: 'kh_seeker_demo_3',
      fromUserName: 'Ramesh Pradhan',
      toUserId: 'kh_pro_tapan_mechanic',
      toUserName: 'Tapan Behera',
      rating: 5,
      tags: ['Skilled Diagnostics', 'Fair Rates'],
      comment: 'Came directly to the field with full tool kit and got the tractor running within 2 hours.',
      createdAt: threeDaysAgo,
    },
    {
      id: 'kh_rev_seed_4',
      requestId: 'kh_req_seed_prev_house',
      requestTitle: 'Split AC Servicing & Filter Deep Clean',
      tradeCategory: 'household',
      fromUserId: 'kh_seeker_demo_2',
      fromUserName: 'Debasis Panda',
      toUserId: 'kh_pro_mina_household',
      toUserName: 'Mina Sahoo & Appliance Care',
      rating: 5,
      tags: ['Clean Finish', 'Polite Team'],
      comment: 'Very thorough indoor and outdoor coil wash, left the room spotless.',
      createdAt: yesterday,
    },
  ];

  return {
    activeUserId: 'kh_seeker_ananya',
    hasCompletedOnboarding: false,
    profiles,
    requests,
    reviews,
  };
}

export function loadKaushalStore(): KaushalStore {
  const seed = getSeedKaushalStore();
  if (typeof window === 'undefined') return seed;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return seed;
    const parsed = JSON.parse(raw) as Partial<KaushalStore>;
    if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
      return {
        activeUserId:
          typeof parsed.activeUserId === 'string' &&
          parsed.profiles.some((p) => p.id === parsed.activeUserId)
            ? parsed.activeUserId
            : parsed.profiles[0].id,
        hasCompletedOnboarding: Boolean(parsed.hasCompletedOnboarding),
        profiles: parsed.profiles.map((p) => ({
          ...p,
          portfolioPhotos:
            Array.isArray(p.portfolioPhotos) && p.portfolioPhotos.length > 0
              ? p.portfolioPhotos
              : p.role === 'provider'
              ? [getTradeMeta(p.tradeCategory).defaultPhoto]
              : [],
        })),
        requests: Array.isArray(parsed.requests) ? parsed.requests : seed.requests,
        reviews: Array.isArray(parsed.reviews) ? parsed.reviews : seed.reviews,
      };
    }
  } catch {
    // fallback cleanly to seed
  }
  return seed;
}

export function saveKaushalStore(store: KaushalStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota limits
  }
}

/**
 * Compresses an uploaded image file into a lightweight JPEG data URL for portfolio display.
 */
export function compressPortfolioImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxDim = 720;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
