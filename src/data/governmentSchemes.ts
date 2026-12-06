export type SchemeCategory =
  | 'agriculture'
  | 'healthcare'
  | 'women_family'
  | 'housing_energy'
  | 'education'
  | 'pension_social'
  | 'livelihood';

export type GovernmentLevel = 'central' | 'state' | 'joint';

export type CitizenGender = 'female' | 'male' | 'other';

export type CitizenOccupation =
  | 'farmer'
  | 'landless_agri_worker'
  | 'student'
  | 'artisan_worker'
  | 'homemaker'
  | 'salaried_private'
  | 'senior_retired'
  | 'unemployed';

export type CitizenSocialCategory = 'general' | 'obc_sebc' | 'sc' | 'st' | 'minority';

export type CitizenResidence = 'rural' | 'urban';

export type IncomeBracket = 'below_1l' | '1l_to_2_5l' | '2_5l_to_5l' | 'above_5l';

export interface SchemeCriterion {
  id: string;
  labelEn: string;
  labelOr: string;
  detailEn: string;
  detailOr: string;
}

export interface SchemeDocumentItem {
  id: string;
  nameEn: string;
  nameOr: string;
  mandatory: boolean;
  noteEn: string;
  noteOr: string;
}

export interface SchemeEligibilityRules {
  minAge?: number;
  maxAge?: number;
  genders?: CitizenGender[];
  occupations?: CitizenOccupation[];
  residences?: CitizenResidence[];
  maxIncomeBracket?: IncomeBracket;
  socialCategories?: CitizenSocialCategory[];
  requiresLandOwnership?: boolean;
  requiresLandless?: boolean;
  prefersBplOrRationCard?: boolean;
  requiresGirlChildUnder10?: boolean;
  requiresPregnantOrLactating?: boolean;
  requiresWidowOrPwDOrSenior?: boolean;
  excludesIncomeTaxPayer?: boolean;
}

export interface GovernmentScheme {
  id: string;
  code: string;
  nameEn: string;
  nameOr: string;
  shortBenefitEn: string;
  shortBenefitOr: string;
  benefitAmountLabel: string;
  governmentLevel: GovernmentLevel;
  category: SchemeCategory;
  ministryEn: string;
  ministryOr: string;
  helplineNumber: string;
  summaryEn: string;
  summaryOr: string;
  eligibilityCriteria: SchemeCriterion[];
  eligibilityRules: SchemeEligibilityRules;
  requiredDocuments: SchemeDocumentItem[];
  applicationStepsEn: string[];
  applicationStepsOr: string[];
  officialPortalUrl: string;
  portalLabelEn: string;
  portalLabelOr: string;
  statusCheckUrl?: string;
}

export interface CitizenEligibilityProfile {
  fullName: string;
  phone: string;
  district: string;
  blockOrTown: string;
  age: number;
  gender: CitizenGender;
  occupation: CitizenOccupation;
  residence: CitizenResidence;
  incomeBracket: IncomeBracket;
  socialCategory: CitizenSocialCategory;
  hasRationCardOrBpl: boolean;
  ownsAgriculturalLand: boolean;
  isIncomeTaxPayer: boolean;
  hasGirlChildUnder10: boolean;
  isPregnantOrLactating: boolean;
  isWidowOrPwD: boolean;
}

export interface SchemeCriterionEvaluation {
  labelEn: string;
  labelOr: string;
  status: 'matched' | 'verify' | 'unmatched';
  reasonEn: string;
  reasonOr: string;
}

export interface SchemeMatchResult {
  schemeId: string;
  verdict: 'LIKELY_ELIGIBLE' | 'NEEDS_VERIFICATION' | 'NOT_MATCHED';
  matchPercent: number;
  matchedCount: number;
  totalChecks: number;
  checks: SchemeCriterionEvaluation[];
}

export const SCHEME_CATEGORY_META: Record<
  SchemeCategory,
  { labelEn: string; labelOr: string }
> = {
  agriculture: { labelEn: 'Agriculture & Farmers', labelOr: 'କୃଷି ଓ ଚାଷୀ' },
  healthcare: { labelEn: 'Healthcare & Insurance', labelOr: 'ସ୍ୱାସ୍ଥ୍ୟ ଓ ବୀମା' },
  women_family: { labelEn: 'Women & Family', labelOr: 'ମହିଳା ଓ ପରିବାର' },
  housing_energy: { labelEn: 'Housing & Energy', labelOr: 'ଆବାସ ଓ ଶକ୍ତି' },
  education: { labelEn: 'Education & Scholarships', labelOr: 'ଶିକ୍ଷା ଓ ଛାତ୍ରବୃତ୍ତି' },
  pension_social: { labelEn: 'Pensions & Social Care', labelOr: 'ଭତ୍ତା ଓ ସାମାଜିକ ସୁରକ୍ଷା' },
  livelihood: { labelEn: 'Livelihood & Artisans', labelOr: 'ଜୀବିକା ଓ କାରିଗର' },
};

export const ODISHA_DISTRICTS: string[] = [
  'Angul',
  'Balangir',
  'Balasore',
  'Bargarh',
  'Bhadrak',
  'Boudh',
  'Cuttack',
  'Deogarh',
  'Dhenkanal',
  'Gajapati',
  'Ganjam',
  'Jagatsinghpur',
  'Jajpur',
  'Jharsuguda',
  'Kalahandi',
  'Kandhamal',
  'Kendrapara',
  'Kendujhar',
  'Khordha',
  'Koraput',
  'Malkangiri',
  'Mayurbhanj',
  'Nabarangpur',
  'Nayagarh',
  'Nuapada',
  'Puri',
  'Rayagada',
  'Sambalpur',
  'Subarnapur',
  'Sundargarh',
];

export const DEFAULT_CITIZEN_PROFILE: CitizenEligibilityProfile = {
  fullName: '',
  phone: '',
  district: 'Khordha',
  blockOrTown: '',
  age: 34,
  gender: 'female',
  occupation: 'farmer',
  residence: 'rural',
  incomeBracket: 'below_1l',
  socialCategory: 'obc_sebc',
  hasRationCardOrBpl: true,
  ownsAgriculturalLand: true,
  isIncomeTaxPayer: false,
  hasGirlChildUnder10: false,
  isPregnantOrLactating: false,
  isWidowOrPwD: false,
};

const INCOME_RANK: Record<IncomeBracket, number> = {
  below_1l: 1,
  '1l_to_2_5l': 2,
  '2_5l_to_5l': 3,
  above_5l: 4,
};

export const GOVERNMENT_SCHEMES: GovernmentScheme[] = [
  {
    id: 'pm-kisan',
    code: 'PMK-IND',
    nameEn: 'PM-KISAN Samman Nidhi',
    nameOr: 'ପିଏମ୍-କିଷାନ ସମ୍ମାନ ନିଧି',
    shortBenefitEn: '₹6,000 annual income support paid in 3 equal ₹2,000 DBT installments',
    shortBenefitOr: 'ବର୍ଷକୁ ₹6,000 ସିଧାସଳଖ ବ୍ୟାଙ୍କ ସହାୟତା (₹2,000 ଲେଖାଏଁ ୩ କିସ୍ତି)',
    benefitAmountLabel: '₹6,000 / year',
    governmentLevel: 'central',
    category: 'agriculture',
    ministryEn: 'Ministry of Agriculture & Farmers Welfare',
    ministryOr: 'କୃଷି ଓ କୃଷକ କଲ୍ୟାଣ ମନ୍ତ୍ରଣାଳୟ',
    helplineNumber: '155261',
    summaryEn:
      'Direct financial assistance for all landholding farmer families to cover seasonal input costs like seeds, fertilizers, and farm maintenance.',
    summaryOr:
      'ଚାଷଜମି ଥିବା ସମସ୍ତ କୃଷକ ପରିବାରକୁ ବିହନ, ସାର ଓ କୃଷି ଖର୍ଚ୍ଚ ପାଇଁ ସିଧାସଳଖ ବ୍ୟାଙ୍କ ଖାତାରେ ଆର୍ଥିକ ସହାୟତା।',
    eligibilityCriteria: [
      {
        id: 'landholding',
        labelEn: 'Cultivable landholding family',
        labelOr: 'ଚାଷଯୋଗ୍ୟ ଜମି ଥିବା ପରିବାର',
        detailEn: 'Applicant family must hold cultivable agricultural land recorded in state land records (RoR/Patta).',
        detailOr: 'ଆବେଦନକାରୀ ପରିବାର ନାମରେ ସରକାରୀ ରେକର୍ଡ (ପଟ୍ଟା / RoR) ରେ ଚାଷଜମି ଥିବା ଆବଶ୍ୟକ।',
      },
      {
        id: 'non-taxpayer',
        labelEn: 'Not an income tax payer or institutional landholder',
        labelOr: 'ଆୟକରଦାତା କିମ୍ବା ଉଚ୍ଚ ସରକାରୀ ପଦବୀଧାରୀ ନୁହନ୍ତି',
        detailEn: 'Families with income tax payers, constitutional post holders, or retired pensioners above ₹10,000/month are excluded.',
        detailOr: 'ଆୟକର ଦେଉଥିବା ପରିବାର କିମ୍ବା ମାସିକ ₹10,000 ରୁ ଅଧିକ ପେନସନ୍ ପାଉଥିବା ବ୍ୟକ୍ତି ଯୋଗ୍ୟ ନୁହନ୍ତି।',
      },
      {
        id: 'ekyc',
        labelEn: 'Aadhaar-seeded DBT bank account & e-KYC',
        labelOr: 'ଆଧାର ସଂଯୁକ୍ତ ବ୍ୟାଙ୍କ ଖାତା ଓ e-KYC',
        detailEn: 'Mandatory Aadhaar e-KYC and NPCI/DBT-enabled savings account for installment transfer.',
        detailOr: 'କିସ୍ତି ପାଇବା ପାଇଁ ଆଧାର e-KYC ଏବଂ DBT ସକ୍ରିୟ ବ୍ୟାଙ୍କ ଖାତା ବାଧ୍ୟତାମୂଳକ।',
      },
    ],
    eligibilityRules: {
      minAge: 18,
      occupations: ['farmer'],
      requiresLandOwnership: true,
      excludesIncomeTaxPayer: true,
    },
    requiredDocuments: [
      {
        id: 'aadhaar',
        nameEn: 'Aadhaar Card (linked with mobile for OTP e-KYC)',
        nameOr: 'ଆଧାର କାର୍ଡ (ମୋବାଇଲ୍ ନମ୍ବର ସହ ସଂଯୁକ୍ତ)',
        mandatory: true,
        noteEn: 'Required for biometric or OTP verification.',
        noteOr: 'OTP କିମ୍ବା ବାୟୋମେଟ୍ରିକ୍ ଯାଞ୍ଚ ପାଇଁ ବାଧ୍ୟତାମୂଳକ।',
      },
      {
        id: 'ror-patta',
        nameEn: 'Record of Rights (RoR / Land Patta)',
        nameOr: 'ଜମି ପଟ୍ଟା / ଖତିୟାନ୍ (RoR)',
        mandatory: true,
        noteEn: 'Must match applicant name and khata number.',
        noteOr: 'ଆବେଦନକାରୀଙ୍କ ନାମ ଓ ଖାତା ନମ୍ବର ସଠିକ୍ ଥିବା ଦରକାର।',
      },
      {
        id: 'bank-passbook',
        nameEn: 'Aadhaar-seeded Bank Passbook (DBT enabled)',
        nameOr: 'ଆଧାର ଲିଙ୍କ୍ ବ୍ୟାଙ୍କ ପାସବୁକ୍ (DBT ସକ୍ରିୟ)',
        mandatory: true,
        noteEn: 'Check NPCI seeding status at your bank branch.',
        noteOr: 'ବ୍ୟାଙ୍କ ଶାଖାରେ NPCI/DBT ସଂଯୋଗ ଯାଞ୍ଚ କରନ୍ତୁ।',
      },
      {
        id: 'mobile',
        nameEn: 'Active Mobile Number',
        nameOr: 'ସକ୍ରିୟ ମୋବାଇଲ୍ ନମ୍ବର',
        mandatory: true,
        noteEn: 'Used for registration OTP and installment SMS alerts.',
        noteOr: 'ପଞ୍ଜୀକରଣ OTP ଓ କିସ୍ତି SMS ସୂଚନା ପାଇଁ।',
      },
    ],
    applicationStepsEn: [
      'Visit the official PM-KISAN portal and select "New Farmer Registration" under Farmers Corner.',
      'Choose Rural or Urban Farmer, enter your Aadhaar number, mobile number, and Odisha state details.',
      'Upload Land Patta (RoR) details and submit for State Nodal / Tehsildar verification.',
      'Complete Aadhaar e-KYC online or at your nearest Common Service Centre (CSC / Mo Seba Kendra).',
    ],
    applicationStepsOr: [
      'PM-KISAN ପୋର୍ଟାଲ୍ ଖୋଲି Farmers Corner ରେ "New Farmer Registration" ବାଛନ୍ତୁ।',
      'ଗ୍ରାମୀଣ କିମ୍ବା ସହରୀ ଚାଷୀ ବାଛି ଆଧାର, ମୋବାଇଲ୍ ନମ୍ବର ଓ ଓଡ଼ିଶା ଜିଲ୍ଲା ବିବରଣୀ ଦିଅନ୍ତୁ।',
      'ଜମି ପଟ୍ଟା (RoR) ବିବରଣୀ ଅପଲୋଡ୍ କରି ତହସିଲ/ରାଜ୍ୟ ଯାଞ୍ଚ ପାଇଁ ଦାଖଲ କରନ୍ତୁ।',
      'ଅନଲାଇନ୍ କିମ୍ବା ନିକଟସ୍ଥ ମୋ ସେବା କେନ୍ଦ୍ର (CSC) ରେ e-KYC ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ।',
    ],
    officialPortalUrl: 'https://pmkisan.gov.in/',
    portalLabelEn: 'Apply on PM-KISAN Portal',
    portalLabelOr: 'PM-KISAN ପୋର୍ଟାଲରେ ଆବେଦନ କରନ୍ତୁ',
    statusCheckUrl: 'https://pmkisan.gov.in/BeneficiaryStatus_New.aspx',
  },
  {
    id: 'cm-kisan-odisha',
    code: 'CMK-OD',
    nameEn: 'CM-KISAN Yojana (Odisha)',
    nameOr: 'ମୁଖ୍ୟମନ୍ତ୍ରୀ କିଷାନ ଯୋଜନା (CM-KISAN)',
    shortBenefitEn: '₹4,000/yr for small/marginal farmers; ₹12,500 for landless agricultural households',
    shortBenefitOr: 'କ୍ଷୁଦ୍ର ଚାଷୀଙ୍କୁ ବର୍ଷକୁ ₹4,000; ଭୂମିହୀନ କୃଷି ପରିବାରକୁ ₹12,500 ସହାୟତା',
    benefitAmountLabel: '₹4,000 – ₹12,500',
    governmentLevel: 'state',
    category: 'agriculture',
    ministryEn: 'Department of Agriculture & Farmers Empowerment, Govt. of Odisha',
    ministryOr: 'କୃଷି ଓ କୃଷକ ସଶକ୍ତିକରଣ ବିଭାଗ, ଓଡ଼ିଶା ସରକାର',
    helplineNumber: '1800-345-7142',
    summaryEn:
      'State welfare assistance providing seasonal Kharif & Rabi support (Nuakhai and Akshaya Tritiya installments) to small/marginal farmers and livelihood grants for landless rural agricultural households.',
    summaryOr:
      'ଓଡ଼ିଶାର କ୍ଷୁଦ୍ର ଓ ନାମମାତ୍ର ଚାଷୀଙ୍କୁ ଖରିଫ୍ ଓ ରବି ଚାଷ ପାଇଁ (ନୂଆଖାଇ ଓ ଅକ୍ଷୟ ତୃତୀୟା) ₹4,000 ଏବଂ ଭୂମିହୀନ କୃଷି ଶ୍ରମିକ ପରିବାରକୁ ଜୀବିକା ପାଇଁ ₹12,500 ସହାୟତା।',
    eligibilityCriteria: [
      {
        id: 'odisha-rural',
        labelEn: 'Permanent resident of Odisha (Small/Marginal Farmer or Landless Agri Household)',
        labelOr: 'ଓଡ଼ିଶାର ସ୍ଥାୟୀ ବାସିନ୍ଦା (କ୍ଷୁଦ୍ର ଚାଷୀ କିମ୍ବା ଭୂମିହୀନ କୃଷି ପରିବାର)',
        detailEn: 'Covers both cultivating landholders and landless rural households engaged in agriculture or allied activities.',
        detailOr: 'ଚାଷଜମି ଥିବା କ୍ଷୁଦ୍ର ଚାଷୀ ଏବଂ ଭୂମିହୀନ ଗ୍ରାମୀଣ କୃଷି ଶ୍ରମିକ ଉଭୟଙ୍କ ପାଇଁ ଉପଲବ୍ଧ।',
      },
      {
        id: 'non-urban-tax',
        labelEn: 'Non-income-tax-paying household',
        labelOr: 'ଆୟକରଦାତା ନଥିବା ପରିବାର',
        detailEn: 'Government employees and income tax assessees are excluded.',
        detailOr: 'ସରକାରୀ କର୍ମଚାରୀ ଓ ଆୟକରଦାତା ପରିବାର ଏହି ଯୋଜନାରୁ ବାଦ୍ ପଡ଼ିବେ।',
      },
    ],
    eligibilityRules: {
      minAge: 18,
      occupations: ['farmer', 'landless_agri_worker'],
      residences: ['rural'],
      excludesIncomeTaxPayer: true,
    },
    requiredDocuments: [
      {
        id: 'aadhaar',
        nameEn: 'Aadhaar Card of Applicant & Family Members',
        nameOr: 'ଆବେଦନକାରୀ ଓ ପରିବାର ସଦସ୍ୟଙ୍କ ଆଧାର କାର୍ଡ',
        mandatory: true,
        noteEn: 'Family deduplication is checked via Aadhaar.',
        noteOr: 'ପରିବାର ଯାଞ୍ଚ ପାଇଁ ଆଧାର ବାଧ୍ୟତାମୂଳକ।',
      },
      {
        id: 'ration-card',
        nameEn: 'Ration Card / NFSA / SFSS Card',
        nameOr: 'ରାସନ୍ କାର୍ଡ (NFSA / SFSS)',
        mandatory: true,
        noteEn: 'Used to verify household unit in Odisha.',
        noteOr: 'ପରିବାର ସଦସ୍ୟତା ପ୍ରମାଣ ପାଇଁ।',
      },
      {
        id: 'bank-passbook',
        nameEn: 'Aadhaar-linked Savings Bank Passbook',
        nameOr: 'ଆଧାର ସଂଯୁକ୍ତ ବ୍ୟାଙ୍କ ପାସବୁକ୍',
        mandatory: true,
        noteEn: 'Installments are credited via DBT.',
        noteOr: 'DBT ମାଧ୍ୟମରେ ସିଧାସଳଖ ଟଙ୍କା ଆସିବ।',
      },
      {
        id: 'ror-patta',
        nameEn: 'Land Patta (for farmers) or Landless Verification (for LAH)',
        nameOr: 'ଜମି ପଟ୍ଟା (ଚାଷୀ) କିମ୍ବା ଭୂମିହୀନ ପ୍ରମାଣ',
        mandatory: false,
        noteEn: 'Not required for Landless Agricultural Household (LAH) category.',
        noteOr: 'ଭୂମିହୀନ କୃଷି ପରିବାର ପାଇଁ ଜମି ପଟ୍ଟା ଦରକାର ନାହିଁ।',
      },
    ],
    applicationStepsEn: [
      'Open the CM-KISAN Odisha portal and click "Farmer Registration / New Application".',
      'Select Small & Marginal Farmer or Landless Agricultural Household (LAH) and authenticate via Aadhaar.',
      'Enter block, Gram Panchayat, bank IFSC, and Ration Card details.',
      'Track verification status under "Know Your Status" using your Aadhaar or Token number.',
    ],
    applicationStepsOr: [
      'CM-KISAN ଓଡ଼ିଶା ପୋର୍ଟାଲ୍ ଖୋଲି "Farmer Registration" ଉପରେ କ୍ଲିକ୍ କରନ୍ତୁ।',
      'କ୍ଷୁଦ୍ର ଚାଷୀ କିମ୍ବା ଭୂମିହୀନ କୃଷି ପରିବାର ବାଛି ଆଧାର OTP ଦ୍ୱାରା ଯାଞ୍ଚ କରନ୍ତୁ।',
      'ବ୍ଲକ୍, ଗ୍ରାମ ପଞ୍ଚାୟତ, ବ୍ୟାଙ୍କ IFSC ଓ ରାସନ୍ କାର୍ଡ ତଥ୍ୟ ଭରନ୍ତୁ।',
      'ଆଧାର କିମ୍ବା ଟୋକେନ୍ ନମ୍ବର ଦେଇ "Know Your Status" ରେ ଆବେଦନ ସ୍ଥିତି ଦେଖନ୍ତୁ।',
    ],
    officialPortalUrl: 'https://cmkisan.odisha.gov.in/',
    portalLabelEn: 'Apply on CM-KISAN Odisha',
    portalLabelOr: 'CM-KISAN ଓଡ଼ିଶା ପୋର୍ଟାଲ୍ ଖୋଲନ୍ତୁ',
  },
  {
    id: 'subhadra-yojana',
    code: 'SUB-OD',
    nameEn: 'Subhadra Yojana (Odisha)',
    nameOr: 'ସୁଭଦ୍ରା ଯୋଜନା (ଓଡ଼ିଶା)',
    shortBenefitEn: '₹10,000 per year (₹50,000 over 5 years) directly to eligible women via DBT',
    shortBenefitOr: 'ଯୋଗ୍ୟ ମହିଳାଙ୍କୁ ବର୍ଷକୁ ₹10,000 (୫ ବର୍ଷରେ ₹50,000) ସିଧାସଳଖ DBT ସହାୟତା',
    benefitAmountLabel: '₹10,000 / year',
    governmentLevel: 'state',
    category: 'women_family',
    ministryEn: 'Department of Women & Child Development, Govt. of Odisha',
    ministryOr: 'ମହିଳା ଓ ଶିଶୁ ବିକାଶ ବିଭାଗ, ଓଡ଼ିଶା ସରକାର',
    helplineNumber: '14678',
    summaryEn:
      'Flagship Odisha women empowerment scheme offering ₹5,000 on Rakhi Purnima and ₹5,000 on International Women’s Day every year for financial independence and digital inclusion.',
    summaryOr:
      'ଓଡ଼ିଶାର ମହିଳା ସଶକ୍ତିକରଣ ଯୋଜନା — ରାକ୍ଷୀ ପୂର୍ଣ୍ଣିମା ଓ ଆନ୍ତର୍ଜାତୀୟ ମହିଳା ଦିବସରେ ₹5,000 ଲେଖାଏଁ ବର୍ଷକୁ ₹10,000 ସିଧାସଳଖ ବ୍ୟାଙ୍କ ଖାତାରେ ପ୍ରଦାନ।',
    eligibilityCriteria: [
      {
        id: 'women-age',
        labelEn: 'Women resident of Odisha aged 21 to 60 years',
        labelOr: '୨୧ ରୁ ୬୦ ବର୍ଷ ବୟସର ଓଡ଼ିଶାର ମହିଳା',
        detailEn: 'Applicant must be a female resident of Odisha whose age on the cutoff date is between 21 and 60 years.',
        detailOr: 'ଆବେଦନକାରୀ ମହିଳାଙ୍କ ବୟସ ୨୧ ରୁ ୬୦ ବର୍ଷ ମଧ୍ୟରେ ହୋଇଥିବା ଆବଶ୍ୟକ।',
      },
      {
        id: 'income-limit',
        labelEn: 'Family annual income below ₹2.50 lakh',
        labelOr: 'ପରିବାରର ବାର୍ଷିକ ଆୟ ₹2.50 ଲକ୍ଷରୁ କମ୍',
        detailEn: 'Covered under NFSA/SFSS or family annual income not exceeding ₹2.50 lakh; non-taxpayer.',
        detailOr: 'NFSA/SFSS ଅନ୍ତର୍ଭୁକ୍ତ କିମ୍ବା ପରିବାରର ବାର୍ଷିକ ଆୟ ₹2.50 ଲକ୍ଷ ମଧ୍ୟରେ ହୋଇଥିବ।',
      },
      {
        id: 'single-bank-dbt',
        labelEn: 'Single-holder Aadhaar-enabled DBT bank account',
        labelOr: 'ଏକକ ଆଧାର-ଲିଙ୍କ୍ DBT ବ୍ୟାଙ୍କ ଖାତା',
        detailEn: 'Account must be single-holder (not joint) with Aadhaar e-KYC and NPCI mapping active.',
        detailOr: 'ବ୍ୟାଙ୍କ ଖାତାଟି କେବଳ ମହିଳାଙ୍କ ନିଜ ନାମରେ (Single Account) ଓ DBT ସକ୍ରିୟ ଥିବା ଦରକାର।',
      },
    ],
    eligibilityRules: {
      minAge: 21,
      maxAge: 60,
      genders: ['female'],
      maxIncomeBracket: '1l_to_2_5l',
      excludesIncomeTaxPayer: true,
    },
    requiredDocuments: [
      {
        id: 'aadhaar',
        nameEn: 'Aadhaar Card (with updated DOB & mobile link)',
        nameOr: 'ଆଧାର କାର୍ଡ (ସଠିକ୍ ଜନ୍ମ ତାରିଖ ଓ ମୋବାଇଲ୍ ଲିଙ୍କ୍)',
        mandatory: true,
        noteEn: 'DOB on Aadhaar determines 21–60 age eligibility.',
        noteOr: 'ଆଧାରରେ ଥିବା ଜନ୍ମ ତାରିଖ ଅନୁସାରେ ବୟସ ଗଣନା ହୁଏ।',
      },
      {
        id: 'bank-passbook',
        nameEn: 'Single-Holder DBT-Enabled Bank Account Passbook',
        nameOr: 'ଏକକ DBT ସକ୍ରିୟ ବ୍ୟାଙ୍କ ପାସବୁକ୍',
        mandatory: true,
        noteEn: 'Joint accounts are rejected by DBT.',
        noteOr: 'ଯୁଗ୍ମ ଖାତା (Joint Account) ଗ୍ରହଣୀୟ ନୁହେଁ।',
      },
      {
        id: 'ration-card',
        nameEn: 'NFSA / SFSS Ration Card or Income Certificate',
        nameOr: 'ରାସନ୍ କାର୍ଡ କିମ୍ବା ଆୟ ପ୍ରମାଣପତ୍ର',
        mandatory: true,
        noteEn: 'Establishes family income under ₹2.50 lakh.',
        noteOr: '₹2.50 ଲକ୍ଷରୁ କମ୍ ଆୟ ପ୍ରମାଣ ପାଇଁ।',
      },
    ],
    applicationStepsEn: [
      'Collect the free Subhadra printed form from your nearest Anganwadi Centre, Block Office, or Mo Seba Kendra.',
      'Submit the filled form with Aadhaar and single-holder bank details at Mo Seba Kendra / CSC (zero fee).',
      'Complete biometric or face-authentication e-KYC at the centre and collect the acknowledgment slip.',
      'Check approval and DBT status on the official Subhadra Odisha portal.',
    ],
    applicationStepsOr: [
      'ନିକଟସ୍ଥ ଅଙ୍ଗନୱାଡ଼ି କେନ୍ଦ୍ର, ବ୍ଲକ୍ ଅଫିସ୍ କିମ୍ବା ମୋ ସେବା କେନ୍ଦ୍ରରୁ ମାଗଣା ସୁଭଦ୍ରା ଫର୍ମ ସଂଗ୍ରହ କରନ୍ତୁ।',
      'ଆଧାର ও ଏକକ ବ୍ୟାଙ୍କ ଖାତା ବିବରଣୀ ସହ ମୋ ସେବା କେନ୍ଦ୍ର/CSC ରେ ବିନା ଶୁଳ୍କରେ ଦାଖଲ କରନ୍ତୁ।',
      'କେନ୍ଦ୍ରରେ ବାୟୋମେଟ୍ରିକ୍ e-KYC କରି ରସିଦ୍ ସଂଗ୍ରହ କରନ୍ତୁ।',
      'ସୁଭଦ୍ରା ଓଡ଼ିଶା ପୋର୍ଟାଲରେ ଆପଣଙ୍କ ଆବେଦନ ଓ DBT ସ୍ଥିତି ଯାଞ୍ଚ କରନ୍ତୁ।',
    ],
    officialPortalUrl: 'https://subhadra.odisha.gov.in/',
    portalLabelEn: 'Open Subhadra Odisha Portal',
    portalLabelOr: 'ସୁଭଦ୍ରା ଓଡ଼ିଶା ପୋର୍ଟାଲ୍ ଖୋଲନ୍ତୁ',
  },
  {
    id: 'ayushman-gjay',
    code: 'AB-GJAY',
    nameEn: 'Ayushman Bharat PM-JAY & Gopabandhu Jan Arogya',
    nameOr: 'ଆୟୁଷ୍ମାନ ଭାରତ PM-JAY ଓ ଗୋପବନ୍ଧୁ ଜନ ଆରୋଗ୍ୟ',
    shortBenefitEn: 'Cashless hospital cover up to ₹5 lakh/family (₹10 lakh for women members)',
    shortBenefitOr: 'ପରିବାର ପିଛା ₹5 ଲକ୍ଷ (ମହିଳାଙ୍କ ପାଇଁ ₹10 ଲକ୍ଷ) ପର୍ଯ୍ୟନ୍ତ ନଗଦହୀନ ଚିକିତ୍ସା',
    benefitAmountLabel: '₹5L – ₹10L cover',
    governmentLevel: 'joint',
    category: 'healthcare',
    ministryEn: 'National Health Authority & Health Dept., Govt. of Odisha',
    ministryOr: 'ଜାତୀୟ ସ୍ୱାସ୍ଥ୍ୟ ପ୍ରାଧିକରଣ ଓ ଓଡ଼ିଶା ସ୍ୱାସ୍ଥ୍ୟ ବିଭାଗ',
    helplineNumber: '14555',
    summaryEn:
      'Converged health assurance covering secondary and tertiary hospitalization across empanelled public and private hospitals nationwide with zero out-of-pocket charges for eligible families and senior citizens 70+.',
    summaryOr:
      'ସରକାରୀ ଓ ତାଲିକାଭୁକ୍ତ ବେସରକାରୀ ଡାକ୍ତରଖାନାରେ ନଗଦହୀନ ଚିକିତ୍ସା ସୁବିଧା। ଯୋଗ୍ୟ ପରିବାର ଓ ୭୦ ବର୍ଷରୁ ଊର୍ଦ୍ଧ୍ୱ ସମସ୍ତ ବରିଷ୍ଠ ନାଗରିକଙ୍କ ପାଇଁ ଉପଲବ୍ଧ।',
    eligibilityCriteria: [
      {
        id: 'ration-or-senior',
        labelEn: 'NFSA / SFSS / SECC Ration Card family OR Citizen aged 70+ years',
        labelOr: 'NFSA / SFSS ରାସନ୍ କାର୍ଡ ପରିବାର କିମ୍ବା ୭୦+ ବୟସ୍କ ନାଗରିକ',
        detailEn: 'All Odisha NFSA/SFSS families and all Indian citizens aged 70+ (Ayushman Vaya Vandana) qualify irrespective of income.',
        detailOr: 'ଓଡ଼ିଶାର ସମସ୍ତ NFSA/SFSS ପରିବାର ଏବଂ ୭୦ ବର୍ଷରୁ ଅଧିକ ସମସ୍ତ ବରିଷ୍ଠ ନାଗରିକ (ଆୟ ନିର୍ବିଶେଷରେ) ଯୋଗ୍ୟ।',
      },
      {
        id: 'ekyc-card',
        labelEn: 'e-KYC verified Ayushman / GJAY Health Card',
        labelOr: 'e-KYC ଯାଞ୍ଚିତ ଆୟୁଷ୍ମାନ / GJAY କାର୍ଡ',
        detailEn: 'Beneficiaries must complete Aadhaar e-KYC via Beneficiary Portal, Ayushman App, or CSC.',
        detailOr: 'ପୋର୍ଟାଲ୍, ଆପ୍ କିମ୍ବା CSC ରେ ଆଧାର e-KYC କରି କାର୍ଡ ଡାଉନଲୋଡ୍ କରିବାକୁ ହେବ।',
      },
    ],
    eligibilityRules: {
      prefersBplOrRationCard: true,
      maxIncomeBracket: '2_5l_to_5l',
    },
    requiredDocuments: [
      {
        id: 'aadhaar',
        nameEn: 'Aadhaar Card of All Family Members',
        nameOr: 'ପରିବାରର ସମସ୍ତ ସଦସ୍ୟଙ୍କ ଆଧାର କାର୍ଡ',
        mandatory: true,
        noteEn: 'Used for instant e-KYC card issuance.',
        noteOr: 'ତୁରନ୍ତ e-KYC କାର୍ଡ ପାଇଁ ଆବଶ୍ୟକ।',
      },
      {
        id: 'ration-card',
        nameEn: 'NFSA / SFSS Ration Card (or Age Proof for 70+)',
        nameOr: 'NFSA / SFSS ରାସନ୍ କାର୍ଡ (୭୦+ ପାଇଁ ବୟସ ପ୍ରମାଣ)',
        mandatory: true,
        noteEn: 'Required to locate family ID in beneficiary database.',
        noteOr: 'ହିତାଧିକାରୀ ତାଲିକାରେ ପରିବାର ଖୋଜିବା ପାଇଁ।',
      },
      {
        id: 'mobile',
        nameEn: 'Mobile Number for OTP Verification',
        nameOr: 'OTP ଯାଞ୍ଚ ପାଇଁ ମୋବାଇଲ୍ ନମ୍ବର',
        mandatory: true,
        noteEn: 'Download digital card directly to phone.',
        noteOr: 'ଡିଜିଟାଲ୍ କାର୍ଡ ଡାଉନଲୋଡ୍ ପାଇଁ।',
      },
    ],
    applicationStepsEn: [
      'Visit beneficiary.nha.gov.in and log in with your mobile number via OTP.',
      'Select State (Odisha), Scheme (PM-JAY / GJAY), and search by Aadhaar or Ration Card number.',
      'Click "Do e-KYC" for each eligible family member and authenticate with Aadhaar OTP or fingerprint.',
      'Download and print your Ayushman / GJAY Card to use at any empanelled hospital.',
    ],
    applicationStepsOr: [
      'beneficiary.nha.gov.in ଖୋଲି ମୋବାଇଲ୍ OTP ଦ୍ୱାରା ଲଗ୍ ଇନ୍ କରନ୍ତୁ।',
      'ଓଡ଼ିଶା ରାଜ୍ୟ ଓ PM-JAY/GJAY ବାଛି ଆଧାର କିମ୍ବା ରାସନ୍ କାର୍ଡ ନମ୍ବରରେ ଖୋଜନ୍ତୁ।',
      'ପ୍ରତ୍ୟେକ ସଦସ୍ୟଙ୍କ ପାଇଁ "Do e-KYC" କରି ଆଧାର OTP ଦ୍ୱାରା ଯାଞ୍ଚ କରନ୍ତୁ।',
      'ଆୟୁଷ୍ମାନ / GJAY କାର୍ଡ ଡାଉନଲୋଡ୍ କରି ଯେକୌଣସି ତାଲିକାଭୁକ୍ତ ଡାକ୍ତରଖାନାରେ ବ୍ୟବହାର କରନ୍ତୁ।',
    ],
    officialPortalUrl: 'https://beneficiary.nha.gov.in/',
    portalLabelEn: 'Verify & Download Card (NHA)',
    portalLabelOr: 'NHA ପୋର୍ଟାଲରେ କାର୍ଡ ଯାଞ୍ଚ କରନ୍ତୁ',
  },
  {
    id: 'pmay-gramin',
    code: 'PMAY-G',
    nameEn: 'PM Awas Yojana – Gramin (PMAY-G)',
    nameOr: 'ପ୍ରଧାନମନ୍ତ୍ରୀ ଆବାସ ଯୋଜନା – ଗ୍ରାମୀଣ (PMAY-G)',
    shortBenefitEn: '₹1.20L–₹1.30L pucca house grant + 90–95 days MGNREGA wage support & ₹12,000 toilet aid',
    shortBenefitOr: 'ପକ୍କା ଘର ପାଇଁ ₹1.20L–₹1.30L ଅନୁଦାନ + MGNREGA ମଜୁରୀ ଓ ₹12,000 ଶୌଚାଳୟ ସହାୟତା',
    benefitAmountLabel: '₹1.20L – ₹1.30L',
    governmentLevel: 'central',
    category: 'housing_energy',
    ministryEn: 'Ministry of Rural Development',
    ministryOr: 'ଗ୍ରାମ୍ୟ ଉନ୍ନୟନ ମନ୍ତ୍ରଣାଳୟ',
    helplineNumber: '1800-11-6446',
    summaryEn:
      'Financial grant in stage-wise DBT installments to help homeless rural households and families living in kutcha/dilapidated houses build a permanent weather-resilient pucca home.',
    summaryOr:
      'ଗ୍ରାମାଞ୍ଚଳର ବାସହୀନ କିମ୍ବା କଚ୍ଚା ଘରେ ରହୁଥିବା ପରିବାରକୁ ପକ୍କା ଘର ନିର୍ମାଣ ପାଇଁ ପର୍ଯ୍ୟାୟକ୍ରମେ ସିଧାସଳଖ ବ୍ୟାଙ୍କ ସହାୟତା।',
    eligibilityCriteria: [
      {
        id: 'rural-kutcha',
        labelEn: 'Rural household with zero, one, or two-room kutcha house',
        labelOr: 'ଗ୍ରାମୀଣ ବାସହୀନ କିମ୍ବା କଚ୍ଚା ଘରେ ରହୁଥିବା ପରିବାର',
        detailEn: 'Households listed in SECC 2011 / Awaas+ survey without a pucca house.',
        detailOr: 'SECC 2011 କିମ୍ବା Awaas+ ସର୍ଭେ ତାଲିକାରେ ଥିବା ପକ୍କା ଘର ନଥିବା ପରିବାର।',
      },
      {
        id: 'income-exclusion',
        labelEn: 'Low-income rural household without motorized 3/4-wheeler or pucca home',
        labelOr: 'ନିମ୍ନ ଆୟ ଗ୍ରାମୀଣ ପରିବାର (ଆୟକରଦାତା ନୁହନ୍ତି)',
        detailEn: 'Excludes families owning motorized 3/4-wheelers, government employees, or income tax payers.',
        detailOr: 'ଆୟକରଦାତା, ସରକାରୀ କର୍ମଚାରୀ କିମ୍ବା ପକ୍କା ଘର ଥିବା ପରିବାର ଯୋଗ୍ୟ ନୁହନ୍ତି।',
      },
    ],
    eligibilityRules: {
      minAge: 18,
      residences: ['rural'],
      maxIncomeBracket: '1l_to_2_5l',
      prefersBplOrRationCard: true,
      excludesIncomeTaxPayer: true,
    },
    requiredDocuments: [
      {
        id: 'aadhaar',
        nameEn: 'Aadhaar Card & Consent Form',
        nameOr: 'ଆଧାର କାର୍ଡ ଓ ସମ୍ମତି ପତ୍ର',
        mandatory: true,
        noteEn: 'Required for Awaas+ verification and geo-tagging.',
        noteOr: 'Awaas+ ଯାଞ୍ଚ ଓ ଜିଓ-ଟ୍ୟାଗିଂ ପାଇଁ।',
      },
      {
        id: 'mgnrega-jobcard',
        nameEn: 'MGNREGA Job Card',
        nameOr: 'ମନରେଗା ଜବ୍ କାର୍ଡ (MGNREGA)',
        mandatory: true,
        noteEn: 'Enables 90–95 days of unskilled house-construction wages.',
        noteOr: 'ଘର ନିର୍ମାଣ ପାଇଁ ୯୦–୯୫ ଦିନର ମଜୁରୀ ପାଇବା ପାଇଁ।',
      },
      {
        id: 'bank-passbook',
        nameEn: 'Bank Account Passbook (DBT Linked)',
        nameOr: 'DBT ସଂଯୁକ୍ତ ବ୍ୟାଙ୍କ ପାସବୁକ୍',
        mandatory: true,
        noteEn: 'Installments released after plinth, lintel, and roof geo-photos.',
        noteOr: 'ନିର୍ମାଣ ପର୍ଯ୍ୟାୟ ଫଟୋ ପରେ କିସ୍ତି ବ୍ୟାଙ୍କକୁ ଆସେ।',
      },
      {
        id: 'sbm-number',
        nameEn: 'Swachh Bharat Mission (SBM) / Ration Card Number',
        nameOr: 'ସ୍ୱଚ୍ଛ ଭାରତ ମିଶନ / ରାସନ୍ କାର୍ଡ ନମ୍ବର',
        mandatory: false,
        noteEn: 'For convergence ₹12,000 toilet construction assistance.',
        noteOr: '₹12,000 ଶୌଚାଳୟ ସହାୟତା ପାଇଁ।',
      },
    ],
    applicationStepsEn: [
      'Check if your household is listed in the Awaas+ / Gram Sabha priority list on pmayg.nic.in.',
      'Submit household details and kutcha house verification through your Gram Panchayat / Block Development Office (BDO).',
      'Once sanctioned, link your MGNREGA job card and DBT bank account with the Panchayat Executive Officer (PEO).',
      'Track installment releases online under "Stakeholders → IAY/PMAYG Beneficiary".',
    ],
    applicationStepsOr: [
      'pmayg.nic.in ରେ Awaas+ କିମ୍ବା ଗ୍ରାମସଭା ଅଗ୍ରାଧିକାର ତାଲିକାରେ ଆପଣଙ୍କ ନାମ ଯାଞ୍ଚ କରନ୍ତୁ।',
      'ଗ୍ରାମ ପଞ୍ଚାୟତ କିମ୍ବା ବ୍ଲକ୍ ଅଫିସ୍ (BDO) ମାଧ୍ୟମରେ କଚ୍ଚା ଘର ଯାଞ୍ଚ ଓ ଆବେଦନ କରନ୍ତୁ।',
      'ମଞ୍ଜୁରୀ ପରେ PEO ଙ୍କ ନିକଟରେ ଜବ୍ କାର୍ଡ ଓ DBT ବ୍ୟାଙ୍କ ଖାତା ସଂଯୋଗ କରନ୍ତୁ।',
      'ପୋର୍ଟାଲରେ ରେଜିଷ୍ଟ୍ରେସନ୍ ନମ୍ବର ଦେଇ କିସ୍ତି ବିବରଣୀ ଦେଖନ୍ତୁ।',
    ],
    officialPortalUrl: 'https://pmayg.nic.in/',
    portalLabelEn: 'Visit Official PMAY-G Portal',
    portalLabelOr: 'PMAY-G ପୋର୍ଟାଲ୍ ଖୋଲନ୍ତୁ',
  },
  {
    id: 'madhu-babu-pension',
    code: 'MBPY-OD',
    nameEn: 'Madhu Babu Pension Yojana (MBPY)',
    nameOr: 'ମଧୁବାବୁ ପେନସନ୍ ଯୋଜନା (MBPY)',
    shortBenefitEn: '₹1,000 to ₹3,500 monthly pension for elders (60+), widows, and Persons with Disabilities',
    shortBenefitOr: 'ବୟସ୍କ (୬୦+), ବିଧବା ଓ ଦିବ୍ୟାଙ୍ଗଙ୍କୁ ମାସିକ ₹1,000 ରୁ ₹3,500 ଭତ୍ତା',
    benefitAmountLabel: '₹1,000 – ₹3,500 / mo',
    governmentLevel: 'state',
    category: 'pension_social',
    ministryEn: 'SSEPD Department, Govt. of Odisha',
    ministryOr: 'ସାମାଜିକ ସୁରକ୍ଷା ଓ ଭିନ୍ନକ୍ଷମ ସଶକ୍ତିକରଣ ବିଭାଗ, ଓଡ଼ିଶା',
    helplineNumber: '1800-345-7150',
    summaryEn:
      'Monthly social security pension supporting senior citizens aged 60+ (enhanced pension at 80+), destitute widows, unmarried women above 30, and Persons with Disabilities (40%+ / 80%+).',
    summaryOr:
      '୬୦ ବର୍ଷରୁ ଊର୍ଦ୍ଧ୍ୱ ବୟସ୍କ ନାଗରିକ (୮୦+ ପାଇଁ ବର୍ଦ୍ଧିତ ଭତ୍ତା), ବିଧବା, ଅବିବାହିତ ମହିଳା ଓ ଭିନ୍ନକ୍ଷମ ବ୍ୟକ୍ତିଙ୍କ ପାଇଁ ମାସିକ ସାମାଜିକ ସୁରକ୍ଷା ଭତ୍ତା।',
    eligibilityCriteria: [
      {
        id: 'age-or-category',
        labelEn: 'Senior citizen (60+ years), Widow, or Person with Disability (40%+)',
        labelOr: '୬୦+ ବୟସ୍କ, ବିଧବା କିମ୍ବା ୪୦%+ ଦିବ୍ୟାଙ୍ଗ ନାଗରିକ',
        detailEn: 'Old age starts at 60 years; widows and PwD (UDID card holders) qualify regardless of age.',
        detailOr: 'ବୃଦ୍ଧାବସ୍ଥା ଭତ୍ତା ୬୦ ବର୍ଷରୁ; ବିଧବା ଓ ଦିବ୍ୟାଙ୍ଗଙ୍କ ପାଇଁ ବୟସ ସୀମା ନାହିଁ।',
      },
      {
        id: 'low-income',
        labelEn: 'Annual family income below ₹24,000 (or BPL / indigent status)',
        labelOr: 'ସ୍ୱଳ୍ପ ଆୟ / ବିପିଏଲ୍ ପରିବାର ଓ ଅନ୍ୟ କୌଣସି ପେନସନ୍ ପାଉନଥିବେ',
        detailEn: 'Applicant must be a permanent Odisha resident not receiving any other central/state pension.',
        detailOr: 'ଓଡ଼ିଶାର ସ୍ଥାୟୀ ବାସିନ୍ଦା ଓ ଅନ୍ୟ କୌଣସି ସରକାରୀ ପେନସନ୍ ପାଉନଥିବେ।',
      },
    ],
    eligibilityRules: {
      maxIncomeBracket: 'below_1l',
      requiresWidowOrPwDOrSenior: true,
      excludesIncomeTaxPayer: true,
    },
    requiredDocuments: [
      {
        id: 'aadhaar',
        nameEn: 'Aadhaar Card / Age Proof',
        nameOr: 'ଆଧାର କାର୍ଡ / ବୟସ ପ୍ରମାଣପତ୍ର',
        mandatory: true,
        noteEn: 'Verifies 60+ or 80+ age slab.',
        noteOr: '୬୦+ କିମ୍ବା ୮୦+ ବୟସ ସ୍ତର ଯାଞ୍ଚ ପାଇଁ।',
      },
      {
        id: 'income-cert',
        nameEn: 'Income Certificate / BPL Card',
        nameOr: 'ଆୟ ପ୍ରମାଣପତ୍ର / BPL କାର୍ଡ',
        mandatory: true,
        noteEn: 'Issued by Tehsildar or verified by Gram Panchayat.',
        noteOr: 'ତହସିଲଦାରଙ୍କ ଆୟ ପ୍ରମାଣପତ୍ର କିମ୍ବା BPL ତାଲିକା।',
      },
      {
        id: 'category-proof',
        nameEn: 'UDID Disability Certificate or Husband Death Certificate (if applicable)',
        nameOr: 'ଦିବ୍ୟାଙ୍ଗ UDID କାର୍ଡ କିମ୍ବା ମୃତ୍ୟୁ ପ୍ରମାଣପତ୍ର (ଯଦି ପ୍ରଯୁଜ୍ୟ)',
        mandatory: false,
        noteEn: 'Mandatory for PwD (40%/80%) or Widow pension categories.',
        noteOr: 'ଭିନ୍ନକ୍ଷମ କିମ୍ବା ବିଧବା ଭତ୍ତା ପାଇଁ ବାଧ୍ୟତାମୂଳକ।',
      },
      {
        id: 'bank-passbook',
        nameEn: 'Bank / Post Office Passbook & 2 Passport Photos',
        nameOr: 'ବ୍ୟାଙ୍କ / ପୋଷ୍ଟ ଅଫିସ୍ ପାସବୁକ୍ ଓ ୨ଟି ଫଟୋ',
        mandatory: true,
        noteEn: 'Monthly pension is credited directly or paid at GP camp.',
        noteOr: 'ମାସିକ ଭତ୍ତା ସିଧାସଳଖ ବ୍ୟାଙ୍କ କିମ୍ବା ପଞ୍ଚାୟତରେ ମିଳେ।',
      },
    ],
    applicationStepsEn: [
      'Open ssepd.odisha.gov.in and click "Apply Online → Madhu Babu Pension Yojana".',
      'Choose pension category (Old Age / Widow / Disability), upload Aadhaar, income proof, and bank passbook.',
      'Submit online or apply offline through your Block Social Security Officer (BSSO) / Gram Panchayat.',
      'Download sanction letter once approved by the Sub-Collector / BDO.',
    ],
    applicationStepsOr: [
      'ssepd.odisha.gov.in ଖୋଲି "Apply Online → Madhu Babu Pension Yojana" ବାଛନ୍ତୁ।',
      'ଭତ୍ତା ବର୍ଗ (ବୃଦ୍ଧ / ବିଧବା / ଦିବ୍ୟାଙ୍ଗ) ବାଛି ଆଧାର, ଆୟ ପ୍ରମାଣ ଓ ବ୍ୟାଙ୍କ ପାସବୁକ୍ ଅପଲୋଡ୍ କରନ୍ତୁ।',
      'ଅନଲାଇନ୍ କିମ୍ବା ବ୍ଲକ୍ BSSO / ଗ୍ରାମ ପଞ୍ଚାୟତରେ ଦାଖଲ କରନ୍ତୁ।',
      'ମଞ୍ଜୁରୀ ପରେ ପୋର୍ଟାଲରୁ ସ୍ୱୀକୃତି ପତ୍ର ଡାଉନଲୋଡ୍ କରନ୍ତୁ।',
    ],
    officialPortalUrl: 'https://ssepd.odisha.gov.in/',
    portalLabelEn: 'Apply on SSEPD Odisha Portal',
    portalLabelOr: 'SSEPD ଓଡ଼ିଶା ପୋର୍ଟାଲରେ ଆବେଦନ କରନ୍ତୁ',
  },
  {
    id: 'pm-ujjwala',
    code: 'PMUY-2',
    nameEn: 'PM Ujjwala Yojana 2.0 (PMUY)',
    nameOr: 'ପ୍ରଧାନମନ୍ତ୍ରୀ ଉଜ୍ଜ୍ୱଳା ଯୋଜନା 2.0 (PMUY)',
    shortBenefitEn: 'Deposit-free LPG connection + free first refill, gas stove & ₹300/cylinder subsidy',
    shortBenefitOr: 'ମାଗଣା LPG ଗ୍ୟାସ୍ ସଂଯୋଗ + ପ୍ରଥମ ସିଲିଣ୍ଡର, ଚୁଲା ଓ ₹300 ସବସିଡି',
    benefitAmountLabel: 'Free LPG + ₹300/refill',
    governmentLevel: 'central',
    category: 'housing_energy',
    ministryEn: 'Ministry of Petroleum & Natural Gas',
    ministryOr: 'ପେଟ୍ରୋଲିୟମ୍ ଓ ପ୍ରାକୃତିକ ଗ୍ୟାସ୍ ମନ୍ତ୍ରଣାଳୟ',
    helplineNumber: '1800-266-6696',
    summaryEn:
      'Provides clean cooking fuel LPG connections to adult women from economically weaker households without any existing LPG connection, protecting family health from firewood smoke.',
    summaryOr:
      'ଆର୍ଥିକ ଦୁର୍ବଳ ପରିବାରର ବୟସ୍କା ମହିଳାଙ୍କୁ ଧୂଆଁମୁକ୍ତ ରୋଷେଇ ପାଇଁ ବିନା ସିକ୍ୟୁରିଟି ଜମାରେ ମାଗଣା LPG ଗ୍ୟାସ୍ ସଂଯୋଗ ଓ ସବସିଡି।',
    eligibilityCriteria: [
      {
        id: 'adult-woman',
        labelEn: 'Adult woman aged 18+ from BPL / SC-ST / PMAY / Antyodaya household',
        labelOr: '୧୮+ ବୟସ୍କା ମହିଳା (BPL / SC-ST / PMAY / ଅନ୍ତ୍ୟୋଦୟ ପରିବାର)',
        detailEn: 'Applicant must be an adult woman from an eligible low-income or SECC/Ration Card family.',
        detailOr: 'ଆବେଦନକାରୀ ୧୮ ବର୍ଷରୁ ଅଧିକ ମହିଳା ଓ ଯୋଗ୍ୟ ରାସନ୍/BPL ପରିବାରର ହୋଇଥିବେ।',
      },
      {
        id: 'no-existing-lpg',
        labelEn: 'No existing LPG connection in the same household',
        labelOr: 'ପରିବାରରେ ପୂର୍ବରୁ କୌଣସି LPG ସଂଯୋଗ ନଥିବ',
        detailEn: 'Verified via household Aadhaar deduplication across Indane, HP Gas, and Bharatgas.',
        detailOr: 'ଇଣ୍ଡେନ୍, HP ଓ ଭାରତଗ୍ୟାସ୍ ଡାଟାବେସରେ ପରିବାରର ଅନ୍ୟ ସଂଯୋଗ ନଥିବା ଯାଞ୍ଚ ହୁଏ।',
      },
    ],
    eligibilityRules: {
      minAge: 18,
      genders: ['female'],
      maxIncomeBracket: '1l_to_2_5l',
      prefersBplOrRationCard: true,
      excludesIncomeTaxPayer: true,
    },
    requiredDocuments: [
      {
        id: 'aadhaar',
        nameEn: 'Aadhaar Card of Applicant & Adult Family Members',
        nameOr: 'ଆବେଦନକାରୀ ଓ ପରିବାରର ବୟସ୍କ ସଦସ୍ୟଙ୍କ ଆଧାର',
        mandatory: true,
        noteEn: 'Used for e-KYC and deduplication.',
        noteOr: 'e-KYC ଓ ଡୁପ୍ଲିକେଟ୍ ଯାଞ୍ଚ ପାଇଁ।',
      },
      {
        id: 'ration-card',
        nameEn: 'Ration Card / Family Composition Declaration',
        nameOr: 'ରାସନ୍ କାର୍ଡ / ପରିବାର ଘୋଷଣାପତ୍ର',
        mandatory: true,
        noteEn: 'Migrants can submit self-declaration for Ujjwala 2.0.',
        noteOr: 'ପ୍ରବାସୀ ପରିବାର ସ୍ୱ-ଘୋଷଣାପତ୍ର ଦେଇପାରିବେ।',
      },
      {
        id: 'bank-passbook',
        nameEn: 'Bank Account Passbook with IFSC',
        nameOr: 'IFSC କୋଡ୍ ସହ ବ୍ୟାଙ୍କ ପାସବୁକ୍',
        mandatory: true,
        noteEn: 'For ₹300 targeted LPG refill subsidy transfer.',
        noteOr: '₹300 ଗ୍ୟାସ୍ ସବସିଡି ବ୍ୟାଙ୍କ ଖାତାରେ ପାଇବା ପାଇଁ।',
      },
    ],
    applicationStepsEn: [
      'Visit pmuy.gov.in and click "Apply for New Ujjwala 2.0 Connection".',
      'Select your preferred distributor (Indane, Bharatgas, or HP Gas) near your village/town.',
      'Submit online KYC with Aadhaar, Ration Card, and bank details, or visit the nearest LPG agency.',
      'Collect cylinder, regulator, hose, and gas stove once agency verification is approved.',
    ],
    applicationStepsOr: [
      'pmuy.gov.in ଖୋଲି "Apply for New Ujjwala 2.0 Connection" କ୍ଲିକ୍ କରନ୍ତୁ।',
      'ନିକଟସ୍ଥ Indane, Bharatgas କିମ୍ବା HP Gas ଏଜେନ୍ସି ବାଛନ୍ତୁ।',
      'ଆଧାର, ରାସନ୍ କାର୍ଡ ଓ ବ୍ୟାଙ୍କ ତଥ୍ୟ ଦେଇ ଅନଲାଇନ୍ କିମ୍ବା ଏଜେନ୍ସିରେ ଆବେଦନ କରନ୍ତୁ।',
      'ଯାଞ୍ଚ ପରେ ସିଲିଣ୍ଡର, ରେଗୁଲେଟର ଓ ଗ୍ୟାସ୍ ଚୁଲା ସଂଗ୍ରହ କରନ୍ତୁ।',
    ],
    officialPortalUrl: 'https://www.pmuy.gov.in/',
    portalLabelEn: 'Apply on Official PMUY Portal',
    portalLabelOr: 'PMUY ପୋର୍ଟାଲରେ ଆବେଦନ କରନ୍ତୁ',
  },
  {
    id: 'odisha-state-scholarship',
    code: 'OSSP-OD',
    nameEn: 'Odisha State Scholarship Portal (Pre & Post-Matric)',
    nameOr: 'ଓଡ଼ିଶା ରାଜ୍ୟ ଛାତ୍ରବୃତ୍ତି ପୋର୍ଟାଲ୍ (Pre & Post-Matric)',
    shortBenefitEn: '₹2,500 to ₹25,000+ annual scholarship & tuition reimbursement directly to student bank',
    shortBenefitOr: 'ଛାତ୍ରଛାତ୍ରୀଙ୍କୁ ବର୍ଷକୁ ₹2,500 ରୁ ₹25,000+ ଛାତ୍ରବୃତ୍ତି ସିଧାସଳଖ ବ୍ୟାଙ୍କ ଖାତାରେ',
    benefitAmountLabel: '₹2,500 – ₹25,000 / yr',
    governmentLevel: 'state',
    category: 'education',
    ministryEn: 'ST & SC Development / Higher Education Dept., Govt. of Odisha',
    ministryOr: 'ଅନୁସୂଚିତ ଜାତି/ଜନଜାତି ଓ ଉଚ୍ଚଶିକ୍ଷା ବିଭାଗ, ଓଡ଼ିଶା',
    helplineNumber: '155335',
    summaryEn:
      'Unified Odisha portal hosting Pre-Matric, Post-Matric (SC/ST/OBC/SEBC/EBC), e-Medhabruti, Gopabandhu Sikhya Sahayata, and Nirman Shramik Kalyan scholarships.',
    summaryOr:
      'ଓଡ଼ିଶାର ଛାତ୍ରଛାତ୍ରୀଙ୍କ ପାଇଁ ପ୍ରି-ମ୍ୟାଟ୍ରିକ୍, ପୋଷ୍ଟ-ମ୍ୟାଟ୍ରିକ୍, ଇ-ମେଧାବୃତ୍ତି, ଗୋପବନ୍ଧୁ ଶିକ୍ଷା ସହାୟତା ଓ ନିର୍ମାଣ ଶ୍ରମିକ ବୃତ୍ତିର ଏକକ ପୋର୍ଟାଲ୍।',
    eligibilityCriteria: [
      {
        id: 'student-status',
        labelEn: 'Enrolled student in Class 9–12, ITI, Diploma, UG, or PG in Odisha',
        labelOr: 'ନବମରୁ ଦ୍ୱାଦଶ, ITI, ଡିପ୍ଲୋମା, +3 କିମ୍ବା PG ଛାତ୍ରଛାତ୍ରୀ',
        detailEn: 'Must be a permanent resident of Odisha enrolled in a recognized institution.',
        detailOr: 'ସ୍ୱୀକୃତିପ୍ରାପ୍ତ ବିଦ୍ୟାଳୟ କିମ୍ବା ମହାବିଦ୍ୟାଳୟରେ ଅଧ୍ୟୟନରତ ଓଡ଼ିଶାର ଛାତ୍ରଛାତ୍ରୀ।',
      },
      {
        id: 'income-ceiling',
        labelEn: 'Annual parent/guardian income below ₹2.50 lakh (up to ₹8 lakh for e-Medhabruti)',
        labelOr: 'ଅଭିଭାବକଙ୍କ ବାର୍ଷିକ ଆୟ ₹2.50 ଲକ୍ଷରୁ କମ୍ (ମେଧାବୃତ୍ତି ପାଇଁ ₹8 ଲକ୍ଷ)',
        detailEn: 'SC/ST/OBC/SEBC/EBC Post-Matric generally requires income ≤ ₹2.50 lakh; merit schemes allow higher ceilings.',
        detailOr: 'ପୋଷ୍ଟ-ମ୍ୟାଟ୍ରିକ୍ ପାଇଁ ₹2.50 ଲକ୍ଷ ଓ ଇ-ମେଧାବୃତ୍ତି ପାଇଁ ₹8 ଲକ୍ଷ ପର୍ଯ୍ୟନ୍ତ ସୀମା।',
      },
    ],
    eligibilityRules: {
      minAge: 11,
      maxAge: 32,
      occupations: ['student'],
      maxIncomeBracket: '2_5l_to_5l',
    },
    requiredDocuments: [
      {
        id: 'aadhaar',
        nameEn: 'Student Aadhaar Card (seeded with bank)',
        nameOr: 'ଛାତ୍ରଛାତ୍ରୀଙ୍କ ଆଧାର କାର୍ଡ',
        mandatory: true,
        noteEn: 'Used to generate unique Odisha Scholarship ID.',
        noteOr: 'ଛାତ୍ରବୃତ୍ତି ID ତିଆରି ଓ DBT ପାଇଁ।',
      },
      {
        id: 'income-cert',
        nameEn: 'Valid Income & Residence Certificate (e-District Odisha)',
        nameOr: 'ବୈଧ ଆୟ ଓ ବାସିନ୍ଦା ପ୍ରମାଣପତ୍ର',
        mandatory: true,
        noteEn: 'Must be issued by Tehsildar via edistrict.odisha.gov.in.',
        noteOr: 'ତହସିଲଦାରଙ୍କ ଦ୍ୱାରା ଜାରି e-District ପ୍ରମାଣପତ୍ର।',
      },
      {
        id: 'caste-cert',
        nameEn: 'Caste Certificate (SC / ST / OBC / SEBC)',
        nameOr: 'ଜାତି ପ୍ରମାଣପତ୍ର (SC / ST / OBC / SEBC)',
        mandatory: false,
        noteEn: 'Mandatory for category-based scholarships.',
        noteOr: 'ବର୍ଗ ଭିତ୍ତିକ ଛାତ୍ରବୃତ୍ତି ପାଇଁ ବାଧ୍ୟତାମୂଳକ।',
      },
      {
        id: 'marksheet',
        nameEn: 'Last Exam Marksheet & College/School Bonafide ID',
        nameOr: 'ଶେଷ ପରୀକ୍ଷା ମାର୍କସିଟ୍ ଓ ଶିକ୍ଷାନୁଷ୍ଠାନ ପରିଚୟପତ୍ର',
        mandatory: true,
        noteEn: 'Verified by Headmaster / Principal on the portal.',
        noteOr: 'ପ୍ରଧାନଶିକ୍ଷକ / ଅଧ୍ୟକ୍ଷଙ୍କ ଦ୍ୱାରା ଅନଲାଇନ୍ ଯାଞ୍ଚ ହେବ।',
      },
      {
        id: 'bank-passbook',
        nameEn: 'Student Savings Bank Passbook (IFSC & Aadhaar DBT)',
        nameOr: 'ଛାତ୍ରଙ୍କ ବ୍ୟାଙ୍କ ପାସବୁକ୍ (DBT ସକ୍ରିୟ)',
        mandatory: true,
        noteEn: 'Account must be in the student’s own name.',
        noteOr: 'ଖାତାଟି ଛାତ୍ରଛାତ୍ରୀଙ୍କ ନିଜ ନାମରେ ଥିବା ଦରକାର।',
      },
    ],
    applicationStepsEn: [
      'Register at scholarship.odisha.gov.in using your Aadhaar number and mobile OTP.',
      'Click "View Eligible Schemes" to auto-filter scholarships matching your class, category, and income.',
      'Upload e-District certificate barcodes, marksheet, and student bank passbook, then lock & submit.',
      'Submit a printed copy to your School/College Nodal Officer for institutional verification.',
    ],
    applicationStepsOr: [
      'scholarship.odisha.gov.in ରେ ଆଧାର ଓ ମୋବାଇଲ୍ OTP ଦ୍ୱାରା ପଞ୍ଜୀକରଣ କରନ୍ତୁ।',
      '"View Eligible Schemes" ରେ ଆପଣଙ୍କ ଶ୍ରେଣୀ ଓ ବର୍ଗ ଅନୁସାରେ ଯୋଗ୍ୟ ବୃତ୍ତି ବାଛନ୍ତୁ।',
      'ଆୟ/ଜାତି ପ୍ରମାଣପତ୍ର, ମାର୍କସିଟ୍ ଓ ବ୍ୟାଙ୍କ ପାସବୁକ୍ ଅପଲୋଡ୍ କରି ଦାଖଲ କରନ୍ତୁ।',
      'ଆବେଦନ କପି ନିଜ ବିଦ୍ୟାଳୟ କିମ୍ବା କଲେଜ୍ ନୋଡାଲ୍ ଅଫିସରଙ୍କ ନିକଟରେ ଜମା କରନ୍ତୁ।',
    ],
    officialPortalUrl: 'https://scholarship.odisha.gov.in/',
    portalLabelEn: 'Apply on Odisha Scholarship Portal',
    portalLabelOr: 'ଓଡ଼ିଶା ଛାତ୍ରବୃତ୍ତି ପୋର୍ଟାଲ୍ ଖୋଲନ୍ତୁ',
  },
  {
    id: 'national-scholarship-portal',
    code: 'NSP-IND',
    nameEn: 'National Scholarship Portal (NMMS & Central Merit)',
    nameOr: 'ଜାତୀୟ ଛାତ୍ରବୃତ୍ତି ପୋର୍ଟାଲ୍ (NMMS ଓ କେନ୍ଦ୍ରୀୟ ବୃତ୍ତି)',
    shortBenefitEn: '₹12,000/yr (NMMS Class 9–12) up to ₹20,000/yr for Central Sector college scholars',
    shortBenefitOr: 'NMMS (ନବମ–ଦ୍ୱାଦଶ) ପାଇଁ ବର୍ଷକୁ ₹12,000 ଓ କଲେଜ୍ ଛାତ୍ରବୃତ୍ତି ପାଇଁ ₹20,000 ପର୍ଯ୍ୟନ୍ତ',
    benefitAmountLabel: '₹12,000 – ₹20,000 / yr',
    governmentLevel: 'central',
    category: 'education',
    ministryEn: 'Ministry of Education & Central Ministries, Govt. of India',
    ministryOr: 'ଶିକ୍ଷା ମନ୍ତ୍ରଣାଳୟ, ଭାରତ ସରକାର',
    helplineNumber: '0120-6619540',
    summaryEn:
      'One-stop national platform for National Means-cum-Merit Scholarship (NMMS), Central Sector Scheme of Scholarship for College Students, and PwD/Minority central scholarships.',
    summaryOr:
      'ଜାତୀୟ ମେଧା ଓ ଅର୍ଥଭିତ୍ତିକ ବୃତ୍ତି (NMMS), କେନ୍ଦ୍ରୀୟ କଲେଜ୍ ବୃତ୍ତି ଏବଂ ଦିବ୍ୟାଙ୍ଗ ଓ ସଂଖ୍ୟାଲଘୁ ଛାତ୍ରବୃତ୍ତି ପାଇଁ ଏକକ ଜାତୀୟ ପୋର୍ଟାଲ୍।',
    eligibilityCriteria: [
      {
        id: 'student-merit',
        labelEn: 'Meritorious student in Class 9–12 (NMMS) or Higher Education (50%–80%+ marks)',
        labelOr: 'ନବମ–ଦ୍ୱାଦଶ (NMMS) କିମ୍ବା ଉଚ୍ଚଶିକ୍ଷା ମେଧାବୀ ଛାତ୍ରଛାତ୍ରୀ',
        detailEn: 'Requires regular attendance and minimum qualifying marks in previous board/class examination.',
        detailOr: 'ପୂର୍ବ ପରୀକ୍ଷାରେ ଆବଶ୍ୟକୀୟ ନମ୍ବର ଓ ନିୟମିତ ଉପସ୍ଥାନ ଥିବା ଦରକାର।',
      },
      {
        id: 'nsp-income',
        labelEn: 'Parental annual income below ₹3.50 lakh (NMMS) / ₹4.50 lakh (CSSS)',
        labelOr: 'ଅଭିଭାବକଙ୍କ ବାର୍ଷିକ ଆୟ ₹3.50 – ₹4.50 ଲକ୍ଷ ମଧ୍ୟରେ',
        detailEn: 'Income certificate issued by competent revenue authority is required.',
        detailOr: 'ରାଜସ୍ୱ ଅଧିକାରୀଙ୍କ ଦ୍ୱାରା ଜାରି ଆୟ ପ୍ରମାଣପତ୍ର ଆବଶ୍ୟକ।',
      },
    ],
    eligibilityRules: {
      minAge: 12,
      maxAge: 30,
      occupations: ['student'],
      maxIncomeBracket: '2_5l_to_5l',
    },
    requiredDocuments: [
      {
        id: 'aadhaar',
        nameEn: 'Student Aadhaar & OTR (One Time Registration)',
        nameOr: 'ଛାତ୍ରଙ୍କ ଆଧାର ଓ OTR ପଞ୍ଜୀକରଣ',
        mandatory: true,
        noteEn: 'Face authentication via NSP OTR App is mandatory.',
        noteOr: 'NSP OTR ଆପ୍ ମାଧ୍ୟମରେ ଫେସ୍ ଅଥେଣ୍ଟିକେସନ୍ ଆବଶ୍ୟକ।',
      },
      {
        id: 'income-cert',
        nameEn: 'Family Income Certificate',
        nameOr: 'ପରିବାର ଆୟ ପ୍ରମାଣପତ୍ର',
        mandatory: true,
        noteEn: 'Must be valid for the current financial year.',
        noteOr: 'ଚଳିତ ଆର୍ଥିକ ବର୍ଷ ପାଇଁ ବୈଧ ଥିବା ଦରକାର।',
      },
      {
        id: 'marksheet',
        nameEn: 'Previous Board / Exam Marksheet & Fee Receipt',
        nameOr: 'ପୂର୍ବ ପରୀକ୍ଷା ମାର୍କସିଟ୍ ଓ ଫିସ୍ ରସିଦ୍',
        mandatory: true,
        noteEn: 'Verified by Institute Nodal Officer (INO).',
        noteOr: 'ଶିକ୍ଷାନୁଷ୍ଠାନ ନୋଡାଲ୍ ଅଫିସରଙ୍କ ଦ୍ୱାରା ଯାଞ୍ଚ ହେବ।',
      },
    ],
    applicationStepsEn: [
      'Complete One Time Registration (OTR) at scholarships.gov.in using Aadhaar face authentication.',
      'Log in with your OTR ID, select Fresh or Renewal scholarship, and fill academic details.',
      'Upload marksheet, bonafide certificate, and income certificate before the portal deadline.',
      'Follow up with your school/college INO and District Nodal Officer for verification.',
    ],
    applicationStepsOr: [
      'scholarships.gov.in ରେ ଆଧାର ମାଧ୍ୟମରେ One Time Registration (OTR) ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ।',
      'OTR ID ରେ ଲଗ୍ ଇନ୍ କରି Fresh କିମ୍ବା Renewal ଛାତ୍ରବୃତ୍ତି ଫର୍ମ ପୂରଣ କରନ୍ତୁ।',
      'ମାର୍କସିଟ୍, ବୋନାଫାଇଡ୍ ଓ ଆୟ ପ୍ରମାଣପତ୍ର ଅପଲୋଡ୍ କରି ଦାଖଲ କରନ୍ତୁ।',
      'ସ୍କୁଲ୍/କଲେଜ୍ INO ଙ୍କ ନିକଟରେ ଅନଲାଇନ୍ ଯାଞ୍ଚ ସୁନିଶ୍ଚିତ କରନ୍ତୁ।',
    ],
    officialPortalUrl: 'https://scholarships.gov.in/',
    portalLabelEn: 'Apply on National Scholarship Portal',
    portalLabelOr: 'ଜାତୀୟ ଛାତ୍ରବୃତ୍ତି ପୋର୍ଟାଲ୍ ଖୋଲନ୍ତୁ',
  },
  {
    id: 'pmfby-crop-insurance',
    code: 'PMFBY',
    nameEn: 'Pradhan Mantri Fasal Bima Yojana (PMFBY)',
    nameOr: 'ପ୍ରଧାନମନ୍ତ୍ରୀ ଫସଲ ବୀମା ଯୋଜନା (PMFBY)',
    shortBenefitEn: 'Comprehensive crop loss cover against drought, flood & cyclone at 1.5%–2% premium',
    shortBenefitOr: 'ମରୁଡ଼ି, ବନ୍ୟା ଓ ବାତ୍ୟା ଫସଲ କ୍ଷତି ପାଇଁ ମାତ୍ର 1.5%–2% ପ୍ରିମିୟମରେ ସମ୍ପୂର୍ଣ୍ଣ ବୀମା',
    benefitAmountLabel: '1.5% – 2% premium',
    governmentLevel: 'central',
    category: 'agriculture',
    ministryEn: 'Ministry of Agriculture & Farmers Welfare',
    ministryOr: 'କୃଷି ଓ କୃଷକ କଲ୍ୟାଣ ମନ୍ତ୍ରଣାଳୟ',
    helplineNumber: '14447',
    summaryEn:
      'Protects Kharif (2% premium) and Rabi (1.5% premium) crops against unseasonal rainfall, cyclone, pest attack, and post-harvest losses, with Odisha state premium subsidy support.',
    summaryOr:
      'ଖରିଫ୍ (2%) ଓ ରବି (1.5%) ଫସଲକୁ ବନ୍ୟା, ମରୁଡ଼ି, ବାତ୍ୟା, ରୋଗପୋକ ଓ ଅମଳ ପରବର୍ତ୍ତୀ କ୍ଷତିରୁ ସୁରକ୍ଷା ଦେଉଥିବା ସରକାରୀ ଫସଲ ବୀମା ଯୋଜନା।',
    eligibilityCriteria: [
      {
        id: 'notified-farmer',
        labelEn: 'All farmers including sharecroppers and tenant farmers growing notified crops',
        labelOr: 'ଅଧିସୂଚିତ ଫସଲ ଚାଷ କରୁଥିବା ସମସ୍ତ ଚାଷୀ ଓ ଭାଗଚାଷୀ',
        detailEn: 'Both loanee (KCC) and non-loanee farmers cultivating notified crops in Odisha blocks can enroll.',
        detailOr: 'ଋଣୀ (KCC) ଓ ଅଣ-ଋଣୀ ଉଭୟ ଚାଷୀ ଏବଂ ଭାଗଚାଷୀ ଏହି ଫସଲ ବୀମା କରିପାରିବେ।',
      },
      {
        id: 'cutoff-enrollment',
        labelEn: 'Enrolled before seasonal Kharif / Rabi cutoff date',
        labelOr: 'ଖରିଫ୍ / ରବି ଶେଷ ତାରିଖ ପୂର୍ବରୁ ପଞ୍ଜୀକରଣ',
        detailEn: 'Crop loss must be reported within 72 hours via the Krishi Rakshak helpline 14447 or portal.',
        detailOr: 'ଫସଲ କ୍ଷତି ହେଲେ ୭୨ ଘଣ୍ଟା ମଧ୍ୟରେ 14447 ହେଲ୍ପଲାଇନ୍ କିମ୍ବା ପୋର୍ଟାଲରେ ସୂଚନା ଦେବାକୁ ହେବ।',
      },
    ],
    eligibilityRules: {
      minAge: 18,
      occupations: ['farmer', 'landless_agri_worker'],
      residences: ['rural'],
    },
    requiredDocuments: [
      {
        id: 'aadhaar',
        nameEn: 'Aadhaar Card',
        nameOr: 'ଆଧାର କାର୍ଡ',
        mandatory: true,
        noteEn: 'Mandatory for policy issuance.',
        noteOr: 'ବୀମା ପଲିସି ପାଇଁ ବାଧ୍ୟତାମୂଳକ।',
      },
      {
        id: 'ror-patta',
        nameEn: 'Land Record (RoR) or Sharecropper / Lease Agreement',
        nameOr: 'ଜମି ପଟ୍ଟା (RoR) କିମ୍ବା ଭାଗଚାଷ ଚୁକ୍ତିନାମା',
        mandatory: true,
        noteEn: 'Tenant farmers can submit valid lease declaration.',
        noteOr: 'ଭାଗଚାଷୀ ବୈଧ ଭାଗଚାଷ ପ୍ରମାଣ ଦେଇପାରିବେ।',
      },
      {
        id: 'sowing-cert',
        nameEn: 'Crop Sowing Certificate (from VAW / Gram Panchayat)',
        nameOr: 'ଫସଲ ବୁଣା ପ୍ରମାଣପତ୍ର (VAW / ପଞ୍ଚାୟତ)',
        mandatory: true,
        noteEn: 'Confirms crop type and sown acreage.',
        noteOr: 'ଚାଷ ହୋଇଥିବା ଫସଲ ଓ ପରିମାଣ ପ୍ରମାଣ ପାଇଁ।',
      },
      {
        id: 'bank-passbook',
        nameEn: 'Bank Account Passbook for Claim Settlement',
        nameOr: 'ବୀମା କ୍ଷତିପୂରଣ ପାଇଁ ବ୍ୟାଙ୍କ ପାସବୁକ୍',
        mandatory: true,
        noteEn: 'Approved claims are directly credited via DBT.',
        noteOr: 'କ୍ଷତିପୂରଣ ଟଙ୍କା ସିଧାସଳଖ ବ୍ୟାଙ୍କକୁ ଆସେ।',
      },
    ],
    applicationStepsEn: [
      'Open pmfby.gov.in and select "Farmer Corner → Apply for Crop Insurance" or visit your CSC / PACS bank.',
      'Enter district, block, village, plot number, crop name, and insured area.',
      'Upload Land Patta / sowing proof and pay nominal farmer share (or avail Odisha premium subsidy).',
      'Save the Policy Receipt Number to report crop damage within 72 hours via helpline 14447.',
    ],
    applicationStepsOr: [
      'pmfby.gov.in ଖୋଲି "Farmer Corner" ବାଛନ୍ତୁ କିମ୍ବା ନିକଟସ୍ଥ CSC / ସମବାୟ ବ୍ୟାଙ୍କକୁ ଯାଆନ୍ତୁ।',
      'ଜିଲ୍ଲା, ବ୍ଲକ୍, ଗ୍ରାମ, ପ୍ଲଟ୍ ନମ୍ବର ଓ ଫସଲର ବିବରଣୀ ଭରନ୍ତୁ।',
      'ଜମି ପଟ୍ଟା ଓ ବୁଣା ପ୍ରମାଣ ଅପଲୋଡ୍ କରି ପଲିସି ରସିଦ୍ ସଂଗ୍ରହ କରନ୍ତୁ।',
      'କ୍ଷତି ହେଲେ ୭୨ ଘଣ୍ଟା ମଧ୍ୟରେ 14447 ରେ କଲ୍ କରି ସୂଚନା ଦିଅନ୍ତୁ।',
    ],
    officialPortalUrl: 'https://pmfby.gov.in/',
    portalLabelEn: 'Apply on Official PMFBY Portal',
    portalLabelOr: 'PMFBY ପୋର୍ଟାଲରେ ବୀମା କରନ୍ତୁ',
  },
  {
    id: 'pm-vishwakarma',
    code: 'PMV-IND',
    nameEn: 'PM Vishwakarma Yojana (Artisans & Craftspeople)',
    nameOr: 'ପିଏମ୍ ବିଶ୍ୱକର୍ମା ଯୋଜନା (କାରିଗର ଓ ଶିଳ୍ପୀ)',
    shortBenefitEn: '₹15,000 free toolkit e-voucher, ₹500/day training stipend & ₹1L–₹3L credit at 5%',
    shortBenefitOr: '₹15,000 ମାଗଣା ଟୁଲକିଟ୍, ତାଲିମ ପାଇଁ ଦିନକୁ ₹500 ଭତ୍ତା ଓ 5% ସୁଧରେ ₹1L–₹3L ଋଣ',
    benefitAmountLabel: '₹15,000 kit + ₹3L loan',
    governmentLevel: 'central',
    category: 'livelihood',
    ministryEn: 'Ministry of Micro, Small & Medium Enterprises (MSME)',
    ministryOr: 'ଅଣୁ, କ୍ଷୁଦ୍ର ଓ ମଧ୍ୟମ ଉଦ୍ୟୋଗ ମନ୍ତ୍ରଣାଳୟ (MSME)',
    helplineNumber: '1800-267-7777',
    summaryEn:
      'End-to-end support for 18 traditional trades—carpenters, blacksmiths, potters, masons, tailors, barbers, washermen, weavers, boat makers, and cobblers—offering skill training, PM Vishwakarma ID, modern toolkits, and collateral-free loans.',
    summaryOr:
      'ବଢ଼େଇ, କମାର, କୁମ୍ଭାର, ରାଜମିସ୍ତ୍ରୀ, ଦର୍ଜୀ, ଭଣ୍ଡାରୀ, ଧୋବା, ତନ୍ତୀ ଆଦି ୧୮ଟି ପାରମ୍ପରିକ କାରିଗରଙ୍କୁ ତାଲିମ, ₹15,000 ଯନ୍ତ୍ରପାତି ସହାୟତା ଓ ବିନା ବନ୍ଧକରେ 5% ସୁଧରେ ଋଣ।',
    eligibilityCriteria: [
      {
        id: 'artisan-trade',
        labelEn: 'Self-employed artisan (18+ years) working in one of 18 notified traditional trades',
        labelOr: '୧୮+ ବର୍ଷର ସ୍ୱ-ନିୟୋଜିତ ପାରମ୍ପରିକ କାରିଗର (୧୮ଟି ବୃତ୍ତି ମଧ୍ୟରୁ ଗୋଟିଏ)',
        detailEn: 'Covers carpenter, mason, tailor, potter, goldsmith, blacksmith, barber, cobbler, basket/mat weaver, washerman, etc.',
        detailOr: 'ବଢ଼େଇ, ରାଜମିସ୍ତ୍ରୀ, ଦର୍ଜୀ, କୁମ୍ଭାର, କମାର, ସୁନାରୀ, ବୁଣାକାର, ଧୋବା, ଚମାର ଆଦି ବୃତ୍ତି।',
      },
      {
        id: 'one-per-family',
        labelEn: 'One member per family; no government service or active PMEGP/MUDRA/SVANidhi loan',
        labelOr: 'ପରିବାରରୁ ଜଣେ ସଦସ୍ୟ ଓ ସରକାରୀ ଚାକିରିଆ ନୁହନ୍ତି',
        detailEn: 'Only one artisan per family (husband, wife, unmarried children) can register.',
        detailOr: 'ଗୋଟିଏ ପରିବାରରୁ ଜଣେ ସଦସ୍ୟ ଆବେଦନ କରିପାରିବେ।',
      },
    ],
    eligibilityRules: {
      minAge: 18,
      occupations: ['artisan_worker', 'unemployed', 'homemaker'],
      excludesIncomeTaxPayer: true,
    },
    requiredDocuments: [
      {
        id: 'aadhaar',
        nameEn: 'Aadhaar Card (linked to mobile)',
        nameOr: 'ଆଧାର କାର୍ଡ (ମୋବାଇଲ୍ ସଂଯୁକ୍ତ)',
        mandatory: true,
        noteEn: 'Biometric authentication done at CSC.',
        noteOr: 'CSC ରେ ବାୟୋମେଟ୍ରିକ୍ ଯାଞ୍ଚ ହେବ।',
      },
      {
        id: 'ration-card',
        nameEn: 'Ration Card (for family verification)',
        nameOr: 'ରାସନ୍ କାର୍ଡ (ପରିବାର ଯାଞ୍ଚ ପାଇଁ)',
        mandatory: true,
        noteEn: 'If unavailable, Aadhaar of all family members is accepted.',
        noteOr: 'ରାସନ୍ କାର୍ଡ ନଥିଲେ ପରିବାରର ସମସ୍ତଙ୍କ ଆଧାର ଚଳିବ।',
      },
      {
        id: 'bank-passbook',
        nameEn: 'Active Savings Bank Passbook',
        nameOr: 'ସକ୍ରିୟ ବ୍ୟାଙ୍କ ପାସବୁକ୍',
        mandatory: true,
        noteEn: 'For training stipend, toolkit voucher, and concessional loan.',
        noteOr: 'ତାଲିମ ଭତ୍ତା ଓ ଋଣ ପାଇଁ।',
      },
    ],
    applicationStepsEn: [
      'Visit your nearest Common Service Centre (CSC / Mo Seba Kendra) or log in via pmvishwakarma.gov.in.',
      'Select your traditional trade, complete Aadhaar biometric e-KYC, and submit your form.',
      'Application undergoes 3-stage verification by Gram Panchayat / ULB, District Implementation Committee, and Screening Committee.',
      'Download your PM Vishwakarma Certificate & ID Card, complete 5-day training, and claim ₹15,000 toolkit e-voucher.',
    ],
    applicationStepsOr: [
      'ନିକଟସ୍ଥ CSC / ମୋ ସେବା କେନ୍ଦ୍ରକୁ ଯାଆନ୍ତୁ କିମ୍ବା pmvishwakarma.gov.in ଖୋଲନ୍ତୁ।',
      'ଆପଣଙ୍କ କାରିଗରୀ ବୃତ୍ତି ବାଛି ଆଧାର ବାୟୋମେଟ୍ରିକ୍ e-KYC ସହ ଫର୍ମ ଦାଖଲ କରନ୍ତୁ।',
      'ଗ୍ରାମ ପଞ୍ଚାୟତ / ପୌରସଂସ୍ଥା ଓ ଜିଲ୍ଲା କମିଟି ଦ୍ୱାରା ୩-ସ୍ତରୀୟ ଯାଞ୍ଚ ହେବ।',
      'ବିଶ୍ୱକର୍ମା ପ୍ରମାଣପତ୍ର ପାଇ ୫ ଦିନିଆ ତାଲିମ ପରେ ₹15,000 ଟୁଲକିଟ୍ ଓ ଋଣ ପାଆନ୍ତୁ।',
    ],
    officialPortalUrl: 'https://pmvishwakarma.gov.in/',
    portalLabelEn: 'Apply on PM Vishwakarma Portal',
    portalLabelOr: 'PM ବିଶ୍ୱକର୍ମା ପୋର୍ଟାଲ୍ ଖୋଲନ୍ତୁ',
  },
  {
    id: 'sukanya-samriddhi',
    code: 'SSY-IND',
    nameEn: 'Sukanya Samriddhi Yojana (SSY)',
    nameOr: 'ସୁକନ୍ୟା ସମୃଦ୍ଧି ଯୋଜନା (SSY)',
    shortBenefitEn: '8.2% p.a. sovereign tax-free savings for girl child education & future (start at ₹250)',
    shortBenefitOr: 'କନ୍ୟା ସନ୍ତାନର ଶିକ୍ଷା ଓ ଭବିଷ୍ୟତ ପାଇଁ 8.2% କର-ମୁକ୍ତ ସୁଧ (ମାତ୍ର ₹250 ରୁ ଆରମ୍ଭ)',
    benefitAmountLabel: '8.2% p.a. Tax-Free',
    governmentLevel: 'central',
    category: 'women_family',
    ministryEn: 'Ministry of Finance (National Savings Institute / India Post)',
    ministryOr: 'ଅର୍ଥ ମନ୍ତ୍ରଣାଳୟ (ଭାରତୀୟ ଡାକ / ଜାତୀୟ ସଞ୍ଚୟ ସଂସ୍ଥା)',
    helplineNumber: '1800-266-6868',
    summaryEn:
      'Government-backed small savings account opened by parents/guardians for a girl child below 10 years of age, providing high compound interest and EEE tax exemption for higher education at age 18 and maturity at 21.',
    summaryOr:
      '୧୦ ବର୍ଷରୁ କମ୍ କନ୍ୟା ସନ୍ତାନଙ୍କ ଉଚ୍ଚଶିକ୍ଷା ଓ ଭବିଷ୍ୟତ ସୁରକ୍ଷା ପାଇଁ ଡାକଘର କିମ୍ବା ବ୍ୟାଙ୍କରେ ଉଚ୍ଚ ସୁଧହାର ଓ ସମ୍ପୂର୍ଣ୍ଣ କରମୁକ୍ତ ସରକାରୀ ସଞ୍ଚୟ ଯୋଜନା।',
    eligibilityCriteria: [
      {
        id: 'girl-under-10',
        labelEn: 'Parents or legal guardian of a girl child aged below 10 years',
        labelOr: '୧୦ ବର୍ଷରୁ କମ୍ କନ୍ୟା ସନ୍ତାନର ପିତାମାତା କିମ୍ବା ଅଭିଭାବକ',
        detailEn: 'Account can be opened anytime from birth until the girl child turns 10 (up to 2 daughters per family, or 3 in case of twins/triplets).',
        detailOr: 'ଜନ୍ମରୁ ୧୦ ବର୍ଷ ବୟସ ମଧ୍ୟରେ ଖାତା ଖୋଲିପାରିବେ (ପରିବାରରେ ସର୍ବାଧିକ ୨ କନ୍ୟା ସନ୍ତାନ)।',
      },
      {
        id: 'deposit-flex',
        labelEn: 'Minimum deposit ₹250/year; maximum ₹1.50 lakh/year',
        labelOr: 'ବାର୍ଷିକ ସର୍ବନିମ୍ନ ₹250 ରୁ ସର୍ବାଧିକ ₹1.50 ଲକ୍ଷ ଜମା',
        detailEn: 'No income ceiling; open to all resident Indian families across rural and urban areas.',
        detailOr: 'କୌଣସି ଆୟ ସୀମା ନାହିଁ; ଗ୍ରାମୀଣ ଓ ସହରୀ ସମସ୍ତ ଭାରତୀୟ ପରିବାର ଯୋଗ୍ୟ।',
      },
    ],
    eligibilityRules: {
      requiresGirlChildUnder10: true,
    },
    requiredDocuments: [
      {
        id: 'birth-cert',
        nameEn: 'Birth Certificate of the Girl Child',
        nameOr: 'କନ୍ୟା ସନ୍ତାନର ଜନ୍ମ ପ୍ରମାଣପତ୍ର',
        mandatory: true,
        noteEn: 'Issued by hospital or municipal/panchayat registrar.',
        noteOr: 'ଡାକ୍ତରଖାନା କିମ୍ବା ପଞ୍ଚାୟତ/ପୌରସଂସ୍ଥା ଦ୍ୱାରା ଜାରି।',
      },
      {
        id: 'aadhaar',
        nameEn: 'Parent / Guardian Aadhaar & PAN Card',
        nameOr: 'ପିତାମାତାଙ୍କ ଆଧାର ଓ ପ୍ୟାନ୍ କାର୍ଡ',
        mandatory: true,
        noteEn: 'Identity and address proof for account holder.',
        noteOr: 'ପରିଚୟ ଓ ଠିକଣା ପ୍ରମାଣ ପାଇଁ।',
      },
      {
        id: 'photos',
        nameEn: '2 Passport Photographs of Parent & Girl Child',
        nameOr: 'ପିତାମାତା ଓ କନ୍ୟା ସନ୍ତାନର ୨ଟି ଫଟୋ',
        mandatory: true,
        noteEn: 'Submitted with SSY Account Opening Form.',
        noteOr: 'SSY ଖାତା ଖୋଲିବା ଫର୍ମ ସହ ଦାଖଲ ହେବ।',
      },
    ],
    applicationStepsEn: [
      'Review official interest rates and rules on nsiindia.gov.in or India Post.',
      'Visit your nearest Post Office or authorized public/private bank branch with the girl child’s Birth Certificate.',
      'Fill out the SSY-1 Account Opening Form and deposit at least ₹250 via cash, cheque, or UPI.',
      'Receive the SSY Passbook and deposit conveniently each year (including online via IPPB app).',
    ],
    applicationStepsOr: [
      'nsiindia.gov.in କିମ୍ବା India Post ରେ ସୁଧହାର ଓ ନିୟମାବଳୀ ଦେଖନ୍ତୁ।',
      'କନ୍ୟା ସନ୍ତାନର ଜନ୍ମ ପ୍ରମାଣପତ୍ର ଓ ଆଧାର ନେଇ ନିକଟସ୍ଥ ଡାକଘର କିମ୍ବା ବ୍ୟାଙ୍କକୁ ଯାଆନ୍ତୁ।',
      'SSY-1 ଫର୍ମ ପୂରଣ କରି ସର୍ବନିମ୍ନ ₹250 ଜମା କରି ଖାତା ଖୋଲନ୍ତୁ।',
      'ପାସବୁକ୍ ସଂଗ୍ରହ କରନ୍ତୁ ଏବଂ ପ୍ରତିବର୍ଷ ସୁବିଧା ଅନୁସାରେ ଜମା କରନ୍ତୁ।',
    ],
    officialPortalUrl: 'https://www.nsiindia.gov.in/',
    portalLabelEn: 'View Official NSI / SSY Portal',
    portalLabelOr: 'NSI / SSY ସରକାରୀ ପୋର୍ଟାଲ୍ ଖୋଲନ୍ତୁ',
  },
  {
    id: 'mgnrega-odisha',
    code: 'MGNREGA',
    nameEn: 'MGNREGA Rural Wage Employment Guarantee',
    nameOr: 'ମନରେଗା (MGNREGA) ୧୦୦ ଦିନ ଗ୍ରାମୀଣ କର୍ମନିଯୁକ୍ତି',
    shortBenefitEn: '100 days guaranteed unskilled manual wage work per rural household per financial year',
    shortBenefitOr: 'ପ୍ରତ୍ୟେକ ଗ୍ରାମୀଣ ପରିବାରକୁ ବର୍ଷକୁ ୧୦୦ ଦିନର ନିଶ୍ଚିତ ମଜୁରୀ କାମ',
    benefitAmountLabel: '100 Days Wage Work',
    governmentLevel: 'central',
    category: 'livelihood',
    ministryEn: 'Ministry of Rural Development',
    ministryOr: 'ଗ୍ରାମ୍ୟ ଉନ୍ନୟନ ମନ୍ତ୍ରଣାଳୟ',
    helplineNumber: '1800-345-6768',
    summaryEn:
      'Legal guarantee providing at least 100 days of wage employment (up to 150–200 days in drought-prone/migration blocks of Odisha) within 5 km of the village with wages paid directly to bank/post office accounts within 15 days.',
    summaryOr:
      'ଗ୍ରାମାଞ୍ଚଳର ପ୍ରତ୍ୟେକ ଇଚ୍ଛୁକ ପରିବାରକୁ ଗାଁର ୫ କି.ମି. ମଧ୍ୟରେ ବର୍ଷକୁ ୧୦୦ ଦିନର ନିଶ୍ଚିତ କାମ ଓ ୧୫ ଦିନ ମଧ୍ୟରେ ସିଧାସଳଖ ବ୍ୟାଙ୍କ ଖାତାରେ ମଜୁରୀ ପ୍ରଦାନ।',
    eligibilityCriteria: [
      {
        id: 'rural-adult',
        labelEn: 'Adult member (18+) of a rural household willing to do unskilled manual work',
        labelOr: '୧୮+ ବୟସ୍କ ଗ୍ରାମୀଣ ନାଗରିକ ଯିଏ ଶାରୀରିକ କାମ କରିବାକୁ ଇଚ୍ଛୁକ',
        detailEn: 'Any rural resident household can apply for a free Job Card at the Gram Panchayat.',
        detailOr: 'ଯେକୌଣସି ଗ୍ରାମୀଣ ପରିବାର ଗ୍ରାମ ପଞ୍ଚାୟତରେ ମାଗଣା ଜବ୍ କାର୍ଡ ପାଇଁ ଆବେଦନ କରିପାରିବେ।',
      },
      {
        id: 'work-demand',
        labelEn: 'Employment provided within 15 days of work demand (or unemployment allowance)',
        labelOr: 'କାମ ମାଗିବାର ୧୫ ଦିନ ମଧ୍ୟରେ କାମ ନମିଳିଲେ ବେକାରୀ ଭତ୍ତା',
        detailEn: 'At least one-third of beneficiaries must be women; equal wages for men and women.',
        detailOr: 'ମହିଳା ଓ ପୁରୁଷଙ୍କ ପାଇଁ ସମାନ ମଜୁରୀ।',
      },
    ],
    eligibilityRules: {
      minAge: 18,
      residences: ['rural'],
      occupations: ['farmer', 'landless_agri_worker', 'artisan_worker', 'unemployed', 'homemaker'],
    },
    requiredDocuments: [
      {
        id: 'aadhaar',
        nameEn: 'Aadhaar Card of Adult Household Members',
        nameOr: 'ପରିବାରର ବୟସ୍କ ସଦସ୍ୟଙ୍କ ଆଧାର କାର୍ଡ',
        mandatory: true,
        noteEn: 'Required for Aadhaar-Based Payment System (ABPS).',
        noteOr: 'ABPS ମାଧ୍ୟମରେ ସିଧାସଳଖ ମଜୁରୀ ପାଇବା ପାଇଁ।',
      },
      {
        id: 'bank-passbook',
        nameEn: 'Bank or Post Office Account Passbook',
        nameOr: 'ବ୍ୟାଙ୍କ କିମ୍ବା ପୋଷ୍ଟ ଅଫିସ୍ ପାସବୁକ୍',
        mandatory: true,
        noteEn: 'Must be Aadhaar-seeded for timely wage transfer.',
        noteOr: 'ଠିକ୍ ସମୟରେ ମଜୁରୀ ପାଇବା ପାଇଁ ଆଧାର ଲିଙ୍କ୍ ଜରୁରୀ।',
      },
      {
        id: 'photos',
        nameEn: 'Passport Photographs of Applying Household Members',
        nameOr: 'ଆବେଦନକାରୀ ସଦସ୍ୟଙ୍କ ପାସପୋର୍ଟ ଫଟୋ',
        mandatory: true,
        noteEn: 'Affixed to the free Gram Panchayat Job Card.',
        noteOr: 'ଜବ୍ କାର୍ଡରେ ଲଗାଇବା ପାଇଁ।',
      },
    ],
    applicationStepsEn: [
      'Apply verbally or in writing to your Gram Panchayat / Gram Rozgar Sevak (GRS) for a Job Card.',
      'Receive your verified Job Card free of cost within 15 days.',
      'Submit a dated Work Demand application at the Panchayat to receive a work allocation slip.',
      'Verify attendance muster rolls and wage payments online on nrega.nic.in.',
    ],
    applicationStepsOr: [
      'ଜବ୍ କାର୍ଡ ପାଇଁ ଗ୍ରାମ ପଞ୍ଚାୟତ କିମ୍ବା ଗ୍ରାମ ରୋଜଗାର ସେବକ (GRS) ଙ୍କ ନିକଟରେ ଆବେଦନ କରନ୍ତୁ।',
      '୧୫ ଦିନ ମଧ୍ୟରେ ବିନା ମୂଲ୍ୟରେ ଆପଣଙ୍କ ଜବ୍ କାର୍ଡ ସଂଗ୍ରହ କରନ୍ତୁ।',
      'କାମ ପାଇଁ ପଞ୍ଚାୟତରେ ଲିଖିତ ଆବେଦନ କରି ରସିଦ୍ ରଖନ୍ତୁ।',
      'nrega.nic.in ପୋର୍ଟାଲରେ ଆପଣଙ୍କ ଜବ୍ କାର୍ଡ ଓ ମଜୁରୀ ବିବରଣୀ ଯାଞ୍ଚ କରନ୍ତୁ।',
    ],
    officialPortalUrl: 'https://nrega.nic.in/',
    portalLabelEn: 'Check Job Card & Wages (MGNREGA)',
    portalLabelOr: 'MGNREGA ପୋର୍ଟାଲରେ ଜବ୍ କାର୍ଡ ଦେଖନ୍ତୁ',
  },
  {
    id: 'pmmvy-maternity',
    code: 'PMMVY',
    nameEn: 'Pradhan Mantri Matru Vandana Yojana (PMMVY)',
    nameOr: 'ପ୍ରଧାନମନ୍ତ୍ରୀ ମାତୃ ବନ୍ଦନା ଯୋଜନା (PMMVY)',
    shortBenefitEn: '₹5,000 for first child + ₹6,000 for second girl child directly to mother’s bank account',
    shortBenefitOr: 'ପ୍ରଥମ ସନ୍ତାନ ପାଇଁ ₹5,000 ଓ ଦ୍ୱିତୀୟ କନ୍ୟା ସନ୍ତାନ ପାଇଁ ₹6,000 ମାତୃତ୍ୱ ସହାୟତା',
    benefitAmountLabel: '₹5,000 – ₹6,000',
    governmentLevel: 'central',
    category: 'women_family',
    ministryEn: 'Ministry of Women & Child Development',
    ministryOr: 'ମହିଳା ଓ ଶିଶୁ ବିକାଶ ମନ୍ତ୍ରଣାଳୟ',
    helplineNumber: '14408',
    summaryEn:
      'Maternity cash benefit supporting nutrition, rest, and safe institutional delivery for pregnant and lactating women from economically and socially vulnerable families.',
    summaryOr:
      'ଗର୍ଭବତୀ ଓ ପ୍ରସୂତି ମହିଳାଙ୍କ ପୁଷ୍ଟି, ବିଶ୍ରାମ ଓ ନିରାପଦ ପ୍ରସବ ପାଇଁ ସିଧାସଳଖ ବ୍ୟାଙ୍କ ଖାତାରେ ମାତୃତ୍ୱ ଆର୍ଥିକ ସହାୟତା।',
    eligibilityCriteria: [
      {
        id: 'pregnant-lactating',
        labelEn: 'Pregnant or lactating woman (19+ years) from eligible low-income/SC-ST/BPL/MGNREGA family',
        labelOr: '୧୯+ ବର୍ଷର ଗର୍ଭବତୀ କିମ୍ବା ପ୍ରସୂତି ମହିଳା (ଆୟ ₹8 ଲକ୍ଷରୁ କମ୍ / SC-ST / BPL)',
        detailEn: 'Covers first living child (₹5,000 in 2 installments) and second child if girl (₹6,000 lump sum).',
        detailOr: 'ପ୍ରଥମ ଜୀବିତ ସନ୍ତାନ ପାଇଁ ₹5,000 (୨ କିସ୍ତି) ଓ ଦ୍ୱିତୀୟ ସନ୍ତାନ କନ୍ୟା ହେଲେ ₹6,000।',
      },
      {
        id: 'mcp-card',
        labelEn: 'Early pregnancy registration at Anganwadi / Health Centre (MCP Card)',
        labelOr: 'ଅଙ୍ଗନୱାଡ଼ି / ସ୍ୱାସ୍ଥ୍ୟକେନ୍ଦ୍ରରେ MCP କାର୍ଡ ପଞ୍ଜୀକରଣ',
        detailEn: 'Requires at least one antenatal check-up (ANC) and child birth/immunization registration.',
        detailOr: 'ଅତି କମରେ ଗୋଟିଏ ପ୍ରସବ-ପୂର୍ବ ପରୀକ୍ଷା (ANC) ଓ ଟିକାକରଣ ପଞ୍ଜୀକରଣ ଆବଶ୍ୟକ।',
      },
    ],
    eligibilityRules: {
      minAge: 19,
      maxAge: 48,
      genders: ['female'],
      requiresPregnantOrLactating: true,
      maxIncomeBracket: '2_5l_to_5l',
    },
    requiredDocuments: [
      {
        id: 'mcp-card',
        nameEn: 'Mother & Child Protection (MCP) Card',
        nameOr: 'ମାତୃ ଓ ଶିଶୁ ସୁରକ୍ଷା (MCP) କାର୍ଡ',
        mandatory: true,
        noteEn: 'Issued free by Anganwadi Worker / ASHA / ANM.',
        noteOr: 'ଅଙ୍ଗନୱାଡ଼ି / ଆଶା କର୍ମୀଙ୍କ ଦ୍ୱାରା ମାଗଣାରେ ମିଳେ।',
      },
      {
        id: 'aadhaar',
        nameEn: 'Mother’s Aadhaar Card',
        nameOr: 'ମାଆଙ୍କ ଆଧାର କାର୍ଡ',
        mandatory: true,
        noteEn: 'Must be linked with DBT bank account.',
        noteOr: 'DBT ବ୍ୟାଙ୍କ ଖାତା ସହ ଲିଙ୍କ୍ ଥିବା ଦରକାର।',
      },
      {
        id: 'eligibility-proof',
        nameEn: 'Ration Card / BPL / SC-ST / MGNREGA / e-Shram / Income Proof',
        nameOr: 'ରାସନ୍ / BPL / SC-ST / ମନରେଗା / ଇ-ଶ୍ରମ / ଆୟ ପ୍ରମାଣ',
        mandatory: true,
        noteEn: 'Any one notified vulnerability/income document is accepted.',
        noteOr: 'ଯେକୌଣସି ଗୋଟିଏ ଯୋଗ୍ୟତା ପ୍ରମାଣପତ୍ର ଚଳିବ।',
      },
      {
        id: 'bank-passbook',
        nameEn: 'Mother’s Individual Bank / Post Office Passbook (DBT)',
        nameOr: 'ମାଆଙ୍କ ନିଜସ୍ୱ ବ୍ୟାଙ୍କ / ପୋଷ୍ଟ ଅଫିସ୍ ପାସବୁକ୍',
        mandatory: true,
        noteEn: 'Benefits transfer strictly to the mother’s account.',
        noteOr: 'ଟଙ୍କା କେବଳ ମାଆଙ୍କ ଖାତାକୁ ଆସେ।',
      },
    ],
    applicationStepsEn: [
      'Register pregnancy early with your local Anganwadi Worker or ASHA to obtain an MCP Card.',
      'Apply online via Citizen Login on pmmvy.wcd.gov.in or ask your Anganwadi Worker to submit.',
      'Upload MCP Card, Aadhaar, eligibility proof, and DBT bank details.',
      'Track installment release after ANC check-up and child immunization.',
    ],
    applicationStepsOr: [
      'ସ୍ଥାନୀୟ ଅଙ୍ଗନୱାଡ଼ି କିମ୍ବା ଆଶା ଦିଦିଙ୍କ ନିକଟରେ ଗର୍ଭଧାରଣ ପଞ୍ଜୀକରଣ କରି MCP କାର୍ଡ ନିଅନ୍ତୁ।',
      'pmmvy.wcd.gov.in ରେ Citizen Login ମାଧ୍ୟମରେ କିମ୍ବା ଅଙ୍ଗନୱାଡ଼ି କେନ୍ଦ୍ରରେ ଆବେଦନ କରନ୍ତୁ।',
      'MCP କାର୍ଡ, ଆଧାର, ଯୋଗ୍ୟତା ପ୍ରମାଣ ଓ ବ୍ୟାଙ୍କ ତଥ୍ୟ ଅପଲୋଡ୍ କରନ୍ତୁ।',
      'ANC ପରୀକ୍ଷା ଓ ଟିକାକରଣ ପରେ ପୋର୍ଟାଲରେ କିସ୍ତି ସ୍ଥିତି ଯାଞ୍ଚ କରନ୍ତୁ।',
    ],
    officialPortalUrl: 'https://pmmvy.wcd.gov.in/',
    portalLabelEn: 'Apply on Official PMMVY Portal',
    portalLabelOr: 'PMMVY ପୋର୍ଟାଲରେ ଆବେଦନ କରନ୍ତୁ',
  },
];

/**
 * Deterministic, transparent eligibility matcher evaluating a citizen profile against
 * any welfare scheme's eligibility rules.
 */
export function evaluateSchemeEligibility(
  scheme: GovernmentScheme,
  profile: CitizenEligibilityProfile
): SchemeMatchResult {
  const rules = scheme.eligibilityRules;
  const checks: SchemeCriterionEvaluation[] = [];

  if (typeof rules.minAge === 'number' || typeof rules.maxAge === 'number') {
    const min = rules.minAge ?? 0;
    const max = rules.maxAge ?? 120;
    const ok = profile.age >= min && profile.age <= max;
    checks.push({
      labelEn: `Age requirement (${rules.minAge ?? 0}${rules.maxAge ? `–${rules.maxAge}` : '+'} yrs)`,
      labelOr: `ବୟସ ଯୋଗ୍ୟତା (${rules.minAge ?? 0}${rules.maxAge ? `–${rules.maxAge}` : '+'} ବର୍ଷ)`,
      status: ok ? 'matched' : 'unmatched',
      reasonEn: ok
        ? `Your age (${profile.age}) fits within the eligible bracket.`
        : `Your age (${profile.age}) is outside the ${min}${rules.maxAge ? `–${max}` : '+'} years requirement.`,
      reasonOr: ok
        ? `ଆପଣଙ୍କ ବୟସ (${profile.age}) ଯୋଗ୍ୟ ସୀମା ମଧ୍ୟରେ ଅଛି।`
        : `ଆପଣଙ୍କ ବୟସ (${profile.age}) ଆବଶ୍ୟକୀୟ ବୟସ ସୀମା ବାହାରେ ଅଛି।`,
    });
  }

  if (rules.genders && rules.genders.length > 0) {
    const ok = rules.genders.includes(profile.gender);
    checks.push({
      labelEn: 'Beneficiary gender criteria',
      labelOr: 'ହିତାଧିକାରୀ ଲିଙ୍ଗ ଯୋଗ୍ୟତା',
      status: ok ? 'matched' : 'unmatched',
      reasonEn: ok
        ? 'Matches program target beneficiary profile.'
        : 'This welfare program is designated specifically for women beneficiaries.',
      reasonOr: ok
        ? 'ଯୋଜନାର ଲକ୍ଷ୍ୟ ହିତାଧିକାରୀଙ୍କ ସହ ମେଳ ଖାଉଛି।'
        : 'ଏହି ଯୋଜନା କେବଳ ମହିଳା ହିତାଧିକାରୀଙ୍କ ପାଇଁ ଉଦ୍ଦିଷ୍ଟ।',
    });
  }

  if (rules.occupations && rules.occupations.length > 0) {
    const ok = rules.occupations.includes(profile.occupation);
    checks.push({
      labelEn: 'Occupation / household livelihood match',
      labelOr: 'ବୃତ୍ତି / ଜୀବିକା ଯୋଗ୍ୟତା',
      status: ok ? 'matched' : 'unmatched',
      reasonEn: ok
        ? 'Your occupation aligns directly with this scheme.'
        : 'This scheme targets a different primary occupation group.',
      reasonOr: ok
        ? 'ଆପଣଙ୍କ ବୃତ୍ତି ଏହି ଯୋଜନା ପାଇଁ ଉପଯୁକ୍ତ।'
        : 'ଏହି ଯୋଜନା ଅନ୍ୟ ଏକ ବୃତ୍ତି ବର୍ଗ ପାଇଁ ଉଦ୍ଦିଷ୍ଟ।',
    });
  }

  if (rules.residences && rules.residences.length > 0) {
    const ok = rules.residences.includes(profile.residence);
    checks.push({
      labelEn: 'Rural / Urban area criteria',
      labelOr: 'ଗ୍ରାମୀଣ / ସହରୀ ଅଞ୍ଚଳ ଯୋଗ୍ୟତା',
      status: ok ? 'matched' : 'unmatched',
      reasonEn: ok
        ? `Available in ${profile.residence === 'rural' ? 'Rural' : 'Urban'} areas.`
        : 'Designed primarily for Rural Gram Panchayat households.',
      reasonOr: ok
        ? `${profile.residence === 'rural' ? 'ଗ୍ରାମୀଣ' : 'ସହରୀ'} ଅଞ୍ଚଳ ପାଇଁ ଉପଲବ୍ଧ।`
        : 'ଏହା ମୁଖ୍ୟତଃ ଗ୍ରାମୀଣ ପଞ୍ଚାୟତ ପରିବାର ପାଇଁ ଉଦ୍ଦିଷ୍ଟ।',
    });
  }

  if (rules.maxIncomeBracket) {
    const ok = INCOME_RANK[profile.incomeBracket] <= INCOME_RANK[rules.maxIncomeBracket];
    checks.push({
      labelEn: 'Annual household income limit',
      labelOr: 'ପରିବାରର ବାର୍ଷିକ ଆୟ ସୀମା',
      status: ok ? 'matched' : 'unmatched',
      reasonEn: ok
        ? 'Household income falls within the eligible ceiling.'
        : 'Reported household income exceeds the scheme ceiling (verify exceptions such as 70+ health cover).',
      reasonOr: ok
        ? 'ପରିବାରର ଆୟ ଯୋଜନାର ସୀମା ମଧ୍ୟରେ ଅଛି।'
        : 'ଆୟ ଯୋଜନାର ସୀମାଠାରୁ ଅଧିକ ଅଛି।',
    });
  }

  if (rules.excludesIncomeTaxPayer) {
    const ok = !profile.isIncomeTaxPayer;
    checks.push({
      labelEn: 'Non-income-tax-payer declaration',
      labelOr: 'ଆୟକରଦାତା ନୁହନ୍ତି ଘୋଷଣା',
      status: ok ? 'matched' : 'unmatched',
      reasonEn: ok
        ? 'Non-taxpayer status satisfies exclusion rules.'
        : 'Income tax payers are excluded from this subsidy/DBT program.',
      reasonOr: ok
        ? 'ଆୟକରଦାତା ନଥିବାରୁ ଯୋଗ୍ୟ।'
        : 'ଆୟକରଦାତା ଏହି ଯୋଜନା ପାଇଁ ଯୋଗ୍ୟ ନୁହନ୍ତି।',
    });
  }

  if (rules.requiresLandOwnership) {
    const ok = profile.ownsAgriculturalLand;
    checks.push({
      labelEn: 'Cultivable agricultural landholding (RoR)',
      labelOr: 'ଚାଷଯୋଗ୍ୟ ଜମି ପଟ୍ଟା (RoR)',
      status: ok ? 'matched' : 'unmatched',
      reasonEn: ok
        ? 'Landholding status verified on profile.'
        : 'Requires recorded agricultural land in family name (check CM-KISAN Landless category instead).',
      reasonOr: ok
        ? 'ଚାଷଜମି ଥିବା ତଥ୍ୟ ମେଳ ଖାଉଛି।'
        : 'ନିଜ ନାମରେ ଚାଷଜମି ଆବଶ୍ୟକ (ଭୂମିହୀନ ହେଲେ CM-KISAN ଦେଖନ୍ତୁ)।',
    });
  }

  if (rules.prefersBplOrRationCard) {
    const isSenior70Health = scheme.id === 'ayushman-gjay' && profile.age >= 70;
    const ok = profile.hasRationCardOrBpl || isSenior70Health;
    checks.push({
      labelEn: 'NFSA / SFSS Ration Card or BPL priority',
      labelOr: 'ରାସନ୍ କାର୍ଡ (NFSA / SFSS) କିମ୍ବା BPL ଅଗ୍ରାଧିକାର',
      status: ok ? 'matched' : 'verify',
      reasonEn: isSenior70Health
        ? 'Eligible under 70+ Ayushman Vaya Vandana regardless of Ration Card.'
        : ok
          ? 'Ration Card / BPL status strengthens instant verification.'
          : 'Confirm Ration Card / SECC / Awaas+ list status with helpdesk.',
      reasonOr: isSenior70Health
        ? '୭୦+ ବରିଷ୍ଠ ନାଗରିକ ଭାବେ ରାସନ୍ କାର୍ଡ ବିନା ଯୋଗ୍ୟ।'
        : ok
          ? 'ରାସନ୍ କାର୍ଡ / BPL ଥିବାରୁ ତୁରନ୍ତ ଯାଞ୍ଚ ସମ୍ଭବ।'
          : 'ରାସନ୍ କାର୍ଡ କିମ୍ବା SECC ତାଲିକା ହେଲ୍ପଡେସ୍କରେ ଯାଞ୍ଚ କରନ୍ତୁ।',
    });
  }

  if (rules.requiresGirlChildUnder10) {
    const ok = profile.hasGirlChildUnder10;
    checks.push({
      labelEn: 'Girl child below 10 years in household',
      labelOr: 'ପରିବାରରେ ୧୦ ବର୍ଷରୁ କମ୍ କନ୍ୟା ସନ୍ତାନ',
      status: ok ? 'matched' : 'unmatched',
      reasonEn: ok
        ? 'Eligible to open SSY account immediately.'
        : 'Only parents/guardians of a girl child under 10 years can open a new SSY account.',
      reasonOr: ok
        ? 'ତୁରନ୍ତ SSY ଖାତା ଖୋଲିପାରିବେ।'
        : 'କେବଳ ୧୦ ବର୍ଷରୁ କମ୍ କନ୍ୟା ସନ୍ତାନଙ୍କ ପାଇଁ ନୂଆ SSY ଖାତା ଖୋଲାଯାଇପାରିବ।',
    });
  }

  if (rules.requiresPregnantOrLactating) {
    const ok = profile.isPregnantOrLactating;
    checks.push({
      labelEn: 'Pregnant or lactating mother status',
      labelOr: 'ଗର୍ଭବତୀ କିମ୍ବା ପ୍ରସୂତି ମହିଳା',
      status: ok ? 'matched' : 'unmatched',
      reasonEn: ok
        ? 'Eligible for PMMVY maternity cash assistance.'
        : 'Applies specifically to currently pregnant or lactating mothers.',
      reasonOr: ok
        ? 'PMMVY ମାତୃତ୍ୱ ସହାୟତା ପାଇଁ ଯୋଗ୍ୟ।'
        : 'କେବଳ ଗର୍ଭବତୀ କିମ୍ବା ପ୍ରସୂତି ମହିଳାଙ୍କ ପାଇଁ ପ୍ରଯୁଜ୍ୟ।',
    });
  }

  if (rules.requiresWidowOrPwDOrSenior) {
    const ok = profile.age >= 60 || profile.isWidowOrPwD;
    checks.push({
      labelEn: 'Senior (60+), Widow, or Person with Disability (40%+)',
      labelOr: 'ବୟସ୍କ (୬୦+), ବିଧବା କିମ୍ବା ଦିବ୍ୟାଙ୍ଗ (୪୦%+)',
      status: ok ? 'matched' : 'unmatched',
      reasonEn: ok
        ? 'Meets Madhu Babu Pension beneficiary category.'
        : 'Requires age 60+, widow status, or certified disability (40%+).',
      reasonOr: ok
        ? 'ମଧୁବାବୁ ପେନସନ୍ ବର୍ଗ ସହ ମେଳ ଖାଉଛି।'
        : '୬୦+ ବୟସ, ବିଧବା କିମ୍ବା ଦିବ୍ୟାଙ୍ଗ ପ୍ରମାଣ ଆବଶ୍ୟକ।',
    });
  }

  const totalChecks = Math.max(1, checks.length);
  const matchedCount = checks.filter((c) => c.status === 'matched').length;
  const unmatchedCount = checks.filter((c) => c.status === 'unmatched').length;
  const verifyCount = checks.filter((c) => c.status === 'verify').length;

  const weightedScore =
    ((matchedCount + verifyCount * 0.5) / totalChecks) * 100;
  const matchPercent = Math.round(weightedScore);

  let verdict: SchemeMatchResult['verdict'] = 'NOT_MATCHED';
  if (unmatchedCount === 0 && verifyCount === 0) {
    verdict = 'LIKELY_ELIGIBLE';
  } else if (unmatchedCount === 0 && verifyCount > 0) {
    verdict = 'NEEDS_VERIFICATION';
  } else if (matchPercent >= 65 && unmatchedCount === 1 && !rules.requiresGirlChildUnder10 && !rules.requiresPregnantOrLactating && !rules.genders?.length) {
    verdict = 'NEEDS_VERIFICATION';
  }

  return {
    schemeId: scheme.id,
    verdict,
    matchPercent,
    matchedCount,
    totalChecks,
    checks,
  };
}
