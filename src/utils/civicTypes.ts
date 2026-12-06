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

export interface CivicAuthorityDirectoryItem {
  authorityId: string;
  authorityType: CivicAuthorityType;
  authorityName: string;
  authorityNameOr: string;
  jurisdictionLabel: string;
  helpline: string;
  supportedCategories: CivicCategoryId[];
}

export interface CivicCategoryMeta {
  id: CivicCategoryId;
  labelEn: string;
  labelOr: string;
  shortDescEn: string;
  shortDescOr: string;
  exampleEn: string;
  defaultAuthorityHintEn: string;
  defaultAuthorityHintOr: string;
}

export const CIVIC_CATEGORIES: CivicCategoryMeta[] = [
  {
    id: 'sanitation',
    labelEn: 'Sanitation & Waste',
    labelOr: 'ପରିମଳ ଓ ଅଳିଆ ଆବର୍ଜନା',
    shortDescEn: 'Overflowing bins, uncollected garbage, public toilet hygiene',
    shortDescOr: 'ଅଳିଆ ଗଦା, ଡଷ୍ଟବିନ୍ ଭର୍ତ୍ତି, ସାର୍ବଜନୀନ ଶୌଚାଳୟ ସଫେଇ',
    exampleEn: 'Overflowing community waste bin near market lane',
    defaultAuthorityHintEn: 'Municipal Sanitation Wing / Gram Panchayat Swachhata Cell',
    defaultAuthorityHintOr: 'ପୌର ପରିମଳ ବିଭାଗ / ଗ୍ରାମ ପଞ୍ଚାୟତ ସ୍ୱଚ୍ଛତା ସେଲ୍',
  },
  {
    id: 'roads',
    labelEn: 'Roads & Potholes',
    labelOr: 'ରାସ୍ତା ଓ ଖାଲଖମା',
    shortDescEn: 'Potholes, broken culverts, damaged village or ward roads',
    shortDescOr: 'ରାସ୍ତା ଖାଲ, ଭଙ୍ଗା ପୋଲ/କଲଭର୍ଟ, ଖରାପ ଗାଁ ବା ୱାର୍ଡ ରାସ୍ତା',
    exampleEn: 'Deep pothole near school crossing causing accidents',
    defaultAuthorityHintEn: 'Municipal Roads Division / Rural Works & Panchayat Samiti',
    defaultAuthorityHintOr: 'ପୌର ରାସ୍ତା ବିଭାଗ / ଗ୍ରାମ୍ୟ ଉନ୍ନୟନ ଓ ପଞ୍ଚାୟତ ସମିତି',
  },
  {
    id: 'streetlights',
    labelEn: 'Streetlights & Power',
    labelOr: 'ଷ୍ଟ୍ରିଟ୍‌ଲାଇଟ୍ ଓ ବିଦ୍ୟୁତ୍',
    shortDescEn: 'Non-working LED poles, dark streets, loose feeder cables',
    shortDescOr: 'ଅଚଳ ଷ୍ଟ୍ରିଟ୍‌ଲାଇଟ୍, ଅନ୍ଧାର ରାସ୍ତା, ଖୋଲା ବିଦ୍ୟୁତ୍ ତାର',
    exampleEn: 'Streetlights not glowing on main junction for 3 nights',
    defaultAuthorityHintEn: 'TPCODL / TPNODL / TPSODL / TPWODL Utility Board',
    defaultAuthorityHintOr: 'ରାଜ୍ୟ ବିଦ୍ୟୁତ୍ ଓ ଷ୍ଟ୍ରିଟ୍‌ଲାଇଟ୍ ବୋର୍ଡ (DISCOM)',
  },
  {
    id: 'water_supply',
    labelEn: 'Water Supply & Leaks',
    labelOr: 'ଜଳ ଯୋଗାଣ ଓ ପାଇପ୍ ଲିକ୍',
    shortDescEn: 'Burst water pipeline, dry standpost, handpump repair',
    shortDescOr: 'ଫଟା ପାଣି ପାଇପ୍, ପାନୀୟ ଜଳ ଅଭାବ, ଅଚଳ ନଳକୂପ',
    exampleEn: 'Main drinking water pipeline leaking near ward square',
    defaultAuthorityHintEn: 'WATCO Urban / RWSS Rural Water Utility Board',
    defaultAuthorityHintOr: 'WATCO ସହରୀ / RWSS ଗ୍ରାମୀଣ ଜଳ ବୋର୍ଡ',
  },
  {
    id: 'drainage',
    labelEn: 'Drainage & Waterlogging',
    labelOr: 'ନାଳ ଓ ଜଳବନ୍ଦୀ',
    shortDescEn: 'Choked drains, stagnant monsoon water, open manholes',
    shortDescOr: 'ବନ୍ଦ ନାଳ, ବର୍ଷା ପାଣି ଜମିବା, ଖୋଲା ମ୍ୟାନ୍‌ହୋଲ୍',
    exampleEn: 'Blocked storm drain causing knee-deep waterlogging',
    defaultAuthorityHintEn: 'Municipal Storm-Water Wing / Block Drainage Cell',
    defaultAuthorityHintOr: 'ପୌର ବର୍ଷାଜଳ ବିଭାଗ / ବ୍ଲକ୍ ନାଳ ନିଷ୍କାସନ ସେଲ୍',
  },
  {
    id: 'public_safety',
    labelEn: 'Public Safety & Hazards',
    labelOr: 'ଜନସୁରକ୍ଷା ଓ ବିପଦ',
    shortDescEn: 'Fallen trees, unsafe structures, footpath encroachments',
    shortDescOr: 'ପଡ଼ିଥିବା ଗଛ, ଅସୁରକ୍ଷିତ ନିର୍ମାଣ, ରାସ୍ତା ଅବରୋଧ',
    exampleEn: 'Fallen tree branch blocking residential lane entrance',
    defaultAuthorityHintEn: 'Municipal Enforcement / Panchayat Samiti Control Room',
    defaultAuthorityHintOr: 'ପୌର ପ୍ରବର୍ତ୍ତନ / ପଞ୍ଚାୟତ ସମିତି ନିୟନ୍ତ୍ରଣ କକ୍ଷ',
  },
];

export const CIVIC_STATUS_STEPS: Array<{
  status: CivicStatus;
  labelEn: string;
  labelOr: string;
}> = [
  { status: 'SUBMITTED', labelEn: 'Submitted', labelOr: 'ଦାଖଲ' },
  { status: 'ROUTED', labelEn: 'Routed', labelOr: 'ପ୍ରେରିତ' },
  { status: 'ACKNOWLEDGED', labelEn: 'Acknowledged', labelOr: 'ଗୃହୀତ' },
  { status: 'CREW_DISPATCHED', labelEn: 'Crew Dispatched', labelOr: 'ଦଳ ପ୍ରେରଣ' },
  { status: 'IN_PROGRESS', labelEn: 'In Progress', labelOr: 'କାର୍ଯ୍ୟ ଚାଲିଛି' },
  { status: 'RESOLVED', labelEn: 'Resolved', labelOr: 'ସମାଧାନ' },
];

export interface DistrictGeoPreset {
  name: string;
  nameOr: string;
  aliases?: string[];
  discom: 'TPCODL' | 'TPNODL' | 'TPSODL' | 'TPWODL';
  latitude: number;
  longitude: number;
  urbanBody: string;
  sampleWard: string;
  samplePanchayat: string;
}

export const QUICK_SELECT_DISTRICTS: readonly string[] = ['Subarnapur', 'Sambalpur'];

export const ODISHA_CIVIC_DISTRICTS: DistrictGeoPreset[] = [
  {
    name: 'Angul',
    nameOr: 'ଅନୁଗୁଳ',
    discom: 'TPCODL',
    latitude: 20.8409,
    longitude: 85.1012,
    urbanBody: 'Angul Municipality',
    sampleWard: 'Ward 08, Amalapada',
    samplePanchayat: 'Banarpal Gram Panchayat',
  },
  {
    name: 'Balangir',
    nameOr: 'ବଲାଙ୍ଗୀର',
    aliases: ['Bolangir'],
    discom: 'TPWODL',
    latitude: 20.7011,
    longitude: 83.4846,
    urbanBody: 'Balangir Municipality',
    sampleWard: 'Ward 10, Rugudipada',
    samplePanchayat: 'Patnagarh Gram Panchayat',
  },
  {
    name: 'Balasore',
    nameOr: 'ବାଲେଶ୍ୱର',
    aliases: ['Baleswar'],
    discom: 'TPNODL',
    latitude: 21.4934,
    longitude: 86.9335,
    urbanBody: 'Balasore Municipality',
    sampleWard: 'Ward 07, Motiganj',
    samplePanchayat: 'Remuna Block — Ganeswarpur GP',
  },
  {
    name: 'Bargarh',
    nameOr: 'ବରଗଡ଼',
    discom: 'TPWODL',
    latitude: 21.3351,
    longitude: 83.6194,
    urbanBody: 'Bargarh Municipality',
    sampleWard: 'Ward 12, Bhatli Road',
    samplePanchayat: 'Attabira Gram Panchayat',
  },
  {
    name: 'Bhadrak',
    nameOr: 'ଭଦ୍ରକ',
    discom: 'TPNODL',
    latitude: 21.0574,
    longitude: 86.4963,
    urbanBody: 'Bhadrak Municipality',
    sampleWard: 'Ward 06, Charampa',
    samplePanchayat: 'Basudevpur Gram Panchayat',
  },
  {
    name: 'Boudh',
    nameOr: 'ବୌଦ୍ଧ',
    discom: 'TPSODL',
    latitude: 20.8364,
    longitude: 84.3264,
    urbanBody: 'Boudhgarh NAC',
    sampleWard: 'Ward 04, Butupali',
    samplePanchayat: 'Harabhanga Gram Panchayat',
  },
  {
    name: 'Cuttack',
    nameOr: 'କଟକ',
    discom: 'TPCODL',
    latitude: 20.4625,
    longitude: 85.883,
    urbanBody: 'Cuttack Municipal Corporation (CMC)',
    sampleWard: 'Ward 18, Badambadi',
    samplePanchayat: 'Niali Gram Panchayat',
  },
  {
    name: 'Deogarh',
    nameOr: 'ଦେବଗଡ଼',
    aliases: ['Debagarh'],
    discom: 'TPWODL',
    latitude: 21.5396,
    longitude: 84.7337,
    urbanBody: 'Deogarh Municipality',
    sampleWard: 'Ward 03, Rajamunda',
    samplePanchayat: 'Barkote Gram Panchayat',
  },
  {
    name: 'Dhenkanal',
    nameOr: 'ଢେଙ୍କାନାଳ',
    discom: 'TPCODL',
    latitude: 20.6505,
    longitude: 85.5981,
    urbanBody: 'Dhenkanal Municipality',
    sampleWard: 'Ward 09, Station Bazar',
    samplePanchayat: 'Hindol Gram Panchayat',
  },
  {
    name: 'Gajapati',
    nameOr: 'ଗଜପତି',
    discom: 'TPSODL',
    latitude: 18.7846,
    longitude: 84.0942,
    urbanBody: 'Paralakhemundi Municipality',
    sampleWard: 'Ward 05, Palace Street',
    samplePanchayat: 'Kashinagar Gram Panchayat',
  },
  {
    name: 'Ganjam',
    nameOr: 'ଗଞ୍ଜାମ',
    discom: 'TPSODL',
    latitude: 19.315,
    longitude: 84.7941,
    urbanBody: 'Berhampur Municipal Corporation (BeMC)',
    sampleWard: 'Ward 15, Gandhinagar',
    samplePanchayat: 'Chhatrapur Block — Kanamana GP',
  },
  {
    name: 'Jagatsinghpur',
    nameOr: 'ଜଗତସିଂହପୁର',
    discom: 'TPCODL',
    latitude: 20.2547,
    longitude: 86.1711,
    urbanBody: 'Jagatsinghpur Municipality',
    sampleWard: 'Ward 07, Sanabazar',
    samplePanchayat: 'Tirtol Gram Panchayat',
  },
  {
    name: 'Jajpur',
    nameOr: 'ଯାଜପୁର',
    discom: 'TPNODL',
    latitude: 20.8484,
    longitude: 86.3377,
    urbanBody: 'Jajpur Municipality',
    sampleWard: 'Ward 04, Biraja Haat',
    samplePanchayat: 'Dharmasala Gram Panchayat',
  },
  {
    name: 'Jharsuguda',
    nameOr: 'ଝାରସୁଗୁଡ଼ା',
    discom: 'TPWODL',
    latitude: 21.8554,
    longitude: 84.0062,
    urbanBody: 'Jharsuguda Municipality',
    sampleWard: 'Ward 11, Sarbahal',
    samplePanchayat: 'Laikera Gram Panchayat',
  },
  {
    name: 'Kalahandi',
    nameOr: 'କଳାହାଣ୍ଡି',
    discom: 'TPWODL',
    latitude: 19.9077,
    longitude: 83.1649,
    urbanBody: 'Bhawanipatna Municipality',
    sampleWard: 'Ward 08, Bahadur Bagicha',
    samplePanchayat: 'Junagarh Gram Panchayat',
  },
  {
    name: 'Kandhamal',
    nameOr: 'କନ୍ଧମାଳ',
    discom: 'TPSODL',
    latitude: 20.4701,
    longitude: 84.2335,
    urbanBody: 'Phulbani Municipality',
    sampleWard: 'Ward 04, Masterpada',
    samplePanchayat: 'G. Udayagiri Gram Panchayat',
  },
  {
    name: 'Kendrapara',
    nameOr: 'କେନ୍ଦ୍ରାପଡ଼ା',
    discom: 'TPCODL',
    latitude: 20.5011,
    longitude: 86.4222,
    urbanBody: 'Kendrapara Municipality',
    sampleWard: 'Ward 08, Tinimuhani',
    samplePanchayat: 'Pattamundai Gram Panchayat',
  },
  {
    name: 'Keonjhar',
    nameOr: 'କେନ୍ଦୁଝର',
    aliases: ['Kendujhar'],
    discom: 'TPNODL',
    latitude: 21.6289,
    longitude: 85.5817,
    urbanBody: 'Keonjhargarh Municipality',
    sampleWard: 'Ward 06, Mining Road',
    samplePanchayat: 'Ghatagaon Gram Panchayat',
  },
  {
    name: 'Khordha',
    nameOr: 'ଖୋର୍ଦ୍ଧା',
    aliases: ['Bhubaneswar', 'Khurda'],
    discom: 'TPCODL',
    latitude: 20.2961,
    longitude: 85.8245,
    urbanBody: 'Bhubaneswar Municipal Corporation (BMC)',
    sampleWard: 'Ward 24, Saheed Nagar',
    samplePanchayat: 'Jatni Block — Benapanjari GP',
  },
  {
    name: 'Koraput',
    nameOr: 'କୋରାପୁଟ',
    discom: 'TPSODL',
    latitude: 18.8135,
    longitude: 82.7123,
    urbanBody: 'Koraput / Jeypore Municipality',
    sampleWard: 'Ward 06, Main Road',
    samplePanchayat: 'Semiliguda Gram Panchayat',
  },
  {
    name: 'Malkangiri',
    nameOr: 'ମାଲକାନଗିରି',
    discom: 'TPSODL',
    latitude: 18.3476,
    longitude: 81.8841,
    urbanBody: 'Malkangiri Municipality',
    sampleWard: 'Ward 05, Subhash Bose Chowk',
    samplePanchayat: 'Kalimela Gram Panchayat',
  },
  {
    name: 'Mayurbhanj',
    nameOr: 'ମୟୂରଭଞ୍ଜ',
    aliases: ['Baripada'],
    discom: 'TPNODL',
    latitude: 21.932,
    longitude: 86.7267,
    urbanBody: 'Baripada Municipality',
    sampleWard: 'Ward 05, Station Bazar',
    samplePanchayat: 'Betnoti Gram Panchayat',
  },
  {
    name: 'Nabarangpur',
    nameOr: 'ନବରଙ୍ଗପୁର',
    aliases: ['Nabarangapur'],
    discom: 'TPSODL',
    latitude: 19.2311,
    longitude: 82.5483,
    urbanBody: 'Nabarangpur Municipality',
    sampleWard: 'Ward 07, Ichhabatiguda',
    samplePanchayat: 'Umerkote Gram Panchayat',
  },
  {
    name: 'Nayagarh',
    nameOr: 'ନୟାଗଡ଼',
    discom: 'TPCODL',
    latitude: 20.1289,
    longitude: 85.0956,
    urbanBody: 'Nayagarh Municipality',
    sampleWard: 'Ward 06, College Road',
    samplePanchayat: 'Odagaon Gram Panchayat',
  },
  {
    name: 'Nuapada',
    nameOr: 'ନୂଆପଡ଼ା',
    discom: 'TPWODL',
    latitude: 20.8068,
    longitude: 82.5364,
    urbanBody: 'Khariar Road NAC / Nuapada NAC',
    sampleWard: 'Ward 04, Ekta Chowk',
    samplePanchayat: 'Komna Gram Panchayat',
  },
  {
    name: 'Puri',
    nameOr: 'ପୁରୀ',
    discom: 'TPCODL',
    latitude: 19.8135,
    longitude: 85.8312,
    urbanBody: 'Puri Municipality',
    sampleWard: 'Ward 11, Grand Road',
    samplePanchayat: 'Pipili Block — Teisipur GP',
  },
  {
    name: 'Rayagada',
    nameOr: 'ରାୟଗଡ଼ା',
    discom: 'TPSODL',
    latitude: 19.1712,
    longitude: 83.4163,
    urbanBody: 'Rayagada Municipality',
    sampleWard: 'Ward 09, Kapilash Road',
    samplePanchayat: 'Gunupur Gram Panchayat',
  },
  {
    name: 'Sambalpur',
    nameOr: 'ସମ୍ବଲପୁର',
    discom: 'TPWODL',
    latitude: 21.4669,
    longitude: 83.9812,
    urbanBody: 'Sambalpur Municipal Corporation (SMC)',
    sampleWard: 'Ward 09, Khetrajpur',
    samplePanchayat: 'Dhankauda Block — Gunderpur GP',
  },
  {
    name: 'Subarnapur',
    nameOr: 'ସୁବର୍ଣ୍ଣପୁର',
    aliases: ['Sonepur'],
    discom: 'TPWODL',
    latitude: 20.8333,
    longitude: 83.9167,
    urbanBody: 'Sonepur Municipality',
    sampleWard: 'Ward 06, Majhipada',
    samplePanchayat: 'Binka Block — Dunguripali GP',
  },
  {
    name: 'Sundargarh',
    nameOr: 'ସୁନ୍ଦରଗଡ଼',
    aliases: ['Rourkela'],
    discom: 'TPWODL',
    latitude: 22.2604,
    longitude: 84.8536,
    urbanBody: 'Rourkela Municipal Corporation (RMC)',
    sampleWard: 'Ward 22, Civil Township',
    samplePanchayat: 'Bisra Gram Panchayat',
  },
];

export function previewAuthorityDestination(params: {
  category: CivicCategoryId;
  localityType: CivicLocalityType;
  district: string;
  wardOrPanchayat: string;
  severity: CivicSeverity;
}): {
  authorityType: CivicAuthorityType;
  authorityLabelEn: string;
  authorityLabelOr: string;
  typeBadgeEn: string;
  typeBadgeOr: string;
  slaHours: number;
  helpline: string;
} {
  const { category, localityType, district, wardOrPanchayat, severity } = params;
  const slaHours =
    severity === 'urgent' ? 6 : severity === 'high' ? 18 : severity === 'medium' ? 48 : 72;
  const preset = ODISHA_CIVIC_DISTRICTS.find((d) => d.name === district);

  if (category === 'streetlights') {
    const discom = preset?.discom ?? 'TPCODL';
    return {
      authorityType: 'UTILITY_BOARD',
      authorityLabelEn: `${discom} Power & Streetlight Utility Board (${district})`,
      authorityLabelOr: `${discom} ବିଦ୍ୟୁତ୍ ଓ ଷ୍ଟ୍ରିଟ୍‌ଲାଇଟ୍ ବୋର୍ଡ (${district})`,
      typeBadgeEn: 'Utility Board',
      typeBadgeOr: 'ୟୁଟିଲିଟି ବୋର୍ଡ',
      slaHours,
      helpline: '1912',
    };
  }

  if (category === 'water_supply') {
    const isUrban = localityType === 'urban_municipal';
    return {
      authorityType: 'UTILITY_BOARD',
      authorityLabelEn: isUrban
        ? `WATCO Urban Water Utility Board (${district})`
        : `RWSS Rural Water Supply Board (${district})`,
      authorityLabelOr: isUrban
        ? `WATCO ସହରୀ ଜଳ ବୋର୍ଡ (${district})`
        : `RWSS ଗ୍ରାମୀଣ ଜଳ ଯୋଗାଣ ବୋର୍ଡ (${district})`,
      typeBadgeEn: 'Utility Board',
      typeBadgeOr: 'ୟୁଟିଲିଟି ବୋର୍ଡ',
      slaHours,
      helpline: '1800-345-6783',
    };
  }

  if (localityType === 'rural_panchayat') {
    const gp = wardOrPanchayat.trim() || `${district} Gram Panchayat`;
    return {
      authorityType: 'GRAM_PANCHAYAT',
      authorityLabelEn: `${gp} & ${district} Panchayat Samiti`,
      authorityLabelOr: `${gp} ଓ ${district} ପଞ୍ଚାୟତ ସମିତି`,
      typeBadgeEn: 'Gram Panchayat',
      typeBadgeOr: 'ଗ୍ରାମ ପଞ୍ଚାୟତ',
      slaHours,
      helpline: '1800-345-6770',
    };
  }

  const body = preset?.urbanBody || `${district} Municipality (ULB)`;
  return {
    authorityType: 'MUNICIPAL_CORPORATION',
    authorityLabelEn: body,
    authorityLabelOr: `${body}`,
    typeBadgeEn: 'Municipal Corporation / ULB',
    typeBadgeOr: 'ମହାନଗର ନିଗମ / ପୌରପାଳିକା',
    slaHours,
    helpline: district === 'Khordha' ? '1929' : '1800-345-8289',
  };
}

/**
 * Stamps GPS coordinates, timestamp, and locality strip directly onto a resized JPEG
 * evidence photo using an offscreen HTML5 Canvas so every uploaded photo carries
 * visible, tamper-evident geo-tag metadata while keeping payload size compact.
 */
export async function stampGeoTagOntoPhoto(
  sourceDataUrl: string,
  geo: { latitude: number; longitude: number; accuracyMeters: number | null; district: string; locality: string }
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxWidth = 960;
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const width = Math.max(320, Math.round(img.width * scale));
      const height = Math.max(240, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(sourceDataUrl);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);

      // Measured dark scrim footer strip for crisp WCAG AA geo-tag readability
      const barHeight = Math.max(52, Math.round(height * 0.11));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(0, height - barHeight, width, barHeight);

      const fontSize = Math.max(12, Math.round(width * 0.017));
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;

      const coordsLine = `GPS ${geo.latitude.toFixed(5)}°N, ${geo.longitude.toFixed(5)}°E${
        geo.accuracyMeters !== null ? ` (±${Math.round(geo.accuracyMeters)}m)` : ''
      }`;
      const placeLine = `${geo.locality ? `${geo.locality}, ` : ''}${geo.district}, Odisha · ${new Date().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })}`;

      const padX = Math.round(width * 0.022);
      ctx.fillText(coordsLine, padX, height - barHeight + Math.round(barHeight * 0.42));
      ctx.fillStyle = '#CBD5E1';
      ctx.font = `500 ${Math.max(11, fontSize - 1)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(placeLine.slice(0, 88), padX, height - barHeight + Math.round(barHeight * 0.78));

      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => reject(new Error('Could not process selected image file.'));
    img.src = sourceDataUrl;
  });
}

export function buildSafeOsmCoordinateUrl(latitude: number, longitude: number): string {
  const lat = Math.max(-90, Math.min(90, latitude)).toFixed(6);
  const lng = Math.max(-180, Math.min(180, longitude)).toFixed(6);
  return `https://www.openstreetmap.org/?mlat=${encodeURIComponent(lat)}&mlon=${encodeURIComponent(lng)}#map=16/${encodeURIComponent(lat)}/${encodeURIComponent(lng)}`;
}
