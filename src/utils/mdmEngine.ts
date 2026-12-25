import * as XLSX from 'xlsx-js-style';

/* -------------------------------------------------------------------------- */
/* CORE TYPES & CONSTANTS (4-SECTION ODISHA PM POSHAN / MDM ENGINE)           */
/* -------------------------------------------------------------------------- */

export type MdmSectionId = 'balVatika' | 'primary' | 'upperPrimary' | 'secondary';

export const MDM_SECTIONS: Array<{
  id: MdmSectionId;
  labelEn: string;
  shortEn: string;
  labelOr: string;
  shortOr: string;
  mdcfLabelEn: string;
}> = [
  {
    id: 'balVatika',
    labelEn: 'Bal Vatika',
    shortEn: 'Bal Vatika',
    labelOr: 'ବାଲ୍ ବାଟିକା',
    shortOr: 'ବାଲ୍ ବାଟିକା',
    mdcfLabelEn: 'Bal Vatika',
  },
  {
    id: 'primary',
    labelEn: 'Primary (Classes I–V)',
    shortEn: 'Primary (I–V)',
    labelOr: 'ପ୍ରାଥମିକ (I–V)',
    shortOr: 'I–V',
    mdcfLabelEn: 'Primary (I–V)',
  },
  {
    id: 'upperPrimary',
    labelEn: 'Upper Primary (Classes VI–VIII)',
    shortEn: 'Upper Pry (VI–VIII)',
    labelOr: 'ଉଚ୍ଚ ପ୍ରାଥମିକ (VI–VIII)',
    shortOr: 'VI–VIII',
    mdcfLabelEn: 'Upper Primary (VI–VIII)',
  },
  {
    id: 'secondary',
    labelEn: 'Secondary (Classes IX–X)',
    shortEn: 'Secondary (IX–X)',
    labelOr: 'ମାଧ୍ୟମିକ (IX–X)',
    shortOr: 'IX–X',
    mdcfLabelEn: 'High School (IX–X)',
  },
];

export const MONTH_NAMES_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const MONTH_NAMES_OR = [
  'ଜାନୁଆରୀ',
  'ଫେବୃଆରୀ',
  'ମାର୍ଚ୍ଚ',
  'ଅପ୍ରେଲ',
  'ମଇ',
  'ଜୁନ୍',
  'ଜୁଲାଇ',
  'ଅଗଷ୍ଟ',
  'ସେପ୍ଟେମ୍ବର',
  'ଅକ୍ଟୋବର',
  'ନଭେମ୍ବର',
  'ଡିସେମ୍ବର',
];

export const DAY_NAMES_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_NAMES_SHORT_OR = ['ରବି', 'ସୋମ', 'ମଙ୍ଗଳ', 'ବୁଧ', 'ଗୁରୁ', 'ଶୁକ୍ର', 'ଶନି'];
export const DAY_NAMES_FULL_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
export const DAY_NAMES_FULL_OR = [
  'ରବିବାର',
  'ସୋମବାର',
  'ମଙ୍ଗଳବାର',
  'ବୁଧବାର',
  'ଗୁରୁବାର',
  'ଶୁକ୍ରବାର',
  'ଶନିବାର',
];

export interface SectionNormConfig {
  riceG: number;
  dalG: number;
  soyaG: number;
  eggPcs: number;
  oilMl: number;
  vegG: number;
  fuelRs: number;
  laddooPcs: number;
  cookingCostPerStudentRs: number;
}

export interface MdmUnitRates {
  dalPerKg: number;
  soyaPerKg: number;
  eggPerPiece: number;
  oilPerLitre: number;
  vegPerKg: number;
  laddooIngredientPerPiece: number;
  laddooCchPerPiece: number;
}

export const SECTION_NORMS: Record<MdmSectionId, SectionNormConfig> = {
  balVatika: {
    riceG: 100,
    dalG: 25,
    soyaG: 12,
    eggPcs: 1,
    oilMl: 5,
    vegG: 60,
    fuelRs: 0.5,
    laddooPcs: 1,
    cookingCostPerStudentRs: 11.15,
  },
  primary: {
    riceG: 100,
    dalG: 25,
    soyaG: 12,
    eggPcs: 1,
    oilMl: 5,
    vegG: 60,
    fuelRs: 0.5,
    laddooPcs: 1,
    cookingCostPerStudentRs: 11.15,
  },
  upperPrimary: {
    riceG: 150,
    dalG: 30,
    soyaG: 25,
    eggPcs: 1,
    oilMl: 7.5,
    vegG: 100,
    fuelRs: 1.0,
    laddooPcs: 1,
    cookingCostPerStudentRs: 14.74,
  },
  secondary: {
    riceG: 200,
    dalG: 30,
    soyaG: 25,
    eggPcs: 1,
    oilMl: 7.5,
    vegG: 100,
    fuelRs: 1.0,
    laddooPcs: 1,
    cookingCostPerStudentRs: 14.74,
  },
};

export const DEFAULT_UNIT_RATES: MdmUnitRates = {
  dalPerKg: 120,
  soyaPerKg: 110,
  eggPerPiece: 5.5,
  oilPerLitre: 150,
  vegPerKg: 50,
  laddooIngredientPerPiece: 3.24,
  laddooCchPerPiece: 0.26,
};

export const DEFAULT_ENABLED_SECTIONS: Record<MdmSectionId, boolean> = {
  balVatika: true,
  primary: true,
  upperPrimary: true,
  secondary: true,
};

export function cloneDefaultSectionNorms(): Record<MdmSectionId, SectionNormConfig> {
  return {
    balVatika: { ...SECTION_NORMS.balVatika },
    primary: { ...SECTION_NORMS.primary },
    upperPrimary: { ...SECTION_NORMS.upperPrimary },
    secondary: { ...SECTION_NORMS.secondary },
  };
}

export function getConfiguredMdmSections(state: MdmStoreState) {
  return MDM_SECTIONS.filter((s) => Boolean(state.enabledSections[s.id]));
}

export function getEnabledSections(state: MdmStoreState) {
  const active = getConfiguredMdmSections(state);
  return active.length > 0 ? active : [MDM_SECTIONS[1]];
}

export interface LaddooIngredientSpec {
  id: string;
  nameEn: string;
  nameOr: string;
  gramsPerPiece: number;
  costPerPieceRs: number;
}

// Per 1 piece = 34.04g, ₹3.24 ingredients (+ ₹0.26 CCH = ₹3.50 total)
export const LADDOO_INGREDIENT_SPECS: LaddooIngredientSpec[] = [
  { id: 'ragi', nameEn: 'Ragi Flour (Mandia)', nameOr: 'ମାଣ୍ଡିଆ ଚୂନା (Ragi)', gramsPerPiece: 12, costPerPieceRs: 1.8 },
  { id: 'wheat', nameEn: 'Wheat Flour (Atta)', nameOr: 'ଗହମ ଅଟା (Wheat)', gramsPerPiece: 12, costPerPieceRs: 0.5 },
  { id: 'sesame', nameEn: 'Sesame Seeds (Til)', nameOr: 'ରାଶି (Sesame)', gramsPerPiece: 1, costPerPieceRs: 0.14 },
  { id: 'sugar', nameEn: 'Sugar', nameOr: 'ଚିନି (Sugar)', gramsPerPiece: 6, costPerPieceRs: 0.27 },
  { id: 'oil', nameEn: 'Refined Oil', nameOr: 'ରିଫାଇନ୍ ତେଲ', gramsPerPiece: 2, costPerPieceRs: 0.32 },
  { id: 'groundnuts', nameEn: 'Groundnuts (Peanuts)', nameOr: 'ଚିନାବାଦାମ', gramsPerPiece: 1, costPerPieceRs: 0.15 },
  { id: 'cardamom', nameEn: 'Cardamom Powder (Elaichi)', nameOr: 'ଗୁଜୁରାତି ଗୁଣ୍ଡ', gramsPerPiece: 0.04, costPerPieceRs: 0.06 },
];

export const PRIMARY_RICE_ALLOCATION = {
  balVatika: 0.05,
  primary: 0.25,
  upperPrimary: 0.7,
} as const;

export interface EnrolmentBreakdown {
  scBoys: number;
  scGirls: number;
  stBoys: number;
  stGirls: number;
  othersBoys: number;
  othersGirls: number;
}

export interface MdmFundInput {
  openingRs: number;
  receivedRs: number;
}

export interface MdmRiceStockConfig {
  // Opening balances per section (kg)
  openingKg: Record<MdmSectionId, number>;
  // Primary/UP pooled receipt (automatically split 5% BV / 25% Pri / 70% UP)
  primaryPoolReceivedKg: number;
  primaryPoolReceiptDate: string; // YYYY-MM-DD
  // Secondary separate receipt
  secondaryReceivedKg: number;
  secondaryReceiptDate: string; // YYYY-MM-DD
}

export interface LaddooProcurementInfo {
  procurementDate1: string;
  voucherNo1: string;
  procurementDate2: string;
  voucherNo2: string;
  supplierName: string;
  customEnrolledOverride: number | null; // null = auto-sync from Enrolment Matrix
}

export interface CchMember {
  id: string;
  name: string;
  gender: 'F' | 'M';
  category: 'SC' | 'ST' | 'OBC' | 'GEN';
  isBpl: boolean;
  paymentMode: 'Bank Transfer' | 'Cash';
  monthlyHonorariumRs: number;
  isTrained: boolean;
  bankAccountOrPhone: string;
}

export interface MdmSchoolProfile {
  schoolName: string;
  gramPanchayat: string;
  block: string;
  district: string;
  cluster: string;
  blockDistrict: string;
  udiseCode: string;
  month: number; // 1..12
  year: number;
  mdmBankAccountNo: string;
  hmName: string;
  hmPhone: string;
  smcChairpersonName: string;
  managementType: 'HM & SHG' | 'HM' | 'SHG';
}

export interface MdmPage2Details {
  mmeOpeningRs: number;
  mmeReceivedRs: number;
  mmeExpenditureRs: number;
  inspected: boolean;
  inspectorCategories: {
    stateOfficial: boolean;
    districtOfficial: boolean;
    beoAbeo: boolean;
    crcc: boolean;
    smcPri: boolean;
    others: boolean;
  };
  untowardIncident: boolean;
  untowardRemarks: string;
  waterFacilities: {
    multiTap: boolean;
    well: boolean;
    tubeWell: boolean;
    waterHarvesting: boolean;
    dysfunctionalTubeWell: boolean;
  };
  healthStatus: {
    ifaBoys: number;
    ifaGirls: number;
    rbskScreened: number;
    rbskReferred: number;
  };
  utilizationDates: {
    rationCostDate: string;
    cchRemunerationDate: string;
    ucSubmittedDate: string;
    utensilRequired: boolean;
    utensilRemark: string;
  };
}

export interface MdmDailyAttendanceRow {
  date: string; // YYYY-MM-DD
  dayOfMonth: number;
  dayOfWeek: number; // 0=Sun..6=Sat
  isHoliday: boolean;
  holidayLabel?: string;
  attendance: Record<MdmSectionId, number>;
}

export interface MdmSetupLockMeta {
  locked: boolean;
  schoolId: string;
  lockedByRole: string;
  lockedByName: string;
  lockedAt: string;
}

export interface MdmStoreState {
  profile: MdmSchoolProfile;
  enabledSections: Record<MdmSectionId, boolean>;
  sectionNorms: Record<MdmSectionId, SectionNormConfig>;
  rates: MdmUnitRates;
  enrolment: Record<MdmSectionId, EnrolmentBreakdown>;
  schoolDaysOverride: Record<MdmSectionId, number | null>;
  funds: Record<MdmSectionId, MdmFundInput>;
  riceStock: MdmRiceStockConfig;
  laddoo: LaddooProcurementInfo;
  cchList: CchMember[];
  page2: MdmPage2Details;
  days: MdmDailyAttendanceRow[];
  setupLock?: MdmSetupLockMeta;
}

/* -------------------------------------------------------------------------- */
/* COMPUTED OUTPUT TYPES                                                      */
/* -------------------------------------------------------------------------- */

export type MenuKind = 'holiday' | 'egg' | 'soya_laddoo' | 'dal_laddoo';

export interface SectionDayComputed {
  date: string;
  dayOfMonth: number;
  dayOfWeek: number;
  isHoliday: boolean;
  menuKind: MenuKind;
  menuLabelEn: string;
  menuLabelOr: string;
  present: number;
  riceKg: number;
  dalKg: number;
  dalCost: number;
  soyaKg: number;
  soyaCost: number;
  eggsCount: number;
  eggCost: number;
  oilLitre: number;
  oilCost: number;
  vegKg: number;
  vegCost: number;
  fuelCost: number;
  laddooCount: number;
  laddooIngredientCost: number;
  laddooCchCost: number;
  spicesCost: number;
  totalCookingCost: number;
}

export interface SectionMonthlySummary {
  sectionId: MdmSectionId;
  schoolDays: number;
  actualMdmDays: number;
  totalMealsServed: number;
  eggDays: number;
  soyaLaddooDays: number;
  dalLaddooDays: number;
  riceKg: number;
  dalKg: number;
  dalCost: number;
  soyaKg: number;
  soyaCost: number;
  eggsCount: number;
  eggCost: number;
  oilLitre: number;
  oilCost: number;
  vegKg: number;
  vegCost: number;
  fuelCost: number;
  laddooCount: number;
  laddooIngredientCost: number;
  laddooCchCost: number;
  spicesCost: number;
  totalCookingCost: number;
  dailyRows: SectionDayComputed[];
}

export interface LaddooIngredientComputed extends LaddooIngredientSpec {
  totalKg: number;
  totalCostRs: number;
}

export interface CchLaddooShare {
  id: string;
  name: string;
  bankAccountOrPhone: string;
  shareRs: number;
}

export interface LaddooSummary {
  laddooDaysCount: number;
  totalLaddoos: number;
  sectionLaddoos: Record<MdmSectionId, number>;
  totalWeightKg: number;
  totalIngredientCostRs: number;
  totalCchHonorariumRs: number;
  grandTotalLaddooCostRs: number;
  ingredients: LaddooIngredientComputed[];
  cchShares: CchLaddooShare[];
  totalEnrolledStudents: number;
}

export interface DailyRiceStockRow {
  date: string;
  dayOfMonth: number;
  dayOfWeek: number;
  isHoliday: boolean;
  openingKg: number;
  receivedKg: number;
  balVatikaUsedKg: number;
  primaryUsedKg: number;
  upperPrimaryUsedKg: number;
  totalUsedKg: number;
  closingKg: number;
}

export interface SecondaryRiceStockRow {
  date: string;
  dayOfMonth: number;
  dayOfWeek: number;
  isHoliday: boolean;
  openingKg: number;
  receivedKg: number;
  usedKg: number;
  closingKg: number;
}

export interface SectionRiceLedger {
  sectionId: MdmSectionId;
  openingKg: number;
  receivedKg: number;
  totalAvailableKg: number;
  consumedKg: number;
  closingKg: number;
}

export interface RiceStockSummary {
  bySection: Record<MdmSectionId, SectionRiceLedger>;
  primaryPool: {
    openingKg: number;
    receivedKg: number;
    allocationBalVatikaKg: number; // 5%
    allocationPrimaryKg: number; // 25%
    allocationUpperPrimaryKg: number; // 70%
    consumedKg: number;
    closingKg: number;
    dailyRows: DailyRiceStockRow[];
  };
  secondaryPool: {
    openingKg: number;
    receivedKg: number;
    consumedKg: number;
    closingKg: number;
    dailyRows: SecondaryRiceStockRow[];
  };
  grandTotal: {
    openingKg: number;
    receivedKg: number;
    totalAvailableKg: number;
    consumedKg: number;
    closingKg: number;
  };
}

export interface BeneficiaryMatrixRow {
  sectionId: MdmSectionId;
  enrolment: EnrolmentBreakdown & { totalBoys: number; totalGirls: number; grandTotal: number };
  beneficiaries: EnrolmentBreakdown & { totalBoys: number; totalGirls: number; grandTotal: number };
}

export interface FundLedgerRow {
  sectionId: MdmSectionId;
  openingRs: number;
  receivedRs: number;
  totalAvailableRs: number;
  expenditureRs: number;
  closingRs: number;
}

export interface MdmFullComputation {
  bySection: Record<MdmSectionId, SectionMonthlySummary>;
  combined: {
    schoolDays: number;
    actualMdmDays: number;
    totalMealsServed: number;
    riceKg: number;
    dalKg: number;
    dalCost: number;
    soyaKg: number;
    soyaCost: number;
    eggsCount: number;
    eggCost: number;
    oilLitre: number;
    oilCost: number;
    vegKg: number;
    vegCost: number;
    fuelCost: number;
    laddooCount: number;
    laddooIngredientCost: number;
    laddooCchCost: number;
    spicesCost: number;
    totalCookingCost: number;
  };
  laddoo: LaddooSummary;
  riceStock: RiceStockSummary;
  beneficiaryMatrix: BeneficiaryMatrixRow[];
  beneficiaryTotals: {
    enrolment: EnrolmentBreakdown & { totalBoys: number; totalGirls: number; grandTotal: number };
    beneficiaries: EnrolmentBreakdown & { totalBoys: number; totalGirls: number; grandTotal: number };
  };
  fundLedger: Record<MdmSectionId, FundLedgerRow>;
  fundGrandTotal: {
    openingRs: number;
    receivedRs: number;
    totalAvailableRs: number;
    expenditureRs: number;
    closingRs: number;
  };
  mmeClosingRs: number;
}

/* -------------------------------------------------------------------------- */
/* ROUNDING & MENU HELPERS                                                    */
/* -------------------------------------------------------------------------- */

export function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

export function round3(v: number): number {
  return Math.round((v + Number.EPSILON) * 1000) / 1000;
}

export function getMenuForDayOfWeek(dayOfWeek: number, isHoliday: boolean): {
  kind: MenuKind;
  labelEn: string;
  labelOr: string;
} {
  if (isHoliday || dayOfWeek === 0) {
    return {
      kind: 'holiday',
      labelEn: dayOfWeek === 0 ? 'Sunday (Holiday)' : 'Holiday / No Meal',
      labelOr: dayOfWeek === 0 ? 'ରବିବାର (ଛୁଟି)' : 'ଛୁଟି ଦିନ',
    };
  }
  if (dayOfWeek === 1 || dayOfWeek === 3 || dayOfWeek === 5) {
    return {
      kind: 'egg',
      labelEn: 'Rice & Egg Curry',
      labelOr: 'ଭାତ ଓ ଅଣ୍ଡା ତରକାରୀ',
    };
  }
  if (dayOfWeek === 2 || dayOfWeek === 6) {
    return {
      kind: 'soya_laddoo',
      labelEn: 'Rice, Soyabadi & Millet Laddoo',
      labelOr: 'ଭାତ, ସୋୟାବଡ଼ି ଓ ମାଣ୍ଡିଆ ଲଡ଼ୁ',
    };
  }
  // Thursday (4)
  return {
    kind: 'dal_laddoo',
    labelEn: 'Rice, Dalma & Millet Laddoo',
    labelOr: 'ଭାତ, ଡାଲମା ଓ ମାଣ୍ଡିଆ ଲଡ଼ୁ',
  };
}

export function getTotalEnrolment(e: EnrolmentBreakdown | number | null | undefined): number {
  if (typeof e === 'number') {
    return Number.isFinite(e) ? Math.max(0, Math.round(e)) : 0;
  }
  if (!e || typeof e !== 'object') return 0;
  const safeNum = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
  };
  return (
    safeNum(e.scBoys) +
    safeNum(e.scGirls) +
    safeNum(e.stBoys) +
    safeNum(e.stGirls) +
    safeNum(e.othersBoys) +
    safeNum(e.othersGirls)
  );
}

export function buildMonthDays(
  year: number,
  month: number, // 1..12
  enrolment: Record<MdmSectionId, EnrolmentBreakdown>,
  prefillAttendance = true,
  enabledSections?: Record<MdmSectionId, boolean>
): MdmDailyAttendanceRow[] {
  const daysInMonth = new Date(year, month, 0).getDate();
  const rows: MdmDailyAttendanceRow[] = [];
  const enabled = enabledSections ?? DEFAULT_ENABLED_SECTIONS;

  const totals: Record<MdmSectionId, number> = {
    balVatika: enabled.balVatika ? getTotalEnrolment(enrolment.balVatika) : 0,
    primary: enabled.primary ? getTotalEnrolment(enrolment.primary) : 0,
    upperPrimary: enabled.upperPrimary ? getTotalEnrolment(enrolment.upperPrimary) : 0,
    secondary: enabled.secondary ? getTotalEnrolment(enrolment.secondary) : 0,
  };

  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, month - 1, d);
    const dow = dt.getDay();
    const isSun = dow === 0;
    const dateIso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

    const att: Record<MdmSectionId, number> = {
      balVatika: 0,
      primary: 0,
      upperPrimary: 0,
      secondary: 0,
    };

    if (!isSun && prefillAttendance) {
      const jitter = (d % 5) - 2;
      att.balVatika = enabled.balVatika
        ? Math.max(0, Math.min(totals.balVatika, Math.round(totals.balVatika * 0.84) + (d % 3) - 1))
        : 0;
      att.primary = enabled.primary
        ? Math.max(0, Math.min(totals.primary, Math.round(totals.primary * 0.87) + jitter))
        : 0;
      att.upperPrimary = enabled.upperPrimary
        ? Math.max(0, Math.min(totals.upperPrimary, Math.round(totals.upperPrimary * 0.89) - (d % 3)))
        : 0;
      att.secondary = enabled.secondary
        ? Math.max(0, Math.min(totals.secondary, Math.round(totals.secondary * 0.86) + ((d + 1) % 4) - 1))
        : 0;
    }

    rows.push({
      date: dateIso,
      dayOfMonth: d,
      dayOfWeek: dow,
      isHoliday: isSun,
      holidayLabel: isSun ? 'Sunday' : undefined,
      attendance: att,
    });
  }
  return rows;
}

/* -------------------------------------------------------------------------- */
/* DEFAULT SAMPLE STATE & LOCALSTORAGE PERSISTENCE                            */
/* -------------------------------------------------------------------------- */

const STORAGE_KEY = 'sahayata_hub_mdm_v2';

export function getDefaultMdmState(): MdmStoreState {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const ym = `${year}-${String(month).padStart(2, '0')}`;

  const defaultEnrolment: Record<MdmSectionId, EnrolmentBreakdown> = {
    balVatika: { scBoys: 2, scGirls: 2, stBoys: 3, stGirls: 2, othersBoys: 5, othersGirls: 4 }, // 18
    primary: { scBoys: 10, scGirls: 9, stBoys: 11, stGirls: 10, othersBoys: 24, othersGirls: 22 }, // 86
    upperPrimary: { scBoys: 12, scGirls: 11, stBoys: 13, stGirls: 12, othersBoys: 32, othersGirls: 30 }, // 110
    secondary: { scBoys: 9, scGirls: 10, stBoys: 10, stGirls: 9, othersBoys: 26, othersGirls: 24 }, // 88
  };

  return {
    profile: {
      schoolName: 'Govt. Upgraded High School, Binika',
      gramPanchayat: 'Binika G.P.',
      block: 'Binika',
      district: 'Subarnapur',
      cluster: 'Binika Cluster',
      blockDistrict: 'Binika Block, Subarnapur, Odisha',
      udiseCode: '21230204501',
      month,
      year,
      mdmBankAccountNo: '32480100014582 (SBI Binika)',
      hmName: 'Sri Debendra Kumar Tripathy',
      hmPhone: '9437124850',
      smcChairpersonName: 'Smt. Pramila Behera',
      managementType: 'HM & SHG',
    },
    enabledSections: { ...DEFAULT_ENABLED_SECTIONS },
    sectionNorms: cloneDefaultSectionNorms(),
    rates: { ...DEFAULT_UNIT_RATES },
    enrolment: defaultEnrolment,
    schoolDaysOverride: {
      balVatika: null,
      primary: null,
      upperPrimary: null,
      secondary: null,
    },
    funds: {
      balVatika: { openingRs: 2450, receivedRs: 4500 },
      primary: { openingRs: 8200, receivedRs: 22000 },
      upperPrimary: { openingRs: 14500, receivedRs: 38000 },
      secondary: { openingRs: 11800, receivedRs: 30000 },
    },
    riceStock: {
      openingKg: {
        balVatika: 28,
        primary: 120,
        upperPrimary: 260,
        secondary: 210,
      },
      primaryPoolReceivedKg: 600, // Auto-split: 5% BV (30kg), 25% Pri (150kg), 70% UP (420kg)
      primaryPoolReceiptDate: `${ym}-04`,
      secondaryReceivedKg: 400,
      secondaryReceiptDate: `${ym}-05`,
    },
    laddoo: {
      procurementDate1: `${ym}-02`,
      voucherNo1: 'MDM/LD/01',
      procurementDate2: `${ym}-16`,
      voucherNo2: 'MDM/LD/02',
      supplierName: 'Maa Samaleswari SHG / Local Millet Mart',
      customEnrolledOverride: null,
    },
    cchList: [
      {
        id: 'cch-1',
        name: 'Smt. Basanti Sahu',
        gender: 'F',
        category: 'OBC',
        isBpl: true,
        paymentMode: 'Bank Transfer',
        monthlyHonorariumRs: 3000,
        isTrained: true,
        bankAccountOrPhone: 'SBI-xxxx4102',
      },
      {
        id: 'cch-2',
        name: 'Smt. Kalyani Majhi',
        gender: 'F',
        category: 'ST',
        isBpl: true,
        paymentMode: 'Bank Transfer',
        monthlyHonorariumRs: 3000,
        isTrained: true,
        bankAccountOrPhone: 'SBI-xxxx7821',
      },
      {
        id: 'cch-3',
        name: 'Smt. Sabita Mahananda',
        gender: 'F',
        category: 'SC',
        isBpl: true,
        paymentMode: 'Bank Transfer',
        monthlyHonorariumRs: 3000,
        isTrained: true,
        bankAccountOrPhone: 'UGB-xxxx2314',
      },
      {
        id: 'cch-4',
        name: 'Smt. Mamata Meher',
        gender: 'F',
        category: 'OBC',
        isBpl: true,
        paymentMode: 'Bank Transfer',
        monthlyHonorariumRs: 3000,
        isTrained: true,
        bankAccountOrPhone: 'SBI-xxxx9033',
      },
      {
        id: 'cch-5',
        name: 'Smt. Truptimayee Panda',
        gender: 'F',
        category: 'GEN',
        isBpl: false,
        paymentMode: 'Bank Transfer',
        monthlyHonorariumRs: 3000,
        isTrained: false,
        bankAccountOrPhone: 'SBI-xxxx6188',
      },
      {
        id: 'cch-6',
        name: 'Smt. Rukmini Kumbhar',
        gender: 'F',
        category: 'SC',
        isBpl: true,
        paymentMode: 'Bank Transfer',
        monthlyHonorariumRs: 3000,
        isTrained: true,
        bankAccountOrPhone: 'UGB-xxxx5540',
      },
    ],
    page2: {
      mmeOpeningRs: 1850,
      mmeReceivedRs: 2000,
      mmeExpenditureRs: 1450,
      inspected: true,
      inspectorCategories: {
        stateOfficial: false,
        districtOfficial: false,
        beoAbeo: true,
        crcc: true,
        smcPri: true,
        others: false,
      },
      untowardIncident: false,
      untowardRemarks: '',
      waterFacilities: {
        multiTap: true,
        well: false,
        tubeWell: true,
        waterHarvesting: true,
        dysfunctionalTubeWell: false,
      },
      healthStatus: {
        ifaBoys: 146,
        ifaGirls: 141,
        rbskScreened: 284,
        rbskReferred: 4,
      },
      utilizationDates: {
        rationCostDate: `${ym}-25`,
        cchRemunerationDate: `${ym}-26`,
        ucSubmittedDate: `${ym}-28`,
        utensilRequired: false,
        utensilRemark: 'Adequate stainless steel plates & LPG burners available',
      },
    },
    days: buildMonthDays(year, month, defaultEnrolment, true),
  };
}

export function loadMdmState(): MdmStoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultMdmState();
    const parsed = JSON.parse(raw) as Partial<MdmStoreState>;
    const fallback = getDefaultMdmState();
    const mergedEnabled: Record<MdmSectionId, boolean> = {
      ...fallback.enabledSections,
      ...(parsed.enabledSections || {}),
    };
    const anyEnabled = Object.values(mergedEnabled).some(Boolean);
    if (!anyEnabled) {
      mergedEnabled.primary = true;
    }

    const mergedProfile: MdmSchoolProfile = {
      ...fallback.profile,
      ...(parsed.profile || {}),
    };
    if (!mergedProfile.block && mergedProfile.blockDistrict) {
      mergedProfile.block = mergedProfile.blockDistrict.split(',')[0]?.trim() || fallback.profile.block;
    }
    if (!mergedProfile.district && mergedProfile.blockDistrict) {
      mergedProfile.district =
        mergedProfile.blockDistrict.split(',')[1]?.trim() || fallback.profile.district;
    }

    return {
      profile: mergedProfile,
      enabledSections: mergedEnabled,
      sectionNorms: {
        balVatika: { ...fallback.sectionNorms.balVatika, ...(parsed.sectionNorms?.balVatika || {}) },
        primary: { ...fallback.sectionNorms.primary, ...(parsed.sectionNorms?.primary || {}) },
        upperPrimary: {
          ...fallback.sectionNorms.upperPrimary,
          ...(parsed.sectionNorms?.upperPrimary || {}),
        },
        secondary: { ...fallback.sectionNorms.secondary, ...(parsed.sectionNorms?.secondary || {}) },
      },
      rates: { ...fallback.rates, ...(parsed.rates || {}) },
      enrolment: {
        balVatika:
          parsed.enrolment?.balVatika && typeof parsed.enrolment.balVatika === 'object'
            ? { ...fallback.enrolment.balVatika, ...parsed.enrolment.balVatika }
            : typeof parsed.enrolment?.balVatika === 'number'
            ? {
                scBoys: 0,
                scGirls: 0,
                stBoys: 0,
                stGirls: 0,
                othersBoys: Math.ceil(Math.max(0, parsed.enrolment.balVatika) / 2),
                othersGirls: Math.floor(Math.max(0, parsed.enrolment.balVatika) / 2),
              }
            : fallback.enrolment.balVatika,
        primary:
          parsed.enrolment?.primary && typeof parsed.enrolment.primary === 'object'
            ? { ...fallback.enrolment.primary, ...parsed.enrolment.primary }
            : typeof parsed.enrolment?.primary === 'number'
            ? {
                scBoys: 0,
                scGirls: 0,
                stBoys: 0,
                stGirls: 0,
                othersBoys: Math.ceil(Math.max(0, parsed.enrolment.primary) / 2),
                othersGirls: Math.floor(Math.max(0, parsed.enrolment.primary) / 2),
              }
            : fallback.enrolment.primary,
        upperPrimary:
          parsed.enrolment?.upperPrimary && typeof parsed.enrolment.upperPrimary === 'object'
            ? { ...fallback.enrolment.upperPrimary, ...parsed.enrolment.upperPrimary }
            : typeof parsed.enrolment?.upperPrimary === 'number'
            ? {
                scBoys: 0,
                scGirls: 0,
                stBoys: 0,
                stGirls: 0,
                othersBoys: Math.ceil(Math.max(0, parsed.enrolment.upperPrimary) / 2),
                othersGirls: Math.floor(Math.max(0, parsed.enrolment.upperPrimary) / 2),
              }
            : fallback.enrolment.upperPrimary,
        secondary:
          parsed.enrolment?.secondary && typeof parsed.enrolment.secondary === 'object'
            ? { ...fallback.enrolment.secondary, ...parsed.enrolment.secondary }
            : typeof parsed.enrolment?.secondary === 'number'
            ? {
                scBoys: 0,
                scGirls: 0,
                stBoys: 0,
                stGirls: 0,
                othersBoys: Math.ceil(Math.max(0, parsed.enrolment.secondary) / 2),
                othersGirls: Math.floor(Math.max(0, parsed.enrolment.secondary) / 2),
              }
            : fallback.enrolment.secondary,
      },
      schoolDaysOverride: {
        ...fallback.schoolDaysOverride,
        ...(parsed.schoolDaysOverride || {}),
      },
      funds: {
        balVatika: { ...fallback.funds.balVatika, ...(parsed.funds?.balVatika || {}) },
        primary: { ...fallback.funds.primary, ...(parsed.funds?.primary || {}) },
        upperPrimary: { ...fallback.funds.upperPrimary, ...(parsed.funds?.upperPrimary || {}) },
        secondary: { ...fallback.funds.secondary, ...(parsed.funds?.secondary || {}) },
      },
      riceStock: {
        ...fallback.riceStock,
        ...(parsed.riceStock || {}),
        openingKg: {
          ...fallback.riceStock.openingKg,
          ...(parsed.riceStock?.openingKg || {}),
        },
      },
      laddoo: { ...fallback.laddoo, ...(parsed.laddoo || {}) },
      cchList: Array.isArray(parsed.cchList) && parsed.cchList.length > 0 ? parsed.cchList : fallback.cchList,
      page2: {
        ...fallback.page2,
        ...(parsed.page2 || {}),
        inspectorCategories: {
          ...fallback.page2.inspectorCategories,
          ...(parsed.page2?.inspectorCategories || {}),
        },
        waterFacilities: {
          ...fallback.page2.waterFacilities,
          ...(parsed.page2?.waterFacilities || {}),
        },
        healthStatus: {
          ...fallback.page2.healthStatus,
          ...(parsed.page2?.healthStatus || {}),
        },
        utilizationDates: {
          ...fallback.page2.utilizationDates,
          ...(parsed.page2?.utilizationDates || {}),
        },
      },
      days: Array.isArray(parsed.days) && parsed.days.length > 0 ? parsed.days : fallback.days,
      setupLock:
        parsed.setupLock && typeof parsed.setupLock === 'object'
          ? parsed.setupLock
          : undefined,
    };
  } catch {
    return getDefaultMdmState();
  }
}

export function saveMdmState(state: MdmStoreState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveMdmSetupLocked(state: MdmStoreState, lockMeta: MdmSetupLockMeta): MdmStoreState {
  const lockedState: MdmStoreState = {
    ...state,
    setupLock: lockMeta,
  };
  saveMdmState(lockedState);
  try {
    const safeSchoolId = (lockMeta.schoolId || 'default-school').replace(/[^a-zA-Z0-9_-]/g, '_');
    localStorage.setItem(
      `sahayata_mdm_school_setup_${safeSchoolId}`,
      JSON.stringify({
        profile: lockedState.profile,
        enabledSections: lockedState.enabledSections,
        sectionNorms: lockedState.sectionNorms,
        rates: lockedState.rates,
        enrolment: lockedState.enrolment,
        funds: lockedState.funds,
        riceStock: lockedState.riceStock,
        cchList: lockedState.cchList,
        setupLock: lockMeta,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
  return lockedState;
}

/* -------------------------------------------------------------------------- */
/* CORE CALCULATION ENGINE                                                    */
/* -------------------------------------------------------------------------- */

function computeSectionMonth(
  sectionId: MdmSectionId,
  days: MdmDailyAttendanceRow[],
  norm: SectionNormConfig,
  rates: MdmUnitRates,
  schoolDaysOverride: number | null,
  enabled: boolean
): SectionMonthlySummary {

  let workingDays = 0;
  let actualMdmDays = 0;
  let totalMealsServed = 0;
  let eggDays = 0;
  let soyaLaddooDays = 0;
  let dalLaddooDays = 0;

  let riceKgSum = 0;
  let dalKgSum = 0;
  let dalCostSum = 0;
  let soyaKgSum = 0;
  let soyaCostSum = 0;
  let eggsSum = 0;
  let eggCostSum = 0;
  let oilLitreSum = 0;
  let oilCostSum = 0;
  let vegKgSum = 0;
  let vegCostSum = 0;
  let fuelCostSum = 0;
  let laddooCountSum = 0;
  let laddooIngCostSum = 0;
  let laddooCchCostSum = 0;
  let spicesCostSum = 0;
  let totalCookingCostSum = 0;

  const dailyRows: SectionDayComputed[] = days.map((row) => {
    const menu = getMenuForDayOfWeek(row.dayOfWeek, row.isHoliday);
    if (enabled && !row.isHoliday && row.dayOfWeek !== 0) {
      workingDays += 1;
    }

    const present =
      !enabled || menu.kind === 'holiday' ? 0 : Math.max(0, Math.round(row.attendance[sectionId] || 0));

    if (present > 0) {
      actualMdmDays += 1;
      totalMealsServed += present;
      if (menu.kind === 'egg') eggDays += 1;
      else if (menu.kind === 'soya_laddoo') soyaLaddooDays += 1;
      else if (menu.kind === 'dal_laddoo') dalLaddooDays += 1;
    }

    const isEgg = menu.kind === 'egg' && present > 0;
    const isSoyaLaddoo = menu.kind === 'soya_laddoo' && present > 0;
    const isDalLaddoo = menu.kind === 'dal_laddoo' && present > 0;
    const isLaddoo = isSoyaLaddoo || isDalLaddoo;

    const riceKg = round3((present * norm.riceG) / 1000);
    const dalKg = isDalLaddoo ? round3((present * norm.dalG) / 1000) : 0;
    const dalCost = round2(dalKg * rates.dalPerKg);

    const soyaKg = isSoyaLaddoo ? round3((present * norm.soyaG) / 1000) : 0;
    const soyaCost = round2(soyaKg * rates.soyaPerKg);

    const eggsCount = isEgg ? present * norm.eggPcs : 0;
    const eggCost = round2(eggsCount * rates.eggPerPiece);

    const oilLitre = present > 0 ? round3((present * norm.oilMl) / 1000) : 0;
    const oilCost = round2(oilLitre * rates.oilPerLitre);

    const vegKg = present > 0 ? round3((present * norm.vegG) / 1000) : 0;
    const vegCost = round2(vegKg * rates.vegPerKg);

    const fuelCost = present > 0 ? round2(present * norm.fuelRs) : 0;

    const laddooCount = isLaddoo ? present * norm.laddooPcs : 0;
    const laddooIngredientCost = round2(laddooCount * rates.laddooIngredientPerPiece);
    const laddooCchCost = round2(laddooCount * rates.laddooCchPerPiece);

    const totalCookingCost = round2(present * norm.cookingCostPerStudentRs);
    const nonSpiceSum = round2(
      dalCost +
        soyaCost +
        eggCost +
        oilCost +
        vegCost +
        fuelCost +
        laddooIngredientCost +
        laddooCchCost
    );
    const spicesCost = present > 0 ? round2(totalCookingCost - nonSpiceSum) : 0;

    riceKgSum += riceKg;
    dalKgSum += dalKg;
    dalCostSum += dalCost;
    soyaKgSum += soyaKg;
    soyaCostSum += soyaCost;
    eggsSum += eggsCount;
    eggCostSum += eggCost;
    oilLitreSum += oilLitre;
    oilCostSum += oilCost;
    vegKgSum += vegKg;
    vegCostSum += vegCost;
    fuelCostSum += fuelCost;
    laddooCountSum += laddooCount;
    laddooIngCostSum += laddooIngredientCost;
    laddooCchCostSum += laddooCchCost;
    spicesCostSum += spicesCost;
    totalCookingCostSum += totalCookingCost;

    return {
      date: row.date,
      dayOfMonth: row.dayOfMonth,
      dayOfWeek: row.dayOfWeek,
      isHoliday: row.isHoliday || row.dayOfWeek === 0,
      menuKind: menu.kind,
      menuLabelEn: menu.labelEn,
      menuLabelOr: menu.labelOr,
      present,
      riceKg,
      dalKg,
      dalCost,
      soyaKg,
      soyaCost,
      eggsCount,
      eggCost,
      oilLitre,
      oilCost,
      vegKg,
      vegCost,
      fuelCost,
      laddooCount,
      laddooIngredientCost,
      laddooCchCost,
      spicesCost,
      totalCookingCost,
    };
  });

  // Reconcile monthly totals cleanly to the exact sanctioned rate × totalMealsServed
  const exactTotalCookingCost = round2(totalMealsServed * norm.cookingCostPerStudentRs);
  const finalDalCost = round2(dalCostSum);
  const finalSoyaCost = round2(soyaCostSum);
  const finalEggCost = round2(eggCostSum);
  const finalOilCost = round2(oilCostSum);
  const finalVegCost = round2(vegCostSum);
  const finalFuelCost = round2(fuelCostSum);
  const finalLaddooIngCost = round2(laddooIngCostSum);
  const finalLaddooCchCost = round2(laddooCchCostSum);
  const finalSpicesCost =
    totalMealsServed > 0
      ? round2(
          exactTotalCookingCost -
            (finalDalCost +
              finalSoyaCost +
              finalEggCost +
              finalOilCost +
              finalVegCost +
              finalFuelCost +
              finalLaddooIngCost +
              finalLaddooCchCost)
        )
      : 0;

  return {
    sectionId,
    schoolDays: !enabled
      ? 0
      : schoolDaysOverride !== null
      ? Math.max(0, Math.round(schoolDaysOverride))
      : workingDays,
    actualMdmDays,
    totalMealsServed,
    eggDays,
    soyaLaddooDays,
    dalLaddooDays,
    riceKg: round3(riceKgSum),
    dalKg: round3(dalKgSum),
    dalCost: finalDalCost,
    soyaKg: round3(soyaKgSum),
    soyaCost: finalSoyaCost,
    eggsCount: eggsSum,
    eggCost: finalEggCost,
    oilLitre: round3(oilLitreSum),
    oilCost: finalOilCost,
    vegKg: round3(vegKgSum),
    vegCost: finalVegCost,
    fuelCost: finalFuelCost,
    laddooCount: laddooCountSum,
    laddooIngredientCost: finalLaddooIngCost,
    laddooCchCost: finalLaddooCchCost,
    spicesCost: finalSpicesCost,
    totalCookingCost: exactTotalCookingCost,
    dailyRows,
  };
}

/**
 * Computes Table 2 Beneficiaries proportionally using
 * ROUNDUP(Meals Served / Total Enrolment * Category Enrolment, 0)
 * with Others-Girls balancing any rounding remainder so Grand Total === Meals Served.
 */
function computeSectionBeneficiaries(
  enrolment: EnrolmentBreakdown,
  mealsServed: number
): EnrolmentBreakdown {
  const cleanEnr: EnrolmentBreakdown = {
    scBoys: Math.max(0, Math.round(enrolment.scBoys)),
    scGirls: Math.max(0, Math.round(enrolment.scGirls)),
    stBoys: Math.max(0, Math.round(enrolment.stBoys)),
    stGirls: Math.max(0, Math.round(enrolment.stGirls)),
    othersBoys: Math.max(0, Math.round(enrolment.othersBoys)),
    othersGirls: Math.max(0, Math.round(enrolment.othersGirls)),
  };

  const totalEnr = getTotalEnrolment(cleanEnr);
  const targetMeals = Math.max(0, Math.round(mealsServed));
  if (totalEnr === 0 || targetMeals === 0) {
    return { scBoys: 0, scGirls: 0, stBoys: 0, stGirls: 0, othersBoys: 0, othersGirls: 0 };
  }

  const ratio = targetMeals / totalEnr;
  const scBoys = Math.ceil(ratio * cleanEnr.scBoys);
  const scGirls = Math.ceil(ratio * cleanEnr.scGirls);
  const stBoys = Math.ceil(ratio * cleanEnr.stBoys);
  const stGirls = Math.ceil(ratio * cleanEnr.stGirls);
  const othersBoys = Math.ceil(ratio * cleanEnr.othersBoys);

  const firstFiveSum = scBoys + scGirls + stBoys + stGirls + othersBoys;
  let othersGirls = targetMeals - firstFiveSum;

  const result: EnrolmentBreakdown = {
    scBoys,
    scGirls,
    stBoys,
    stGirls,
    othersBoys,
    othersGirls,
  };

  // Guard edge case if Others-Girls enrolment was 0 and ROUNDUP overshot targetMeals
  if (result.othersGirls < 0) {
    let excess = -result.othersGirls;
    result.othersGirls = 0;
    const keys: Array<keyof EnrolmentBreakdown> = [
      'othersBoys',
      'stGirls',
      'stBoys',
      'scGirls',
      'scBoys',
    ];
    for (const k of keys) {
      if (excess <= 0) break;
      const take = Math.min(result[k], excess);
      result[k] -= take;
      excess -= take;
    }
  }

  return result;
}

function summarizeEnrolmentBreakdown(b: EnrolmentBreakdown) {
  const totalBoys = b.scBoys + b.stBoys + b.othersBoys;
  const totalGirls = b.scGirls + b.stGirls + b.othersGirls;
  return {
    ...b,
    totalBoys,
    totalGirls,
    grandTotal: totalBoys + totalGirls,
  };
}

export function computeMdmFull(state: MdmStoreState): MdmFullComputation {
  const enabledMeta = getConfiguredMdmSections(state);
  const enabledSet = new Set<MdmSectionId>(enabledMeta.map((s) => s.id));
  const norms = state.sectionNorms || SECTION_NORMS;

  const bySection: Record<MdmSectionId, SectionMonthlySummary> = {
    balVatika: computeSectionMonth(
      'balVatika',
      state.days,
      norms.balVatika,
      state.rates,
      state.schoolDaysOverride.balVatika,
      enabledSet.has('balVatika')
    ),
    primary: computeSectionMonth(
      'primary',
      state.days,
      norms.primary,
      state.rates,
      state.schoolDaysOverride.primary,
      enabledSet.has('primary')
    ),
    upperPrimary: computeSectionMonth(
      'upperPrimary',
      state.days,
      norms.upperPrimary,
      state.rates,
      state.schoolDaysOverride.upperPrimary,
      enabledSet.has('upperPrimary')
    ),
    secondary: computeSectionMonth(
      'secondary',
      state.days,
      norms.secondary,
      state.rates,
      state.schoolDaysOverride.secondary,
      enabledSet.has('secondary')
    ),
  };

  const sectionList = enabledMeta.map((s) => bySection[s.id]);

  // Combined totals across enabled sections only
  const combinedActualDays = state.days.filter((d) => {
    const menu = getMenuForDayOfWeek(d.dayOfWeek, d.isHoliday);
    if (menu.kind === 'holiday') return false;
    return enabledMeta.reduce((acc, s) => acc + (d.attendance[s.id] || 0), 0) > 0;
  }).length;

  const combinedWorkingDays = state.days.filter((d) => !d.isHoliday && d.dayOfWeek !== 0).length;

  const combined = {
    schoolDays: combinedWorkingDays,
    actualMdmDays: combinedActualDays,
    totalMealsServed: sectionList.reduce((s, x) => s + x.totalMealsServed, 0),
    riceKg: round3(sectionList.reduce((s, x) => s + x.riceKg, 0)),
    dalKg: round3(sectionList.reduce((s, x) => s + x.dalKg, 0)),
    dalCost: round2(sectionList.reduce((s, x) => s + x.dalCost, 0)),
    soyaKg: round3(sectionList.reduce((s, x) => s + x.soyaKg, 0)),
    soyaCost: round2(sectionList.reduce((s, x) => s + x.soyaCost, 0)),
    eggsCount: sectionList.reduce((s, x) => s + x.eggsCount, 0),
    eggCost: round2(sectionList.reduce((s, x) => s + x.eggCost, 0)),
    oilLitre: round3(sectionList.reduce((s, x) => s + x.oilLitre, 0)),
    oilCost: round2(sectionList.reduce((s, x) => s + x.oilCost, 0)),
    vegKg: round3(sectionList.reduce((s, x) => s + x.vegKg, 0)),
    vegCost: round2(sectionList.reduce((s, x) => s + x.vegCost, 0)),
    fuelCost: round2(sectionList.reduce((s, x) => s + x.fuelCost, 0)),
    laddooCount: sectionList.reduce((s, x) => s + x.laddooCount, 0),
    laddooIngredientCost: round2(sectionList.reduce((s, x) => s + x.laddooIngredientCost, 0)),
    laddooCchCost: round2(sectionList.reduce((s, x) => s + x.laddooCchCost, 0)),
    spicesCost: round2(sectionList.reduce((s, x) => s + x.spicesCost, 0)),
    totalCookingCost: round2(sectionList.reduce((s, x) => s + x.totalCookingCost, 0)),
  };

  /* -------------------- LADDOO BREAKDOWN & CCH SHARES -------------------- */
  const laddooDaysCount = state.days.filter((d) => {
    const menu = getMenuForDayOfWeek(d.dayOfWeek, d.isHoliday);
    if (menu.kind !== 'soya_laddoo' && menu.kind !== 'dal_laddoo') return false;
    const sum = enabledMeta.reduce((acc, s) => acc + (d.attendance[s.id] || 0), 0);
    return sum > 0;
  }).length;

  const totalLaddoos = combined.laddooCount;
  const laddooPriceFactor =
    DEFAULT_UNIT_RATES.laddooIngredientPerPiece > 0
      ? state.rates.laddooIngredientPerPiece / DEFAULT_UNIT_RATES.laddooIngredientPerPiece
      : 1;
  const ingredients: LaddooIngredientComputed[] = LADDOO_INGREDIENT_SPECS.map((spec) => ({
    ...spec,
    costPerPieceRs: round2(spec.costPerPieceRs * laddooPriceFactor),
    totalKg: round3((totalLaddoos * spec.gramsPerPiece) / 1000),
    totalCostRs: round2(totalLaddoos * spec.costPerPieceRs * laddooPriceFactor),
  }));

  const totalIngredientCostRs = round2(totalLaddoos * state.rates.laddooIngredientPerPiece);
  const totalCchHonorariumRs = round2(totalLaddoos * state.rates.laddooCchPerPiece);

  // Equal division across CCH members with exact penny reconciliation
  const activeCch = state.cchList.slice(0, Math.max(1, state.cchList.length));
  const cchCount = activeCch.length;
  const baseShare = cchCount > 0 ? Math.floor((totalCchHonorariumRs * 100) / cchCount) / 100 : 0;
  let remainderPaise = Math.round((totalCchHonorariumRs - baseShare * cchCount) * 100);

  const cchShares: CchLaddooShare[] = activeCch.map((member) => {
    let extra = 0;
    if (remainderPaise > 0) {
      extra = 0.01;
      remainderPaise -= 1;
    }
    return {
      id: member.id,
      name: member.name,
      bankAccountOrPhone: member.bankAccountOrPhone,
      shareRs: round2(baseShare + extra),
    };
  });

  const autoEnrolledTotal = enabledMeta.reduce(
    (sum, s) => sum + getTotalEnrolment(state.enrolment[s.id]),
    0
  );

  const laddoo: LaddooSummary = {
    laddooDaysCount,
    totalLaddoos,
    sectionLaddoos: {
      balVatika: bySection.balVatika.laddooCount,
      primary: bySection.primary.laddooCount,
      upperPrimary: bySection.upperPrimary.laddooCount,
      secondary: bySection.secondary.laddooCount,
    },
    totalWeightKg: round3((totalLaddoos * 34.04) / 1000),
    totalIngredientCostRs,
    totalCchHonorariumRs,
    grandTotalLaddooCostRs: round2(totalIngredientCostRs + totalCchHonorariumRs),
    ingredients,
    cchShares,
    totalEnrolledStudents:
      state.laddoo.customEnrolledOverride !== null
        ? state.laddoo.customEnrolledOverride
        : autoEnrolledTotal,
  };

  /* -------------------- DAILY RICE STOCK REGISTER ------------------------ */
  const hasBV = enabledSet.has('balVatika');
  const hasPri = enabledSet.has('primary');
  const hasUP = enabledSet.has('upperPrimary');
  const hasSec = enabledSet.has('secondary');

  const priWeightSum =
    (hasBV ? PRIMARY_RICE_ALLOCATION.balVatika : 0) +
    (hasPri ? PRIMARY_RICE_ALLOCATION.primary : 0) +
    (hasUP ? PRIMARY_RICE_ALLOCATION.upperPrimary : 0);

  const priPoolReceived =
    priWeightSum > 0 ? Math.max(0, state.riceStock.primaryPoolReceivedKg || 0) : 0;

  let allocBV = 0;
  let allocPri = 0;
  let allocUP = 0;
  if (priWeightSum > 0 && priPoolReceived > 0) {
    allocBV = hasBV
      ? round3(priPoolReceived * (PRIMARY_RICE_ALLOCATION.balVatika / priWeightSum))
      : 0;
    allocPri = hasPri
      ? round3(priPoolReceived * (PRIMARY_RICE_ALLOCATION.primary / priWeightSum))
      : 0;
    if (hasUP) {
      allocUP = round3(priPoolReceived - allocBV - allocPri);
    } else if (hasPri) {
      allocPri = round3(priPoolReceived - allocBV);
    } else if (hasBV) {
      allocBV = round3(priPoolReceived);
    }
  }

  const secReceived = hasSec ? Math.max(0, state.riceStock.secondaryReceivedKg || 0) : 0;

  const openBV = hasBV ? Math.max(0, state.riceStock.openingKg.balVatika || 0) : 0;
  const openPri = hasPri ? Math.max(0, state.riceStock.openingKg.primary || 0) : 0;
  const openUP = hasUP ? Math.max(0, state.riceStock.openingKg.upperPrimary || 0) : 0;
  const openSec = hasSec ? Math.max(0, state.riceStock.openingKg.secondary || 0) : 0;

  const riceBySection: Record<MdmSectionId, SectionRiceLedger> = {
    balVatika: {
      sectionId: 'balVatika',
      openingKg: round3(openBV),
      receivedKg: allocBV,
      totalAvailableKg: round3(openBV + allocBV),
      consumedKg: bySection.balVatika.riceKg,
      closingKg: round3(openBV + allocBV - bySection.balVatika.riceKg),
    },
    primary: {
      sectionId: 'primary',
      openingKg: round3(openPri),
      receivedKg: allocPri,
      totalAvailableKg: round3(openPri + allocPri),
      consumedKg: bySection.primary.riceKg,
      closingKg: round3(openPri + allocPri - bySection.primary.riceKg),
    },
    upperPrimary: {
      sectionId: 'upperPrimary',
      openingKg: round3(openUP),
      receivedKg: allocUP,
      totalAvailableKg: round3(openUP + allocUP),
      consumedKg: bySection.upperPrimary.riceKg,
      closingKg: round3(openUP + allocUP - bySection.upperPrimary.riceKg),
    },
    secondary: {
      sectionId: 'secondary',
      openingKg: round3(openSec),
      receivedKg: round3(secReceived),
      totalAvailableKg: round3(openSec + secReceived),
      consumedKg: bySection.secondary.riceKg,
      closingKg: round3(openSec + secReceived - bySection.secondary.riceKg),
    },
  };

  // Daily running stock register for Primary/UP Pool
  const priOpeningTotal = round3(openBV + openPri + openUP);
  let priRunning = priOpeningTotal;
  let priReceiptApplied = false;
  const priReceiptTargetDate = state.riceStock.primaryPoolReceiptDate;
  const hasPriReceiptDateInMonth = state.days.some((d) => d.date === priReceiptTargetDate);

  const primaryPoolDailyRows: DailyRiceStockRow[] = state.days.map((d, idx) => {
    const bvUsed = bySection.balVatika.dailyRows[idx]?.riceKg ?? 0;
    const prUsed = bySection.primary.dailyRows[idx]?.riceKg ?? 0;
    const upUsed = bySection.upperPrimary.dailyRows[idx]?.riceKg ?? 0;
    const usedTotal = round3(bvUsed + prUsed + upUsed);

    let receivedToday = 0;
    if (!priReceiptApplied && priPoolReceived > 0) {
      if (hasPriReceiptDateInMonth ? d.date === priReceiptTargetDate : idx === 0) {
        receivedToday = round3(priPoolReceived);
        priReceiptApplied = true;
      }
    }

    const openingToday = round3(priRunning);
    const closingToday = round3(openingToday + receivedToday - usedTotal);
    priRunning = closingToday;

    return {
      date: d.date,
      dayOfMonth: d.dayOfMonth,
      dayOfWeek: d.dayOfWeek,
      isHoliday: d.isHoliday || d.dayOfWeek === 0,
      openingKg: openingToday,
      receivedKg: receivedToday,
      balVatikaUsedKg: bvUsed,
      primaryUsedKg: prUsed,
      upperPrimaryUsedKg: upUsed,
      totalUsedKg: usedTotal,
      closingKg: closingToday,
    };
  });

  // Daily running stock register for Secondary (IX-X)
  let secRunning = round3(openSec);
  let secReceiptApplied = false;
  const secReceiptTargetDate = state.riceStock.secondaryReceiptDate;
  const hasSecReceiptDateInMonth = state.days.some((d) => d.date === secReceiptTargetDate);

  const secondaryDailyRows: SecondaryRiceStockRow[] = state.days.map((d, idx) => {
    const used = bySection.secondary.dailyRows[idx]?.riceKg ?? 0;
    let receivedToday = 0;
    if (!secReceiptApplied && secReceived > 0) {
      if (hasSecReceiptDateInMonth ? d.date === secReceiptTargetDate : idx === 0) {
        receivedToday = round3(secReceived);
        secReceiptApplied = true;
      }
    }

    const openingToday = round3(secRunning);
    const closingToday = round3(openingToday + receivedToday - used);
    secRunning = closingToday;

    return {
      date: d.date,
      dayOfMonth: d.dayOfMonth,
      dayOfWeek: d.dayOfWeek,
      isHoliday: d.isHoliday || d.dayOfWeek === 0,
      openingKg: openingToday,
      receivedKg: receivedToday,
      usedKg: used,
      closingKg: closingToday,
    };
  });

  const priConsumedTotal = round3(
    bySection.balVatika.riceKg + bySection.primary.riceKg + bySection.upperPrimary.riceKg
  );

  const riceStock: RiceStockSummary = {
    bySection: riceBySection,
    primaryPool: {
      openingKg: priOpeningTotal,
      receivedKg: round3(priPoolReceived),
      allocationBalVatikaKg: allocBV,
      allocationPrimaryKg: allocPri,
      allocationUpperPrimaryKg: allocUP,
      consumedKg: priConsumedTotal,
      closingKg: round3(priOpeningTotal + priPoolReceived - priConsumedTotal),
      dailyRows: primaryPoolDailyRows,
    },
    secondaryPool: {
      openingKg: round3(openSec),
      receivedKg: round3(secReceived),
      consumedKg: bySection.secondary.riceKg,
      closingKg: round3(openSec + secReceived - bySection.secondary.riceKg),
      dailyRows: secondaryDailyRows,
    },
    grandTotal: {
      openingKg: round3(openBV + openPri + openUP + openSec),
      receivedKg: round3(priPoolReceived + secReceived),
      totalAvailableKg: round3(openBV + openPri + openUP + openSec + priPoolReceived + secReceived),
      consumedKg: combined.riceKg,
      closingKg: round3(
        openBV + openPri + openUP + openSec + priPoolReceived + secReceived - combined.riceKg
      ),
    },
  };

  /* -------------------- MDCF TABLE 2: ENROLMENT & BENEFICIARIES ---------- */
  const beneficiaryMatrix: BeneficiaryMatrixRow[] = enabledMeta.map((sec) => {
    const enr = state.enrolment[sec.id];
    const ben = computeSectionBeneficiaries(enr, bySection[sec.id].totalMealsServed);
    return {
      sectionId: sec.id,
      enrolment: summarizeEnrolmentBreakdown(enr),
      beneficiaries: summarizeEnrolmentBreakdown(ben),
    };
  });

  const sumBreakdown = (list: EnrolmentBreakdown[]): EnrolmentBreakdown => ({
    scBoys: list.reduce((s, x) => s + x.scBoys, 0),
    scGirls: list.reduce((s, x) => s + x.scGirls, 0),
    stBoys: list.reduce((s, x) => s + x.stBoys, 0),
    stGirls: list.reduce((s, x) => s + x.stGirls, 0),
    othersBoys: list.reduce((s, x) => s + x.othersBoys, 0),
    othersGirls: list.reduce((s, x) => s + x.othersGirls, 0),
  });

  const beneficiaryTotals = {
    enrolment: summarizeEnrolmentBreakdown(
      sumBreakdown(beneficiaryMatrix.map((r) => r.enrolment))
    ),
    beneficiaries: summarizeEnrolmentBreakdown(
      sumBreakdown(beneficiaryMatrix.map((r) => r.beneficiaries))
    ),
  };

  /* -------------------- MDCF TABLE 3: MDM FUND DETAILS (₹) --------------- */
  const fundLedger = {} as Record<MdmSectionId, FundLedgerRow>;
  for (const sec of MDM_SECTIONS) {
    const isEn = enabledSet.has(sec.id);
    const f = state.funds[sec.id];
    const open = isEn ? round2(Math.max(0, f.openingRs || 0)) : 0;
    const rec = isEn ? round2(Math.max(0, f.receivedRs || 0)) : 0;
    const exp = isEn ? bySection[sec.id].totalCookingCost : 0;
    fundLedger[sec.id] = {
      sectionId: sec.id,
      openingRs: open,
      receivedRs: rec,
      totalAvailableRs: round2(open + rec),
      expenditureRs: exp,
      closingRs: round2(open + rec - exp),
    };
  }

  const fundRows = enabledMeta.map((s) => fundLedger[s.id]);
  const fundGrandTotal = {
    openingRs: round2(fundRows.reduce((s, r) => s + r.openingRs, 0)),
    receivedRs: round2(fundRows.reduce((s, r) => s + r.receivedRs, 0)),
    totalAvailableRs: round2(fundRows.reduce((s, r) => s + r.totalAvailableRs, 0)),
    expenditureRs: round2(fundRows.reduce((s, r) => s + r.expenditureRs, 0)),
    closingRs: round2(fundRows.reduce((s, r) => s + r.closingRs, 0)),
  };

  const mmeClosingRs = round2(
    Math.max(0, state.page2.mmeOpeningRs || 0) +
      Math.max(0, state.page2.mmeReceivedRs || 0) -
      Math.max(0, state.page2.mmeExpenditureRs || 0)
  );

  return {
    bySection,
    combined,
    laddoo,
    riceStock,
    beneficiaryMatrix,
    beneficiaryTotals,
    fundLedger,
    fundGrandTotal,
    mmeClosingRs,
  };
}

/* -------------------------------------------------------------------------- */
/* EXCEL IMPORT & EXPORT (100% OFFLINE VIA SHEETJS)                           */
/* -------------------------------------------------------------------------- */

function parseExcelDateCell(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && raw > 20000 && raw < 80000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const dt = new Date(str);
  if (!Number.isNaN(dt.getTime())) {
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
  }
  return null;
}

function toNum(raw: unknown, fallback = 0): number {
  const n = Number(String(raw ?? '').replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

export interface MdmImportResult {
  updatedState: MdmStoreState;
  importedDaysCount: number;
  schoolUpdated: boolean;
}

export async function parseMdmExcelFile(
  file: File,
  currentState: MdmStoreState
): Promise<MdmImportResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });

  const nextProfile: MdmSchoolProfile = { ...currentState.profile };
  const dateMap = new Map<string, { bv: number; pri: number; up: number; sec: number; holiday: boolean }>();
  let schoolUpdated = false;

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
    for (const rawRow of rows) {
      const n: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(rawRow)) {
        n[k.toLowerCase().replace(/[^a-z0-9]/g, '')] = v;
      }

      const param = String(n.parameter || n.field || n.setting || '').trim().toLowerCase();
      if (param) {
        const val = n.value ?? n.amount;
        if (param.includes('school name') && val) {
          nextProfile.schoolName = String(val).trim();
          schoolUpdated = true;
          continue;
        }
        if (param.includes('udise') && val) {
          nextProfile.udiseCode = String(val).trim();
          schoolUpdated = true;
          continue;
        }
        if ((param.includes('gp') || param.includes('panchayat')) && val) {
          nextProfile.gramPanchayat = String(val).trim();
          schoolUpdated = true;
          continue;
        }
        if ((param.includes('block') || param.includes('district')) && val) {
          nextProfile.blockDistrict = String(val).trim();
          schoolUpdated = true;
          continue;
        }
        if ((param.includes('account') || param.includes('bank')) && val) {
          nextProfile.mdmBankAccountNo = String(val).trim();
          schoolUpdated = true;
          continue;
        }
      }

      const iso = parseExcelDateCell(n.date ?? n.day ?? n.feedingdate);
      if (iso) {
        const bv = Math.max(0, Math.round(toNum(n.balvatika ?? n.bv ?? 0, 0)));
        const pri = Math.max(
          0,
          Math.round(toNum(n.primary ?? n.primarypresent ?? n.class15 ?? n.pry ?? 0, 0))
        );
        const up = Math.max(
          0,
          Math.round(toNum(n.upperprimary ?? n.upperpresent ?? n.class68 ?? n.up ?? 0, 0))
        );
        const sec = Math.max(
          0,
          Math.round(toNum(n.secondary ?? n.highschool ?? n.class910 ?? n.sec ?? 0, 0))
        );
        const holStr = String(n.holiday ?? n.status ?? '').trim().toLowerCase();
        const isHoliday = holStr === 'yes' || holStr === 'holiday' || holStr === 'sunday';
        dateMap.set(iso, { bv, pri, up, sec, holiday: isHoliday });
      }
    }
  }

  let nextDays = currentState.days;
  if (dateMap.size > 0) {
    const firstDate = Array.from(dateMap.keys()).sort()[0];
    const [y, m] = firstDate.split('-').map(Number);
    if (y && m) {
      nextProfile.year = y;
      nextProfile.month = m;
      const scaffold = buildMonthDays(y, m, currentState.enrolment, false, currentState.enabledSections);
      nextDays = scaffold.map((row) => {
        const match = dateMap.get(row.date);
        if (!match) return row;
        return {
          ...row,
          isHoliday: row.dayOfWeek === 0 || match.holiday,
          attendance: {
            balVatika: currentState.enabledSections.balVatika ? match.bv : 0,
            primary: currentState.enabledSections.primary ? match.pri : 0,
            upperPrimary: currentState.enabledSections.upperPrimary ? match.up : 0,
            secondary: currentState.enabledSections.secondary ? match.sec : 0,
          },
        };
      });
    }
  }

  return {
    updatedState: {
      ...currentState,
      profile: nextProfile,
      days: nextDays,
    },
    importedDaysCount: dateMap.size,
    schoolUpdated,
  };
}

export function downloadSampleMdmTemplate(state: MdmStoreState): void {
  const wb = XLSX.utils.book_new();
  const ym = `${state.profile.year}-${String(state.profile.month).padStart(2, '0')}`;

  const profileRows = [
    { Parameter: 'School Name', Value: state.profile.schoolName },
    { Parameter: 'Gram Panchayat (G.P.)', Value: state.profile.gramPanchayat },
    { Parameter: 'Block / District', Value: state.profile.blockDistrict },
    { Parameter: 'School UDISE Code', Value: state.profile.udiseCode },
    { Parameter: 'MDM Bank Account Number', Value: state.profile.mdmBankAccountNo },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(profileRows), 'School_Profile');

  const attRows = state.days.map((d) => ({
    Date: d.date,
    Day: DAY_NAMES_SHORT_EN[d.dayOfWeek],
    Holiday: d.isHoliday ? 'Yes' : 'No',
    Bal_Vatika: d.attendance.balVatika,
    Primary_I_V: d.attendance.primary,
    Upper_Primary_VI_VIII: d.attendance.upperPrimary,
    Secondary_IX_X: d.attendance.secondary,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(attRows), 'Daily_Attendance');

  XLSX.writeFile(wb, `MDM_4Section_Template_${ym}.xlsx`);
}

export function exportMdmMonthlyWorkbook(state: MdmStoreState, computed: MdmFullComputation): void {
  const wb = XLSX.utils.book_new();
  const ym = `${state.profile.year}-${String(state.profile.month).padStart(2, '0')}`;
  const enabledSections = getEnabledSections(state);

  // Sheet 1: Combined Section Summary (Enabled Sections)
  const sectionRows = enabledSections.map((s) => {
    const c = computed.bySection[s.id];
    return {
      Section: s.labelEn,
      School_Days: c.schoolDays,
      Actual_MDM_Days: c.actualMdmDays,
      Total_Meals: c.totalMealsServed,
      Rice_Kg: c.riceKg,
      Dal_Kg: c.dalKg,
      Dal_Rs: c.dalCost,
      Soyabadi_Kg: c.soyaKg,
      Soyabadi_Rs: c.soyaCost,
      Eggs_Pcs: c.eggsCount,
      Egg_Rs: c.eggCost,
      Oil_L: c.oilLitre,
      Oil_Rs: c.oilCost,
      Vegetables_Kg: c.vegKg,
      Vegetables_Rs: c.vegCost,
      Fuel_Rs: c.fuelCost,
      Millet_Laddoo_Pcs: c.laddooCount,
      Laddoo_Ingredients_Rs: c.laddooIngredientCost,
      Laddoo_CCH_Rs: c.laddooCchCost,
      Spices_AutoBalanced_Rs: c.spicesCost,
      Total_Cooking_Cost_Rs: c.totalCookingCost,
    };
  });
  sectionRows.push({
    Section: 'GRAND TOTAL',
    School_Days: computed.combined.schoolDays,
    Actual_MDM_Days: computed.combined.actualMdmDays,
    Total_Meals: computed.combined.totalMealsServed,
    Rice_Kg: computed.combined.riceKg,
    Dal_Kg: computed.combined.dalKg,
    Dal_Rs: computed.combined.dalCost,
    Soyabadi_Kg: computed.combined.soyaKg,
    Soyabadi_Rs: computed.combined.soyaCost,
    Eggs_Pcs: computed.combined.eggsCount,
    Egg_Rs: computed.combined.eggCost,
    Oil_L: computed.combined.oilLitre,
    Oil_Rs: computed.combined.oilCost,
    Vegetables_Kg: computed.combined.vegKg,
    Vegetables_Rs: computed.combined.vegCost,
    Fuel_Rs: computed.combined.fuelCost,
    Millet_Laddoo_Pcs: computed.combined.laddooCount,
    Laddoo_Ingredients_Rs: computed.combined.laddooIngredientCost,
    Laddoo_CCH_Rs: computed.combined.laddooCchCost,
    Spices_AutoBalanced_Rs: computed.combined.spicesCost,
    Total_Cooking_Cost_Rs: computed.combined.totalCookingCost,
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sectionRows), 'Section_Summary');

  // Sheet 2: Laddoo Ingredients
  const laddooRows = computed.laddoo.ingredients.map((i) => ({
    Ingredient: i.nameEn,
    Grams_Per_Laddoo: i.gramsPerPiece,
    Cost_Per_Laddoo_Rs: i.costPerPieceRs,
    Total_Laddoos: computed.laddoo.totalLaddoos,
    Total_Qty_Kg: i.totalKg,
    Total_Cost_Rs: i.totalCostRs,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(laddooRows), 'Millet_Laddoo');

  // Sheet 3: Rice Stock Register
  const riceRows = enabledSections.map((s) => {
    const r = computed.riceStock.bySection[s.id];
    return {
      Section: s.labelEn,
      Opening_Kg: r.openingKg,
      Received_Kg: r.receivedKg,
      Total_Available_Kg: r.totalAvailableKg,
      Consumed_Kg: r.consumedKg,
      Closing_Kg: r.closingKg,
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(riceRows), 'Rice_Stock');

  // Sheet 4: Daily Attendance
  const dailyRows = state.days.map((d) => {
    const row: Record<string, string | number> = {
      Date: d.date,
      Day: DAY_NAMES_SHORT_EN[d.dayOfWeek],
      Menu: getMenuForDayOfWeek(d.dayOfWeek, d.isHoliday).labelEn,
    };
    let totalPresent = 0;
    for (const s of enabledSections) {
      const val = d.attendance[s.id] || 0;
      row[s.shortEn] = val;
      totalPresent += val;
    }
    row.Total_Present = totalPresent;
    return row;
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dailyRows), 'Daily_Register');

  XLSX.writeFile(wb, `MDM_MDCF_Report_${ym}.xlsx`);
}

export function numberToIndianWords(num: number): string {
  const n = Math.round(Math.max(0, num));
  if (n === 0) return 'Zero Rupees Only';

  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (x: number): string => {
    if (x < 20) return ones[x];
    return `${tens[Math.floor(x / 10)]}${x % 10 ? ' ' + ones[x % 10] : ''}`;
  };

  const threeDigits = (x: number): string => {
    const h = Math.floor(x / 100);
    const rem = x % 100;
    return `${h ? ones[h] + ' Hundred' : ''}${h && rem ? ' ' : ''}${rem ? twoDigits(rem) : ''}`;
  };

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  const parts: string[] = [];
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));

  return `${parts.join(' ')} Rupees Only`;
}
