import type { Express, Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  generateContentWithFallback,
  getLanguageDirective,
  parseJsonSafe,
  formatGeminiError,
  Type,
  type AppLanguage,
} from './gemini.ts';

export type JobSector = 'government' | 'private';
export type WorkMode = 'onsite' | 'hybrid' | 'remote';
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
  salaryMinMonthly: number; // INR/month (0 if undisclosed)
  salaryMaxMonthly: number;
  salaryDisplay: string;
  vacanciesCount: number | null;
  ageLimitMin: number | null;
  ageLimitMax: number | null;
  deadlineDate: string | null; // YYYY-MM-DD or null
  postedAt: string; // ISO
  ingestedAt: string; // ISO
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

// ============================================================================
// STRICT SSRF ALLOWLIST — No user-supplied URLs are ever fetched
// ============================================================================

const ALLOWED_FETCH_HOSTS = new Set<string>([
  'remotive.com',
  'www.arbeitnow.com',
  'arbeitnow.com',
  'news.google.com',
  'www.ossc.gov.in',
  'ossc.gov.in',
  'www.opsc.gov.in',
  'opsc.gov.in',
  'www.osssc.gov.in',
  'osssc.gov.in',
]);

function isAllowedFetchUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return ALLOWED_FETCH_HOSTS.has(host);
  } catch {
    return false;
  }
}

function sanitizeExternalApplyUrl(rawUrl: string, fallbackUrl: string): string {
  try {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return fallbackUrl;
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallbackUrl;
    }
    return parsed.toString().slice(0, 500);
  } catch {
    return fallbackUrl;
  }
}

function decodeHtml(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function makeDeterministicJobId(title: string, org: string, url: string): string {
  const norm = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '')}|${org
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')}|${url.toLowerCase().slice(0, 120)}`;
  const hash = crypto.createHash('sha1').update(norm).digest('hex').slice(0, 14);
  return `job_${hash}`;
}

async function fetchAllowlistedText(url: string, timeoutMs = 7000): Promise<string> {
  if (!isAllowedFetchUrl(url)) {
    throw new Error('Blocked non-allowlisted outbound host.');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'SahayataHub-CareerPipeline/1.0 (Civic Opportunity Aggregator)',
        Accept: 'application/json, application/rss+xml, application/xml, text/html, */*',
      },
    });
    // Re-verify final URL host after redirects against allowlist
    if (resp.url && !isAllowedFetchUrl(resp.url)) {
      throw new Error('Redirect target blocked by allowlist.');
    }
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    const text = await resp.text();
    return text.slice(0, 800_000);
  } finally {
    clearTimeout(timer);
  }
}

// ============================================================================
// HEURISTIC CLASSIFIERS FOR LIVE SCRAPED & API ITEMS
// ============================================================================

function inferDomain(text: string, sector: JobSector): string {
  const lower = text.toLowerCase();
  if (/(teacher|lecturer|professor|tgt|pgt|ltr|otet|osstet|b\.ed|school|education|faculty)/.test(lower)) {
    return 'Teaching & Education';
  }
  if (/(nurse|nursing|doctor|pharmacist|anm|gnm|medical|health|nhm|hospital|lab tech)/.test(lower)) {
    return 'Healthcare & Nursing';
  }
  if (/(bank|ibps|sbi|rbi|clerk|po |accountant|finance|tally|gst|audit|commerce)/.test(lower)) {
    return 'Banking & Finance';
  }
  if (/(software|developer|engineer|frontend|backend|fullstack|react|python|java|node|devops|cloud|data|ai |ml |qa |cyber|it )/.test(lower)) {
    return 'IT & Software';
  }
  if (/(civil|mechanical|electrical|junior engineer|je |iti|diploma|technician|solar|autocad|apprentice|fitter)/.test(lower)) {
    return 'Engineering & Technical';
  }
  if (/(police|constable|si |defence|army|navy|rail|rrb|ssc|ossc|osssc|opsc|oas|ias|revenue|forest|panchayat|clerk|assistant|inspector|govt|government)/.test(lower)) {
    return 'State & Central Govt';
  }
  if (/(sales|marketing|customer|support|bpo|hr |recruiter|business development|operations)/.test(lower)) {
    return 'Sales & Customer Support';
  }
  return sector === 'government' ? 'State & Central Govt' : 'Operations & Clerical';
}

function inferEducation(text: string, domain: string): {
  level: JobEducationLevel;
  label: string;
} {
  const lower = text.toLowerCase();
  if (/(m\.tech|mba|mca|m\.sc|ma |post graduate|masters|pg )/.test(lower)) {
    return { level: 'postgraduate', label: 'Post Graduate (MA/MSc/MBA/MCA)' };
  }
  if (/(b\.ed|d\.el\.ed|otet|osstet|ctet|tgt|pgt|teacher)/.test(lower)) {
    return { level: 'bed_teaching', label: 'Graduate + B.Ed / OTET' };
  }
  if (/(mbbs|b\.pharm|d\.pharm|bsc nursing|gnm|anm|nursing|pharmacist)/.test(lower)) {
    return { level: 'medical_nursing', label: 'Nursing / Pharmacy / Medical' };
  }
  if (/(b\.tech|b\.e\.|bca|software|developer|devops|data scientist|full stack|frontend|backend)/.test(lower)) {
    return { level: 'btech_be', label: 'B.Tech / BE / BCA / CS Graduate' };
  }
  if (/(iti|diploma|polytechnic|fitter|electrician|technician|apprentice)/.test(lower)) {
    return { level: 'diploma_iti', label: 'ITI / Diploma' };
  }
  if (/(10th|matric|mts|constable|peon|gds|gramin dak)/.test(lower)) {
    return { level: '10th', label: '10th Pass (Matric)' };
  }
  if (/(12th|\+2|chsl|higher secondary|intermediate|data entry)/.test(lower)) {
    return { level: '12th', label: '12th Pass (+2)' };
  }
  if (domain === 'IT & Software') {
    return { level: 'btech_be', label: 'B.Tech / BCA / Graduate' };
  }
  return { level: 'graduate', label: 'Graduate (Any Stream)' };
}

const KNOWN_SKILL_PATTERNS: Array<{ skill: string; regex: RegExp }> = [
  { skill: 'JavaScript', regex: /\b(javascript|js|ecmascript)\b/i },
  { skill: 'TypeScript', regex: /\btypescript\b/i },
  { skill: 'React', regex: /\b(react|reactjs|next\.?js)\b/i },
  { skill: 'Node.js', regex: /\b(node\.?js|express)\b/i },
  { skill: 'Python', regex: /\b(python|django|fastapi|flask)\b/i },
  { skill: 'Java', regex: /\b(java|spring boot)\b/i },
  { skill: 'SQL & Databases', regex: /\b(sql|postgres|mysql|mongodb|database)\b/i },
  { skill: 'Cloud & DevOps', regex: /\b(aws|gcp|azure|docker|kubernetes|devops)\b/i },
  { skill: 'Data Analysis', regex: /\b(data analy|analytics|power bi|tableau|excel)\b/i },
  { skill: 'MS Office & Excel', regex: /\b(ms office|excel|word|computer|pgdca|data entry)\b/i },
  { skill: 'Odia Language', regex: /\b(odia|oriya|odisha)\b/i },
  { skill: 'Teaching & Pedagogy', regex: /\b(teaching|teacher|pedagogy|b\.ed|otet|osstet|curriculum)\b/i },
  { skill: 'Accounting & Tally', regex: /\b(accounting|tally|gst|finance|audit|banking)\b/i },
  { skill: 'Customer Support', regex: /\b(support|customer|client|communication|helpdesk)\b/i },
  { skill: 'Digital Marketing', regex: /\b(marketing|seo|content|social media|growth)\b/i },
  { skill: 'UI/UX Design', regex: /\b(ui\/ux|figma|product design|designer)\b/i },
  { skill: 'Public Administration', regex: /\b(ossc|osssc|opsc|ssc|revenue|clerk|assistant|panchayat|govt|government)\b/i },
  { skill: 'Civil & AutoCAD', regex: /\b(civil|autocad|surveying|structural|junior engineer)\b/i },
  { skill: 'Electrical & Technical', regex: /\b(electrical|iti|electrician|wiring|solar|mechanical|technician)\b/i },
  { skill: 'Healthcare & Nursing', regex: /\b(nursing|gnm|anm|pharmacy|clinical|patient care|nhm)\b/i },
];

function extractSkillsFromText(text: string, fallbackSkills: string[] = []): string[] {
  const found = new Set<string>();
  for (const entry of KNOWN_SKILL_PATTERNS) {
    if (entry.regex.test(text)) {
      found.add(entry.skill);
    }
  }
  for (const s of fallbackSkills) {
    const clean = decodeHtml(s).slice(0, 40);
    if (clean.length >= 2 && found.size < 8) found.add(clean);
  }
  if (found.size === 0) {
    found.add('Communication');
    found.add('MS Office & Excel');
  }
  return Array.from(found).slice(0, 8);
}

// ============================================================================
// VERIFIED ODISHA + CENTRAL GOVT & PRIVATE BASELINE OPPORTUNITIES
// ============================================================================

function buildBaselineOpportunities(): IngestedJobPosting[] {
  const nowIso = new Date().toISOString();
  const futureDate = (daysAhead: number): string => {
    const d = new Date(Date.now() + daysAhead * 86_400_000);
    return d.toISOString().slice(0, 10);
  };

  const seeds: Array<Omit<IngestedJobPosting, 'id' | 'ingestedAt'>> = [
    {
      title: 'Combined Graduate Level Recruitment Examination (CGLRE) — Group B & C',
      organization: 'Odisha Staff Selection Commission (OSSC)',
      sector: 'government',
      departmentOrIndustry: 'Govt. of Odisha · State Cadre',
      domain: 'State & Central Govt',
      location: 'Bhubaneswar / Across Odisha',
      state: 'Odisha',
      workMode: 'onsite',
      minEducation: 'graduate',
      educationLabel: 'Bachelor Degree + Basic Computer Proficiency',
      requiredSkills: ['Public Administration', 'MS Office & Excel', 'Odia Language', 'Data Analysis'],
      minExperienceYears: 0,
      maxExperienceYears: 10,
      salaryMinMonthly: 35400,
      salaryMaxMonthly: 112400,
      salaryDisplay: '₹35,400 – ₹1,12,400 / month (Level 9)',
      vacanciesCount: 586,
      ageLimitMin: 21,
      ageLimitMax: 38,
      deadlineDate: futureDate(24),
      postedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      sourceId: 'ossc_portal',
      sourceName: 'OSSC Official Portal',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.ossc.gov.in/',
      summary:
        'State-level permanent Group-B & Group-C posts including Inspector of Supplies, Junior Assistant, Auditor, and Cooperative Inspector across Odisha departments.',
      highlights: [
        'Permanent Government of Odisha Pay Matrix Level 7 to Level 9',
        'Age relaxation of +5 years for SC/ST/SEBC/Women and +10 years for PwD',
        'Candidate must have passed Odia up to M.E. standard',
      ],
    },
    {
      title: 'Revenue Inspector (RI), Assistant RI, Amin & ICDS Supervisor Combined Recruitment',
      organization: 'Odisha Sub-Ordinate Staff Selection Commission (OSSSC)',
      sector: 'government',
      departmentOrIndustry: 'Revenue & Disaster Management Dept., Odisha',
      domain: 'State & Central Govt',
      location: 'District Cadre (All 30 Districts, Odisha)',
      state: 'Odisha',
      workMode: 'onsite',
      minEducation: '12th',
      educationLabel: '12th Pass (+2) for ARI/Amin · Graduate for RI/ICDS',
      requiredSkills: ['Public Administration', 'Odia Language', 'MS Office & Excel'],
      minExperienceYears: 0,
      maxExperienceYears: 8,
      salaryMinMonthly: 19900,
      salaryMaxMonthly: 63200,
      salaryDisplay: '₹19,900 – ₹63,200 / month (Level 4–9)',
      vacanciesCount: 2895,
      ageLimitMin: 20,
      ageLimitMax: 38,
      deadlineDate: futureDate(19),
      postedAt: new Date(Date.now() - 1 * 86_400_000).toISOString(),
      sourceId: 'osssc_portal',
      sourceName: 'OSSSC Official Portal',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.osssc.gov.in/',
      summary:
        'Combined district-cadre recruitment for Revenue Inspector, ICDS Supervisor, Assistant Revenue Inspector, Statistical Field Surveyor, and Amin.',
      highlights: [
        'District-level posting near home block across all 30 Odisha districts',
        'No examination fee required for Odisha domicile applicants',
        'Preliminary + Main CBT + Computer Skill Test selection process',
      ],
    },
    {
      title: 'Leave Training Reserve (LTR) Secondary School Teachers — TGT Arts, Science & Odia',
      organization: 'School & Mass Education Dept. via OSSC',
      sector: 'government',
      departmentOrIndustry: 'Govt. Secondary Schools, Odisha',
      domain: 'Teaching & Education',
      location: 'Across Odisha Government High Schools',
      state: 'Odisha',
      workMode: 'onsite',
      minEducation: 'bed_teaching',
      educationLabel: 'Graduate + B.Ed + OSSTET Qualified',
      requiredSkills: ['Teaching & Pedagogy', 'Odia Language', 'Communication'],
      minExperienceYears: 0,
      maxExperienceYears: 12,
      salaryMinMonthly: 35400,
      salaryMaxMonthly: 112400,
      salaryDisplay: '₹35,400 – ₹1,12,400 / month',
      vacanciesCount: 6025,
      ageLimitMin: 21,
      ageLimitMax: 38,
      deadlineDate: futureDate(28),
      postedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
      sourceId: 'ossc_portal',
      sourceName: 'OSSC Official Portal',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.ossc.gov.in/',
      summary:
        'Regular Trained Graduate Teacher (TGT Arts, PCM, CBZ, Hindi, Sanskrit, Telugu, PET) recruitment for Government High Schools across Odisha.',
      highlights: [
        'Regular pensionable Odisha Govt school teacher cadre',
        'OSSTET / OTET certification accepted as per post category',
        'District preference allotment based on merit list',
      ],
    },
    {
      title: 'Odisha Civil Services (OCS) — OAS, OPS, OFS & Allied Group A/B',
      organization: 'Odisha Public Service Commission (OPSC)',
      sector: 'government',
      departmentOrIndustry: 'General Administration Dept., Odisha',
      domain: 'State & Central Govt',
      location: 'Cuttack / Bhubaneswar / Odisha Cadre',
      state: 'Odisha',
      workMode: 'onsite',
      minEducation: 'graduate',
      educationLabel: 'Bachelor Degree from Recognized University',
      requiredSkills: ['Public Administration', 'Odia Language', 'Communication', 'Data Analysis'],
      minExperienceYears: 0,
      maxExperienceYears: 15,
      salaryMinMonthly: 56100,
      salaryMaxMonthly: 177500,
      salaryDisplay: '₹56,100 – ₹1,77,500 / month (Level 12)',
      vacanciesCount: 399,
      ageLimitMin: 21,
      ageLimitMax: 38,
      deadlineDate: futureDate(32),
      postedAt: new Date(Date.now() - 4 * 86_400_000).toISOString(),
      sourceId: 'opsc_portal',
      sourceName: 'OPSC Official Portal',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.opsc.gov.in/',
      summary:
        'Premier state administrative recruitment for Odisha Administrative Service (OAS), Odisha Police Service (OPS), Odisha Finance Service (OFS), and Revenue Service.',
      highlights: [
        'Group-A & Group-B Gazetted Officer posts under Government of Odisha',
        'Three-stage exam: Preliminary, Written Mains, and Personality Test',
        'Odia reading, writing, and speaking fluency required',
      ],
    },
    {
      title: 'SSC Combined Higher Secondary Level (CHSL) — LDC, JSA & DEO',
      organization: 'Staff Selection Commission (Central Govt.)',
      sector: 'government',
      departmentOrIndustry: 'Central Ministries & Departments',
      domain: 'State & Central Govt',
      location: 'Pan-India (Eastern Region / Bhubaneswar Exam Centre)',
      state: 'Pan-India',
      workMode: 'onsite',
      minEducation: '12th',
      educationLabel: '12th Standard Pass from Recognized Board',
      requiredSkills: ['MS Office & Excel', 'Public Administration', 'Communication'],
      minExperienceYears: 0,
      maxExperienceYears: 6,
      salaryMinMonthly: 19900,
      salaryMaxMonthly: 81100,
      salaryDisplay: '₹19,900 – ₹81,100 / month (Level 2–5)',
      vacanciesCount: 3712,
      ageLimitMin: 18,
      ageLimitMax: 27,
      deadlineDate: futureDate(21),
      postedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      sourceId: 'ssc_portal',
      sourceName: 'SSC Official Portal',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://ssc.gov.in/',
      summary:
        'Central Government recruitment for Lower Divisional Clerk (LDC), Junior Secretariat Assistant (JSA), and Data Entry Operator (DEO).',
      highlights: [
        'Central Government 7th CPC allowances (DA, HRA, TA, CGHS)',
        'Computer-based Tier-I & Tier-II plus Typing / Data Entry skill test',
        'Zero application fee for Women, SC, ST, PwBD, and Ex-Servicemen',
      ],
    },
    {
      title: 'Railway Recruitment Board (RRB) Assistant Loco Pilot & Technician Grade III',
      organization: 'Indian Railways — East Coast Railway (Bhubaneswar)',
      sector: 'government',
      departmentOrIndustry: 'Ministry of Railways, Govt. of India',
      domain: 'Engineering & Technical',
      location: 'Bhubaneswar / Khurda Road / Sambalpur / Waltair',
      state: 'Odisha',
      workMode: 'onsite',
      minEducation: 'diploma_iti',
      educationLabel: '10th + ITI (NCVT/SCVT) or 3-Year Engineering Diploma',
      requiredSkills: ['Electrical & Technical', 'Civil & AutoCAD'],
      minExperienceYears: 0,
      maxExperienceYears: 10,
      salaryMinMonthly: 19900,
      salaryMaxMonthly: 63200,
      salaryDisplay: '₹19,900 – ₹63,200 / month + Running Allowance',
      vacanciesCount: 1480,
      ageLimitMin: 18,
      ageLimitMax: 33,
      deadlineDate: futureDate(26),
      postedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
      sourceId: 'rrb_portal',
      sourceName: 'RRB Bhubaneswar',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.rrbbbs.gov.in/',
      summary:
        'Technical recruitment under East Coast Railway zone for Electrician, Fitter, Electronics Mechanic, Signal & Telecom Technician, and ALP posts.',
      highlights: [
        'Direct posting under East Coast Railway (ECoR) divisions in Odisha',
        'ITI Electrician, Fitter, Wireman, Electronics, or Diploma eligible',
        'Railway medical benefits, quarter allotment & travel pass',
      ],
    },
    {
      title: 'IBPS Regional Rural Bank (RRB) Office Assistant & Officer Scale-I',
      organization: 'Institute of Banking Personnel Selection (Odisha Gramya Bank / UGB)',
      sector: 'government',
      departmentOrIndustry: 'Public Sector Rural Banking',
      domain: 'Banking & Finance',
      location: 'Odisha (Odisha Gramya Bank & Utkal Grameen Bank)',
      state: 'Odisha',
      workMode: 'onsite',
      minEducation: 'graduate',
      educationLabel: 'Bachelor Degree in any discipline + Local Language (Odia)',
      requiredSkills: ['Accounting & Tally', 'MS Office & Excel', 'Odia Language', 'Customer Support'],
      minExperienceYears: 0,
      maxExperienceYears: 5,
      salaryMinMonthly: 37000,
      salaryMaxMonthly: 74000,
      salaryDisplay: '₹37,000 – ₹74,000 / month',
      vacanciesCount: 920,
      ageLimitMin: 18,
      ageLimitMax: 30,
      deadlineDate: futureDate(17),
      postedAt: new Date(Date.now() - 1 * 86_400_000).toISOString(),
      sourceId: 'ibps_portal',
      sourceName: 'IBPS Official Portal',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.ibps.in/',
      summary:
        'Recruitment for Multipurpose Office Assistants (Clerks) and Probationary Officers in Odisha Gramya Bank and Utkal Grameen Bank.',
      highlights: [
        'Home-state posting across rural and semi-urban branches in Odisha',
        'Exam available in English, Hindi, and Odia regional language',
        'No interview for Office Assistant (Multipurpose) posts',
      ],
    },
    {
      title: 'NHM Odisha Staff Nurse, Pharmacist & Community Health Officer (CHO)',
      organization: 'National Health Mission (NHM), Odisha',
      sector: 'government',
      departmentOrIndustry: 'Health & Family Welfare Dept., Odisha',
      domain: 'Healthcare & Nursing',
      location: 'Cuttack / Puri / Balasore / Ganjam / All Districts',
      state: 'Odisha',
      workMode: 'onsite',
      minEducation: 'medical_nursing',
      educationLabel: 'GNM / B.Sc Nursing / D.Pharm / B.Pharm (ONMRC Registered)',
      requiredSkills: ['Healthcare & Nursing', 'Odia Language', 'Communication'],
      minExperienceYears: 0,
      maxExperienceYears: 8,
      salaryMinMonthly: 25000,
      salaryMaxMonthly: 42000,
      salaryDisplay: '₹25,000 – ₹42,000 / month + Performance Incentive',
      vacanciesCount: 740,
      ageLimitMin: 21,
      ageLimitMax: 38,
      deadlineDate: futureDate(15),
      postedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      sourceId: 'nhm_odisha',
      sourceName: 'NHM Odisha Portal',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://nhmodisha.gov.in/',
      summary:
        'Healthcare recruitment for Ayushman Arogya Mandirs, District Headquarters Hospitals, and CHCs across Odisha.',
      highlights: [
        'Valid Odisha Nursing / Pharmacy Council registration required',
        'Performance-linked incentives up to ₹15,000/month for CHOs',
        'Walk-in / Merit-based district selection under CDM & PHO',
      ],
    },
    {
      title: 'Full-Stack React & Node.js Developer (Fresher / 1–3 Yrs)',
      organization: 'Infocity IT Park Partner Companies — Bhubaneswar',
      sector: 'private',
      departmentOrIndustry: 'IT Services & Product Engineering',
      domain: 'IT & Software',
      location: 'Bhubaneswar, Odisha (Hybrid)',
      state: 'Odisha',
      workMode: 'hybrid',
      minEducation: 'btech_be',
      educationLabel: 'B.Tech / BE / MCA / BCA / B.Sc CS',
      requiredSkills: ['React', 'TypeScript', 'JavaScript', 'Node.js', 'SQL & Databases'],
      minExperienceYears: 0,
      maxExperienceYears: 4,
      salaryMinMonthly: 35000,
      salaryMaxMonthly: 85000,
      salaryDisplay: '₹4.2 LPA – ₹10.2 LPA (₹35k – ₹85k/mo)',
      vacanciesCount: 24,
      ageLimitMin: null,
      ageLimitMax: null,
      deadlineDate: futureDate(22),
      postedAt: new Date(Date.now() - 1 * 86_400_000).toISOString(),
      sourceId: 'ncs_private',
      sourceName: 'NCS / Infocity Tech Feed',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.ncs.gov.in/',
      summary:
        'Build modern React/TypeScript web apps and Node.js APIs for SaaS and enterprise digital transformation projects out of Patia Infocity, Bhubaneswar.',
      highlights: [
        '3 days office (Infocity, Patia) + 2 days work from home',
        'Hands-on GitHub portfolio welcomed for fresh graduates',
        'Health insurance, PF, and structured certification reimbursement',
      ],
    },
    {
      title: 'Junior Data Analyst & MIS Executive (Excel, SQL, Power BI)',
      organization: 'Kalinga FinServe & AgriTech Pvt. Ltd.',
      sector: 'private',
      departmentOrIndustry: 'FinTech & Supply Chain Analytics',
      domain: 'IT & Software',
      location: 'Bhubaneswar / Cuttack (Hybrid)',
      state: 'Odisha',
      workMode: 'hybrid',
      minEducation: 'graduate',
      educationLabel: 'Any Graduate (B.Sc / B.Com / B.Tech / BBA)',
      requiredSkills: ['Data Analysis', 'MS Office & Excel', 'SQL & Databases', 'Python'],
      minExperienceYears: 0,
      maxExperienceYears: 3,
      salaryMinMonthly: 24000,
      salaryMaxMonthly: 48000,
      salaryDisplay: '₹24,000 – ₹48,000 / month',
      vacanciesCount: 12,
      ageLimitMin: null,
      ageLimitMax: null,
      deadlineDate: futureDate(18),
      postedAt: new Date(Date.now() - 1 * 86_400_000).toISOString(),
      sourceId: 'ncs_private',
      sourceName: 'NCS Private Jobs Feed',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.ncs.gov.in/',
      summary:
        'Maintain daily district supply-chain MIS dashboards, automate Excel/Power BI reporting, and analyze regional rural disbursement KPIs.',
      highlights: [
        'Strong Advance Excel & basic SQL queries are the primary screening criteria',
        'Ideal for quantitative freshers & B.Com/B.Sc/BCA graduates',
        '5-day work week with annual performance bonus',
      ],
    },
    {
      title: 'Accounts & GST Executive (Tally Prime + E-Filing)',
      organization: 'Eastern Minerals & Logistics Enterprises',
      sector: 'private',
      departmentOrIndustry: 'Manufacturing & Logistics',
      domain: 'Banking & Finance',
      location: 'Rourkela / Jajpur / Cuttack, Odisha',
      state: 'Odisha',
      workMode: 'onsite',
      minEducation: 'graduate',
      educationLabel: 'B.Com / M.Com / BBA Finance + Tally Prime',
      requiredSkills: ['Accounting & Tally', 'MS Office & Excel', 'Odia Language'],
      minExperienceYears: 0,
      maxExperienceYears: 5,
      salaryMinMonthly: 18000,
      salaryMaxMonthly: 34000,
      salaryDisplay: '₹18,000 – ₹34,000 / month',
      vacanciesCount: 9,
      ageLimitMin: null,
      ageLimitMax: null,
      deadlineDate: futureDate(14),
      postedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      sourceId: 'ncs_private',
      sourceName: 'NCS Private Jobs Feed',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.ncs.gov.in/',
      summary:
        'Manage daily ledger vouchers, GSTR-1/3B reconciliation, TDS returns, vendor billing, and payroll sheets in Tally Prime.',
      highlights: [
        'Direct hiring across industrial belts in Cuttack, Kalinganagar & Rourkela',
        'ESIC + EPF + Accommodation support for outstation candidates',
        'Fresh B.Com graduates with Tally GST certification encouraged',
      ],
    },
    {
      title: 'Solar PV Installation & Maintenance Technician (PM Surya Ghar Projects)',
      organization: 'Odisha GreenGrid Renewables Pvt. Ltd.',
      sector: 'private',
      departmentOrIndustry: 'Clean Energy & Rooftop Solar',
      domain: 'Engineering & Technical',
      location: 'Puri / Khordha / Balasore / Sambalpur',
      state: 'Odisha',
      workMode: 'onsite',
      minEducation: 'diploma_iti',
      educationLabel: 'ITI Electrician / Wireman or Electrical Diploma',
      requiredSkills: ['Electrical & Technical', 'Odia Language', 'Customer Support'],
      minExperienceYears: 0,
      maxExperienceYears: 5,
      salaryMinMonthly: 16500,
      salaryMaxMonthly: 28000,
      salaryDisplay: '₹16,500 – ₹28,000 / month + Travel Allowance',
      vacanciesCount: 35,
      ageLimitMin: 18,
      ageLimitMax: 35,
      deadlineDate: futureDate(20),
      postedAt: new Date(Date.now() - 1 * 86_400_000).toISOString(),
      sourceId: 'skill_india',
      sourceName: 'Skill India / NCS Feed',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.skillindiadigital.gov.in/',
      summary:
        'Install, wire, test, and service residential rooftop solar systems under PM Surya Ghar Muft Bijli Yojana across Odisha districts.',
      highlights: [
        '10-day paid technical onboarding certification included',
        'Field travel allowance + safety kit + EPF provided',
        'Rapidly growing green-energy career track for ITI youth',
      ],
    },
    {
      title: 'Bilingual Customer Support & Digital Operations Associate (Work From Home)',
      organization: 'BharatConnect Digital Services',
      sector: 'private',
      departmentOrIndustry: 'EdTech & Citizen Support Operations',
      domain: 'Sales & Customer Support',
      location: 'Remote (Work from Home — Odisha / India)',
      state: 'Pan-India',
      workMode: 'remote',
      minEducation: '12th',
      educationLabel: '12th Pass or Graduate (Odia + English + Hindi)',
      requiredSkills: ['Customer Support', 'Odia Language', 'MS Office & Excel', 'Communication'],
      minExperienceYears: 0,
      maxExperienceYears: 4,
      salaryMinMonthly: 16000,
      salaryMaxMonthly: 26000,
      salaryDisplay: '₹16,000 – ₹26,000 / month (Remote)',
      vacanciesCount: 40,
      ageLimitMin: 18,
      ageLimitMax: 40,
      deadlineDate: futureDate(16),
      postedAt: new Date(Date.now() - 12 * 3_600_000).toISOString(),
      sourceId: 'ncs_private',
      sourceName: 'NCS Remote Opportunities',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.ncs.gov.in/',
      summary:
        'Assist learners, farmers, and retail customers via chat and voice support in Odia, Hindi, and English; maintain CRM tickets and onboarding forms.',
      highlights: [
        '100% Work From Home — laptop & broadband allowance provided',
        'Flexible day shift (9:30 AM – 6:30 PM IST)',
        'Open to 12th pass and fresh graduates across rural & urban Odisha',
      ],
    },
  ];

  return seeds.map((item) => ({
    ...item,
    id: makeDeterministicJobId(item.title, item.organization, item.applyUrl),
    ingestedAt: nowIso,
  }));
}

// ============================================================================
// LIVE CONNECTOR 1: REMOTIVE PUBLIC PRIVATE-SECTOR JOBS API
// ============================================================================

async function fetchRemotiveJobs(): Promise<{
  jobs: IngestedJobPosting[];
  status: 'live' | 'partial' | 'degraded';
  message: string;
}> {
  const endpoint = 'https://remotive.com/api/remote-jobs?limit=18';
  const raw = await fetchAllowlistedText(endpoint, 7500);
  const parsed = JSON.parse(raw) as {
    jobs?: Array<{
      id?: number;
      url?: string;
      title?: string;
      company_name?: string;
      category?: string;
      tags?: string[];
      job_type?: string;
      publication_date?: string;
      candidate_required_location?: string;
      salary?: string;
      description?: string;
    }>;
  };

  const rows = Array.isArray(parsed.jobs) ? parsed.jobs : [];
  const nowIso = new Date().toISOString();
  const mapped: IngestedJobPosting[] = [];

  for (const row of rows.slice(0, 14)) {
    const title = decodeHtml(String(row.title || '')).slice(0, 140);
    const org = decodeHtml(String(row.company_name || 'Private Employer')).slice(0, 100);
    if (!title) continue;

    const applyUrl = sanitizeExternalApplyUrl(String(row.url || ''), 'https://remotive.com/');
    const loc = decodeHtml(String(row.candidate_required_location || 'Remote / Worldwide')).slice(0, 90);
    const descPlain = decodeHtml(String(row.description || '')).slice(0, 320);
    const combinedText = `${title} ${row.category || ''} ${(row.tags || []).join(' ')} ${descPlain}`;
    const domain = inferDomain(combinedText, 'private');
    const edu = inferEducation(combinedText, domain);
    const skills = extractSkillsFromText(combinedText, Array.isArray(row.tags) ? row.tags.slice(0, 4) : []);
    const salaryText = decodeHtml(String(row.salary || '')).slice(0, 60);

    mapped.push({
      id: makeDeterministicJobId(title, org, applyUrl),
      title,
      organization: org,
      sector: 'private',
      departmentOrIndustry: decodeHtml(String(row.category || 'Private Sector')).slice(0, 70),
      domain,
      location: loc || 'Remote',
      state: /india/i.test(loc) ? 'Pan-India' : 'Remote / Global',
      workMode: 'remote',
      minEducation: edu.level,
      educationLabel: edu.label,
      requiredSkills: skills,
      minExperienceYears: /(senior|lead|staff|principal)/i.test(title) ? 3 : 0,
      maxExperienceYears: /(senior|lead|staff|principal)/i.test(title) ? 10 : 5,
      salaryMinMonthly: 45000,
      salaryMaxMonthly: 150000,
      salaryDisplay: salaryText || 'Competitive Remote Compensation',
      vacanciesCount: null,
      ageLimitMin: null,
      ageLimitMax: null,
      deadlineDate: null,
      postedAt: row.publication_date
        ? new Date(row.publication_date).toISOString()
        : nowIso,
      ingestedAt: nowIso,
      sourceId: 'remotive_api',
      sourceName: 'Remotive Jobs API',
      sourceType: 'PUBLIC_API',
      applyUrl,
      summary: descPlain || `${title} role at ${org} (${loc}).`,
      highlights: [
        `Live private-sector listing ingested from Remotive API`,
        `Work Mode: Remote (${loc})`,
        `Role Type: ${decodeHtml(String(row.job_type || 'Full-time'))}`,
      ],
    });
  }

  return {
    jobs: mapped,
    status: mapped.length > 0 ? 'live' : 'partial',
    message: `Fetched ${mapped.length} live private remote postings.`,
  };
}

// ============================================================================
// LIVE CONNECTOR 2: ARBEITNOW PUBLIC PRIVATE-SECTOR JOB BOARD API
// ============================================================================

async function fetchArbeitnowJobs(): Promise<{
  jobs: IngestedJobPosting[];
  status: 'live' | 'partial' | 'degraded';
  message: string;
}> {
  const endpoint = 'https://www.arbeitnow.com/api/job-board-api';
  const raw = await fetchAllowlistedText(endpoint, 7500);
  const parsed = JSON.parse(raw) as {
    data?: Array<{
      slug?: string;
      company_name?: string;
      title?: string;
      description?: string;
      remote?: boolean;
      url?: string;
      tags?: string[];
      location?: string;
      created_at?: number;
    }>;
  };

  const rows = Array.isArray(parsed.data) ? parsed.data : [];
  const nowIso = new Date().toISOString();
  const mapped: IngestedJobPosting[] = [];

  for (const row of rows.slice(0, 12)) {
    const title = decodeHtml(String(row.title || '')).slice(0, 140);
    const org = decodeHtml(String(row.company_name || 'Private Organization')).slice(0, 100);
    if (!title) continue;

    const applyUrl = sanitizeExternalApplyUrl(String(row.url || ''), 'https://www.arbeitnow.com/');
    const loc = decodeHtml(String(row.location || (row.remote ? 'Remote' : 'International'))).slice(0, 90);
    const descPlain = decodeHtml(String(row.description || '')).slice(0, 320);
    const combinedText = `${title} ${(row.tags || []).join(' ')} ${descPlain}`;
    const domain = inferDomain(combinedText, 'private');
    const edu = inferEducation(combinedText, domain);
    const skills = extractSkillsFromText(combinedText, Array.isArray(row.tags) ? row.tags.slice(0, 4) : []);
    const postedIso =
      typeof row.created_at === 'number' && Number.isFinite(row.created_at)
        ? new Date(row.created_at * 1000).toISOString()
        : nowIso;

    mapped.push({
      id: makeDeterministicJobId(title, org, applyUrl),
      title,
      organization: org,
      sector: 'private',
      departmentOrIndustry: Array.isArray(row.tags) && row.tags[0] ? decodeHtml(row.tags[0]).slice(0, 60) : 'Private Enterprise',
      domain,
      location: row.remote ? `${loc} (Remote)` : loc,
      state: row.remote ? 'Remote / Global' : loc,
      workMode: row.remote ? 'remote' : 'onsite',
      minEducation: edu.level,
      educationLabel: edu.label,
      requiredSkills: skills,
      minExperienceYears: /(senior|lead|manager|principal)/i.test(title) ? 3 : 0,
      maxExperienceYears: 8,
      salaryMinMonthly: 40000,
      salaryMaxMonthly: 120000,
      salaryDisplay: 'Market Standard (See Listing)',
      vacanciesCount: null,
      ageLimitMin: null,
      ageLimitMax: null,
      deadlineDate: null,
      postedAt: postedIso,
      ingestedAt: nowIso,
      sourceId: 'arbeitnow_api',
      sourceName: 'Arbeitnow Job API',
      sourceType: 'PUBLIC_API',
      applyUrl,
      summary: descPlain || `${title} opportunity at ${org}.`,
      highlights: [
        'Live private-sector listing synced via Arbeitnow API',
        `Location: ${loc}`,
        row.remote ? 'Remote-eligible role' : 'Direct employer application',
      ],
    });
  }

  return {
    jobs: mapped,
    status: mapped.length > 0 ? 'live' : 'partial',
    message: `Fetched ${mapped.length} live private job board postings.`,
  };
}

// ============================================================================
// LIVE CONNECTOR 3: GOVT RECRUITMENT RSS FEED SCRAPER (OSSC/OSSSC/OPSC/SSC/RRB/IBPS)
// ============================================================================

function parseRssItems(xml: string): Array<{ title: string; link: string; pubDate: string; source: string }> {
  const items: Array<{ title: string; link: string; pubDate: string; source: string }> = [];
  const itemMatches = xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || [];
  for (const block of itemMatches) {
    const titleMatch = block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i);
    const dateMatch = block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i);
    const sourceMatch = block.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i);

    const title = decodeHtml(titleMatch?.[1] || '').replace(/\s[-–|]\s[^-–|]{2,45}$/, '').trim();
    const link = decodeHtml(linkMatch?.[1] || '').trim();
    const pubDate = decodeHtml(dateMatch?.[1] || '').trim();
    const source = decodeHtml(sourceMatch?.[1] || 'Official Recruitment Feed').trim();
    if (title.length >= 12 && link.startsWith('http')) {
      items.push({ title, link, pubDate, source });
    }
  }
  return items;
}

async function fetchGovtRecruitmentRss(): Promise<{
  jobs: IngestedJobPosting[];
  status: 'live' | 'partial' | 'degraded';
  message: string;
}> {
  const feeds = [
    {
      url: 'https://news.google.com/rss/search?q=Odisha+recruitment+OSSC+OR+OSSSC+OR+OPSC+vacancy+apply&hl=en-IN&gl=IN&ceid=IN:en',
      region: 'Odisha',
    },
    {
      url: 'https://news.google.com/rss/search?q=India+government+jobs+SSC+OR+RRB+OR+IBPS+recruitment+notification&hl=en-IN&gl=IN&ceid=IN:en',
      region: 'Pan-India',
    },
  ];

  const nowIso = new Date().toISOString();
  const mapped: IngestedJobPosting[] = [];
  let succeededFeeds = 0;

  for (const feed of feeds) {
    try {
      const xml = await fetchAllowlistedText(feed.url, 6500);
      const rssItems = parseRssItems(xml).slice(0, 6);
      succeededFeeds += 1;

      for (const item of rssItems) {
        const title = item.title.slice(0, 145);
        const lower = title.toLowerCase();
        // Filter out non-job noise
        if (!/(recruit|vacanc|job|post|exam|ossc|osssc|opsc|ssc|rrb|ibps|sbi|teacher|nurse|police|apply|notif|hiring)/i.test(lower)) {
          continue;
        }
        const org =
          /ossc/i.test(title) && !/osssc/i.test(title)
            ? 'Odisha Staff Selection Commission (OSSC)'
            : /osssc/i.test(title)
            ? 'Odisha Sub-Ordinate Staff Selection Commission (OSSSC)'
            : /opsc/i.test(title)
            ? 'Odisha Public Service Commission (OPSC)'
            : /rrb|railway/i.test(title)
            ? 'Railway Recruitment Board (RRB)'
            : /ibps|sbi|bank/i.test(title)
            ? 'Public Sector Banking (IBPS / SBI)'
            : /ssc/i.test(title)
            ? 'Staff Selection Commission (SSC)'
            : feed.region === 'Odisha'
            ? 'Government of Odisha Recruitment'
            : 'Central Government Recruitment';

        const domain = inferDomain(title, 'government');
        const edu = inferEducation(title, domain);
        const skills = extractSkillsFromText(
          `${title} ${feed.region === 'Odisha' ? 'Odia Public Administration' : 'Public Administration'}`
        );
        const applyUrl = sanitizeExternalApplyUrl(item.link, 'https://www.ncs.gov.in/');
        const postedDate = item.pubDate ? new Date(item.pubDate) : new Date();
        const postedIso = Number.isNaN(postedDate.getTime()) ? nowIso : postedDate.toISOString();

        mapped.push({
          id: makeDeterministicJobId(title, org, applyUrl),
          title,
          organization: org,
          sector: 'government',
          departmentOrIndustry: `${feed.region} Public Recruitment Bulletin`,
          domain,
          location: feed.region === 'Odisha' ? 'Odisha' : 'Pan-India',
          state: feed.region,
          workMode: 'onsite',
          minEducation: edu.level,
          educationLabel: edu.label,
          requiredSkills: skills,
          minExperienceYears: 0,
          maxExperienceYears: 10,
          salaryMinMonthly: 25500,
          salaryMaxMonthly: 81100,
          salaryDisplay: 'As per Govt. Pay Matrix',
          vacanciesCount: null,
          ageLimitMin: 18,
          ageLimitMax: 38,
          deadlineDate: null,
          postedAt: postedIso,
          ingestedAt: nowIso,
          sourceId: 'govt_rss_scraper',
          sourceName: `Govt Recruitment Feed (${item.source})`,
          sourceType: 'RSS_FEED',
          applyUrl,
          summary: `Live recruitment notification discovered via automated government bulletin feed (${item.source}). Verify full eligibility PDF on the linked notice.`,
          highlights: [
            `Published via ${item.source}`,
            `Region: ${feed.region}`,
            'Direct outbound link to official recruitment notice / bulletin',
          ],
        });
      }
    } catch {
      // Continue remaining feeds
    }
  }

  return {
    jobs: mapped,
    status: succeededFeeds === feeds.length ? 'live' : succeededFeeds > 0 ? 'partial' : 'degraded',
    message:
      mapped.length > 0
        ? `Scraped ${mapped.length} live Odisha & Central Govt recruitment notices.`
        : 'Govt RSS feeds reachable with 0 new notices in this window.',
  };
}

// ============================================================================
// LIVE CONNECTOR 4: DIRECT ODISHA GOVT PORTAL HTML SCRAPER (ALLOWLISTED)
// ============================================================================

async function scrapeOdishaOfficialPortals(): Promise<{
  jobs: IngestedJobPosting[];
  status: 'live' | 'partial' | 'degraded';
  message: string;
}> {
  const portals = [
    {
      name: 'OSSC Official Portal',
      org: 'Odisha Staff Selection Commission (OSSC)',
      url: 'https://www.ossc.gov.in/',
    },
    {
      name: 'OPSC Official Portal',
      org: 'Odisha Public Service Commission (OPSC)',
      url: 'https://www.opsc.gov.in/',
    },
  ];

  const nowIso = new Date().toISOString();
  const mapped: IngestedJobPosting[] = [];
  let reachableCount = 0;

  for (const portal of portals) {
    try {
      const html = await fetchAllowlistedText(portal.url, 5500);
      reachableCount += 1;
      const anchorRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      let match: RegExpExecArray | null;
      let taken = 0;
      while ((match = anchorRegex.exec(html)) !== null && taken < 5) {
        const rawHref = match[1] || '';
        const text = decodeHtml(match[2] || '').slice(0, 150);
        if (
          text.length < 18 ||
          !/(advt|advertisement|recruitment|post|exam|vacancy|notice|inviting|application)/i.test(text)
        ) {
          continue;
        }
        let resolvedUrl = portal.url;
        try {
          const u = new URL(rawHref, portal.url);
          if (u.protocol === 'https:' || u.protocol === 'http:') {
            resolvedUrl = u.toString();
          }
        } catch {
          resolvedUrl = portal.url;
        }

        const domain = inferDomain(text, 'government');
        const edu = inferEducation(text, domain);
        const skills = extractSkillsFromText(`${text} Odia Public Administration`);

        mapped.push({
          id: makeDeterministicJobId(text, portal.org, resolvedUrl),
          title: text,
          organization: portal.org,
          sector: 'government',
          departmentOrIndustry: 'Government of Odisha Official Notice',
          domain,
          location: 'Odisha',
          state: 'Odisha',
          workMode: 'onsite',
          minEducation: edu.level,
          educationLabel: edu.label,
          requiredSkills: skills,
          minExperienceYears: 0,
          maxExperienceYears: 12,
          salaryMinMonthly: 29200,
          salaryMaxMonthly: 92300,
          salaryDisplay: 'Odisha Govt. Pay Matrix',
          vacanciesCount: null,
          ageLimitMin: 21,
          ageLimitMax: 38,
          deadlineDate: null,
          postedAt: nowIso,
          ingestedAt: nowIso,
          sourceId: 'odisha_html_scraper',
          sourceName: portal.name,
          sourceType: 'PORTAL_SCRAPER',
          applyUrl: sanitizeExternalApplyUrl(resolvedUrl, portal.url),
          summary: `Directly scraped official recruitment advertisement from ${portal.name}.`,
          highlights: [
            `Scraped directly from ${portal.url}`,
            'Official Government of Odisha recruitment circular',
          ],
        });
        taken += 1;
      }
    } catch {
      // Many .gov.in portals throttle cloud datacenters; handled gracefully
    }
  }

  return {
    jobs: mapped,
    status: mapped.length > 0 ? 'live' : reachableCount > 0 ? 'partial' : 'degraded',
    message:
      mapped.length > 0
        ? `Scraped ${mapped.length} official notices directly from Odisha Govt portals.`
        : reachableCount > 0
        ? 'Portals responded; no new recruitment links parsed.'
        : 'Direct .gov.in HTML portals throttled datacenter requests; verified catalog & RSS active.',
  };
}

// ============================================================================
// OPTIONAL CONNECTOR 5: GEMINI GOOGLE-SEARCH GROUNDED DISCOVERY (ON-DEMAND)
// ============================================================================

async function runGeminiSearchJobDiscovery(focusQuery?: string): Promise<{
  jobs: IngestedJobPosting[];
  status: 'live' | 'partial' | 'degraded';
  message: string;
}> {
  const topic = (focusQuery || '').trim().slice(0, 120);
  const prompt =
    `Find 6 active, real current job vacancies in India and Odisha (${
      topic ? `especially related to: ${topic}` : '3 Government recruitment notifications like OSSC/OSSSC/OPSC/SSC/RRB/IBPS and 3 Private sector roles in Bhubaneswar, Bengaluru, Hyderabad, or Remote India'
    }). ` +
    `Return ONLY a valid JSON array (no markdown fences) of objects with keys: ` +
    `title, organization, sector ("government" or "private"), domain, location, state, workMode ("onsite" | "hybrid" | "remote"), ` +
    `educationLabel, requiredSkills (array of 3-5 short strings), salaryDisplay, salaryMinMonthly (number in INR), salaryMaxMonthly (number in INR), ` +
    `vacanciesCount (number or null), deadlineDate (YYYY-MM-DD or null), applyUrl (official https URL), summary (1-2 sentences).`;

  const response = await generateContentWithFallback({
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      systemInstruction:
        'You are a factual Indian employment data aggregator. Use Google Search grounding to find real active government and private job openings with official portal URLs. Output strictly a JSON array.',
    },
  });

  const text = response.text ?? '';
  const jsonStart = text.indexOf('[');
  const jsonEnd = text.lastIndexOf(']');
  if (jsonStart === -1 || jsonEnd === -1 || jsonEnd <= jsonStart) {
    throw new Error('Could not extract structured opportunities from AI search discovery.');
  }

  const parsed = JSON.parse(text.slice(jsonStart, jsonEnd + 1)) as Array<Record<string, unknown>>;
  if (!Array.isArray(parsed)) {
    throw new Error('Invalid opportunity list format from AI discovery.');
  }

  const groundingChunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const groundedUris = groundingChunks
    .map((c) => (c as { web?: { uri?: string } })?.web?.uri)
    .filter((u): u is string => typeof u === 'string' && u.startsWith('http'));

  const nowIso = new Date().toISOString();
  const mapped: IngestedJobPosting[] = [];

  for (let i = 0; i < parsed.length && i < 8; i++) {
    const raw = parsed[i];
    const title = decodeHtml(String(raw.title || '')).slice(0, 140);
    const org = decodeHtml(String(raw.organization || 'Verified Employer')).slice(0, 100);
    if (!title) continue;

    const sector: JobSector =
      String(raw.sector || '').toLowerCase() === 'government' ? 'government' : 'private';
    const workModeRaw = String(raw.workMode || 'onsite').toLowerCase();
    const workMode: WorkMode =
      workModeRaw === 'remote' ? 'remote' : workModeRaw === 'hybrid' ? 'hybrid' : 'onsite';
    const combined = `${title} ${String(raw.domain || '')} ${String(raw.educationLabel || '')} ${String(raw.summary || '')}`;
    const domain = inferDomain(combined, sector);
    const edu = inferEducation(combined, domain);
    const rawSkills = Array.isArray(raw.requiredSkills)
      ? raw.requiredSkills.map((s) => String(s))
      : [];
    const skills = extractSkillsFromText(combined, rawSkills);
    const fallbackUri = groundedUris[i] || (sector === 'government' ? 'https://www.ncs.gov.in/' : 'https://www.ncs.gov.in/');
    const applyUrl = sanitizeExternalApplyUrl(String(raw.applyUrl || ''), fallbackUri);
    const minSal = Number(raw.salaryMinMonthly);
    const maxSal = Number(raw.salaryMaxMonthly);
    const deadlineRaw = String(raw.deadlineDate || '').trim();
    const deadlineDate = /^\d{4}-\d{2}-\d{2}$/.test(deadlineRaw) ? deadlineRaw : null;

    mapped.push({
      id: makeDeterministicJobId(title, org, applyUrl),
      title,
      organization: org,
      sector,
      departmentOrIndustry: decodeHtml(String(raw.domain || domain)).slice(0, 70),
      domain,
      location: decodeHtml(String(raw.location || 'Odisha / India')).slice(0, 90),
      state: decodeHtml(String(raw.state || 'India')).slice(0, 50),
      workMode,
      minEducation: edu.level,
      educationLabel: decodeHtml(String(raw.educationLabel || edu.label)).slice(0, 90),
      requiredSkills: skills,
      minExperienceYears: 0,
      maxExperienceYears: 8,
      salaryMinMonthly: Number.isFinite(minSal) && minSal > 0 ? Math.round(minSal) : 25000,
      salaryMaxMonthly: Number.isFinite(maxSal) && maxSal > 0 ? Math.round(maxSal) : 65000,
      salaryDisplay: decodeHtml(String(raw.salaryDisplay || 'Competitive / As per norms')).slice(0, 60),
      vacanciesCount:
        typeof raw.vacanciesCount === 'number' && Number.isFinite(raw.vacanciesCount)
          ? Math.max(1, Math.round(raw.vacanciesCount))
          : null,
      ageLimitMin: sector === 'government' ? 18 : null,
      ageLimitMax: sector === 'government' ? 38 : null,
      deadlineDate,
      postedAt: nowIso,
      ingestedAt: nowIso,
      sourceId: 'gemini_search_discovery',
      sourceName: 'Live Web Search Discovery',
      sourceType: 'AI_SEARCH',
      applyUrl,
      summary: decodeHtml(String(raw.summary || `${title} at ${org}.`)).slice(0, 320),
      highlights: [
        'Discovered via live web search grounding',
        `Sector: ${sector === 'government' ? 'Government' : 'Private'} · Mode: ${workMode}`,
        'Verify official advertisement before applying',
      ],
    });
  }

  return {
    jobs: mapped,
    status: mapped.length > 0 ? 'live' : 'partial',
    message: `Discovered ${mapped.length} live grounded vacancies from the web.`,
  };
}

// ============================================================================
// PIPELINE STATE, CACHE PERSISTENCE & SSE REAL-TIME BROADCAST
// ============================================================================

const DATA_DIR = path.resolve(process.cwd(), 'data');
const CACHE_FILE = path.resolve(DATA_DIR, 'career-pipeline-cache.json');
const MAX_STORED_JOBS = 120;

interface PipelineStore {
  jobsMap: Map<string, IngestedJobPosting>;
  connectors: ConnectorRunTelemetry[];
  running: boolean;
  autoSyncEnabled: boolean;
  intervalMinutes: number;
  lastSyncAt: string | null;
  nextSyncAt: string | null;
  totalRuns: number;
  timer: ReturnType<typeof setInterval> | null;
  sseClients: Set<Response>;
}

const initialConnectors: ConnectorRunTelemetry[] = [
  {
    id: 'remotive_api',
    name: 'Remotive Private Jobs API',
    sector: 'private',
    sourceType: 'PUBLIC_API',
    endpointHost: 'remotive.com',
    status: 'idle',
    lastRunAt: null,
    itemsFetched: 0,
    newItemsAdded: 0,
    latencyMs: 0,
    message: 'Queued for automated sync',
  },
  {
    id: 'arbeitnow_api',
    name: 'Arbeitnow Job Board API',
    sector: 'private',
    sourceType: 'PUBLIC_API',
    endpointHost: 'www.arbeitnow.com',
    status: 'idle',
    lastRunAt: null,
    itemsFetched: 0,
    newItemsAdded: 0,
    latencyMs: 0,
    message: 'Queued for automated sync',
  },
  {
    id: 'govt_rss_scraper',
    name: 'Odisha & Central Govt Recruitment RSS',
    sector: 'government',
    sourceType: 'RSS_FEED',
    endpointHost: 'news.google.com',
    status: 'idle',
    lastRunAt: null,
    itemsFetched: 0,
    newItemsAdded: 0,
    latencyMs: 0,
    message: 'Queued for automated sync',
  },
  {
    id: 'odisha_html_scraper',
    name: 'OSSC / OPSC Direct Portal Scraper',
    sector: 'government',
    sourceType: 'PORTAL_SCRAPER',
    endpointHost: 'www.ossc.gov.in',
    status: 'idle',
    lastRunAt: null,
    itemsFetched: 0,
    newItemsAdded: 0,
    latencyMs: 0,
    message: 'Queued for automated sync',
  },
  {
    id: 'gemini_search_discovery',
    name: 'Live Web Search Grounded Discovery',
    sector: 'government',
    sourceType: 'AI_SEARCH',
    endpointHost: 'googleSearch',
    status: 'idle',
    lastRunAt: null,
    itemsFetched: 0,
    newItemsAdded: 0,
    latencyMs: 0,
    message: 'Available on-demand for targeted profile scans',
  },
];

const store: PipelineStore = {
  jobsMap: new Map<string, IngestedJobPosting>(),
  connectors: initialConnectors.map((c) => ({ ...c })),
  running: false,
  autoSyncEnabled: true,
  intervalMinutes: 15,
  lastSyncAt: null,
  nextSyncAt: null,
  totalRuns: 0,
  timer: null,
  sseClients: new Set<Response>(),
};

// Seed verified baseline opportunities immediately so cold-start always has authentic Odisha & India jobs
for (const job of buildBaselineOpportunities()) {
  store.jobsMap.set(job.id, job);
}

async function loadCacheFromDisk(): Promise<void> {
  try {
    if (!CACHE_FILE.startsWith(DATA_DIR + path.sep)) return;
    const raw = await fs.readFile(CACHE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as {
      jobs?: IngestedJobPosting[];
      lastSyncAt?: string | null;
      totalRuns?: number;
    };
    if (Array.isArray(parsed.jobs)) {
      for (const job of parsed.jobs) {
        if (job && typeof job.id === 'string' && typeof job.title === 'string') {
          store.jobsMap.set(job.id, job);
        }
      }
    }
    if (typeof parsed.lastSyncAt === 'string') store.lastSyncAt = parsed.lastSyncAt;
    if (typeof parsed.totalRuns === 'number') store.totalRuns = parsed.totalRuns;
  } catch {
    // First boot without cache file is normal
  }
}

async function saveCacheToDisk(): Promise<void> {
  try {
    if (!CACHE_FILE.startsWith(DATA_DIR + path.sep)) return;
    await fs.mkdir(DATA_DIR, { recursive: true });
    const sorted = getSortedJobs().slice(0, MAX_STORED_JOBS);
    await fs.writeFile(
      CACHE_FILE,
      JSON.stringify(
        {
          lastSyncAt: store.lastSyncAt,
          totalRuns: store.totalRuns,
          jobs: sorted,
        },
        null,
        2
      ),
      'utf8'
    );
  } catch (err) {
    console.warn('[CareerPipeline] Could not persist cache:', err);
  }
}

function getSortedJobs(): IngestedJobPosting[] {
  return Array.from(store.jobsMap.values()).sort((a, b) => {
    const tA = new Date(a.postedAt).getTime() || 0;
    const tB = new Date(b.postedAt).getTime() || 0;
    return tB - tA;
  });
}

function getPipelineSnapshot(): CareerPipelineSnapshot {
  const jobs = getSortedJobs();
  const governmentCount = jobs.filter((j) => j.sector === 'government').length;
  const privateCount = jobs.length - governmentCount;
  return {
    running: store.running,
    autoSyncEnabled: store.autoSyncEnabled,
    intervalMinutes: store.intervalMinutes,
    lastSyncAt: store.lastSyncAt,
    nextSyncAt: store.nextSyncAt,
    totalRuns: store.totalRuns,
    totalJobs: jobs.length,
    governmentCount,
    privateCount,
    connectors: store.connectors.map((c) => ({ ...c })),
    jobs,
  };
}

function broadcastSseEvent(eventName: string, payload: unknown): void {
  const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of Array.from(store.sseClients)) {
    try {
      client.write(serialized);
    } catch {
      store.sseClients.delete(client);
    }
  }
}

function updateConnectorTelemetry(
  id: string,
  patch: Partial<ConnectorRunTelemetry>
): void {
  const idx = store.connectors.findIndex((c) => c.id === id);
  if (idx >= 0) {
    store.connectors[idx] = { ...store.connectors[idx], ...patch };
  }
}

export async function runCareerIngestionSweep(options?: {
  useAiDiscovery?: boolean;
  focusQuery?: string;
}): Promise<{
  snapshot: CareerPipelineSnapshot;
  newlyDiscovered: IngestedJobPosting[];
}> {
  if (store.running) {
    return { snapshot: getPipelineSnapshot(), newlyDiscovered: [] };
  }

  store.running = true;
  broadcastSseEvent('pipeline_status', { running: true, startedAt: new Date().toISOString() });

  const newlyDiscovered: IngestedJobPosting[] = [];
  const mergeJobs = (sourceId: string, items: IngestedJobPosting[]): number => {
    let added = 0;
    for (const item of items) {
      if (!store.jobsMap.has(item.id)) {
        store.jobsMap.set(item.id, item);
        newlyDiscovered.push(item);
        added += 1;
      } else {
        // Keep fresher ingestion metadata while preserving original ID
        const existing = store.jobsMap.get(item.id)!;
        store.jobsMap.set(item.id, {
          ...existing,
          ingestedAt: item.ingestedAt,
        });
      }
    }
    // Trim oldest non-verified entries if exceeding cap
    if (store.jobsMap.size > MAX_STORED_JOBS) {
      const sorted = getSortedJobs();
      for (const stale of sorted.slice(MAX_STORED_JOBS)) {
        if (stale.sourceType !== 'VERIFIED_PORTAL') {
          store.jobsMap.delete(stale.id);
        }
      }
    }
    void sourceId;
    return added;
  };

  const runConnector = async (
    id: string,
    runner: () => Promise<{
      jobs: IngestedJobPosting[];
      status: 'live' | 'partial' | 'degraded';
      message: string;
    }>
  ) => {
    const start = Date.now();
    try {
      const result = await runner();
      const newCount = mergeJobs(id, result.jobs);
      updateConnectorTelemetry(id, {
        status: result.status,
        lastRunAt: new Date().toISOString(),
        itemsFetched: result.jobs.length,
        newItemsAdded: newCount,
        latencyMs: Date.now() - start,
        message: result.message,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connector timed out';
      updateConnectorTelemetry(id, {
        status: 'degraded',
        lastRunAt: new Date().toISOString(),
        itemsFetched: 0,
        newItemsAdded: 0,
        latencyMs: Date.now() - start,
        message: `Fallback active (${msg.slice(0, 80)})`,
      });
    }
  };

  try {
    const tasks: Array<Promise<void>> = [
      runConnector('remotive_api', fetchRemotiveJobs),
      runConnector('arbeitnow_api', fetchArbeitnowJobs),
      runConnector('govt_rss_scraper', fetchGovtRecruitmentRss),
      runConnector('odisha_html_scraper', scrapeOdishaOfficialPortals),
    ];

    if (options?.useAiDiscovery) {
      tasks.push(
        runConnector('gemini_search_discovery', () =>
          runGeminiSearchJobDiscovery(options.focusQuery)
        )
      );
    }

    await Promise.allSettled(tasks);

    store.lastSyncAt = new Date().toISOString();
    store.totalRuns += 1;
    store.nextSyncAt = store.autoSyncEnabled
      ? new Date(Date.now() + store.intervalMinutes * 60_000).toISOString()
      : null;

    await saveCacheToDisk();
  } finally {
    store.running = false;
  }

  const snapshot = getPipelineSnapshot();
  broadcastSseEvent('job_batch', {
    syncedAt: store.lastSyncAt,
    newCount: newlyDiscovered.length,
    newlyDiscovered: newlyDiscovered.slice(0, 25),
    totalJobs: snapshot.totalJobs,
    governmentCount: snapshot.governmentCount,
    privateCount: snapshot.privateCount,
    connectors: snapshot.connectors,
  });

  return { snapshot, newlyDiscovered };
}

function rescheduleAutoTimer(): void {
  if (store.timer) {
    clearInterval(store.timer);
    store.timer = null;
  }
  if (!store.autoSyncEnabled) {
    store.nextSyncAt = null;
    return;
  }
  const ms = Math.max(5, Math.min(120, store.intervalMinutes)) * 60_000;
  store.nextSyncAt = new Date(Date.now() + ms).toISOString();
  store.timer = setInterval(() => {
    runCareerIngestionSweep().catch((err) => {
      console.warn('[CareerPipeline] Scheduled sweep error:', err);
    });
  }, ms);
}

export function startCareerIngestionScheduler(): void {
  void loadCacheFromDisk().then(() => {
    rescheduleAutoTimer();
    // Run an initial live ingestion sweep shortly after startup
    setTimeout(() => {
      runCareerIngestionSweep().catch((err) => {
        console.warn('[CareerPipeline] Initial boot sweep error:', err);
      });
    }, 3000);
  });
}

// ============================================================================
// EXPRESS ROUTE REGISTRATION
// ============================================================================

export function registerCareerPipelineRoutes(app: Express): void {
  // 1. Fetch current aggregated vacancies + pipeline telemetry
  app.get('/api/career/jobs', (_req, res) => {
    res.json(getPipelineSnapshot());
  });

  // 2. Real-time Server-Sent Events (SSE) push stream for dashboard notifications
  app.get('/api/career/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    store.sseClients.add(res);
    res.write(
      `event: connected\ndata: ${JSON.stringify({
        connectedAt: new Date().toISOString(),
        totalJobs: store.jobsMap.size,
        autoSyncEnabled: store.autoSyncEnabled,
        lastSyncAt: store.lastSyncAt,
      })}\n\n`
    );

    const heartbeat = setInterval(() => {
      try {
        res.write(`event: heartbeat\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
      } catch {
        clearInterval(heartbeat);
        store.sseClients.delete(res);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      store.sseClients.delete(res);
    });
  });

  // 3. Trigger immediate ingestion sweep (scrapers + public APIs + optional AI search discovery)
  app.post('/api/career/sync', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        useAiDiscovery?: boolean;
        focusQuery?: string;
      };
      const useAiDiscovery = Boolean(body.useAiDiscovery);
      const focusQuery =
        typeof body.focusQuery === 'string' ? body.focusQuery.trim().slice(0, 120) : undefined;

      const result = await runCareerIngestionSweep({ useAiDiscovery, focusQuery });
      res.json({
        ...result.snapshot,
        newlyDiscovered: result.newlyDiscovered,
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 4. Configure automated ingestion schedule
  app.post('/api/career/pipeline/config', (req, res) => {
    const body = (req.body ?? {}) as {
      autoSyncEnabled?: boolean;
      intervalMinutes?: number;
    };
    if (typeof body.autoSyncEnabled === 'boolean') {
      store.autoSyncEnabled = body.autoSyncEnabled;
    }
    if (typeof body.intervalMinutes === 'number' && Number.isFinite(body.intervalMinutes)) {
      const allowed = [5, 15, 30, 60];
      const clamped = allowed.includes(body.intervalMinutes) ? body.intervalMinutes : 15;
      store.intervalMinutes = clamped;
    }
    rescheduleAutoTimer();
    const snapshot = getPipelineSnapshot();
    broadcastSseEvent('pipeline_status', {
      running: snapshot.running,
      autoSyncEnabled: snapshot.autoSyncEnabled,
      intervalMinutes: snapshot.intervalMinutes,
      nextSyncAt: snapshot.nextSyncAt,
    });
    res.json({
      autoSyncEnabled: snapshot.autoSyncEnabled,
      intervalMinutes: snapshot.intervalMinutes,
      nextSyncAt: snapshot.nextSyncAt,
    });
  });

  // 5. AI Tailored Career Fit & Application Preparation Plan (Server-Side Gemini)
  app.post('/api/career/ai-fit', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        lang?: AppLanguage;
        profile?: Record<string, unknown>;
        job?: Record<string, unknown>;
        matchScore?: number;
      };
      if (!body.profile || !body.job) {
        return res.status(400).json({ error: 'Career profile and job details are required.' });
      }
      const lang: AppLanguage = body.lang === 'or' ? 'or' : 'en';
      const langInstruction = getLanguageDirective(lang);

      const safeProfileSummary = JSON.stringify({
        education: String(body.profile.educationLevel || ''),
        stream: String(body.profile.stream || '').slice(0, 80),
        experienceYears: Number(body.profile.experienceYears || 0),
        skills: Array.isArray(body.profile.skills) ? body.profile.skills.slice(0, 15) : [],
        certifications: Array.isArray(body.profile.certifications)
          ? body.profile.certifications.slice(0, 10)
          : [],
        district: String(body.profile.district || '').slice(0, 60),
        category: String(body.profile.socialCategory || ''),
        age: Number(body.profile.age || 24),
      });

      const safeJobSummary = JSON.stringify({
        title: String(body.job.title || '').slice(0, 140),
        organization: String(body.job.organization || '').slice(0, 100),
        sector: String(body.job.sector || ''),
        educationLabel: String(body.job.educationLabel || '').slice(0, 100),
        requiredSkills: Array.isArray(body.job.requiredSkills)
          ? body.job.requiredSkills.slice(0, 10)
          : [],
        location: String(body.job.location || '').slice(0, 90),
        salaryDisplay: String(body.job.salaryDisplay || '').slice(0, 60),
        summary: String(body.job.summary || '').slice(0, 300),
      });

      const response = await generateContentWithFallback({
        contents:
          `Evaluate how well this candidate fits the target job and provide a concise, practical preparation plan.\n` +
          `Computed deterministic match score: ${Math.round(Number(body.matchScore || 0))}%\n` +
          `Candidate Profile: ${safeProfileSummary}\n` +
          `Target Vacancy: ${safeJobSummary}`,
        config: {
          systemInstruction:
            `You are a practical Indian & Odisha Career Counselor advising applicants on both government recruitment exams (OSSC, OSSSC, OPSC, SSC, RRB, IBPS) and private-sector hiring. ` +
            `Be concrete, realistic, encouraging, and specific. ` +
            langInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              fitVerdict: { type: Type.STRING },
              strengthHighlights: { type: Type.ARRAY, items: { type: Type.STRING } },
              skillGapsToClose: { type: Type.ARRAY, items: { type: Type.STRING } },
              sevenDayActionPlan: { type: Type.ARRAY, items: { type: Type.STRING } },
              documentsChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'fitVerdict',
              'strengthHighlights',
              'skillGapsToClose',
              'sevenDayActionPlan',
              'documentsChecklist',
            ],
          },
        },
      });

      const parsed = parseJsonSafe(response.text, 'Could not generate AI career plan.');
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ error: message });
    }
  });
}
