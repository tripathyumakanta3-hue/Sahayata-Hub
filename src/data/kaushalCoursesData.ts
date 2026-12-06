export type KaushalCourseCategory =
  | 'electrical_solar'
  | 'plumbing_construction'
  | 'digital_it'
  | 'textile_craft'
  | 'agri_enterprise';

export interface VocationalModule {
  id: string;
  titleEn: string;
  titleOr: string;
  hours: number;
  practicalTaskEn: string;
  practicalTaskOr: string;
}

export interface KaushalSkillCourse {
  id: string;
  category: KaushalCourseCategory;
  titleEn: string;
  titleOr: string;
  providerEn: string;
  providerOr: string;
  schemeTag: string;
  durationEn: string;
  durationOr: string;
  levelEn: string;
  levelOr: string;
  feeLabelEn: string;
  feeLabelOr: string;
  eligibilityEn: string;
  eligibilityOr: string;
  summaryEn: string;
  summaryOr: string;
  expectedIncomeEn: string;
  expectedIncomeOr: string;
  certifyingBody: string;
  portalUrl: string;
  modules: VocationalModule[];
}

export interface CertificationGuide {
  id: string;
  titleEn: string;
  titleOr: string;
  authority: string;
  idealForEn: string;
  idealForOr: string;
  durationEn: string;
  durationOr: string;
  costEn: string;
  costOr: string;
  stepsEn: string[];
  stepsOr: string[];
  documentsEn: string[];
  documentsOr: string[];
  portalUrl: string;
}

export const KAUSHAL_COURSE_CATEGORIES: Array<{
  id: 'all' | KaushalCourseCategory;
  labelEn: string;
  labelOr: string;
}> = [
  { id: 'all', labelEn: 'All Courses', labelOr: 'ସମସ୍ତ ପାଠ୍ୟକ୍ରମ' },
  { id: 'electrical_solar', labelEn: 'Electrical & Solar', labelOr: 'ବିଦ୍ୟୁତ୍ ଓ ସୌର' },
  { id: 'plumbing_construction', labelEn: 'Plumbing & Masonry', labelOr: 'ପ୍ଲମ୍ବିଂ ଓ ନିର୍ମାଣ' },
  { id: 'digital_it', labelEn: 'Digital & Repair', labelOr: 'ଡିଜିଟାଲ୍ ଓ ମରାମତି' },
  { id: 'textile_craft', labelEn: 'Tailoring & Handloom', labelOr: 'ସିଲେଇ ଓ ହସ୍ତତନ୍ତ' },
  { id: 'agri_enterprise', labelEn: 'Agri Enterprise', labelOr: 'କୃଷି ଉଦ୍ୟୋଗ' },
];

export const KAUSHAL_SKILL_COURSES: KaushalSkillCourse[] = [
  {
    id: 'course-solar-pv',
    category: 'electrical_solar',
    titleEn: 'Solar PV Installer & Rooftop Technician',
    titleOr: 'ସୌର PV ଇନଷ୍ଟଲର୍ ଓ ରୁଫଟପ୍ ଟେକ୍ନିସିଆନ୍',
    providerEn: 'Odisha Skill Development Authority (OSDA) · PMKVY 4.0',
    providerOr: 'ଓଡ଼ିଶା ଦକ୍ଷତା ବିକାଶ ପ୍ରାଧିକରଣ (OSDA) · PMKVY 4.0',
    schemeTag: 'PMKVY 4.0 · PM Surya Ghar',
    durationEn: '8 Weeks (240 Hours)',
    durationOr: '୮ ସପ୍ତାହ (୨୪୦ ଘଣ୍ଟା)',
    levelEn: 'NSQF Level 4',
    levelOr: 'NSQF ସ୍ତର ୪',
    feeLabelEn: 'Free (Govt Sponsored)',
    feeLabelOr: 'ମାଗଣା (ସରକାରୀ ପ୍ରାୟୋଜିତ)',
    eligibilityEn: '10th Pass / ITI Electrician preferred',
    eligibilityOr: 'ଦଶମ ପାସ୍ / ITI ଇଲେକ୍ଟ୍ରିସିଆନ୍ ଅଗ୍ରାଧିକାର',
    summaryEn:
      'Hands-on rooftop solar mounting, inverter wiring, earthing safety, and net-metering setup for PM Surya Ghar installations across Odisha.',
    summaryOr:
      'PM ସୂର୍ଯ୍ୟ ଘର ଯୋଜନା ଅନ୍ତର୍ଗତ ଛାତ ଉପରେ ସୌର ପ୍ୟାନେଲ୍ ସ୍ଥାପନ, ଇନଭର୍ଟର ୱାୟାରିଂ, ଆର୍ଥିଂ ସୁରକ୍ଷା ଓ ନେଟ୍-ମିଟରିଂ ପ୍ରଶିକ୍ଷଣ।',
    expectedIncomeEn: '₹16,000 – ₹28,000 / month',
    expectedIncomeOr: 'ମାସିକ ₹୧୬,୦୦୦ – ₹୨୮,୦୦୦',
    certifyingBody: 'Skill Council for Green Jobs (NSDC)',
    portalUrl: 'https://www.skillindiadigital.gov.in/',
    modules: [
      {
        id: 'spv-1',
        titleEn: 'Solar Site Survey & Shadow Analysis',
        titleOr: 'ସୌର ସ୍ଥାନ ସର୍ଭେ ଓ ଛାୟା ବିଶ୍ଳେଷଣ',
        hours: 40,
        practicalTaskEn: 'Measure roof tilt angle and calculate kW capacity for a rural home.',
        practicalTaskOr: 'ଛାତର କୋଣ ମାପି ଘର ପାଇଁ kW କ୍ଷମତା ହିସାବ କରନ୍ତୁ।',
      },
      {
        id: 'spv-2',
        titleEn: 'DC/AC Wiring, Inverter & Battery Sizing',
        titleOr: 'DC/AC ୱାୟାରିଂ, ଇନଭର୍ଟର ଓ ବ୍ୟାଟେରୀ ସଂଯୋଗ',
        hours: 90,
        practicalTaskEn: 'Wire a 3 kW on-grid solar string with DCDB, ACDB, and surge protection.',
        practicalTaskOr: 'DCDB, ACDB ଓ ସର୍ଜ ପ୍ରୋଟେକ୍ସନ୍ ସହ 3 kW ସୋଲାର୍ ଷ୍ଟ୍ରିଂ ସଂଯୋଗ କରନ୍ତୁ।',
      },
      {
        id: 'spv-3',
        titleEn: 'Earthing, Lightning Arrestor & Troubleshooting',
        titleOr: 'ଆର୍ଥିଂ, ବିଜୁଳି ନିରୋଧକ ଓ ତ୍ରୁଟି ସମାଧାନ',
        hours: 60,
        practicalTaskEn: 'Test earth pit resistance using multimeter and inspect panel hot spots.',
        practicalTaskOr: 'ମଲ୍ଟିମିଟର୍ ଦ୍ୱାରା ଆର୍ଥିଂ ଯାଞ୍ଚ ଓ ପ୍ୟାନେଲ୍ ତ୍ରୁଟି ପରୀକ୍ଷା।',
      },
      {
        id: 'spv-4',
        titleEn: 'DISCOM Net-Metering & Customer Handover',
        titleOr: 'DISCOM ନେଟ୍-ମିଟରିଂ ଓ ଗ୍ରାହକ ହସ୍ତାନ୍ତର',
        hours: 50,
        practicalTaskEn: 'Prepare TPCODL/TPWODL commissioning checklist and maintenance log.',
        practicalTaskOr: 'TPCODL/TPWODL କମିଶନିଂ ତାଲିକା ଓ ରକ୍ଷଣାବେକ୍ଷଣ ଲଗ୍ ପ୍ରସ୍ତୁତ।',
      },
    ],
  },
  {
    id: 'course-house-wiring',
    category: 'electrical_solar',
    titleEn: 'Domestic Electrician & Smart Wiring',
    titleOr: 'ଘରୋଇ ଇଲେକ୍ଟ୍ରିସିଆନ୍ ଓ ସ୍ମାର୍ଟ ୱାୟାରିଂ',
    providerEn: 'Govt ITI & Skill India Digital',
    providerOr: 'ସରକାରୀ ITI ଓ ସ୍କିଲ୍ ଇଣ୍ଡିଆ ଡିଜିଟାଲ୍',
    schemeTag: 'NSDC Certified',
    durationEn: '6 Weeks (180 Hours)',
    durationOr: '୬ ସପ୍ତାହ (୧୮୦ ଘଣ୍ଟା)',
    levelEn: 'NSQF Level 3',
    levelOr: 'NSQF ସ୍ତର ୩',
    feeLabelEn: 'Free under PMKVY',
    feeLabelOr: 'PMKVY ଅଧୀନରେ ମାଗଣା',
    eligibilityEn: '8th / 10th Pass (Age 18–40)',
    eligibilityOr: 'ଅଷ୍ଟମ / ଦଶମ ପାସ୍ (ବୟସ ୧୮–୪୦)',
    summaryEn:
      'Complete training on concealed wiring, MCB/RCCB distribution boards, ceiling fan/motor winding, inverter setup, and electrical safety.',
    summaryOr:
      'କନସିଲ୍ଡ ୱାୟାରିଂ, MCB/RCCB ବୋର୍ଡ, ପଙ୍ଖା ଓ ମୋଟର ମରାମତି, ଇନଭର୍ଟର ସଂଯୋଗ ଏବଂ ବିଦ୍ୟୁତ୍ ସୁରକ୍ଷା ସମ୍ପୂର୍ଣ୍ଣ ପ୍ରଶିକ୍ଷଣ।',
    expectedIncomeEn: '₹14,000 – ₹24,000 / month',
    expectedIncomeOr: 'ମାସିକ ₹୧୪,୦୦୦ – ₹୨୪,୦୦୦',
    certifyingBody: 'Power Sector Skill Council (NSDC)',
    portalUrl: 'https://www.skillindiadigital.gov.in/',
    modules: [
      {
        id: 'el-1',
        titleEn: 'Electrical Safety, Tools & Ohm’s Law Basics',
        titleOr: 'ବିଦ୍ୟୁତ୍ ସୁରକ୍ଷା, ଯନ୍ତ୍ରପାତି ଓ ମୌଳିକ ନିୟମ',
        hours: 35,
        practicalTaskEn: 'Inspect insulated tools, PPE gloves, and phase-neutral polarity.',
        practicalTaskOr: 'ଇନସୁଲେଟେଡ୍ ଯନ୍ତ୍ରପାତି, PPE ଓ ଫେଜ୍-ନ୍ୟୁଟ୍ରାଲ୍ ଯାଞ୍ଚ କରନ୍ତୁ।',
      },
      {
        id: 'el-2',
        titleEn: 'MCB, RCCB & House Distribution Board Wiring',
        titleOr: 'MCB, RCCB ଓ ଘରୋଇ ଡିଷ୍ଟ୍ରିବ୍ୟୁସନ୍ ବୋର୍ଡ',
        hours: 75,
        practicalTaskEn: 'Assemble a 6-way MCB + 30mA RCCB board and test trip response.',
        practicalTaskOr: '୬-ୱେ MCB ଓ 30mA RCCB ବୋର୍ଡ ସଂଯୋଗ କରି ଟ୍ରିପ୍ ପରୀକ୍ଷା କରନ୍ତୁ।',
      },
      {
        id: 'el-3',
        titleEn: 'Home Inverter, Submersible Starter & Fault Finding',
        titleOr: 'ଇନଭର୍ଟର, ସବମର୍ସିବଲ୍ ଷ୍ଟାର୍ଟର ଓ ତ୍ରୁଟି ଚିହ୍ନଟ',
        hours: 70,
        practicalTaskEn: 'Diagnose open-circuit faults and wire a single-phase pump starter.',
        practicalTaskOr: 'ଓପନ୍-ସର୍କିଟ୍ ତ୍ରୁଟି ଚିହ୍ନଟ ଓ ପମ୍ପ ଷ୍ଟାର୍ଟର ସଂଯୋଗ।',
      },
    ],
  },
  {
    id: 'course-plumbing-jjm',
    category: 'plumbing_construction',
    titleEn: 'Rural Plumber & Pipe Fitter (Jal Jeevan Mission)',
    titleOr: 'ଗ୍ରାମୀଣ ପ୍ଲମ୍ବର ଓ ପାଇପ୍ ଫିଟର (ଜଳ ଜୀବନ ମିଶନ)',
    providerEn: 'Odisha Panchayati Raj & DWSM · IPSC',
    providerOr: 'ଓଡ଼ିଶା ପଞ୍ଚାୟତିରାଜ ଓ DWSM · IPSC',
    schemeTag: 'Nal Jal Mitra · Free',
    durationEn: '5 Weeks (150 Hours)',
    durationOr: '୫ ସପ୍ତାହ (୧୫୦ ଘଣ୍ଟା)',
    levelEn: 'NSQF Level 3',
    levelOr: 'NSQF ସ୍ତର ୩',
    feeLabelEn: 'Free + Toolkit Support',
    feeLabelOr: 'ମାଗଣା + ଟୁଲକିଟ୍ ସହାୟତା',
    eligibilityEn: '8th Pass (Local Gram Panchayat Youth)',
    eligibilityOr: 'ଅଷ୍ଟମ ପାସ୍ (ସ୍ଥାନୀୟ ଗ୍ରାମ ପଞ୍ଚାୟତ ଯୁବକ/ଯୁବତୀ)',
    summaryEn:
      'CPVC/UPVC pipe joining, overhead tank plumbing, leak repair, pump-valve maintenance, and village piped water supply upkeep.',
    summaryOr:
      'CPVC/UPVC ପାଇପ୍ ଯୋଡ଼ା, ଓଭରହେଡ୍ ଟ୍ୟାଙ୍କ୍ ପ୍ଲମ୍ବିଂ, ଲିକ୍ ମରାମତି ଓ ଗ୍ରାମୀଣ ପାଇପ୍ ଜଳଯୋଗାଣ ରକ୍ଷଣାବେକ୍ଷଣ।',
    expectedIncomeEn: '₹12,000 – ₹22,000 / month',
    expectedIncomeOr: 'ମାସିକ ₹୧୨,୦୦୦ – ₹୨୨,୦୦୦',
    certifyingBody: 'Water Management & Plumbing Skill Council',
    portalUrl: 'https://www.skillodisha.gov.in/',
    modules: [
      {
        id: 'pl-1',
        titleEn: 'CPVC, UPVC & GI Pipe Cutting and Solvent Joining',
        titleOr: 'CPVC, UPVC ଓ GI ପାଇପ୍ କଟା ଓ ଯୋଡ଼ା',
        hours: 50,
        practicalTaskEn: 'Build a leak-proof 4-outlet bathroom manifold under pressure test.',
        practicalTaskOr: 'ଚାପ ପରୀକ୍ଷା ସହ ଲିକ୍-ମୁକ୍ତ ବାଥରୁମ୍ ପାଇପ୍ ସଂଯୋଗ ତିଆରି।',
      },
      {
        id: 'pl-2',
        titleEn: 'Overhead Tank, Float Valve & Motor Pump Connection',
        titleOr: 'ଓଭରହେଡ୍ ଟ୍ୟାଙ୍କ୍, ଫ୍ଲୋଟ୍ ଭାଲ୍ଭ ଓ ମୋଟର ସଂଯୋଗ',
        hours: 50,
        practicalTaskEn: 'Install a 1000L tank with NRV valve and automatic overflow control.',
        practicalTaskOr: 'NRV ଭାଲ୍ଭ ଓ ଅଟୋମେଟିକ୍ କଣ୍ଟ୍ରୋଲ୍ ସହ ୧୦୦୦ ଲିଟର ଟ୍ୟାଙ୍କ୍ ସ୍ଥାପନ।',
      },
      {
        id: 'pl-3',
        titleEn: 'Gram Panchayat Piped Water Maintenance & Chlorination',
        titleOr: 'ଗ୍ରାମ ପଞ୍ଚାୟତ ପାଇପ୍ ଜଳ ରକ୍ଷଣାବେକ୍ଷଣ ଓ କ୍ଲୋରିନେସନ୍',
        hours: 50,
        practicalTaskEn: 'Repair a village stand-post tap and verify chlorine level with FTK.',
        practicalTaskOr: 'ଗ୍ରାମ ଷ୍ଟାଣ୍ଡ-ପୋଷ୍ଟ ଟ୍ୟାପ୍ ମରାମତି ଓ FTK ଜଳ ପରୀକ୍ଷା।',
      },
    ],
  },
  {
    id: 'course-digital-csc',
    category: 'digital_it',
    titleEn: 'Digital Seva Operator, Tally Prime & Data Entry',
    titleOr: 'ଡିଜିଟାଲ୍ ସେବା ଅପରେଟର୍, ଟ୍ୟାଲି ପ୍ରାଇମ୍ ଓ ଡାଟା ଏଣ୍ଟ୍ରି',
    providerEn: 'CSC Academy · OKCL (Odisha Knowledge Corp)',
    providerOr: 'CSC ଏକାଡେମୀ · OKCL (ଓଡ଼ିଶା ନଲେଜ୍ କର୍ପ)',
    schemeTag: 'OS-CIT · Youth Digital',
    durationEn: '10 Weeks (200 Hours)',
    durationOr: '୧୦ ସପ୍ତାହ (୨୦୦ ଘଣ୍ଟା)',
    levelEn: 'NSQF Level 4',
    levelOr: 'NSQF ସ୍ତର ୪',
    feeLabelEn: 'Subsidized / Free for SC-ST-OBC',
    feeLabelOr: 'ରିହାତି / SC-ST-OBC ପାଇଁ ମାଗଣା',
    eligibilityEn: '10th / +2 Pass with basic reading skills',
    eligibilityOr: 'ଦଶମ / +୨ ପାସ୍',
    summaryEn:
      'Prepare to run a Mo Seba Kendra / CSC center or work as an office accountant with MS Office, Odia typing, GST billing in Tally, and e-District services.',
    summaryOr:
      'ମୋ ସେବା କେନ୍ଦ୍ର / CSC ପରିଚାଳନା ବା ଅଫିସ୍ ଆକାଉଣ୍ଟାଣ୍ଟ୍ ପାଇଁ MS Office, ଓଡ଼ିଆ ଟାଇପିଂ, Tally GST ବିଲିଂ ଓ ଇ-ଡିଷ୍ଟ୍ରିକ୍ଟ ସେବା ପ୍ରଶିକ୍ଷଣ।',
    expectedIncomeEn: '₹15,000 – ₹30,000 / month',
    expectedIncomeOr: 'ମାସିକ ₹୧୫,୦୦୦ – ₹୩୦,୦୦୦',
    certifyingBody: 'NIELIT / OKCL & IT-ITeS Sector Skill Council',
    portalUrl: 'https://www.okcl.org/',
    modules: [
      {
        id: 'it-1',
        titleEn: 'Computer Fundamentals, MS Word/Excel & Odia Typing',
        titleOr: 'କମ୍ପ୍ୟୁଟର୍ ମୌଳିକ ଜ୍ଞାନ, Excel ଓ ଓଡ଼ିଆ ଟାଇପିଂ',
        hours: 60,
        practicalTaskEn: 'Create a formatted bilingual certificate application & Excel budget sheet.',
        practicalTaskOr: 'ଦ୍ୱିଭାଷୀ ଆବେଦନ ପତ୍ର ଓ Excel ବଜେଟ୍ ସିଟ୍ ପ୍ରସ୍ତୁତ କରନ୍ତୁ।',
      },
      {
        id: 'it-2',
        titleEn: 'Tally Prime Accounting, Inventory & GST Invoices',
        titleOr: 'ଟ୍ୟାଲି ପ୍ରାଇମ୍ ଆକାଉଣ୍ଟିଂ, ଷ୍ଟକ୍ ଓ GST ଇନଭଏସ୍',
        hours: 80,
        practicalTaskEn: 'Record 10 sales/purchase vouchers and export GSTR-1 summary.',
        practicalTaskOr: '୧୦ଟି କ୍ରୟ-ବିକ୍ରୟ ଭାଉଚର୍ ଏଣ୍ଟ୍ରି ଓ GSTR-1 ସାରାଂଶ।',
      },
      {
        id: 'it-3',
        titleEn: 'Odisha e-District, Mo Seba Kendra & Banking BC Operations',
        titleOr: 'ଓଡ଼ିଶା ଇ-ଡିଷ୍ଟ୍ରିକ୍ଟ, ମୋ ସେବା କେନ୍ଦ୍ର ଓ ବ୍ୟାଙ୍କିଂ BC',
        hours: 60,
        practicalTaskEn: 'Practice resident certificate workflow, Aadhaar eKYC safety & UPI settlement.',
        practicalTaskOr: 'ବାସିନ୍ଦା ପ୍ରମାଣପତ୍ର ଆବେଦନ ଓ ନିରାପଦ eKYC ଅଭ୍ୟାସ।',
      },
    ],
  },
  {
    id: 'course-mobile-repair',
    category: 'digital_it',
    titleEn: 'Smartphone & Home Appliance Repair Technician',
    titleOr: 'ସ୍ମାର୍ଟଫୋନ୍ ଓ ଘରୋଇ ଉପକରଣ ମରାମତି ଟେକ୍ନିସିଆନ୍',
    providerEn: 'World Skill Center & RSETI Odisha',
    providerOr: 'ୱାର୍ଲ୍ଡ ସ୍କିଲ୍ ସେଣ୍ଟର୍ ଓ RSETI ଓଡ଼ିଶା',
    schemeTag: 'RSETI Free Residential',
    durationEn: '4 Weeks (160 Hours)',
    durationOr: '୪ ସପ୍ତାହ (୧୬୦ ଘଣ୍ଟା)',
    levelEn: 'NSQF Level 3',
    levelOr: 'NSQF ସ୍ତର ୩',
    feeLabelEn: '100% Free (Includes Meals at RSETI)',
    feeLabelOr: '୧୦୦% ମାଗଣା (RSETI ରେ ରହିବା ଓ ଖାଇବା)',
    eligibilityEn: '8th Pass (Rural Youth Age 18–45)',
    eligibilityOr: 'ଅଷ୍ଟମ ପାସ୍ (ଗ୍ରାମୀଣ ଯୁବକ/ଯୁବତୀ ୧୮–୪୫)',
    summaryEn:
      'Screen/battery replacement, charging IC soldering, Android software flashing, plus mixer-grinder, induction stove, and cooler repair for local shop setup.',
    summaryOr:
      'ମୋବାଇଲ୍ ସ୍କ୍ରିନ୍ ଓ ବ୍ୟାଟେରୀ ବଦଳ, ଚାର୍ଜିଂ IC ସୋଲଡରିଂ, ସଫ୍ଟୱେୟାର୍ ଫ୍ଲାସିଂ ଏବଂ ଇଣ୍ଡକ୍ସନ୍, ମିକ୍ସର୍ ଓ କୁଲର୍ ମରାମତି।',
    expectedIncomeEn: '₹15,000 – ₹32,000 / month',
    expectedIncomeOr: 'ମାସିକ ₹୧୫,୦୦୦ – ₹୩୨,୦୦୦',
    certifyingBody: 'Electronics Sector Skills Council (NSDC)',
    portalUrl: 'https://www.skillodisha.gov.in/',
    modules: [
      {
        id: 'mr-1',
        titleEn: 'Multimeter Testing & SMD Soldering Fundamentals',
        titleOr: 'ମଲ୍ଟିମିଟର୍ ପରୀକ୍ଷା ଓ SMD ସୋଲଡରିଂ',
        hours: 50,
        practicalTaskEn: 'Desolder and replace a Type-C charging port cleanly on practice PCB.',
        practicalTaskOr: 'ଅଭ୍ୟାସ PCB ରେ Type-C ଚାର୍ଜିଂ ପୋର୍ଟ ସଫା ଭାବେ ବଦଳାନ୍ତୁ।',
      },
      {
        id: 'mr-2',
        titleEn: 'Display, Battery & Android Software Diagnostics',
        titleOr: 'ଡିସପ୍ଲେ, ବ୍ୟାଟେରୀ ଓ ଆଣ୍ଡ୍ରଏଡ୍ ସଫ୍ଟୱେୟାର୍ ମରାମତି',
        hours: 60,
        practicalTaskEn: 'Replace a cracked LCD combo and recover a boot-loop handset safely.',
        practicalTaskOr: 'ଭଙ୍ଗା LCD କମ୍ବୋ ବଦଳ ଓ ବୁଟ୍-ଲୁପ୍ ଫୋନ୍ ଠିକ୍ କରିବା।',
      },
      {
        id: 'mr-3',
        titleEn: 'Induction Cooktop, Fan & Small Shop Micro-Finance',
        titleOr: 'ଇଣ୍ଡକ୍ସନ୍, ପଙ୍ଖା ମରାମତି ଓ ଦୋକାନ ପାଇଁ ମୁଦ୍ରା ଋଣ',
        hours: 50,
        practicalTaskEn: 'Diagnose IGBT failure in an induction stove and draft a ₹50,000 Mudra budget.',
        practicalTaskOr: 'ଇଣ୍ଡକ୍ସନ୍ IGBT ଯାଞ୍ଚ ଓ ₹୫୦,୦୦୦ ମୁଦ୍ରା ଋଣ ବଜେଟ୍ ପ୍ରସ୍ତୁତି।',
      },
    ],
  },
  {
    id: 'course-handloom-tailoring',
    category: 'textile_craft',
    titleEn: 'Apparel Tailoring & Sambalpuri Handloom Design',
    titleOr: 'ପୋଷାକ ସିଲେଇ ଓ ସମ୍ବଲପୁରୀ ହସ୍ତତନ୍ତ ଡିଜାଇନ୍',
    providerEn: 'Mission Shakti · Odisha Handloom & Textiles',
    providerOr: 'ମିଶନ ଶକ୍ତି · ଓଡ଼ିଶା ହସ୍ତତନ୍ତ ଓ ବୟନ ବିଭାଗ',
    schemeTag: 'Mission Shakti · SHG Priority',
    durationEn: '6 Weeks (180 Hours)',
    durationOr: '୬ ସପ୍ତାହ (୧୮୦ ଘଣ୍ଟା)',
    levelEn: 'NSQF Level 3',
    levelOr: 'NSQF ସ୍ତର ୩',
    feeLabelEn: 'Free for Women & SHG Members',
    feeLabelOr: 'ମହିଳା ଓ SHG ସଦସ୍ୟାଙ୍କ ପାଇଁ ମାଗଣା',
    eligibilityEn: '5th Pass / Open to Women & Artisans',
    eligibilityOr: 'ପଞ୍ଚମ ପାସ୍ / ମହିଳା ଓ କାରିଗର',
    summaryEn:
      'Pattern drafting, blouse/kurti/school-uniform stitching, Sambalpuri Ikat value addition, pricing, and digital catalog marketing for SHGs.',
    summaryOr:
      'ମାପ ଓ କଟିଂ, ବ୍ଲାଉଜ୍, କୁର୍ଟି, ସ୍କୁଲ୍ ୟୁନିଫର୍ମ ସିଲେଇ, ସମ୍ବଲପୁରୀ ବସ୍ତ୍ର ଡିଜାଇନ୍ ଏବଂ SHG ପାଇଁ ଅନଲାଇନ୍ ବିକ୍ରୟ ପ୍ରଶିକ୍ଷଣ।',
    expectedIncomeEn: '₹10,000 – ₹25,000 / month',
    expectedIncomeOr: 'ମାସିକ ₹୧୦,୦୦୦ – ₹୨୫,୦୦୦',
    certifyingBody: 'Apparel Made-Ups & Home Furnishing SSC',
    portalUrl: 'https://missionshakti.odisha.gov.in/',
    modules: [
      {
        id: 'ht-1',
        titleEn: 'Body Measurement, Drafting & Industrial Machine Control',
        titleOr: 'ମାପ ନେବା, ଡ୍ରାଫ୍ଟିଂ ଓ ସିଲେଇ ମେସିନ୍ ପରିଚାଳନା',
        hours: 60,
        practicalTaskEn: 'Draft and stitch a precision school uniform shirt with neat collar.',
        practicalTaskOr: 'ସଠିକ୍ କଲାର୍ ସହ ସ୍କୁଲ୍ ୟୁନିଫର୍ମ ସାର୍ଟ ଡ୍ରାଫ୍ଟ ଓ ସିଲେଇ।',
      },
      {
        id: 'ht-2',
        titleEn: 'Designer Kurtis, Saree Fall-Pico & Ikat Patchwork',
        titleOr: 'ଡିଜାଇନର୍ କୁର୍ଟି, ଫଲ୍-ପିକୋ ଓ ସମ୍ବଲପୁରୀ ପ୍ୟାଚୱାର୍କ',
        hours: 70,
        practicalTaskEn: 'Finish a Sambalpuri cotton kurti with lining and concealed zipper.',
        practicalTaskOr: 'ଲାଇନିଂ ଓ ଜିପର୍ ସହ ସମ୍ବଲପୁରୀ କଟନ୍ କୁର୍ଟି ପ୍ରସ୍ତୁତ।',
      },
      {
        id: 'ht-3',
        titleEn: 'Costing, SHG Bulk Orders & ONDC / WhatsApp Catalog',
        titleOr: 'ମୂଲ୍ୟ ନିର୍ଦ୍ଧାରଣ, SHG ବଲ୍କ ଅର୍ଡର୍ ଓ WhatsApp କ୍ୟାଟାଲଗ୍',
        hours: 50,
        practicalTaskEn: 'Calculate per-piece margin and create a 10-item digital product catalog.',
        practicalTaskOr: 'ପ୍ରତି ପିସ୍ ଲାଭ ହିସାବ ଓ ୧୦ଟି ଉତ୍ପାଦର ଡିଜିଟାଲ୍ ତାଲିକା।',
      },
    ],
  },
  {
    id: 'course-agri-mushroom',
    category: 'agri_enterprise',
    titleEn: 'Mushroom Cultivation, Organic Compost & Dairy Unit',
    titleOr: 'ଛତୁ ଚାଷ, ଜୈବିକ ଖତ ଓ ଗୋପାଳନ ଉଦ୍ୟୋଗ',
    providerEn: 'OUAT KVK & Odisha Mukhyamantri Krushi Udyog',
    providerOr: 'OUAT KVK ଓ ମୁଖ୍ୟମନ୍ତ୍ରୀ କୃଷି ଉଦ୍ୟୋଗ ଯୋଜନା',
    schemeTag: 'MKUY · KVK Certified',
    durationEn: '3 Weeks (90 Hours)',
    durationOr: '୩ ସପ୍ତାହ (୯୦ ଘଣ୍ଟା)',
    levelEn: 'Certificate Program',
    levelOr: 'ପ୍ରମାଣପତ୍ର ପାଠ୍ୟକ୍ରମ',
    feeLabelEn: 'Free at District KVK',
    feeLabelOr: 'ଜିଲ୍ଲା KVK ରେ ମାଗଣା',
    eligibilityEn: 'Open to Rural Youth, Farmers & SHGs',
    eligibilityOr: 'ଗ୍ରାମୀଣ ଯୁବକ, ଚାଷୀ ଓ SHG ସଦସ୍ୟ',
    summaryEn:
      'Paddy-straw & oyster mushroom bed preparation, vermicompost production, clean milk practices, and applying for 40–50% MKUY subsidy.',
    summaryOr:
      'ପାଳ ଛତୁ ଓ ଢିଙ୍ଗିରି ଛତୁ ବେଡ୍ ପ୍ରସ୍ତୁତି, ଜିଆଖତ ଉତ୍ପାଦନ, ଦୁଗ୍ଧ ବ୍ୟବସାୟ ଏବଂ ୪୦–୫୦% MKUY ସବସିଡି ଆବେଦନ ପ୍ରଣାଳୀ।',
    expectedIncomeEn: '₹12,000 – ₹35,000 / month',
    expectedIncomeOr: 'ମାସିକ ₹୧୨,୦୦୦ – ₹୩୫,୦୦୦',
    certifyingBody: 'Agriculture Skill Council of India (ASCI)',
    portalUrl: 'https://sugam.odisha.gov.in/',
    modules: [
      {
        id: 'ag-1',
        titleEn: 'Paddy-Straw & Oyster Mushroom Bed Setup',
        titleOr: 'ପାଳ ଛତୁ ଓ ଢିଙ୍ଗିରି ଛତୁ ବେଡ୍ ପ୍ରସ୍ତୁତି',
        hours: 35,
        practicalTaskEn: 'Sterilize paddy straw, layer spawn properly, and maintain 80% humidity.',
        practicalTaskOr: 'ପାଳ ବିଶୋଧନ, ମଞ୍ଜି ବୁଣା ଓ ୮୦% ଆର୍ଦ୍ରତା ନିୟନ୍ତ୍ରଣ।',
      },
      {
        id: 'ag-2',
        titleEn: 'Vermicompost Pit & Azolla Fodder Management',
        titleOr: 'ଜିଆଖତ କୁଣ୍ଡ ଓ ଆଜୋଲା ଗୋଖାଦ୍ୟ ଉତ୍ପାଦନ',
        hours: 30,
        practicalTaskEn: 'Build a shaded vermibed and schedule 45-day harvest sieving.',
        practicalTaskOr: 'ଛାଇଯୁକ୍ତ ଜିଆଖତ ବେଡ୍ ତିଆରି ଓ ୪୫ ଦିନିଆ ସଂଗ୍ରହ ସୂଚୀ।',
      },
      {
        id: 'ag-3',
        titleEn: 'GO-SUGAM Subsidy DPR & Local Market Tie-Up',
        titleOr: 'GO-SUGAM ସବସିଡି DPR ଓ ସ୍ଥାନୀୟ ବଜାର ସଂଯୋଗ',
        hours: 25,
        practicalTaskEn: 'Prepare a 1-page project estimate for MKUY / Bank loan approval.',
        practicalTaskOr: 'MKUY / ବ୍ୟାଙ୍କ୍ ଋଣ ପାଇଁ ୧-ପୃଷ୍ଠା ପ୍ରକଳ୍ପ ଅଟକଳ ପ୍ରସ୍ତୁତି।',
      },
    ],
  },
];

export const CERTIFICATION_GUIDES: CertificationGuide[] = [
  {
    id: 'cert-pmkvy',
    titleEn: 'PMKVY 4.0 & Skill India Digital Certificate',
    titleOr: 'PMKVY 4.0 ଓ ସ୍କିଲ୍ ଇଣ୍ଡିଆ ଡିଜିଟାଲ୍ ପ୍ରମାଣପତ୍ର',
    authority: 'National Skill Development Corporation (NSDC)',
    idealForEn: 'School/college dropouts, job seekers & first-time trainees',
    idealForOr: 'ଯୁବକ-ଯୁବତୀ, ଚାକିରି ଆଶାୟୀ ଓ ନୂତନ ପ୍ରଶିକ୍ଷାର୍ଥୀ',
    durationEn: '150 – 300 hours (1–3 months)',
    durationOr: '୧୫୦ – ୩୦୦ ଘଣ୍ଟା (୧–୩ ମାସ)',
    costEn: '₹0 (100% Free Training & Assessment)',
    costOr: '₹୦ (୧୦୦% ମାଗଣା ପ୍ରଶିକ୍ଷଣ ଓ ପରୀକ୍ଷା)',
    stepsEn: [
      'Register using Aadhaar & mobile OTP on Skill India Digital Hub.',
      'Select your Odisha district & preferred training center near your block.',
      'Complete biometric attendance (min 70%) and practical assessment.',
      'Download QR-verified NSQF certificate directly to DigiLocker.',
    ],
    stepsOr: [
      'ଆଧାର ଓ ମୋବାଇଲ୍ OTP ସହ Skill India Digital Hub ରେ ପଞ୍ଜୀକରଣ କରନ୍ତୁ।',
      'ଆପଣଙ୍କ ଓଡ଼ିଶା ଜିଲ୍ଲା ଓ ବ୍ଲକ୍ ନିକଟସ୍ଥ ପ୍ରଶିକ୍ଷଣ କେନ୍ଦ୍ର ବାଛନ୍ତୁ।',
      'ଅତି କମ୍‌ରେ ୭୦% ଉପସ୍ଥାନ ସହ ପ୍ରାକ୍ଟିକାଲ୍ ପରୀକ୍ଷା ଦିଅନ୍ତୁ।',
      'DigiLocker ରୁ QR-ଯାଞ୍ଚିତ NSQF ପ୍ରମାଣପତ୍ର ଡାଉନଲୋଡ୍ କରନ୍ତୁ।',
    ],
    documentsEn: ['Aadhaar Card', 'Bank Passbook (Aadhaar-seeded)', 'Last Marksheet', '2 Passport Photos'],
    documentsOr: ['ଆଧାର କାର୍ଡ', 'ବ୍ୟାଙ୍କ୍ ପାସବୁକ୍', 'ଶେଷ ମାର୍କସିଟ୍', '୨ଟି ପାସପୋର୍ଟ ଫଟୋ'],
    portalUrl: 'https://www.skillindiadigital.gov.in/',
  },
  {
    id: 'cert-osda',
    titleEn: 'OSDA & World Skill Center (WSC) Odisha Certification',
    titleOr: 'OSDA ଓ ୱାର୍ଲ୍ଡ ସ୍କିଲ୍ ସେଣ୍ଟର୍ (WSC) ଓଡ଼ିଶା ପ୍ରମାଣପତ୍ର',
    authority: 'Odisha Skill Development Authority (Govt. of Odisha)',
    idealForEn: 'ITI / Diploma / +2 Science & Vocational youth aiming for high-skill jobs',
    idealForOr: 'ITI / ଡିପ୍ଲୋମା / +୨ ଯୁବକ-ଯୁବତୀ (ଉଚ୍ଚ ଦକ୍ଷତା ଚାକିରି ପାଇଁ)',
    durationEn: '6 – 12 months (Placement-linked)',
    durationOr: '୬ – ୧୨ ମାସ (ଚାକିରି ସଂଯୁକ୍ତ)',
    costEn: 'Free / Heavily Subsidized with Hostel Stipend',
    costOr: 'ମାଗଣା / ହଷ୍ଟେଲ୍ ବୃତ୍ତି ସହ ସବସିଡି',
    stepsEn: [
      'Apply online at skillodisha.gov.in or through your District Employment Exchange.',
      'Attend counseling & aptitude screening at district ITI or Bhubaneswar WSC.',
      'Train on international-standard labs (Mechatronics, HVAC, Electrical, Beauty, IT).',
      'Receive dual OSDA + Industry certification with campus placement support.',
    ],
    stepsOr: [
      'skillodisha.gov.in କିମ୍ବା ଜିଲ୍ଲା ନିୟୋଜନ କାର୍ଯ୍ୟାଳୟ ମାଧ୍ୟମରେ ଆବେଦନ କରନ୍ତୁ।',
      'ଜିଲ୍ଲା ITI କିମ୍ବା ଭୁବନେଶ୍ୱର WSC ରେ କାଉନସେଲିଂରେ ଯୋଗ ଦିଅନ୍ତୁ।',
      'ଆନ୍ତର୍ଜାତୀୟ ମାନର ଲ୍ୟାବ୍‌ରେ ପ୍ରାକ୍ଟିକାଲ୍ ପ୍ରଶିକ୍ଷଣ ନିଅନ୍ତୁ।',
      'କ୍ୟାମ୍ପସ୍ ପ୍ଲେସମେଣ୍ଟ୍ ସହ OSDA ଓ ଇଣ୍ଡଷ୍ଟ୍ରି ପ୍ରମାଣପତ୍ର ପାଆନ୍ତୁ।',
    ],
    documentsEn: ['Aadhaar Card', 'Odisha Resident Certificate', 'ITI / 10th / 12th Certificate', 'Income / Caste Certificate'],
    documentsOr: ['ଆଧାର କାର୍ଡ', 'ଓଡ଼ିଶା ବାସିନ୍ଦା ପ୍ରମାଣପତ୍ର', 'ITI / ଦଶମ / ଦ୍ୱାଦଶ ପ୍ରମାଣପତ୍ର', 'ଆୟ / ଜାତି ପ୍ରମାଣପତ୍ର'],
    portalUrl: 'https://www.skillodisha.gov.in/',
  },
  {
    id: 'cert-rpl',
    titleEn: 'RPL (Recognition of Prior Learning) Fast-Track Certificate',
    titleOr: 'RPL (ପୂର୍ବ ଅଭିଜ୍ଞତା ସ୍ୱୀକୃତି) ଦ୍ରୁତ ପ୍ରମାଣପତ୍ର',
    authority: 'NSDC · Sector Skill Councils',
    idealForEn: 'Experienced electricians, plumbers, masons, carpenters & weavers without a formal certificate',
    idealForOr: 'ପ୍ରମାଣପତ୍ର ନଥିବା ଅଭିଜ୍ଞ ଇଲେକ୍ଟ୍ରିସିଆନ୍, ପ୍ଲମ୍ବର, ମିସ୍ତ୍ରୀ, ବଢ଼େଇ ଓ ବୁଣାକାର',
    durationEn: '12 – 80 hours (3–10 days orientation)',
    durationOr: '୧୨ – ୮୦ ଘଣ୍ଟା (୩–୧୦ ଦିନିଆ ଓରିଏଣ୍ଟେସନ୍)',
    costEn: 'Free + ₹500–₹2,000 Completion Reward (scheme-dependent)',
    costOr: 'ମାଗଣା + ସଫଳତା ପୁରସ୍କାର (ଯୋଜନା ଅନୁସାରେ)',
    stepsEn: [
      'Enroll in an RPL camp at your Block office, ITI, or Skill India center.',
      'Attend a short bridge orientation on modern safety & tools.',
      'Demonstrate your practical trade skill before an NSDC assessor.',
      'Get a nationally valid trade certificate helpful for Gulf/Metro jobs & bank loans.',
    ],
    stepsOr: [
      'ବ୍ଲକ୍ ଅଫିସ୍, ITI ବା ସ୍କିଲ୍ ଇଣ୍ଡିଆ କେନ୍ଦ୍ରରେ RPL କ୍ୟାମ୍ପ୍‌ରେ ନାମ ଲେଖାନ୍ତୁ।',
      'ଆଧୁନିକ ସୁରକ୍ଷା ଓ ଯନ୍ତ୍ରପାତି ଉପରେ ସଂକ୍ଷିପ୍ତ ପ୍ରଶିକ୍ଷଣ ନିଅନ୍ତୁ।',
      'NSDC ପରୀକ୍ଷକଙ୍କ ସମ୍ମୁଖରେ ନିଜର ପ୍ରାକ୍ଟିକାଲ୍ କାମ ଦେଖାନ୍ତୁ।',
      'ଚାକିରି ଓ ବ୍ୟାଙ୍କ୍ ଋଣ ପାଇଁ ଜାତୀୟ ସ୍ତରର ପ୍ରମାଣପତ୍ର ପାଆନ୍ତୁ।',
    ],
    documentsEn: ['Aadhaar Card', 'Bank Account Details', 'Self-declaration of work experience'],
    documentsOr: ['ଆଧାର କାର୍ଡ', 'ବ୍ୟାଙ୍କ୍ ଖାତା ବିବରଣୀ', 'କାର୍ଯ୍ୟ ଅଭିଜ୍ଞତା ସ୍ୱ-ଘୋଷଣାପତ୍ର'],
    portalUrl: 'https://www.skillindiadigital.gov.in/',
  },
];
