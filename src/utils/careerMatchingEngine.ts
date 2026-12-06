export type JobSector = 'government' | 'private';
export type WorkMode = 'onsite' | 'hybrid' | 'remote';
export type SectorPreference = 'both' | 'government' | 'private';
export type SocialCategory = 'general' | 'obc_sebc' | 'sc' | 'st' | 'ews' | 'pwd';

export type JobEducationLevel =
  | '10th'
  | '12th'
  | 'diploma_iti'
  | 'graduate'
  | 'btech_be'
  | 'bed_teaching'
  | 'postgraduate'
  | 'medical_nursing';

export type IngestionSourceType =
  | 'PUBLIC_API'
  | 'RSS_FEED'
  | 'PORTAL_SCRAPER'
  | 'AI_SEARCH'
  | 'VERIFIED_PORTAL';

export interface IngestedJobPosting {
  id: string;
  title: string;
  organization: string;
  sector: JobSector;
  departmentOrIndustry: string;
  domain: string;
  location: string;
  state: string;
  workMode: WorkMode;
  minEducation: JobEducationLevel;
  educationLabel: string;
  requiredSkills: string[];
  minExperienceYears: number;
  maxExperienceYears: number;
  salaryMinMonthly: number;
  salaryMaxMonthly: number;
  salaryDisplay: string;
  vacanciesCount: number | null;
  ageLimitMin: number | null;
  ageLimitMax: number | null;
  deadlineDate: string | null;
  postedAt: string;
  ingestedAt: string;
  sourceId: string;
  sourceName: string;
  sourceType: IngestionSourceType;
  applyUrl: string;
  summary: string;
  highlights: string[];
}

export interface ConnectorRunTelemetry {
  id: string;
  name: string;
  sector: JobSector;
  sourceType: IngestionSourceType;
  endpointHost: string;
  status: 'live' | 'partial' | 'degraded' | 'idle';
  lastRunAt: string | null;
  itemsFetched: number;
  newItemsAdded: number;
  latencyMs: number;
  message: string;
}

export interface CareerPipelineSnapshot {
  running: boolean;
  autoSyncEnabled: boolean;
  intervalMinutes: number;
  lastSyncAt: string | null;
  nextSyncAt: string | null;
  totalRuns: number;
  totalJobs: number;
  governmentCount: number;
  privateCount: number;
  connectors: ConnectorRunTelemetry[];
  jobs: IngestedJobPosting[];
}

export interface CareerUserProfile {
  fullName: string;
  age: number;
  socialCategory: SocialCategory;
  district: string;
  educationLevel: JobEducationLevel;
  stream: string;
  percentageOrCgpa: string;
  experienceYears: number;
  skills: string[];
  certifications: string[];
  sectorPreference: SectorPreference;
  preferredWorkModes: WorkMode[];
  preferredLocations: string[];
  preferredDomains: string[];
  minSalaryMonthly: number;
  minMatchAlertScore: number;
  realtimeAlertsEnabled: boolean;
  browserPushEnabled: boolean;
  updatedAt: string;
}

export interface MatchScoreBreakdown {
  qualification: number; // max 30
  skills: number; // max 30
  sectorDomain: number; // max 15
  locationMode: number; // max 15
  salaryEligibility: number; // max 10
}

export type MatchTier = 'STRONG_MATCH' | 'GOOD_MATCH' | 'PARTIAL_MATCH';

export interface EvaluatedJobMatch {
  job: IngestedJobPosting;
  matchScore: number; // 0..100 exact sum of breakdown
  tier: MatchTier;
  breakdown: MatchScoreBreakdown;
  matchedSkills: string[];
  missingSkills: string[];
  matchReasons: string[];
  eligibilityWarnings: string[];
}

export interface AiCareerFitPlan {
  fitVerdict: string;
  strengthHighlights: string[];
  skillGapsToClose: string[];
  sevenDayActionPlan: string[];
  documentsChecklist: string[];
}

export const EDUCATION_OPTIONS: Array<{
  value: JobEducationLevel;
  labelEn: string;
  labelOr: string;
  rank: number;
}> = [
  { value: '10th', labelEn: '10th Pass (Matric)', labelOr: '୧୦ମ ପାସ୍ (ମାଟ୍ରିକ୍)', rank: 1 },
  { value: '12th', labelEn: '12th Pass (+2)', labelOr: '୧୨ଶ ପାସ୍ (+୨)', rank: 2 },
  { value: 'diploma_iti', labelEn: 'ITI / Polytechnic Diploma', labelOr: 'ITI / ଡିପ୍ଲୋମା', rank: 3 },
  { value: 'graduate', labelEn: 'Graduate (BA / B.Sc / B.Com / BBA)', labelOr: 'ସ୍ନାତକ (BA/BSc/BCom)', rank: 4 },
  { value: 'btech_be', labelEn: 'B.Tech / BE / BCA / CS', labelOr: 'B.Tech / BE / BCA', rank: 5 },
  { value: 'bed_teaching', labelEn: 'Graduate + B.Ed / D.El.Ed / OTET', labelOr: 'ସ୍ନାତକ + B.Ed / OTET', rank: 5 },
  { value: 'medical_nursing', labelEn: 'Nursing / Pharmacy / Medical', labelOr: 'ନର୍ସିଂ / ଫାର୍ମାସି / ମେଡିକାଲ୍', rank: 5 },
  { value: 'postgraduate', labelEn: 'Post Graduate (MA / M.Sc / MBA / MCA)', labelOr: 'ସ୍ନାତକୋତ୍ତର (PG / MBA / MCA)', rank: 6 },
];

export const CATEGORY_OPTIONS: Array<{
  value: SocialCategory;
  labelEn: string;
  labelOr: string;
  govtAgeRelaxationYears: number;
}> = [
  { value: 'general', labelEn: 'General / UR', labelOr: 'ସାଧାରଣ (UR)', govtAgeRelaxationYears: 0 },
  { value: 'ews', labelEn: 'EWS', labelOr: 'EWS', govtAgeRelaxationYears: 0 },
  { value: 'obc_sebc', labelEn: 'OBC / SEBC', labelOr: 'OBC / SEBC', govtAgeRelaxationYears: 5 },
  { value: 'sc', labelEn: 'SC', labelOr: 'SC (ଅନୁସୂଚିତ ଜାତି)', govtAgeRelaxationYears: 5 },
  { value: 'st', labelEn: 'ST', labelOr: 'ST (ଅନୁସୂଚିତ ଜନଜାତି)', govtAgeRelaxationYears: 5 },
  { value: 'pwd', labelEn: 'PwD / Divyang', labelOr: 'ଦିବ୍ୟାଙ୍ଗ (PwD)', govtAgeRelaxationYears: 10 },
];

export const CURATED_SKILLS: string[] = [
  'MS Office & Excel',
  'Odia Language',
  'Public Administration',
  'Communication',
  'Data Analysis',
  'React',
  'TypeScript',
  'JavaScript',
  'Node.js',
  'Python',
  'Java',
  'SQL & Databases',
  'Cloud & DevOps',
  'Teaching & Pedagogy',
  'Accounting & Tally',
  'Customer Support',
  'Digital Marketing',
  'UI/UX Design',
  'Electrical & Technical',
  'Civil & AutoCAD',
  'Healthcare & Nursing',
];

export const CURATED_CERTIFICATIONS: string[] = [
  'PGDCA / Computer Basics',
  'OTET / OSSTET / CTET',
  'Tally Prime with GST',
  'NCVT / SCVT ITI Trade',
  'ONMRC Nursing / Pharmacy Reg.',
  'GATE / UGC-NET',
  'Typing / Stenography',
  'AWS / Cloud Fundamentals',
];

export const CURATED_LOCATIONS: string[] = [
  'Odisha',
  'Bhubaneswar',
  'Cuttack',
  'Puri',
  'Rourkela',
  'Sambalpur',
  'Balasore',
  'Berhampur',
  'Remote',
  'Bengaluru',
  'Hyderabad',
  'Delhi NCR',
  'Pan-India',
];

export const CURATED_DOMAINS: string[] = [
  'State & Central Govt',
  'IT & Software',
  'Teaching & Education',
  'Banking & Finance',
  'Engineering & Technical',
  'Healthcare & Nursing',
  'Sales & Customer Support',
  'Operations & Clerical',
];

export const DEFAULT_CAREER_PROFILE: CareerUserProfile = {
  fullName: '',
  age: 24,
  socialCategory: 'general',
  district: 'Bhubaneswar',
  educationLevel: 'graduate',
  stream: 'Computer Science / General',
  percentageOrCgpa: '72%',
  experienceYears: 1,
  skills: ['MS Office & Excel', 'Odia Language', 'Public Administration', 'Data Analysis'],
  certifications: ['PGDCA / Computer Basics'],
  sectorPreference: 'both',
  preferredWorkModes: ['onsite', 'hybrid', 'remote'],
  preferredLocations: ['Odisha', 'Bhubaneswar', 'Remote'],
  preferredDomains: ['State & Central Govt', 'IT & Software', 'Banking & Finance'],
  minSalaryMonthly: 18000,
  minMatchAlertScore: 70,
  realtimeAlertsEnabled: true,
  browserPushEnabled: false,
  updatedAt: new Date().toISOString(),
};

const EDUCATION_RANK: Record<JobEducationLevel, number> = {
  '10th': 1,
  '12th': 2,
  diploma_iti: 3,
  graduate: 4,
  btech_be: 5,
  bed_teaching: 5,
  medical_nursing: 5,
  postgraduate: 6,
};

const SKILL_SYNONYM_GROUPS: string[][] = [
  ['javascript', 'js', 'typescript', 'ts', 'react', 'frontend', 'node.js', 'node', 'web'],
  ['python', 'data analysis', 'analytics', 'sql & databases', 'sql', 'power bi', 'machine learning'],
  ['ms office & excel', 'excel', 'pgdca', 'computer', 'data entry', 'ms office'],
  ['teaching & pedagogy', 'teaching', 'b.ed', 'otet', 'osstet', 'ctet', 'pedagogy', 'education'],
  ['accounting & tally', 'tally', 'gst', 'accounting', 'finance', 'banking', 'audit'],
  ['public administration', 'ossc', 'osssc', 'opsc', 'ssc', 'govt', 'clerk', 'administration'],
  ['electrical & technical', 'iti', 'electrician', 'solar', 'fitter', 'technician', 'mechanical'],
  ['healthcare & nursing', 'nursing', 'gnm', 'anm', 'pharmacist', 'medical', 'clinical'],
  ['customer support', 'support', 'communication', 'bpo', 'helpdesk', 'sales'],
  ['odia language', 'odia', 'oriya', 'odisha'],
];

function normalizeToken(str: string): string {
  return str.toLowerCase().trim();
}

function skillsOverlap(userSkill: string, jobSkill: string): boolean {
  const u = normalizeToken(userSkill);
  const j = normalizeToken(jobSkill);
  if (!u || !j) return false;
  if (u === j || u.includes(j) || j.includes(u)) return true;

  for (const group of SKILL_SYNONYM_GROUPS) {
    const uIn = group.some((token) => u.includes(token) || token.includes(u));
    const jIn = group.some((token) => j.includes(token) || token.includes(j));
    if (uIn && jIn) return true;
  }
  return false;
}

export function computeProfileCompleteness(profile: CareerUserProfile): number {
  let pts = 0;
  if (profile.fullName.trim().length >= 2) pts += 15;
  if (profile.district.trim().length >= 2) pts += 10;
  if (profile.educationLevel) pts += 15;
  if (profile.stream.trim().length >= 2) pts += 10;
  if (profile.skills.length >= 2) pts += 20;
  else if (profile.skills.length === 1) pts += 10;
  if (profile.preferredLocations.length >= 1) pts += 10;
  if (profile.preferredDomains.length >= 1) pts += 10;
  if (profile.preferredWorkModes.length >= 1) pts += 5;
  if (profile.certifications.length >= 1) pts += 5;
  return Math.min(100, pts);
}

/**
 * Transparent 5-Factor Intelligent Matching Algorithm (0-100):
 *  1. Qualification & Specialization (30 pts)
 *  2. Skills & Certification Overlap (30 pts)
 *  3. Sector & Domain Alignment (15 pts)
 *  4. Location & Work Mode Fit (15 pts)
 *  5. Salary & Age Eligibility Fit (10 pts)
 */
export function evaluateJobAgainstProfile(
  job: IngestedJobPosting,
  profile: CareerUserProfile
): EvaluatedJobMatch {
  const matchReasons: string[] = [];
  const eligibilityWarnings: string[] = [];

  // 1. Qualification & Specialization (0..30)
  let qualScore = 0;
  const userRank = EDUCATION_RANK[profile.educationLevel] ?? 4;
  const jobRank = EDUCATION_RANK[job.minEducation] ?? 4;

  const isSpecializedJob =
    job.minEducation === 'bed_teaching' || job.minEducation === 'medical_nursing';
  const hasTeachingCert = profile.certifications.some((c) =>
    /(otet|osstet|ctet|b\.ed)/i.test(c)
  );
  const hasMedicalCert = profile.certifications.some((c) =>
    /(onmrc|nursing|pharmacy)/i.test(c)
  );

  if (job.minEducation === 'bed_teaching') {
    if (profile.educationLevel === 'bed_teaching' || hasTeachingCert) {
      qualScore = 30;
      matchReasons.push('Meets B.Ed / Teacher eligibility');
    } else if (userRank >= 4) {
      qualScore = 14;
      eligibilityWarnings.push('Requires B.Ed / OSSTET / OTET certification');
    } else {
      qualScore = 5;
      eligibilityWarnings.push('Requires Graduate + B.Ed qualification');
    }
  } else if (job.minEducation === 'medical_nursing') {
    if (profile.educationLevel === 'medical_nursing' || hasMedicalCert) {
      qualScore = 30;
      matchReasons.push('Matches Nursing / Pharmacy registration');
    } else {
      qualScore = 4;
      eligibilityWarnings.push('Requires GNM / Nursing / Pharmacy qualification');
    }
  } else if (job.minEducation === 'btech_be') {
    if (
      profile.educationLevel === 'btech_be' ||
      profile.educationLevel === 'postgraduate' ||
      /(computer|it|cs|mca|bca|tech|engineering)/i.test(profile.stream)
    ) {
      qualScore = 30;
      matchReasons.push('Strong technical degree alignment');
    } else if (userRank >= 4) {
      qualScore = 22;
      matchReasons.push('Graduate qualification meets baseline');
    } else {
      qualScore = 10;
      eligibilityWarnings.push(`Preferred qualification: ${job.educationLabel}`);
    }
  } else if (!isSpecializedJob && userRank >= jobRank) {
    qualScore = 30;
    matchReasons.push(`Qualification meets ${job.educationLabel}`);
  } else if (userRank === jobRank - 1) {
    qualScore = 16;
    eligibilityWarnings.push(`Minimum education required: ${job.educationLabel}`);
  } else {
    qualScore = 6;
    eligibilityWarnings.push(`Minimum education required: ${job.educationLabel}`);
  }

  // Experience adjustment inside qualification cap
  if (job.minExperienceYears > 0 && profile.experienceYears < job.minExperienceYears) {
    qualScore = Math.max(4, qualScore - 6);
    eligibilityWarnings.push(
      `Prefers ${job.minExperienceYears}+ yrs experience (Profile: ${profile.experienceYears} yr)`
    );
  }

  // 2. Skills & Certification Overlap (0..30)
  const candidateTokens = [
    ...profile.skills,
    ...profile.certifications,
    profile.stream,
  ].filter(Boolean);
  const jobSkills = job.requiredSkills.length > 0 ? job.requiredSkills : ['Communication'];
  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const js of jobSkills) {
    const isHit = candidateTokens.some((us) => skillsOverlap(us, js));
    if (isHit) matchedSkills.push(js);
    else missingSkills.push(js);
  }

  const skillRatio = matchedSkills.length / Math.max(1, jobSkills.length);
  const skillsScore = Math.round(skillRatio * 30);
  if (matchedSkills.length > 0) {
    matchReasons.push(
      `Matches ${matchedSkills.length}/${jobSkills.length} key skills (${matchedSkills
        .slice(0, 2)
        .join(', ')})`
    );
  }

  // 3. Sector & Domain Alignment (0..15)
  let sectorDomainScore = 0;
  if (profile.sectorPreference === 'both' || profile.sectorPreference === job.sector) {
    sectorDomainScore += 7;
  } else {
    eligibilityWarnings.push(
      `Listing is ${job.sector === 'government' ? 'Government' : 'Private'} sector`
    );
  }

  const domainHit = profile.preferredDomains.some(
    (d) => normalizeToken(d) === normalizeToken(job.domain)
  );
  if (domainHit) {
    sectorDomainScore += 8;
    matchReasons.push(`Target domain: ${job.domain}`);
  } else if (profile.preferredDomains.length === 0) {
    sectorDomainScore += 5;
  } else {
    sectorDomainScore += 2;
  }

  // 4. Location & Work Mode Fit (0..15)
  let locationModeScore = 0;
  const modeHit =
    profile.preferredWorkModes.length === 0 ||
    profile.preferredWorkModes.includes(job.workMode);
  if (modeHit) {
    locationModeScore += 6;
  }

  const jobLocLower = `${job.location} ${job.state}`.toLowerCase();
  const userLocs = [...profile.preferredLocations, profile.district].filter(Boolean);
  const locationHit =
    job.workMode === 'remote' && profile.preferredWorkModes.includes('remote')
      ? true
      : userLocs.some((loc) => {
          const l = loc.toLowerCase();
          if (l === 'pan-india') return true;
          if (l === 'odisha' && (jobLocLower.includes('odisha') || jobLocLower.includes('bhubaneswar') || jobLocLower.includes('cuttack'))) {
            return true;
          }
          return jobLocLower.includes(l);
        }) || jobLocLower.includes('pan-india');

  if (locationHit) {
    locationModeScore += 9;
    matchReasons.push(
      job.workMode === 'remote' ? 'Remote work matches your preference' : `Location match: ${job.location}`
    );
  } else {
    locationModeScore += 2;
  }

  // 5. Salary & Age Eligibility Fit (0..10)
  let salaryEligibilityScore = 10;

  // Check Government / role age limit with statutory relaxation
  if (job.ageLimitMax !== null || job.ageLimitMin !== null) {
    const catMeta = CATEGORY_OPTIONS.find((c) => c.value === profile.socialCategory);
    const relaxation = job.sector === 'government' ? (catMeta?.govtAgeRelaxationYears ?? 0) : 0;
    const effectiveMaxAge = job.ageLimitMax !== null ? job.ageLimitMax + relaxation : 99;
    const effectiveMinAge = job.ageLimitMin ?? 18;

    if (profile.age < effectiveMinAge || profile.age > effectiveMaxAge) {
      salaryEligibilityScore -= 6;
      eligibilityWarnings.push(
        `Age limit ${effectiveMinAge}–${effectiveMaxAge} yrs (incl. ${relaxation}y category relaxation)`
      );
    } else if (job.sector === 'government') {
      matchReasons.push(`Age eligible (${profile.age} yrs within ${effectiveMinAge}–${effectiveMaxAge})`);
    }
  }

  // Check minimum expected salary floor
  if (profile.minSalaryMonthly > 0 && job.salaryMaxMonthly > 0) {
    if (job.salaryMaxMonthly < profile.minSalaryMonthly) {
      salaryEligibilityScore = Math.max(0, salaryEligibilityScore - 4);
      eligibilityWarnings.push(
        `Top pay below ₹${profile.minSalaryMonthly.toLocaleString('en-IN')}/mo expectation`
      );
    }
  }

  const totalScore = Math.max(
    0,
    Math.min(100, qualScore + skillsScore + sectorDomainScore + locationModeScore + salaryEligibilityScore)
  );

  const tier: MatchTier =
    totalScore >= 75 ? 'STRONG_MATCH' : totalScore >= 55 ? 'GOOD_MATCH' : 'PARTIAL_MATCH';

  return {
    job,
    matchScore: totalScore,
    tier,
    breakdown: {
      qualification: qualScore,
      skills: skillsScore,
      sectorDomain: sectorDomainScore,
      locationMode: locationModeScore,
      salaryEligibility: salaryEligibilityScore,
    },
    matchedSkills,
    missingSkills,
    matchReasons: matchReasons.slice(0, 4),
    eligibilityWarnings: eligibilityWarnings.slice(0, 3),
  };
}

export function isSafeExternalHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}
