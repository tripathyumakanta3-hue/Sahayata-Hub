import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  CheckSquare,
  Compass,
  ExternalLink,
  GraduationCap,
  Loader2,
  MessageSquareText,
  Send,
  Shield,
  Square,
  Stethoscope,
  Trash2,
  Wrench,
  Cpu,
} from 'lucide-react';
import type { Language } from '../../types';
import { ReadAloudButton } from '../ReadAloudButton';

interface CareerCounsellingHubProps {
  lang: Language;
  selectedClass: string;
  selectedSubject: string;
}

type CareerStageFilter = 'all' | 'after10' | 'after12';
type OutputLang = 'en' | 'or' | 'bilingual';

interface CareerPathway {
  id: string;
  stage: 'after10' | 'after12' | 'both';
  category:
    | 'Science'
    | 'Commerce'
    | 'Arts'
    | 'Vocational / ITI'
    | 'Polytechnic'
    | 'Defence'
    | 'Medical'
    | 'Engineering';
  titleEn: string;
  titleOr: string;
  eligibilityEn: string;
  eligibilityOr: string;
  durationEn: string;
  durationOr: string;
  examsEn: string;
  examsOr: string;
  rolesEn: string[];
  rolesOr: string[];
  portalLabel: string;
  portalUrl: string;
  icon: typeof GraduationCap;
}

interface ScholarshipChecklistItem {
  id: string;
  nameEn: string;
  nameOr: string;
  stageEn: string;
  stageOr: string;
  benefitEn: string;
  benefitOr: string;
  eligibilityEn: string;
  eligibilityOr: string;
  portalLabel: string;
  portalUrl: string;
  checklistEn: string[];
  checklistOr: string[];
}

interface AdvisorMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  answerLang?: OutputLang;
}

const STORAGE_KEY_SCHOLARSHIP_CHECKS = 'sahayata_career_scholarship_checks_v1';

const CAREER_PATHWAYS: CareerPathway[] = [
  {
    id: 'science-stream',
    stage: 'after10',
    category: 'Science',
    titleEn: '+2 Science (PCM / PCB / PCMB)',
    titleOr: '+୨ ବିଜ୍ଞାନ (PCM / PCB / PCMB)',
    eligibilityEn: 'Class 10 pass (BSE Odisha / CBSE / ICSE) via SAMS Odisha',
    eligibilityOr: 'ଦଶମ ପାସ୍ (BSE ଓଡ଼ିଶା / CBSE) — SAMS ଓଡ଼ିଶା ମାଧ୍ୟମରେ ନାମଲେଖା',
    durationEn: '2 Years (Class 11–12)',
    durationOr: '୨ ବର୍ଷ (+୨ ପ୍ରଥମ ଓ ଦ୍ୱିତୀୟ ବର୍ଷ)',
    examsEn: 'CHSE +2 Boards, NISER (NEST), JEE, NEET, OUAT',
    examsOr: 'CHSE +୨ ବୋର୍ଡ, NISER (NEST), JEE, NEET, OUAT',
    rolesEn: ['Research Scientist', 'Engineer / Architect', 'Doctor / Pharmacist', 'Data & AI Specialist'],
    rolesOr: ['ବୈଜ୍ଞାନିକ / ଗବେଷକ', 'ଇଞ୍ଜିନିୟର / ଆର୍କିଟେକ୍ଟ', 'ଡାକ୍ତର / ଫାର୍ମାସିଷ୍ଟ', 'ଡାଟା ଓ AI ବିଶେଷଜ୍ଞ'],
    portalLabel: 'samsodisha.gov.in',
    portalUrl: 'https://www.samsodisha.gov.in/',
    icon: GraduationCap,
  },
  {
    id: 'commerce-stream',
    stage: 'both',
    category: 'Commerce',
    titleEn: 'Commerce, Accounting & Finance (+2 / B.Com / CA)',
    titleOr: 'ବାଣିଜ୍ୟ, ହିସାବଶାସ୍ତ୍ର ଓ ଅର୍ଥନୀତି (+୨ / B.Com / CA)',
    eligibilityEn: 'Class 10 for +2 Commerce; Class 12 for B.Com, BBA, CA Foundation',
    eligibilityOr: '+୨ ବାଣିଜ୍ୟ ପାଇଁ ଦଶମ; B.Com, BBA, CA ପାଇଁ ଦ୍ୱାଦଶ ପାସ୍',
    durationEn: '2–5 Years (Degree / CA / CMA)',
    durationOr: '୨–୫ ବର୍ଷ (ଡିଗ୍ରୀ / CA / CMA)',
    examsEn: 'ICAI CA Foundation, CS, CMA, CUET, IBPS / SBI PO',
    examsOr: 'ICAI CA, CS, CMA, CUET, ବ୍ୟାଙ୍କିଂ (IBPS / SBI PO)',
    rolesEn: ['Chartered Accountant (CA)', 'Bank PO / Financial Analyst', 'Tax & GST Consultant', 'Business Manager'],
    rolesOr: ['ଚାର୍ଟାର୍ଡ ଆକାଉଣ୍ଟାଣ୍ଟ (CA)', 'ବ୍ୟାଙ୍କ PO / ଫାଇନାନ୍ସ ଅଫିସର', 'GST ଓ ଟ୍ୟାକ୍ସ ପରାମର୍ଶଦାତା', 'ବ୍ୟବସାୟ ପରିଚାଳକ'],
    portalLabel: 'icai.org',
    portalUrl: 'https://www.icai.org/',
    icon: Briefcase,
  },
  {
    id: 'arts-humanities',
    stage: 'both',
    category: 'Arts',
    titleEn: 'Arts, Civil Services, Law & Teaching (+2 / BA / B.Ed)',
    titleOr: 'କଳା, ପ୍ରଶାସନିକ ସେବା, ଆଇନ ଓ ଶିକ୍ଷକତା (+୨ / BA / B.Ed)',
    eligibilityEn: 'Class 10 for +2 Arts; Class 12 for BA, Integrated BA-B.Ed, BA-LLB',
    eligibilityOr: '+୨ କଳା ପାଇଁ ଦଶମ; BA, B.Ed, ଆଇନ (LLB) ପାଇଁ ଦ୍ୱାଦଶ ପାସ୍',
    durationEn: '3–5 Years',
    durationOr: '୩–୫ ବର୍ଷ',
    examsEn: 'UPSC CSE, OPSC OAS, CLAT (Law), OTET / OSSTET, SSC CGL',
    examsOr: 'UPSC, OPSC OAS, CLAT (ଆଇନ), OTET / OSSTET, SSC CGL',
    rolesEn: ['IAS / OAS Officer', 'Govt. School Teacher / Lecturer', 'Advocate / Judge', 'Journalist & Policy Analyst'],
    rolesOr: ['IAS / OAS ଅଧିକାରୀ', 'ସରକାରୀ ଶିକ୍ଷକ / ଅଧ୍ୟାପକ', 'ଓକିଲ / ବିଚାରପତି', 'ସାମ୍ବାଦିକ ଓ ନୀତି ବିଶ୍ଳେଷକ'],
    portalLabel: 'opsc.gov.in',
    portalUrl: 'https://www.opsc.gov.in/',
    icon: BookOpen,
  },
  {
    id: 'vocational-iti',
    stage: 'after10',
    category: 'Vocational / ITI',
    titleEn: 'Vocational Trades & Government ITI',
    titleOr: 'ବୃତ୍ତିଗତ ତାଲିମ ଓ ସରକାରୀ ITI',
    eligibilityEn: 'Class 8 / Class 10 pass (Fast job-ready skill certification)',
    eligibilityOr: 'ଅଷ୍ଟମ / ଦଶମ ପାସ୍ (ଶୀଘ୍ର ନିଯୁକ୍ତି ପାଇଁ ଦକ୍ଷତା ତାଲିମ)',
    durationEn: '1–2 Years + Apprenticeship',
    durationOr: '୧–୨ ବର୍ଷ + ଆପ୍ରେଣ୍ଟିସ୍ ତାଲିମ',
    examsEn: 'SAMS Odisha ITI Admission, RRB ALP / Technician, DRDO / ISRO Technician',
    examsOr: 'SAMS ଓଡ଼ିଶା ITI ନାମଲେଖା, ରେଳବାଇ ALP / ଟେକ୍ନିସିଆନ୍, DRDO / ISRO',
    rolesEn: ['Electrician / Solar Technician', 'Fitter & CNC Machinist', 'Railway Technician', 'Self-Employed Entrepreneur'],
    rolesOr: ['ଇଲେକ୍ଟ୍ରିସିଆନ୍ / ସୋଲାର୍ ଟେକ୍ନିସିଆନ୍', 'ଫିଟର୍ ଓ CNC ମେସିନିଷ୍ଟ', 'ରେଳବାଇ ଟେକ୍ନିସିଆନ୍', 'ସ୍ୱାବଲମ୍ବୀ ଉଦ୍ୟୋଗୀ'],
    portalLabel: 'skillodisha.gov.in',
    portalUrl: 'https://skillodisha.gov.in/',
    icon: Wrench,
  },
  {
    id: 'polytechnic-diploma',
    stage: 'after10',
    category: 'Polytechnic',
    titleEn: 'Polytechnic Engineering Diploma',
    titleOr: 'ପଲିଟେକ୍ନିକ୍ ଇଞ୍ଜିନିୟରିଂ ଡିପ୍ଲୋମା',
    eligibilityEn: 'Class 10 pass with 35%+ in Math & Science (Lateral entry to B.Tech after Diploma)',
    eligibilityOr: 'ଦଶମ ପାସ୍ (ଗଣିତ ଓ ବିଜ୍ଞାନ ସହ); ଡିପ୍ଲୋମା ପରେ ସିଧାସଳଖ B.Tech ଦ୍ୱିତୀୟ ବର୍ଷରେ ନାମଲେଖା',
    durationEn: '3 Years Diploma',
    durationOr: '୩ ବର୍ଷ ଡିପ୍ଲୋମା',
    examsEn: 'SAMS Odisha Diploma, OSSC Junior Engineer (JE), SSC JE, OJEE Lateral Entry',
    examsOr: 'SAMS ଓଡ଼ିଶା ଡିପ୍ଲୋମା, OSSC JE, SSC JE, OJEE ଲାଟେରାଲ୍ ଏଣ୍ଟ୍ରି',
    rolesEn: ['Junior Civil / Electrical Engineer', 'Plant Supervisor', 'AutoCAD Designer', 'B.Tech Lateral Entry'],
    rolesOr: ['ଜୁନିଅର ସିଭିଲ୍ / ଇଲେକ୍ଟ୍ରିକାଲ୍ ଇଞ୍ଜିନିୟର', 'ପ୍ଲାଣ୍ଟ ସୁପରଭାଇଜର', 'AutoCAD ଡିଜାଇନର', 'B.Tech ଲାଟେରାଲ୍ ଏଣ୍ଟ୍ରି'],
    portalLabel: 'samsodisha.gov.in',
    portalUrl: 'https://www.samsodisha.gov.in/',
    icon: Cpu,
  },
  {
    id: 'defence-forces',
    stage: 'both',
    category: 'Defence',
    titleEn: 'Indian Defence & Paramilitary Services',
    titleOr: 'ଭାରତୀୟ ପ୍ରତିରକ୍ଷା ସେବା (ସେନା, ନୌସେନା, ବାୟୁସେନା)',
    eligibilityEn: 'Class 10 (Agniveer GD/MR) or Class 12 (NDA Officer / Air Force / Navy SSR)',
    eligibilityOr: 'ଦଶମ (ଅଗ୍ନିବୀର) କିମ୍ବା ଦ୍ୱାଦଶ (NDA ଅଫିସର / ବାୟୁସେନା / ନୌସେନା)',
    durationEn: '3–4 Years Academy / Direct Service',
    durationOr: '୩–୪ ବର୍ଷ ଏକାଡେମୀ ତାଲିମ / ସିଧାସଳଖ ସେବା',
    examsEn: 'UPSC NDA & NA, Agniveer (Army/Navy/Air Force), Indian Coast Guard, SSC GD, Odisha Police',
    examsOr: 'UPSC NDA, ଅଗ୍ନିବୀର, କୋଷ୍ଟଗାର୍ଡ, SSC GD, ଓଡ଼ିଶା ପୋଲିସ୍',
    rolesEn: ['Commissioned Officer (NDA)', 'Air Force / Navy Technical Crew', 'BSF / CRPF / CISF Personnel', 'Odisha Police SI / Constable'],
    rolesOr: ['କମିଶଣ୍ଡ ଅଫିସର (NDA)', 'ବାୟୁସେନା / ନୌସେନା ଟେକ୍ନିକାଲ୍', 'BSF / CRPF / CISF ଯବାନ', 'ଓଡ଼ିଶା ପୋଲିସ୍ SI / କନେଷ୍ଟବଳ'],
    portalLabel: 'upsc.gov.in',
    portalUrl: 'https://upsc.gov.in/',
    icon: Shield,
  },
  {
    id: 'medical-allied',
    stage: 'after12',
    category: 'Medical',
    titleEn: 'Medical, Dental, Nursing & Pharmacy',
    titleOr: 'ଚିକିତ୍ସା ବିଜ୍ଞାନ, ନର୍ସିଂ ଓ ଫାର୍ମାସୀ',
    eligibilityEn: 'Class 12 Science with Physics, Chemistry, Biology (PCB)',
    eligibilityOr: '+୨ ବିଜ୍ଞାନ (ପଦାର୍ଥ, ରସାୟନ ଓ ଜୀବବିଜ୍ଞାନ - PCB)',
    durationEn: '4–5.5 Years (MBBS / B.Pharm / B.Sc Nursing)',
    durationOr: '୪–୫.୫ ବର୍ଷ (MBBS / B.Pharm / ନର୍ସିଂ)',
    examsEn: 'NEET-UG (AIIMS Bhubaneswar, SCB Cuttack, MKCG, VIMSAR), OJEE B.Pharm, Odisha Nursing',
    examsOr: 'NEET-UG (AIIMS ଭୁବନେଶ୍ୱର, SCB କଟକ, VIMSAR), OJEE ଫାର୍ମାସୀ, ନର୍ସିଂ',
    rolesEn: ['MBBS / AYUSH Doctor', 'Registered Nurse (AIIMS/State)', 'Clinical Pharmacist', 'Lab & Radiology Technologist'],
    rolesOr: ['MBBS / ଆୟୁଷ ଡାକ୍ତର', 'ସରକାରୀ ନର୍ସ (AIIMS/ରାଜ୍ୟ)', 'ଫାର୍ମାସିଷ୍ଟ', 'ଲ୍ୟାବ୍ ଓ ରେଡିଓଲୋଜି ଟେକ୍ନିସିଆନ୍'],
    portalLabel: 'neet.nta.nic.in',
    portalUrl: 'https://neet.nta.nic.in/',
    icon: Stethoscope,
  },
  {
    id: 'engineering-tech',
    stage: 'after12',
    category: 'Engineering',
    titleEn: 'Engineering, Computer Science & Agriculture Tech',
    titleOr: 'ଇଞ୍ଜିନିୟରିଂ, କମ୍ପ୍ୟୁଟର ସାଇନ୍ସ ଓ କୃଷି ପ୍ରଯୁକ୍ତି',
    eligibilityEn: 'Class 12 Science with Physics, Chemistry, Mathematics (PCM)',
    eligibilityOr: '+୨ ବିଜ୍ଞାନ (ପଦାର୍ଥ, ରସାୟନ ଓ ଗଣିତ - PCM)',
    durationEn: '4 Years (B.Tech / B.E / B.Sc Agri)',
    durationOr: '୪ ବର୍ଷ (B.Tech / B.Sc କୃଷି)',
    examsEn: 'JEE Main & Advanced (IIT BBSR, NIT Rourkela), OJEE (OUTR, VSSUT), OUAT Entrance',
    examsOr: 'JEE Main/Adv (IIT ଭୁବନେଶ୍ୱର, NIT ରାଉରକେଲା), OJEE (OUTR, VSSUT), OUAT',
    rolesEn: ['Software / AI Engineer', 'Civil & Power Grid Engineer', 'Electronics & Robotics Engineer', 'Agricultural Scientist (OUAT)'],
    rolesOr: ['ସଫ୍ଟୱେର୍ / AI ଇଞ୍ଜିନିୟର', 'ସିଭିଲ୍ ଓ ବିଦ୍ୟୁତ୍ ଇଞ୍ଜିନିୟର', 'ଇଲେକ୍ଟ୍ରୋନିକ୍ସ ଇଞ୍ଜିନିୟର', 'କୃଷି ବୈଜ୍ଞାନିକ (OUAT)'],
    portalLabel: 'ojee.nic.in',
    portalUrl: 'https://ojee.nic.in/',
    icon: Cpu,
  },
];

const SCHOLARSHIPS: ScholarshipChecklistItem[] = [
  {
    id: 'pmst',
    nameEn: 'Pathani Samanta Mathematics Talent Scholarship (PMST)',
    nameOr: 'ପଠାଣି ସାମନ୍ତ ଗଣିତ ମେଧା ବୃତ୍ତି (PMST)',
    stageEn: 'Class 6 & Class 9 (BSE Odisha)',
    stageOr: 'ଷଷ୍ଠ ଓ ନବମ ଶ୍ରେଣୀ (BSE ଓଡ଼ିଶା)',
    benefitEn: '₹5,000 / year for 3 years (Stage I) & 2 years (Stage II) directly via DBT.',
    benefitOr: 'ବାର୍ଷିକ ₹୫,୦୦୦ ବୃତ୍ତି ସିଧାସଳଖ ବ୍ୟାଙ୍କ ଆକାଉଣ୍ଟ (DBT) କୁ।',
    eligibilityEn: 'Odia-medium Govt/aided school students excelling in the BSE Odisha mathematics test.',
    eligibilityOr: 'ଓଡ଼ିଆ ମାଧ୍ୟମ ସରକାରୀ/ଅନୁଦାନପ୍ରାପ୍ତ ବିଦ୍ୟାଳୟର ମେଧାବୀ ଛାତ୍ରଛାତ୍ରୀ।',
    portalLabel: 'bseodisha.ac.in',
    portalUrl: 'https://www.bseodisha.ac.in/',
    checklistEn: [
      'Confirm enrollment & headmaster verification at school',
      'Keep Aadhaar-seeded student bank passbook ready',
      'Practice BSE Odisha mental math & Class 5/8 geometry papers',
      'Download admit card via school login before exam window',
    ],
    checklistOr: [
      'ବିଦ୍ୟାଳୟ ପ୍ରଧାନ ଶିକ୍ଷକଙ୍କ ଦ୍ୱାରା ପଞ୍ଜୀକରଣ ଯାଞ୍ଚ କରନ୍ତୁ',
      'ଆଧାର-ଲିଙ୍କ୍ ଥିବା ଛାତ୍ର ବ୍ୟାଙ୍କ ପାସବୁକ୍ ପ୍ରସ୍ତୁତ ରଖନ୍ତୁ',
      'ପୂର୍ବ ବର୍ଷର ଗଣିତ ପ୍ରଶ୍ନପତ୍ର ଅଭ୍ୟାସ କରନ୍ତୁ',
      'ପରୀକ୍ଷା ପୂର୍ବରୁ ବିଦ୍ୟାଳୟରୁ ଆଡମିଟ୍ କାର୍ଡ ସଂଗ୍ରହ କରନ୍ତୁ',
    ],
  },
  {
    id: 'nmms',
    nameEn: 'National Means-cum-Merit Scholarship (NMMS)',
    nameOr: 'ଜାତୀୟ ମେଧା ଓ ସାଧନ ବୃତ୍ତି (NMMS)',
    stageEn: 'Class 8 (Continues Class 9–12)',
    stageOr: 'ଅଷ୍ଟମ ଶ୍ରେଣୀ (ନବମରୁ ଦ୍ୱାଦଶ ପର୍ଯ୍ୟନ୍ତ)',
    benefitEn: '₹12,000 / year (₹1,000/month) through Class 9 to Class 12.',
    benefitOr: 'ବାର୍ଷିକ ₹୧୨,୦୦୦ (ମାସିକ ₹୧,୦୦୦) ନବମରୁ ଦ୍ୱାଦଶ ପର୍ଯ୍ୟନ୍ତ।',
    eligibilityEn: 'Min 55% in Class 7 (50% SC/ST), parental income below ₹3.5 Lakh/year, Govt/aided school.',
    eligibilityOr: 'ସପ୍ତମରେ ୫୫% (SC/ST ୫୦%), ପାରିବାରିକ ଆୟ ₹୩.୫ ଲକ୍ଷରୁ କମ୍, ସରକାରୀ ବିଦ୍ୟାଳୟ।',
    portalLabel: 'scholarships.gov.in (NSP)',
    portalUrl: 'https://scholarships.gov.in/',
    checklistEn: [
      'Obtain latest Tehsildar Income Certificate (< ₹3.5 Lakh)',
      'Keep Class 7 marksheet & Caste Certificate (if applicable)',
      'Prepare MAT (Mental Ability) & SAT (Science/Math/SST) mock tests',
      'Register renewal on National Scholarship Portal (NSP) every year',
    ],
    checklistOr: [
      'ତହସିଲଦାରଙ୍କ ଆୟ ପ୍ରମାଣପତ୍ର (₹୩.୫ ଲକ୍ଷରୁ କମ୍) ପ୍ରସ୍ତୁତ ରଖନ୍ତୁ',
      'ସପ୍ତମ ମାର୍କସିଟ୍ ଓ ଜାତି ପ୍ରମାଣପତ୍ର (ପ୍ରଯୁଜ୍ୟ ହେଲେ) ରଖନ୍ତୁ',
      'MAT ଓ SAT ପରୀକ୍ଷା ପାଇଁ ଅଭ୍ୟାସ କରନ୍ତୁ',
      'ପ୍ରତିବର୍ଷ NSP ପୋର୍ଟାଲରେ ନବୀକରଣ (Renewal) କରନ୍ତୁ',
    ],
  },
  {
    id: 'ntse-nrts',
    nameEn: 'NTSE & Odisha National Rural Talent Scholarship (NRTS)',
    nameOr: 'NTSE ଓ ଓଡ଼ିଶା ଜାତୀୟ ଗ୍ରାମୀଣ ମେଧା ବୃତ୍ତି (NRTS)',
    stageEn: 'Class 9 (NRTS) & Class 10 (NTSE / State Talent)',
    stageOr: 'ନବମ (NRTS) ଓ ଦଶମ (NTSE / ରାଜ୍ୟ ମେଧା)',
    benefitEn: 'Monthly merit stipend throughout Class 9–12 and higher education recognition.',
    benefitOr: 'ନବମରୁ ଦ୍ୱାଦଶ ଓ ଉଚ୍ଚଶିକ୍ଷା ପାଇଁ ମାସିକ ମେଧା ବୃତ୍ତି ଓ ସ୍ୱୀକୃତି।',
    eligibilityEn: 'Merit-based selection via SCERT / BSE Odisha block & state level aptitude exams.',
    eligibilityOr: 'SCERT / BSE ଓଡ଼ିଶା ଦ୍ୱାରା ପରିଚାଳିତ ବ୍ଲକ୍ ଓ ରାଜ୍ୟସ୍ତରୀୟ ପରୀକ୍ଷାରେ କୃତକାର୍ଯ୍ୟ।',
    portalLabel: 'scertodisha.nic.in',
    portalUrl: 'https://scertodisha.nic.in/',
    checklistEn: [
      'Check annual SCERT / BSE Odisha notification in Aug–Oct',
      'Keep Student School ID & Class 8/9 progress report ready',
      'Revise NCERT Science, Social Studies & Logical Reasoning',
      'Verify Aadhaar & bank IFSC spelling before form submission',
    ],
    checklistOr: [
      'ଅଗଷ୍ଟ-ଅକ୍ଟୋବର ମାସରେ SCERT / BSE ଓଡ଼ିଶା ବିଜ୍ଞପ୍ତି ଯାଞ୍ଚ କରନ୍ତୁ',
      'ବିଦ୍ୟାଳୟ ପରିଚୟପତ୍ର ଓ ପୂର୍ବ ଶ୍ରେଣୀ ମାର୍କସିଟ୍ ରଖନ୍ତୁ',
      'ବିଜ୍ଞାନ, ସାମାଜିକ ବିଜ୍ଞାନ ଓ ତର୍କଶକ୍ତି ଅଭ୍ୟାସ କରନ୍ତୁ',
      'ଆଧାର ଓ ବ୍ୟାଙ୍କ IFSC କୋଡ୍ ସଠିକ ଭାବେ ଯାଞ୍ଚ କରନ୍ତୁ',
    ],
  },
  {
    id: 'post-matric-medhabruti',
    nameEn: 'Odisha State Post-Matric & e-Medhabruti Scholarship',
    nameOr: 'ଓଡ଼ିଶା ରାଜ୍ୟ ପୋଷ୍ଟ-ମାଟ୍ରିକ୍ ଓ ଇ-ମେଧାବୃତ୍ତି',
    stageEn: 'Class 11, 12, ITI, Diploma, +3 & Professional Courses',
    stageOr: '+୨, ITI, ଡିପ୍ଲୋମା, +୩ ଓ ବୈଷୟିକ ଶିକ୍ଷା',
    benefitEn: '₹5,000 – ₹15,000+ / year tuition & maintenance allowance via Odisha State Portal.',
    benefitOr: 'ବାର୍ଷିକ ₹୫,୦୦୦ – ₹୧୫,୦୦୦+ ଶିକ୍ଷା ଓ ଭତ୍ତା ସହାୟତା।',
    eligibilityEn: 'Odisha domicile students (SC/ST/OBC/SEBC/EBC or 60%+ merit for e-Medhabruti).',
    eligibilityOr: 'ଓଡ଼ିଶା ସ୍ଥାୟୀ ବାସିନ୍ଦା (SC/ST/OBC/SEBC କିମ୍ବା e-Medhabruti ପାଇଁ ୬୦%+ ମେଧା)।',
    portalLabel: 'scholarship.odisha.gov.in',
    portalUrl: 'https://scholarship.odisha.gov.in/',
    checklistEn: [
      'Create/verify Aadhaar-linked login on Odisha State Scholarship Portal',
      'Upload Resident, Income & Caste Certificates (valid e-District)',
      'Upload Class 10/12 board marksheet & College Admission Receipt',
      'Verify DBT/NPCI seeding status at your bank branch',
    ],
    checklistOr: [
      'ଓଡ଼ିଶା ରାଜ୍ୟ ବୃତ୍ତି ପୋର୍ଟାଲରେ ଆଧାର-ଲିଙ୍କ୍ ଲଗଇନ୍ କରନ୍ତୁ',
      'ବାସିନ୍ଦା, ଆୟ ଓ ଜାତି ପ୍ରମାଣପତ୍ର ଅପଲୋଡ୍ କରନ୍ତୁ',
      'ବୋର୍ଡ ମାର୍କସିଟ୍ ଓ କଲେଜ୍ ନାମଲେଖା ରସିଦ ଅପଲୋଡ୍ କରନ୍ତୁ',
      'ବ୍ୟାଙ୍କରେ DBT / NPCI ଲିଙ୍କ୍ ଅଛି କି ନାହିଁ ନିଶ୍ଚିତ କରନ୍ତୁ',
    ],
  },
];

export function CareerCounsellingHub({
  lang,
  selectedClass,
  selectedSubject,
}: CareerCounsellingHubProps) {
  const isOr = lang === 'or';

  const [activeTab, setActiveTab] = useState<'pathways' | 'scholarships' | 'advisor'>('pathways');
  const [stageFilter, setStageFilter] = useState<CareerStageFilter>('all');

  // Persistent scholarship checklist state
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SCHOLARSHIP_CHECKS);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SCHOLARSHIP_CHECKS, JSON.stringify(checkedItems));
    } catch {
      // ignore storage errors
    }
  }, [checkedItems]);

  // AI Career Advisor state
  const [advisorLang, setAdvisorLang] = useState<OutputLang>(lang === 'or' ? 'bilingual' : 'en');
  const [interests, setInterests] = useState('');
  const [strongSubjects, setStrongSubjects] = useState(selectedSubject);
  const [advisorInput, setAdvisorInput] = useState('');
  const [advisorMessages, setAdvisorMessages] = useState<AdvisorMessage[]>([]);
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorError, setAdvisorError] = useState<string | null>(null);
  const advisorEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setStrongSubjects(selectedSubject);
  }, [selectedSubject]);

  useEffect(() => {
    if (advisorMessages.length > 0 || advisorLoading) {
      advisorEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [advisorMessages.length, advisorLoading]);

  const filteredPathways = useMemo(() => {
    if (stageFilter === 'all') return CAREER_PATHWAYS;
    return CAREER_PATHWAYS.filter((p) => p.stage === stageFilter || p.stage === 'both');
  }, [stageFilter]);

  const totalChecklistCount = SCHOLARSHIPS.reduce((sum, s) => sum + s.checklistEn.length, 0);
  const completedChecklistCount = SCHOLARSHIPS.reduce(
    (sum, s) =>
      sum + s.checklistEn.filter((_, idx) => Boolean(checkedItems[`${s.id}_${idx}`])).length,
    0
  );

  const toggleChecklistItem = (key: string) => {
    setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleAskAdvisor = async (e?: React.FormEvent, presetQuestion?: string) => {
    if (e) e.preventDefault();
    const query = (presetQuestion ?? advisorInput).trim();
    if (!query || advisorLoading) return;

    const requestedLang = advisorLang;
    const userMsg: AdvisorMessage = {
      id: String(Date.now()),
      role: 'user',
      text: query,
    };

    const historyPayload = advisorMessages.slice(-4).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setAdvisorMessages((prev) => [...prev, userMsg]);
    setAdvisorInput('');
    setAdvisorLoading(true);
    setAdvisorError(null);

    try {
      const resp = await fetch('/api/learner/career-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: query,
          currentClass: selectedClass,
          strongSubjects: strongSubjects.trim(),
          interests: interests.trim(),
          history: historyPayload,
          answerLang: requestedLang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not reach Career Advisor.');

      setAdvisorMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-advisor`,
          role: 'assistant',
          text: data.answer,
          answerLang: requestedLang,
        },
      ]);
    } catch (err) {
      setAdvisorError(err instanceof Error ? err.message : 'Failed to get career guidance.');
    } finally {
      setAdvisorLoading(false);
    }
  };

  const starterQuestions = isOr
    ? [
        'ଦଶମ ପରେ ପଲିଟେକ୍ନିକ୍ ଡିପ୍ଲୋମା ନା +୨ ବିଜ୍ଞାନ କେଉଁଟା ଭଲ ହେବ?',
        'ଓଡ଼ିଶାରେ ସରକାରୀ ଇଞ୍ଜିନିୟରିଂ ଓ ମେଡିକାଲ୍ ପାଇଁ କେଉଁ ପରୀକ୍ଷା ଦେବାକୁ ପଡ଼େ?',
        'ମୁଁ ପ୍ରତିରକ୍ଷା ସେବା (NDA / ଅଗ୍ନିବୀର) ରେ ଯୋଗ ଦେବାକୁ ଚାହେଁ — କିପରି ପ୍ରସ୍ତୁତି କରିବି?',
      ]
    : [
        'Should I choose +2 Science, Polytechnic Diploma, or ITI after Class 10?',
        'I enjoy Mathematics & Science — what are the best government colleges & scholarships in Odisha?',
        'How can I prepare for NDA / Defence services or OPSC OAS starting from school?',
      ];

  return (
    <div className="space-y-5">
      {/* Header & Section Switcher */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
            <Compass className="w-4 h-4 shrink-0" />
            <span>
              {isOr
                ? `${selectedClass} · ଓଡ଼ିଶା ଓ ଜାତୀୟ କ୍ୟାରିୟର୍ ମାର୍ଗଦର୍ଶିକା`
                : `${selectedClass} · Odisha & National Guidance Portal`}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {isOr ? 'କ୍ୟାରିୟର୍ ପରାମର୍ଶ ଓ ବୃତ୍ତି କେନ୍ଦ୍ର' : 'Career Counselling & Scholarship Hub'}
          </h2>
          <p className="text-sm text-slate-600">
            {isOr
              ? 'ଦଶମ ଓ ଦ୍ୱାଦଶ ପରେ ସଠିକ ପଥ, ସରକାରୀ ବୃତ୍ତି ତାଲିକା ଏବଂ ବ୍ୟକ୍ତିଗତ AI କ୍ୟାରିୟର୍ ପରାମର୍ଶ।'
              : 'Explore structured streams after Class 10 & 12, track Odisha & National scholarships, and ask the AI Career Advisor.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label={isOr ? 'କ୍ୟାରିୟର୍ ବିଭାଗ' : 'Career Counselling Sections'}
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200 shrink-0"
        >
          {(
            [
              {
                id: 'pathways',
                label: isOr ? 'କ୍ୟାରିୟର୍ ପଥ' : 'Career Pathways',
                icon: Compass,
              },
              {
                id: 'scholarships',
                label: isOr ? 'ବୃତ୍ତି ତାଲିକା' : 'Scholarships',
                icon: Award,
              },
              {
                id: 'advisor',
                label: isOr ? 'AI କ୍ୟାରିୟର୍ ପରାମର୍ଶଦାତା' : 'AI Career Advisor',
                icon: MessageSquareText,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px] ${
                  active
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white hover:text-slate-950'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: STRUCTURED CAREER PATHWAYS */}
      {activeTab === 'pathways' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
              {(
                [
                  { id: 'all', label: isOr ? 'ସବୁ ପଥ (୮)' : 'All Pathways (8)' },
                  { id: 'after10', label: isOr ? 'ଦଶମ ପରେ' : 'After Class 10' },
                  { id: 'after12', label: isOr ? 'ଦ୍ୱାଦଶ ପରେ' : 'After Class 12' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStageFilter(f.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                    stageFilter === f.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('advisor')}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-emerald-800 hover:text-emerald-950 cursor-pointer whitespace-nowrap min-h-[38px]"
            >
              <MessageSquareText className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ସନ୍ଦେହ ଅଛି? AI ପରାମର୍ଶଦାତାଙ୍କୁ ପଚାରନ୍ତୁ →' : 'Unsure which stream fits? Ask AI Career Advisor →'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredPathways.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-500">
                          {item.category} · {isOr ? item.durationOr : item.durationEn}
                        </p>
                        <h3 className="text-base font-bold text-slate-900 leading-snug mt-0.5">
                          {isOr ? item.titleOr : item.titleEn}
                        </h3>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-sm text-slate-700">
                      <p>
                        <span className="font-semibold text-slate-900">
                          {isOr ? 'ଯୋଗ୍ୟତା: ' : 'Eligibility: '}
                        </span>
                        {isOr ? item.eligibilityOr : item.eligibilityEn}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-900">
                          {isOr ? 'ମୁଖ୍ୟ ପରୀକ୍ଷା: ' : 'Key Exams: '}
                        </span>
                        {isOr ? item.examsOr : item.examsEn}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-100">
                      <p className="text-xs font-semibold text-slate-500 mb-1.5">
                        {isOr ? 'ପ୍ରମୁଖ କ୍ୟାରିୟର୍ ସୁଯୋଗ' : 'Top Career Roles'}
                      </p>
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-700">
                        {(isOr ? item.rolesOr : item.rolesEn).map((role) => (
                          <li key={role} className="flex items-baseline gap-1.5">
                            <span className="text-emerald-700" aria-hidden="true">•</span>
                            <span>{role}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <a
                      href={item.portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-800 hover:underline whitespace-nowrap"
                    >
                      <span>{item.portalLabel}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('advisor');
                        void handleAskAdvisor(
                          undefined,
                          isOr
                            ? `${item.titleOr} ପାଇଁ ପ୍ରସ୍ତୁତି, କଲେଜ୍ ଓ କ୍ୟାରିୟର୍ ସୁଯୋଗ ବିଷୟରେ କୁହନ୍ତୁ।`
                            : `Tell me the best roadmap, colleges in Odisha, and career scope for ${item.titleEn}.`
                        );
                      }}
                      className="text-xs font-semibold text-slate-700 hover:text-emerald-800 cursor-pointer whitespace-nowrap min-h-[36px] px-2"
                    >
                      {isOr ? 'AI କୁ ପଚାରନ୍ତୁ →' : 'Ask AI Roadmap →'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 2: ODISHA & NATIONAL SCHOLARSHIP CHECKLISTS */}
      {activeTab === 'scholarships' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-800">
              {isOr
                ? 'ଓଡ଼ିଶା ଓ ଜାତୀୟ ବୃତ୍ତି ପ୍ରସ୍ତୁତି ଯାଞ୍ଚ ତାଲିକା'
                : 'Odisha & National Scholarship Readiness Checklist'}
            </p>
            <p className="text-xs sm:text-sm font-semibold text-emerald-800 font-mono-tabular">
              {completedChecklistCount} / {totalChecklistCount}{' '}
              {isOr ? 'ପଦକ୍ଷେପ ସମ୍ପୂର୍ଣ୍ଣ' : 'steps completed'}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {SCHOLARSHIPS.map((sch) => {
              const items = isOr ? sch.checklistOr : sch.checklistEn;
              const doneCount = items.filter((_, idx) => Boolean(checkedItems[`${sch.id}_${idx}`])).length;
              return (
                <article
                  key={sch.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
                >
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-slate-500">
                      {isOr ? sch.stageOr : sch.stageEn} ·{' '}
                      <span className="font-mono-tabular text-emerald-800 font-semibold">
                        {doneCount}/{items.length}
                      </span>
                    </p>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900">
                      {isOr ? sch.nameOr : sch.nameEn}
                    </h3>
                    <p className="text-sm font-semibold text-emerald-800">
                      {isOr ? sch.benefitOr : sch.benefitEn}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-600">
                      {isOr ? sch.eligibilityOr : sch.eligibilityEn}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <p className="text-xs font-semibold text-slate-500">
                      {isOr ? 'ଆବେଦନ ଓ କାଗଜପତ୍ର ଯାଞ୍ଚ ତାଲିକା' : 'Document & Application Checklist'}
                    </p>
                    {items.map((stepText, idx) => {
                      const key = `${sch.id}_${idx}`;
                      const checked = Boolean(checkedItems[key]);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => toggleChecklistItem(key)}
                          className="w-full text-left flex items-start gap-2.5 p-2 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer min-h-[40px]"
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          )}
                          <span
                            className={`text-sm leading-snug ${
                              checked ? 'line-through text-slate-400' : 'text-slate-800'
                            }`}
                          >
                            {stepText}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                    <a
                      href={sch.portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-800 hover:underline"
                    >
                      <span>{sch.portalLabel}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 3: INTERACTIVE AI CAREER ADVISOR Q&A */}
      {activeTab === 'advisor' && (
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
          {/* Student Profile Context Bar */}
          <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  {isOr ? 'AI କ୍ୟାରିୟର୍ ପରାମର୍ଶଦାତା' : 'AI Career Advisor'}
                </h3>
                <p className="text-xs text-slate-500">
                  {isOr
                    ? 'ଆପଣଙ୍କ ପ୍ରିୟ ବିଷୟ ଓ ଆଗ୍ରହ ଅନୁସାରେ ବ୍ୟକ୍ତିଗତ ପରାମର୍ଶ ପାଆନ୍ତୁ'
                    : 'Get tailored stream, exam & scholarship guidance based on your interests and subjects'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div
                  role="group"
                  aria-label={isOr ? 'ଉତ୍ତର ଭାଷା' : 'Answer language'}
                  className="inline-flex items-center rounded-xl border border-slate-300 bg-white p-1"
                >
                  {(
                    [
                      { id: 'en', label: 'English' },
                      { id: 'or', label: 'ଓଡ଼ିଆ' },
                      { id: 'bilingual', label: isOr ? 'ଓଡ଼ିଆ + English' : 'Odia + English' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAdvisorLang(opt.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[32px] ${
                        advisorLang === opt.id
                          ? 'bg-emerald-800 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {advisorMessages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAdvisorMessages([])}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-red-700 hover:bg-red-50 cursor-pointer min-h-[34px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ସଫା' : 'Clear'}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {isOr ? 'ଆପଣଙ୍କ ପ୍ରିୟ ବିଷୟ (Strong Subjects)' : 'Your Strong Subjects'}
                </label>
                <input
                  type="text"
                  value={strongSubjects}
                  onChange={(e) => setStrongSubjects(e.target.value)}
                  placeholder={isOr ? 'ଯଥା: ଗଣିତ, ବିଜ୍ଞାନ, ଇଂରାଜୀ' : 'e.g., Mathematics, Biology, Computer'}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {isOr ? 'ଆଗ୍ରହ / ଲକ୍ଷ୍ୟ (Interests & Goals)' : 'Your Interests or Career Goal'}
                </label>
                <input
                  type="text"
                  value={interests}
                  onChange={(e) => setInterests(e.target.value)}
                  placeholder={isOr ? 'ଯଥା: ଡାକ୍ତର, ସରକାରୀ ଚାକିରି, କମ୍ପ୍ୟୁଟର, ପ୍ରତିରକ୍ଷା' : 'e.g., Government job, coding, medicine, fast skill job'}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 min-h-[42px]"
                />
              </div>
            </div>
          </div>

          {/* Chat Thread */}
          <div className="p-5 space-y-4 min-h-[280px] max-h-[500px] overflow-y-auto">
            {advisorMessages.length === 0 && !advisorLoading ? (
              <div className="py-6 text-center max-w-2xl mx-auto space-y-4">
                <Compass className="w-9 h-9 text-emerald-700 mx-auto" />
                <p className="text-sm sm:text-base text-slate-700 font-medium">
                  {isOr
                    ? 'ଶ୍ରେଣୀ ୧୦ କିମ୍ବା ୧୨ ପରେ କ’ଣ ପଢ଼ିବେ, କେଉଁ ପରୀକ୍ଷା ଦେବେ ବା କେଉଁ ବୃତ୍ତି ମିଳିବ — ପଚାରନ୍ତୁ!'
                    : 'Ask about streams after Class 10/12, entrance exams, Odisha colleges, or scholarship eligibility.'}
                </p>
                <div className="flex flex-col gap-2 text-left">
                  {starterQuestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void handleAskAdvisor(undefined, q)}
                      className="rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-200 px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-800 transition-colors cursor-pointer text-left min-h-[44px]"
                    >
                      “{q}”
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              advisorMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-3xl rounded-2xl p-4 sm:p-5 space-y-3 ${
                      msg.role === 'user'
                        ? 'bg-emerald-800 text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-900'
                    }`}
                  >
                    <div className="whitespace-pre-wrap text-sm sm:text-base leading-relaxed">
                      {msg.text}
                    </div>
                    {msg.role === 'assistant' && (
                      <div className="pt-2 border-t border-slate-200">
                        <ReadAloudButton
                          text={msg.text}
                          lang={msg.answerLang === 'or' ? 'or' : lang}
                        />
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {advisorLoading && (
              <div
                role="status"
                className="max-w-2xl rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3"
              >
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-900">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                  <span>
                    {isOr
                      ? 'ଆପଣଙ୍କ ପାଇଁ କ୍ୟାରିୟର୍ ପଥ ଓ ବୃତ୍ତି ଯୋଜନା ପ୍ରସ୍ତୁତ ହେଉଛି...'
                      : 'Preparing personalized career & scholarship guidance...'}
                  </span>
                </div>
                <div className="space-y-2 animate-pulse" aria-hidden="true">
                  <div className="h-3 w-full rounded bg-slate-200" />
                  <div className="h-3 w-5/6 rounded bg-slate-200" />
                  <div className="h-3 w-2/3 rounded bg-slate-200" />
                </div>
              </div>
            )}
            <div ref={advisorEndRef} />
          </div>

          {/* Input Form */}
          <form
            onSubmit={(e) => void handleAskAdvisor(e)}
            className="border-t border-slate-200 p-4 bg-slate-50 space-y-2"
          >
            {advisorError && (
              <p role="alert" className="text-sm font-medium text-red-700">
                {advisorError}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={advisorInput}
                onChange={(e) => setAdvisorInput(e.target.value)}
                placeholder={
                  isOr
                    ? 'କ୍ୟାରିୟର୍, ଷ୍ଟ୍ରିମ୍, କଲେଜ୍ କିମ୍ବା ବୃତ୍ତି ବିଷୟରେ ପ୍ରଶ୍ନ ଲେଖନ୍ତୁ...'
                    : 'Ask about streams, ITI, Polytechnic, NEET, JEE, NDA, or scholarships...'
                }
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 min-h-[48px]"
              />
              <button
                type="submit"
                disabled={advisorLoading || !advisorInput.trim()}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-800 text-white text-sm sm:text-base font-semibold hover:bg-emerald-900 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[48px]"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>{isOr ? 'ପରାମର୍ଶ ପାଆନ୍ତୁ' : 'Ask Advisor'}</span>
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
