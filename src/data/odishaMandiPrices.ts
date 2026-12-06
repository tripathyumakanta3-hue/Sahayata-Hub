export type MandiCropCategory = 'paddy_cereals' | 'pulses' | 'vegetables' | 'oilseeds';

export type PriceTrendDirection = 'up' | 'down' | 'stable';

export interface MandiMarketOption {
  id: string;
  nameEn: string;
  nameOr: string;
  rmcCode: string;
  priceOffsetFactor: number; // subtle local market spread multiplier
  seedOffset: number;
}

export interface MandiDistrictOption {
  id: string;
  nameEn: string;
  nameOr: string;
  markets: MandiMarketOption[];
}

export interface MandiStateOption {
  id: string;
  nameEn: string;
  nameOr: string;
  districts: MandiDistrictOption[];
}

export interface CropCatalogBase {
  id: string;
  category: MandiCropCategory;
  nameEn: string;
  nameOr: string;
  varietyEn: string;
  varietyOr: string;
  baseModalPrice: number; // ₹ per Quintal
  spreadMin: number; // ₹ below modal
  spreadMax: number; // ₹ above modal
  mspPrice: number | null; // Government of India MSP ₹/Quintal (null for vegetables)
  mspNoteEn?: string;
  mspNoteOr?: string;
  typicalArrivalsQtl: number;
}

export interface MandiCropRate {
  id: string;
  cropId: string;
  category: MandiCropCategory;
  nameEn: string;
  nameOr: string;
  varietyEn: string;
  varietyOr: string;
  stateNameEn: string;
  stateNameOr: string;
  districtNameEn: string;
  districtNameOr: string;
  mandiId: string;
  mandiNameEn: string;
  mandiNameOr: string;
  rmcCode: string;
  minPrice: number;
  modalPrice: number;
  maxPrice: number;
  mspPrice: number | null;
  mspNoteEn?: string;
  mspNoteOr?: string;
  dailyChangeInr: number;
  dailyChangePercent: number;
  trend: PriceTrendDirection;
  arrivalsQuintals: number;
  updatedLabelEn: string;
  updatedLabelOr: string;
}

export const MANDI_STATES: MandiStateOption[] = [
  {
    id: 'odisha',
    nameEn: 'Odisha',
    nameOr: 'ଓଡ଼ିଶା',
    districts: [
      {
        id: 'subarnapur',
        nameEn: 'Subarnapur',
        nameOr: 'ସୁବର୍ଣ୍ଣପୁର',
        markets: [
          {
            id: 'sonepur-rmc',
            nameEn: 'Sonepur RMC Mandi',
            nameOr: 'ସୋନପୁର ଆର୍‌ଏମ୍‌ସି ମଣ୍ଡି',
            rmcCode: 'OD-SBP-01',
            priceOffsetFactor: 1.01,
            seedOffset: 7,
          },
          {
            id: 'binka-rmc',
            nameEn: 'Binka RMC Market',
            nameOr: 'ବିଙ୍କା ଆର୍‌ଏମ୍‌ସି ବଜାର',
            rmcCode: 'OD-SBP-02',
            priceOffsetFactor: 0.995,
            seedOffset: 13,
          },
          {
            id: 'dunguripali-rmc',
            nameEn: 'Dunguripali RMC Yard',
            nameOr: 'ଡୁଙ୍ଗୁରିପାଲି ଆର୍‌ଏମ୍‌ସି ମଣ୍ଡି',
            rmcCode: 'OD-SBP-03',
            priceOffsetFactor: 1.02,
            seedOffset: 19,
          },
        ],
      },
      {
        id: 'sambalpur',
        nameEn: 'Sambalpur',
        nameOr: 'ସମ୍ବଲପୁର',
        markets: [
          {
            id: 'sambalpur-ainthapali',
            nameEn: 'Sambalpur RMC (Ainthapali)',
            nameOr: 'ସମ୍ବଲପୁର ଆର୍‌ଏମ୍‌ସି (ଅଇଁଠାପାଲି)',
            rmcCode: 'OD-SMB-01',
            priceOffsetFactor: 1.025,
            seedOffset: 23,
          },
          {
            id: 'kuchinda-rmc',
            nameEn: 'Kuchinda RMC Market',
            nameOr: 'କୁଚିଣ୍ଡା ଆର୍‌ଏମ୍‌ସି ବଜାର',
            rmcCode: 'OD-SMB-02',
            priceOffsetFactor: 0.99,
            seedOffset: 29,
          },
          {
            id: 'rairakhol-rmc',
            nameEn: 'Rairakhol Krushak Bazar',
            nameOr: 'ରେଢ଼ାଖୋଲ କୃଷକ ବଜାର',
            rmcCode: 'OD-SMB-03',
            priceOffsetFactor: 0.985,
            seedOffset: 31,
          },
        ],
      },
      {
        id: 'bargarh',
        nameEn: 'Bargarh',
        nameOr: 'ବରଗଡ଼',
        markets: [
          {
            id: 'bargarh-main-rmc',
            nameEn: 'Bargarh RMC Main Yard',
            nameOr: 'ବରଗଡ଼ ମୁଖ୍ୟ ଆର୍‌ଏମ୍‌ସି ମଣ୍ଡି',
            rmcCode: 'OD-BRG-01',
            priceOffsetFactor: 1.03,
            seedOffset: 37,
          },
          {
            id: 'attabira-rmc',
            nameEn: 'Attabira RMC Mandi',
            nameOr: 'ଅତାବିରା ଆର୍‌ଏମ୍‌ସି ମଣ୍ଡି',
            rmcCode: 'OD-BRG-02',
            priceOffsetFactor: 1.015,
            seedOffset: 41,
          },
          {
            id: 'padampur-rmc',
            nameEn: 'Padampur RMC Market',
            nameOr: 'ପଦ୍ମପୁର ଆର୍‌ଏମ୍‌ସି ବଜାର',
            rmcCode: 'OD-BRG-03',
            priceOffsetFactor: 0.99,
            seedOffset: 43,
          },
        ],
      },
      {
        id: 'balangir',
        nameEn: 'Balangir',
        nameOr: 'ବଲାଙ୍ଗୀର',
        markets: [
          {
            id: 'balangir-rmc',
            nameEn: 'Balangir RMC Yard',
            nameOr: 'ବଲାଙ୍ଗୀର ଆର୍‌ଏମ୍‌ସି ମଣ୍ଡି',
            rmcCode: 'OD-BLG-01',
            priceOffsetFactor: 1.005,
            seedOffset: 47,
          },
          {
            id: 'kantabanji-rmc',
            nameEn: 'Kantabanji RMC Market',
            nameOr: 'କଣ୍ଟାବାଞ୍ଜି ଆର୍‌ଏମ୍‌ସି ବଜାର',
            rmcCode: 'OD-BLG-02',
            priceOffsetFactor: 1.02,
            seedOffset: 53,
          },
          {
            id: 'titlagarh-rmc',
            nameEn: 'Titlagarh RMC Mandi',
            nameOr: 'ଟିଟିଲାଗଡ଼ ଆର୍‌ଏମ୍‌ସି ମଣ୍ଡି',
            rmcCode: 'OD-BLG-03',
            priceOffsetFactor: 0.992,
            seedOffset: 59,
          },
        ],
      },
      {
        id: 'cuttack',
        nameEn: 'Cuttack',
        nameOr: 'କଟକ',
        markets: [
          {
            id: 'cuttack-chhatra-bazar',
            nameEn: 'Cuttack Chhatra Bazar RMC',
            nameOr: 'କଟକ ଛତ୍ରବଜାର ଆର୍‌ଏମ୍‌ସି',
            rmcCode: 'OD-CTC-01',
            priceOffsetFactor: 1.04,
            seedOffset: 61,
          },
          {
            id: 'banki-rmc',
            nameEn: 'Banki RMC Mandi',
            nameOr: 'ବାଙ୍କୀ ଆର୍‌ଏମ୍‌ସି ମଣ୍ଡି',
            rmcCode: 'OD-CTC-02',
            priceOffsetFactor: 1.0,
            seedOffset: 67,
          },
        ],
      },
      {
        id: 'khordha',
        nameEn: 'Khordha',
        nameOr: 'ଖୋର୍ଦ୍ଧା',
        markets: [
          {
            id: 'aiginia-bhubaneswar',
            nameEn: 'Bhubaneswar Aiginia RMC',
            nameOr: 'ଭୁବନେଶ୍ୱର ଆଇଗିଣିଆ ଆର୍‌ଏମ୍‌ସି',
            rmcCode: 'OD-KHD-01',
            priceOffsetFactor: 1.05,
            seedOffset: 71,
          },
          {
            id: 'jatni-rmc',
            nameEn: 'Jatni RMC Market',
            nameOr: 'ଜଟଣୀ ଆର୍‌ଏମ୍‌ସି ବଜାର',
            rmcCode: 'OD-KHD-02',
            priceOffsetFactor: 1.015,
            seedOffset: 73,
          },
        ],
      },
      {
        id: 'puri',
        nameEn: 'Puri',
        nameOr: 'ପୁରୀ',
        markets: [
          {
            id: 'sakhigopal-rmc',
            nameEn: 'Sakhigopal RMC Market',
            nameOr: 'ସାକ୍ଷୀଗୋପାଳ ଆର୍‌ଏମ୍‌ସି ବଜାର',
            rmcCode: 'OD-PRI-01',
            priceOffsetFactor: 1.01,
            seedOffset: 79,
          },
          {
            id: 'nimapada-rmc',
            nameEn: 'Nimapada RMC Mandi',
            nameOr: 'ନିମାପଡ଼ା ଆର୍‌ଏମ୍‌ସି ମଣ୍ଡି',
            rmcCode: 'OD-PRI-02',
            priceOffsetFactor: 0.995,
            seedOffset: 83,
          },
        ],
      },
      {
        id: 'balasore',
        nameEn: 'Balasore',
        nameOr: 'ବାଲେଶ୍ୱର',
        markets: [
          {
            id: 'balasore-rmc',
            nameEn: 'Balasore RMC Main Yard',
            nameOr: 'ବାଲେଶ୍ୱର ମୁଖ୍ୟ ଆର୍‌ଏମ୍‌ସି',
            rmcCode: 'OD-BLS-01',
            priceOffsetFactor: 1.01,
            seedOffset: 89,
          },
          {
            id: 'jaleswar-rmc',
            nameEn: 'Jaleswar RMC Market',
            nameOr: 'ଜଳେଶ୍ୱର ଆର୍‌ଏମ୍‌ସି ବଜାର',
            rmcCode: 'OD-BLS-02',
            priceOffsetFactor: 0.99,
            seedOffset: 97,
          },
        ],
      },
    ],
  },
  {
    id: 'chhattisgarh',
    nameEn: 'Chhattisgarh (Border Markets)',
    nameOr: 'ଛତିଶଗଡ଼ (ସୀମାନ୍ତ ବଜାର)',
    districts: [
      {
        id: 'raipur',
        nameEn: 'Raipur',
        nameOr: 'ରାୟପୁର',
        markets: [
          {
            id: 'raipur-krishi-upaj',
            nameEn: 'Raipur Krishi Upaj Mandi',
            nameOr: 'ରାୟପୁର କୃଷି ଉପଜ ମଣ୍ଡି',
            rmcCode: 'CG-RPR-01',
            priceOffsetFactor: 1.02,
            seedOffset: 103,
          },
        ],
      },
      {
        id: 'mahasamund',
        nameEn: 'Mahasamund',
        nameOr: 'ମହାସମୁନ୍ଦ',
        markets: [
          {
            id: 'saraipali-mandi',
            nameEn: 'Saraipali Border Mandi',
            nameOr: 'ସରାଇପାଲି ସୀମାନ୍ତ ମଣ୍ଡି',
            rmcCode: 'CG-MSM-02',
            priceOffsetFactor: 1.005,
            seedOffset: 109,
          },
        ],
      },
    ],
  },
  {
    id: 'andhra_pradesh',
    nameEn: 'Andhra Pradesh (Border Markets)',
    nameOr: 'ଆନ୍ଧ୍ରପ୍ରଦେଶ (ସୀମାନ୍ତ ବଜାର)',
    districts: [
      {
        id: 'srikakulam',
        nameEn: 'Srikakulam',
        nameOr: 'ଶ୍ରୀକାକୁଲମ୍',
        markets: [
          {
            id: 'srikakulam-amc',
            nameEn: 'Srikakulam AMC Market',
            nameOr: 'ଶ୍ରୀକାକୁଲମ୍ ଏଏମ୍‌ସି ବଜାର',
            rmcCode: 'AP-SKL-01',
            priceOffsetFactor: 1.015,
            seedOffset: 113,
          },
        ],
      },
    ],
  },
];

const ODISHA_CROP_CATALOG: CropCatalogBase[] = [
  // 1. Paddy & Cereals
  {
    id: 'paddy-common',
    category: 'paddy_cereals',
    nameEn: 'Paddy (Common)',
    nameOr: 'ଧାନ (ସାଧାରଣ / ସ୍ୱର୍ଣ୍ଣ)',
    varietyEn: 'Swarna / MTU-1001 FAQ',
    varietyOr: 'ସ୍ୱର୍ଣ୍ଣ / MTU-1001',
    baseModalPrice: 2360,
    spreadMin: 120,
    spreadMax: 140,
    mspPrice: 2300,
    mspNoteEn: 'Central MSP ₹2,300 (+₹800 Odisha input aid = ₹3,100 at PACS)',
    mspNoteOr: 'କେନ୍ଦ୍ର MSP ₹୨,୩୦୦ (ଓଡ଼ିଶା ପ୍ୟାକ୍ସରେ ଇନପୁଟ୍ ସହାୟତା ସହ ₹୩,୧୦୦)',
    typicalArrivalsQtl: 640,
  },
  {
    id: 'paddy-grade-a',
    category: 'paddy_cereals',
    nameEn: 'Paddy (Grade-A Fine)',
    nameOr: 'ଧାନ (ଗ୍ରେଡ୍-ଏ / ସରୁ)',
    varietyEn: 'Pooja / Lalat Fine',
    varietyOr: 'ପୂଜା / ଲଲାଟ ସରୁ',
    baseModalPrice: 2440,
    spreadMin: 130,
    spreadMax: 170,
    mspPrice: 2320,
    mspNoteEn: 'Central Grade-A MSP ₹2,320/Qtl',
    mspNoteOr: 'କେନ୍ଦ୍ର ଗ୍ରେଡ୍-ଏ MSP ₹୨,୩୨୦/କ୍ୱିଣ୍ଟାଲ୍',
    typicalArrivalsQtl: 380,
  },
  {
    id: 'maize',
    category: 'paddy_cereals',
    nameEn: 'Maize (Hybrid Yellow)',
    nameOr: 'ମକା (ହାଇବ୍ରିଡ୍ ହଳଦିଆ)',
    varietyEn: 'Dry Yellow Grain',
    varietyOr: 'ଶୁଖିଲା ହଳଦିଆ ମକା',
    baseModalPrice: 2290,
    spreadMin: 150,
    spreadMax: 160,
    mspPrice: 2225,
    typicalArrivalsQtl: 215,
  },
  {
    id: 'ragi',
    category: 'paddy_cereals',
    nameEn: 'Ragi (Finger Millet)',
    nameOr: 'ମାଣ୍ଡିଆ',
    varietyEn: 'Odisha Millet FAQ',
    varietyOr: 'ଓଡ଼ିଶା ମିଲେଟ୍ FAQ',
    baseModalPrice: 4320,
    spreadMin: 180,
    spreadMax: 190,
    mspPrice: 4290,
    typicalArrivalsQtl: 95,
  },

  // 2. Pulses
  {
    id: 'moong',
    category: 'pulses',
    nameEn: 'Green Gram (Moong)',
    nameOr: 'ମୁଗ ଡାଲି (ଗୋଟା)',
    varietyEn: 'Desi / Nayagarh Green',
    varietyOr: 'ଦେଶୀ ସବୁଜ ମୁଗ',
    baseModalPrice: 8820,
    spreadMin: 340,
    spreadMax: 420,
    mspPrice: 8682,
    typicalArrivalsQtl: 145,
  },
  {
    id: 'biri',
    category: 'pulses',
    nameEn: 'Black Gram (Biri)',
    nameOr: 'ବିରି',
    varietyEn: 'FAQ Whole Black',
    varietyOr: 'କଳା ବିରି FAQ',
    baseModalPrice: 7580,
    spreadMin: 290,
    spreadMax: 350,
    mspPrice: 7400,
    typicalArrivalsQtl: 118,
  },
  {
    id: 'arhar',
    category: 'pulses',
    nameEn: 'Arhar / Tur (Pigeon Pea)',
    nameOr: 'ହରଡ଼',
    varietyEn: 'Red / Kandul Local',
    varietyOr: 'ଲାଲ୍ / କାନ୍ଦୁଲ',
    baseModalPrice: 7740,
    spreadMin: 310,
    spreadMax: 390,
    mspPrice: 7550,
    typicalArrivalsQtl: 86,
  },
  {
    id: 'chana',
    category: 'pulses',
    nameEn: 'Bengal Gram (Chana)',
    nameOr: 'ବୁଟ',
    varietyEn: 'Desi Brown Chana',
    varietyOr: 'ଦେଶୀ ବୁଟ',
    baseModalPrice: 5720,
    spreadMin: 220,
    spreadMax: 260,
    mspPrice: 5650,
    typicalArrivalsQtl: 74,
  },

  // 3. Oilseeds
  {
    id: 'groundnut',
    category: 'oilseeds',
    nameEn: 'Groundnut (In-Shell)',
    nameOr: 'ଚିନାବାଦାମ',
    varietyEn: 'Bold Dry Pods',
    varietyOr: 'ଶୁଖିଲା ଚିନାବାଦାମ',
    baseModalPrice: 6910,
    spreadMin: 280,
    spreadMax: 340,
    mspPrice: 6783,
    typicalArrivalsQtl: 162,
  },
  {
    id: 'mustard',
    category: 'oilseeds',
    nameEn: 'Mustard Seed',
    nameOr: 'ସୋରିଷ',
    varietyEn: 'Black / Yellow Local',
    varietyOr: 'କଳା / ହଳଦିଆ ସୋରିଷ',
    baseModalPrice: 6040,
    spreadMin: 240,
    spreadMax: 290,
    mspPrice: 5950,
    typicalArrivalsQtl: 110,
  },
  {
    id: 'sesame',
    category: 'oilseeds',
    nameEn: 'Sesame (Til)',
    nameOr: 'ରାଶି',
    varietyEn: 'White / Mixed Oilseed',
    varietyOr: 'ଧଳା / ମିଶ୍ରିତ ରାଶି',
    baseModalPrice: 9380,
    spreadMin: 360,
    spreadMax: 430,
    mspPrice: 9267,
    typicalArrivalsQtl: 58,
  },

  // 4. Vegetables (Daily Auction Market Rates — No Central MSP)
  {
    id: 'potato',
    category: 'vegetables',
    nameEn: 'Potato',
    nameOr: 'ଆଳୁ',
    varietyEn: 'Jyoti / Local Medium',
    varietyOr: 'ଜ୍ୟୋତି / ମଧ୍ୟମ ଆଳୁ',
    baseModalPrice: 2150,
    spreadMin: 210,
    spreadMax: 260,
    mspPrice: null,
    typicalArrivalsQtl: 490,
  },
  {
    id: 'onion',
    category: 'vegetables',
    nameEn: 'Onion',
    nameOr: 'ପିଆଜ',
    varietyEn: 'Nasik / Bolangir Red',
    varietyOr: 'ନାସିକ୍ / ବଲାଙ୍ଗୀର ଲାଲ୍ ପିଆଜ',
    baseModalPrice: 2860,
    spreadMin: 280,
    spreadMax: 340,
    mspPrice: null,
    typicalArrivalsQtl: 410,
  },
  {
    id: 'tomato',
    category: 'vegetables',
    nameEn: 'Tomato',
    nameOr: 'ଟମାଟୋ',
    varietyEn: 'Desi Firm Hybrid',
    varietyOr: 'ଦେଶୀ ହାଇବ୍ରିଡ୍ ଟମାଟୋ',
    baseModalPrice: 2420,
    spreadMin: 340,
    spreadMax: 390,
    mspPrice: null,
    typicalArrivalsQtl: 325,
  },
  {
    id: 'brinjal',
    category: 'vegetables',
    nameEn: 'Brinjal',
    nameOr: 'ବାଇଗଣ',
    varietyEn: 'Local Purple Round',
    varietyOr: 'ଦେଶୀ ଗୋଲ ବାଇଗଣ',
    baseModalPrice: 2280,
    spreadMin: 260,
    spreadMax: 310,
    mspPrice: null,
    typicalArrivalsQtl: 195,
  },
  {
    id: 'green-chilli',
    category: 'vegetables',
    nameEn: 'Green Chilli',
    nameOr: 'କଞ୍ଚା ଲଙ୍କା',
    varietyEn: 'Spicy Local Green',
    varietyOr: 'ରାଗ ଦେଶୀ କଞ୍ଚା ଲଙ୍କା',
    baseModalPrice: 4850,
    spreadMin: 480,
    spreadMax: 560,
    mspPrice: null,
    typicalArrivalsQtl: 120,
  },
];

export const MANDI_CATEGORY_TABS: Array<{
  id: 'all' | MandiCropCategory;
  labelEn: string;
  labelOr: string;
}> = [
  { id: 'all', labelEn: 'All Crops', labelOr: 'ସମସ୍ତ ଫସଲ' },
  { id: 'paddy_cereals', labelEn: 'Paddy & Cereals', labelOr: 'ଧାନ ଓ ଶସ୍ୟ' },
  { id: 'pulses', labelEn: 'Pulses', labelOr: 'ଡାଲି ଜାତୀୟ' },
  { id: 'vegetables', labelEn: 'Vegetables', labelOr: 'ପନିପରିବା' },
  { id: 'oilseeds', labelEn: 'Oilseeds', labelOr: 'ତୈଳବୀଜ' },
];

function deterministicHash(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function roundToTen(val: number): number {
  return Math.round(val / 10) * 10;
}

export function getMandiCropRates(params: {
  stateId: string;
  districtId: string;
  mandiId: string; // specific mandi id OR 'all'
}): MandiCropRate[] {
  const state = MANDI_STATES.find((s) => s.id === params.stateId) ?? MANDI_STATES[0];
  const district =
    state.districts.find((d) => d.id === params.districtId) ?? state.districts[0];
  const targetMarkets =
    params.mandiId === 'all'
      ? district.markets
      : district.markets.filter((m) => m.id === params.mandiId).length > 0
      ? district.markets.filter((m) => m.id === params.mandiId)
      : [district.markets[0]];

  const today = new Date();
  const dateSeed = today.getFullYear() * 1000 + (today.getMonth() + 1) * 40 + today.getDate();
  const formattedEn = today.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const results: MandiCropRate[] = [];

  for (const market of targetMarkets) {
    for (let i = 0; i < ODISHA_CROP_CATALOG.length; i++) {
      const crop = ODISHA_CROP_CATALOG[i];
      const h1 = deterministicHash(dateSeed + market.seedOffset * 17 + i * 31);
      const h2 = deterministicHash(dateSeed * 3 + market.seedOffset * 11 + i * 47);

      // Market-adjusted modal price with realistic small daily fluctuation
      const marketAdjusted = crop.baseModalPrice * market.priceOffsetFactor;
      const jitterPct = (h1 - 0.46) * 0.06; // ~ -2.8% to +3.2%
      const modalPrice = roundToTen(marketAdjusted * (1 + jitterPct));
      const minPrice = Math.max(400, roundToTen(modalPrice - crop.spreadMin * (0.85 + h2 * 0.3)));
      const maxPrice = roundToTen(modalPrice + crop.spreadMax * (0.85 + (1 - h2) * 0.3));

      // Daily delta vs yesterday
      const rawDeltaPct = (h2 - 0.44) * 5.6; // -2.5% to +3.1%
      let dailyChangeInr = roundToTen((modalPrice * rawDeltaPct) / 100);
      let trend: PriceTrendDirection = 'stable';
      if (dailyChangeInr >= 10) {
        trend = 'up';
      } else if (dailyChangeInr <= -10) {
        trend = 'down';
      } else {
        dailyChangeInr = 0;
        trend = 'stable';
      }

      const dailyChangePercent =
        modalPrice > 0 ? Number(((dailyChangeInr / modalPrice) * 100).toFixed(1)) : 0;

      const arrivalsQuintals = Math.max(
        20,
        Math.round(crop.typicalArrivalsQtl * (0.75 + h1 * 0.55))
      );

      results.push({
        id: `${market.id}_${crop.id}`,
        cropId: crop.id,
        category: crop.category,
        nameEn: crop.nameEn,
        nameOr: crop.nameOr,
        varietyEn: crop.varietyEn,
        varietyOr: crop.varietyOr,
        stateNameEn: state.nameEn,
        stateNameOr: state.nameOr,
        districtNameEn: district.nameEn,
        districtNameOr: district.nameOr,
        mandiId: market.id,
        mandiNameEn: market.nameEn,
        mandiNameOr: market.nameOr,
        rmcCode: market.rmcCode,
        minPrice,
        modalPrice,
        maxPrice,
        mspPrice: crop.mspPrice,
        mspNoteEn: crop.mspNoteEn,
        mspNoteOr: crop.mspNoteOr,
        dailyChangeInr,
        dailyChangePercent,
        trend,
        arrivalsQuintals,
        updatedLabelEn: `${formattedEn}, 09:30 AM`,
        updatedLabelOr: `${formattedEn}, ସକାଳ ୦୯:୩୦`,
      });
    }
  }

  return results;
}
