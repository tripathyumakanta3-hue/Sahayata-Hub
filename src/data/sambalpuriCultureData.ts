import type { ModuleId } from '../types';

export type RegionalUiLang = 'sbp' | 'or' | 'en';
export type ChatLanguageCode = 'sbp' | 'des' | 'or' | 'hi' | 'en';

export type VerifiedRoleBadge =
  | 'certified_farmer'
  | 'certified_teacher'
  | 'verified_official'
  | 'verified_citizen';

export type ChatActionId =
  | 'crop_diagnostic'
  | 'book_laborer'
  | 'govt_scheme'
  | 'weather_alert'
  | 'civic_report'
  | 'learner_hub'
  | 'health_help';

export interface RoleBadgeMeta {
  id: VerifiedRoleBadge;
  labelEn: string;
  labelOr: string;
  labelSbp: string;
  accentTextClass: string;
}

export const ROLE_BADGE_META: Record<VerifiedRoleBadge, RoleBadgeMeta> = {
  certified_farmer: {
    id: 'certified_farmer',
    labelEn: 'Certified Farmer',
    labelOr: 'ପ୍ରମାଣିତ ଚାଷୀ',
    labelSbp: 'ପ୍ରମାଣିତ୍ ଚାଷୀ',
    accentTextClass: 'text-emerald-800',
  },
  certified_teacher: {
    id: 'certified_teacher',
    labelEn: 'Certified Teacher',
    labelOr: 'ପ୍ରମାଣିତ ଶିକ୍ଷକ',
    labelSbp: 'ପ୍ରମାଣିତ୍ ଶିକ୍ଷକ୍',
    accentTextClass: 'text-indigo-800',
  },
  verified_official: {
    id: 'verified_official',
    labelEn: 'Verified Official',
    labelOr: 'ଯାଞ୍ଚିତ ଅଧିକାରୀ',
    labelSbp: 'ଯାଞ୍ଚିତ୍ ଅଧିକାରୀ',
    accentTextClass: 'text-[#8B1E24]',
  },
  verified_citizen: {
    id: 'verified_citizen',
    labelEn: 'Verified Member',
    labelOr: 'ଯାଞ୍ଚିତ ସଦସ୍ୟ',
    labelSbp: 'ଯାଞ୍ଚିତ୍ ସଦସ୍ୟ',
    accentTextClass: 'text-slate-700',
  },
};

export interface ChatActionMeta {
  id: ChatActionId;
  moduleId: ModuleId;
  labelEn: string;
  labelOr: string;
  labelSbp: string;
  shortDescEn: string;
}

export const CHAT_ACTION_CATALOG: Record<ChatActionId, ChatActionMeta> = {
  crop_diagnostic: {
    id: 'crop_diagnostic',
    moduleId: 'krishi',
    labelEn: 'Crop Diagnostic',
    labelOr: 'ଫସଲ ରୋଗ ପରୀକ୍ଷା',
    labelSbp: 'ଫସଲ୍ ରୋଗ୍ ଯାଞ୍ଚ',
    shortDescEn: 'Scan diseased leaves & soil cards',
  },
  book_laborer: {
    id: 'book_laborer',
    moduleId: 'rojgar',
    labelEn: 'Book Laborer / Tractor',
    labelOr: 'ଶ୍ରମିକ / ଟ୍ରାକ୍ଟର ବୁକ୍',
    labelSbp: 'ଶ୍ରମିକ୍ / ଟ୍ରାକ୍ଟର୍ ବୁକ୍',
    shortDescEn: 'Find verified local farm workers',
  },
  govt_scheme: {
    id: 'govt_scheme',
    moduleId: 'schemes',
    labelEn: 'Access Govt Scheme',
    labelOr: 'ସରକାରୀ ଯୋଜନା ଦେଖନ୍ତୁ',
    labelSbp: 'ସରକାରୀ ଯୋଜନା ଖୋଲୁନ୍',
    shortDescEn: 'Check eligibility & benefits',
  },
  weather_alert: {
    id: 'weather_alert',
    moduleId: 'weather',
    labelEn: 'Weather & Rain Alert',
    labelOr: 'ପାଣିପାଗ ସତର୍କତା',
    labelSbp: 'ବରଷା-ପାଣିପାଗ୍ ଖବର୍',
    shortDescEn: 'Live local forecast & advisories',
  },
  civic_report: {
    id: 'civic_report',
    moduleId: 'civic',
    labelEn: 'Report Civic Issue',
    labelOr: 'ଗ୍ରାମ୍ୟ ସମସ୍ୟା ଜଣାନ୍ତୁ',
    labelSbp: 'ଗାଁ ସମସ୍ୟା ବତାଉନ୍',
    shortDescEn: 'Road, water & electricity reports',
  },
  learner_hub: {
    id: 'learner_hub',
    moduleId: 'learner',
    labelEn: 'Open Learner Hub',
    labelOr: 'ଲର୍ଣ୍ଣର୍ ହବ୍ ଖୋଲନ୍ତୁ',
    labelSbp: 'ପାଠପଢ଼ା ହବ୍ ଖୋଲୁନ୍',
    shortDescEn: 'Class homework, quizzes & science quests',
  },
  health_help: {
    id: 'health_help',
    moduleId: 'swasthya',
    labelEn: 'Health Guidance',
    labelOr: 'ସ୍ୱାସ୍ଥ୍ୟ ସହାୟତା',
    labelSbp: 'ସ୍ୱାସ୍ଥ୍ୟ ସାହାଜ୍ୟ',
    shortDescEn: 'Triage & maternal health info',
  },
};

export interface ChatLanguageOption {
  code: ChatLanguageCode;
  nativeLabel: string;
  englishLabel: string;
  speechRecognitionLang: string;
  ttsLang: string;
  sampleGreeting: string;
}

export const CHAT_LANGUAGES: ChatLanguageOption[] = [
  {
    code: 'sbp',
    nativeLabel: 'ସମ୍ବଲପୁରୀ',
    englishLabel: 'Sambalpuri',
    speechRecognitionLang: 'or-IN',
    ttsLang: 'or-IN',
    sampleGreeting: 'ଜୁହାର୍! କେନ୍ତା ଅଛନ୍?',
  },
  {
    code: 'des',
    nativeLabel: 'ଦେଶିଆ',
    englishLabel: 'Desia',
    speechRecognitionLang: 'or-IN',
    ttsLang: 'or-IN',
    sampleGreeting: 'ଜୁହାର୍! କେନ୍ତା ଅଛ?',
  },
  {
    code: 'or',
    nativeLabel: 'ଓଡ଼ିଆ',
    englishLabel: 'Odia',
    speechRecognitionLang: 'or-IN',
    ttsLang: 'or-IN',
    sampleGreeting: 'ନମସ୍କାର! କେମିତି ଅଛନ୍ତି?',
  },
  {
    code: 'hi',
    nativeLabel: 'हिन्दी',
    englishLabel: 'Hindi',
    speechRecognitionLang: 'hi-IN',
    ttsLang: 'hi-IN',
    sampleGreeting: 'नमस्ते! आप कैसे हैं?',
  },
  {
    code: 'en',
    nativeLabel: 'English',
    englishLabel: 'English',
    speechRecognitionLang: 'en-IN',
    ttsLang: 'en-IN',
    sampleGreeting: 'Hello! How are you?',
  },
];

export interface CulturalFestival {
  id: string;
  monthIndex: number; // 1 = Jan .. 12 = Dec
  season: 'monsoon' | 'autumn' | 'winter' | 'summer';
  nameSbp: string;
  nameOr: string;
  nameEn: string;
  tithiSbp: string;
  tithiOr: string;
  tithiEn: string;
  greetingSbp: string;
  greetingOr: string;
  regionHighlight: string;
  summarySbp: string;
  summaryOr: string;
  summaryEn: string;
  ritualsSbp: string;
  ritualsOr: string;
  dishesSbp: string;
  dishesOr: string;
  folkArt: string;
  featured?: boolean;
}

export const CULTURAL_FESTIVALS: CulturalFestival[] = [
  {
    id: 'nuakhai',
    monthIndex: 9,
    season: 'monsoon',
    nameSbp: 'ନୂଆଁଖାଇ (ନବାନ୍ନ ପର୍ବ)',
    nameOr: 'ନୂଆଁଖାଇ (ପଶ୍ଚିମ ଓଡ଼ିଶାର ଗଣପର୍ବ)',
    nameEn: 'Nuakhai (Western Odisha Harvest Festival)',
    tithiSbp: 'ଭାଦ୍ରବ ଶୁକ୍ଳ ପଞ୍ଚମୀ (ଗଣେଶ ପୂଜାର୍ ଆରଦିନ୍)',
    tithiOr: 'ଭାଦ୍ରବ ଶୁକ୍ଳ ପଞ୍ଚମୀ',
    tithiEn: 'Bhadraba Shukla Panchami (Aug–Sep)',
    greetingSbp: 'ନୂଆଁଖାଇ ଜୁହାର୍!',
    greetingOr: 'ନୂଆଁଖାଇର ହାର୍ଦ୍ଦିକ ଶୁଭେଚ୍ଛା ଓ ଜୁହାର!',
    regionHighlight: 'ସମ୍ବଲପୁର, ବରଗଡ଼, ବଲାଙ୍ଗୀର, ସୁବର୍ଣ୍ଣପୁର, କଳାହାଣ୍ଡି, ଝାରସୁଗୁଡ଼ା, ସୁନ୍ଦରଗଡ଼, ବୌଦ୍ଧ, ଦେବଗଡ଼, ନୂଆପଡ଼ା',
    summarySbp:
      'ଆମର୍ ପଶ୍ଚିମ ଓଡ଼ିଶାର୍ ସବୁନୁ ବଡ଼୍ ଗଣପର୍ବ। ନୂଆଁ ଧାନର୍ ଚୁଡ଼ା ଆର୍ ଖିରି ମାଁ ସମଲେଶ୍ୱରୀ ଆର୍ ଇଷ୍ଟଦେବୀଙ୍କୁ ଲାଗି କରି ପରିବାର୍ ସାଙ୍ଗେ ବସି ନୂଆଁ ଖାଏସନ୍ ଆର୍ ବଡ଼୍ ମାନଙ୍କୁ ଜୁହାର୍ ଭେଟ୍ କରସନ୍।',
    summaryOr:
      'ପଶ୍ଚିମ ଓଡ଼ିଶାର ସବୁଠାରୁ ବଡ଼ କୃଷିଭିତ୍ତିକ ଗଣପର୍ବ। ନୂଆ ଧାନର ନବାନ୍ନ ଇଷ୍ଟଦେବୀ ମାଁ ସମଲେଶ୍ୱରୀଙ୍କୁ ଅର୍ପଣ କରି ପରିବାର ସହ ମିଶି ଖାଇବା ଓ ଜୁହାର ଭେଟ୍ ଏହି ପର୍ବର ମୁଖ୍ୟ ପରମ୍ପରା।',
    summaryEn:
      'Western Odisha’s grandest agrarian festival celebrating the first rice harvest offered to Goddess Samaleswari, followed by family feasting and Nuakhai Juhar.',
    ritualsSbp: 'ଲଗ୍ନ ଅନୁସାରେ ମାଁ ସମଲେଇଙ୍କୁ ନବାନ୍ନ ଲାଗି, ଜୁହାର୍ ଭେଟ୍, ନୂଆଁଖାଇ ଭେଟ୍‌ଘାଟ୍।',
    ritualsOr: 'ଶୁଭ ଲଗ୍ନରେ ନବାନ୍ନ ଲାଗି, ଗୁରୁଜନଙ୍କୁ ଜୁହାର ଭେଟ୍ ଓ ସାଂସ୍କୃତିକ ଭେଟ୍‌ଘାଟ୍।',
    dishesSbp: 'ନୂଆଁ ଚୁଡ଼ା-ଗୁଡ଼, ଆରିସା, କାକରା, ମଣ୍ଡା ପିଠା, ଖିରି, ପାତଳଘଣ୍ଟା ଖଟା, ସରସତିଆ।',
    dishesOr: 'ନୂଆ ଚୁଡ଼ା, ଆରିସା ପିଠା, କାକରା, ମଣ୍ଡା, ଖିରି ଓ ପାରମ୍ପରିକ ଶାଗ-ଖଟା।',
    folkArt: 'ଡାଲ୍‌ଖାଇ, ରସର୍‌କେଲି, ମାଇଲାଜଡ଼, ଚୁଟ୍‌କୁଚୁଟା, ଢୋଲ୍-ନିଶାନ୍-ତାଶା',
    featured: true,
  },
  {
    id: 'sambalpuri-din',
    monthIndex: 8,
    season: 'monsoon',
    nameSbp: 'ସମ୍ବଲପୁରୀ ଦିନ୍ (ଭାଷା ଓ ସ୍ୱାଭିମାନ ଦିବସ)',
    nameOr: 'ସମ୍ବଲପୁରୀ ଦିବସ (ଗୁରୁ ସତ୍ୟନାରାୟଣ ବହିଦାର ଜୟନ୍ତୀ)',
    nameEn: 'Sambalpuri Day (Language & Handloom Pride)',
    tithiSbp: 'ଅଗଷ୍ଟ ୧ ତାରିଖ (ପ୍ରତି ବର୍ଷ)',
    tithiOr: 'ଅଗଷ୍ଟ ୧ ତାରିଖ',
    tithiEn: 'August 1 every year',
    greetingSbp: 'ସମ୍ବଲପୁରୀ ଦିନ୍‌ର୍ ଜୁହାର୍ ଆର୍ ଶୁଭେଚ୍ଛା!',
    greetingOr: 'ସମ୍ବଲପୁରୀ ଦିବସର ହାର୍ଦ୍ଦିକ ଶୁଭେଚ୍ଛା!',
    regionHighlight: 'ସମଗ୍ର ପଶ୍ଚିମ ଓଡ଼ିଶା ଓ ବିଶ୍ୱର ସମ୍ବଲପୁରୀ ସମାଜ',
    summarySbp:
      'ସମ୍ବଲପୁରୀ ଭାଷାର୍ ପୁରୋଧା ଗୁରୁ ସତ୍ୟନାରାୟଣ ବହିଦାରଙ୍କର୍ ଜନ୍ମଦିନକେ ସମ୍ବଲପୁରୀ ଦିନ୍ ହିସାବେ ପାଲନ୍ କରାଯାଏସି। ସଭେ ସମ୍ବଲପୁରୀ ପାଟ-ଶାଢ଼ୀ, ଗାମୁଛା ପିନ୍ଧି ଆମର୍ ଭାଷା ଆର୍ ବୁଣାକାରୀର୍ ଗର୍ବ ଦେଖାଏସନ୍।',
    summaryOr:
      'ସମ୍ବଲପୁରୀ ଭାଷାର ପୁରୋଧା ଗୁରୁ ସତ୍ୟନାରାୟଣ ବହିଦାରଙ୍କ ଜୟନ୍ତୀରେ ପାଳିତ ଏହି ଦିବସରେ ସମ୍ବଲପୁରୀ ହସ୍ତତନ୍ତ ବସ୍ତ୍ର ପରିଧାନ, କବିତା ପାଠ ଓ ଲୋକସଙ୍ଗୀତ କାର୍ଯ୍ୟକ୍ରମ ହୁଏ।',
    summaryEn:
      'Celebrated on Guru Satyanarayan Bohidar’s birth anniversary, honoring Sambalpuri language, literature, and world-famous Pasapalli & Ikat weavers.',
    ritualsSbp: 'ସମ୍ବଲପୁରୀ ବସ୍ତ୍ର ପରିଧାନ୍, ସାହିତ୍ୟ ଆସର୍, ଲୋକଗୀତ୍ ଓ ସମ୍ବଲପୁରୀ ଭାଷା ସଚେତନତା।',
    ritualsOr: 'ସମ୍ବଲପୁରୀ ବସ୍ତ୍ର ପରିଧାନ, ବୁଣାକାର ସମ୍ବର୍ଦ୍ଧନା ଓ ସାହିତ୍ୟ ସଭା।',
    dishesSbp: 'ଆରିସା, ଲେଥା, ପଖାଳ-ବଡ଼ିଚୁରା, ଖିରି।',
    dishesOr: 'ପାରମ୍ପରିକ ପିଠାପଣା, ପଖାଳ ଓ ବଡ଼ିଚୁରା।',
    folkArt: 'ସମ୍ବଲପୁରୀ ବାନ୍ଧକଳା (ପାସାପାଲି, ଶଙ୍ଖ, ଚକ୍ର), ସମ୍ବଲପୁରୀ କବିତା ଆସର',
    featured: true,
  },
  {
    id: 'sital-sasthi',
    monthIndex: 6,
    season: 'summer',
    nameSbp: 'ଶୀତଳଷଷ୍ଠୀ ଯାତ୍ରା',
    nameOr: 'ଶୀତଳଷଷ୍ଠୀ ଯାତ୍ରା (ସମ୍ବଲପୁର)',
    nameEn: 'Sital Sasthi Yatra',
    tithiSbp: 'ଜ୍ୟେଷ୍ଠ ଶୁକ୍ଳ ଷଷ୍ଠୀ (ମେ–ଜୁନ୍)',
    tithiOr: 'ଜ୍ୟେଷ୍ଠ ଶୁକ୍ଳ ଷଷ୍ଠୀ',
    tithiEn: 'Jyeshtha Shukla Shasthi (May–Jun)',
    greetingSbp: 'ଜୟ ବାବା ଶିବଶଙ୍କର! ଶୀତଳଷଷ୍ଠୀ ଜୁହାର୍!',
    greetingOr: 'ଶୀତଳଷଷ୍ଠୀ ଯାତ୍ରାର ଶୁଭେଚ୍ଛା!',
    regionHighlight: 'ସମ୍ବଲପୁର (ନନ୍ଦପଡ଼ା, ଝାଡ଼ୁଆପଡ଼ା, ମୁଦିପଡ଼ା, ବଡ଼ବଜାର)',
    summarySbp:
      'ମହାଦେବ ଶିବ ଆର୍ ମାଁ ପାର୍ବତୀଙ୍କର୍ ଦିବ୍ୟ ବିଭାଘର୍। ସମ୍ବଲପୁରର୍ ଗଳିକନ୍ଦି ଢୋଲ୍-ନିଶାନ୍, ଘଣ୍ଟ, ଲୋକନୃତ୍ୟ ଆର୍ ଆଲୋକମାଳାରେ ଝଲସି ଉଠସି।',
    summaryOr:
      'ଭଗବାନ ଶିବ ଓ ମାତା ପାର୍ବତୀଙ୍କ ଦିବ୍ୟ ବିବାହ ଉତ୍ସବ। ନନ୍ଦପଡ଼ା, ଝାଡ଼ୁଆପଡ଼ା ଓ ମୁଦିପଡ଼ାର ଭବ୍ୟ ବରଯାତ୍ରୀ ଓ ଲୋକକଳା ଶୋଭାଯାତ୍ରା ବିଶ୍ୱପ୍ରସିଦ୍ଧ।',
    summaryEn:
      'Grand celestial wedding carnival of Lord Shiva and Goddess Parvati in Sambalpur featuring nocturnal folk processions, drum ensembles, and theatre.',
    ritualsSbp: 'ଥାଳ ଉଠା, ପତର୍‌ପେଣ୍ଡି (ନିର୍ବନ୍ଧ), ଗୁଆଗୁଣ୍ଡା, ବିଭାଘର୍ ଆର୍ ଯୁଗଳ ଦର୍ଶନ୍।',
    ritualsOr: 'ପତରପେଣ୍ଡି, ଗୁଆଗୁଣ୍ଡା, ଦେବ ବିବାହ ଓ ଯୁଗଳମୂର୍ତ୍ତି ନଗର ପରିକ୍ରମା।',
    dishesSbp: 'ମନ୍ଦିର ଭୋଗ, ପଣା, ଲଡ଼ୁ, ସରବତ୍, ଦହିବରା।',
    dishesOr: 'ଅମୃତ ପଣା, ମିଷ୍ଟାନ୍ନ ଓ ମନ୍ଦିର ପ୍ରସାଦ।',
    folkArt: 'ଘଣ୍ଟବାଦ୍ୟ, ଦୁଲ୍‌ଦୁଲି, ସମ୍ପ୍ରଦା, କୃଷ୍ଣଗୁରୁ, ବାଘନାଚ',
  },
  {
    id: 'dhanu-yatra',
    monthIndex: 1,
    season: 'winter',
    nameSbp: 'ବରଗଡ଼ ଧନୁଯାତ୍ରା',
    nameOr: 'ବିଶ୍ୱପ୍ରସିଦ୍ଧ ବରଗଡ଼ ଧନୁଯାତ୍ରା',
    nameEn: 'Bargarh Dhanu Yatra',
    tithiSbp: 'ପୌଷ ଶୁକ୍ଳ ଷଷ୍ଠୀ ନୁ ପୌଷ ପୂର୍ଣ୍ଣିମା (ଡିସେମ୍ବର୍–ଜାନୁଆରୀ)',
    tithiOr: 'ପୌଷ ଶୁକ୍ଳ ଷଷ୍ଠୀରୁ ପୂର୍ଣ୍ଣିମା (୧୧ ଦିନ)',
    tithiEn: 'Pausha Shukla Shasthi to Purnima (11 Days)',
    greetingSbp: 'ଜୟ ଶ୍ରୀକୃଷ୍ଣ! ଧନୁଯାତ୍ରାର୍ ଜୁହାର୍!',
    greetingOr: 'ବିଶ୍ୱପ୍ରସିଦ୍ଧ ବରଗଡ଼ ଧନୁଯାତ୍ରାର ଶୁଭେଚ୍ଛା!',
    regionHighlight: 'ବରଗଡ଼ (ମଥୁରା ନଗରୀ) ଓ ଅମ୍ବାପାଲି (ଗୋପପୁର)',
    summarySbp:
      'ବିଶ୍ୱର୍ ସବୁନୁ ବଡ଼୍ ମୁକ୍ତାକାଶ ରଙ୍ଗମଞ୍ଚ। ୧୧ ଦିନ୍ ଲାଗି ପୂରା ବରଗଡ଼ ସହର୍ ମଥୁରା ଆର୍ ଅମ୍ବାପାଲି ଗୋପପୁର ପାଲଟି ଯାଏସି।',
    summaryOr:
      'ବିଶ୍ୱର ସର୍ବବୃହତ ମୁକ୍ତାକାଶ ରଙ୍ଗମଞ୍ଚ ଭାବେ ପରିଚିତ। ୧୧ ଦିନ ଧରି ବରଗଡ଼ ସହର ମଥୁରା, ଅମ୍ବାପାଲି ଗୋପପୁର ଓ ଜୀରା ନଦୀ ଯମୁନା ରୂପେ ସଜ୍ଜିତ ହୁଏ।',
    summaryEn:
      'The world’s largest open-air theatre festival spanning 11 days across Bargarh town (Mathura) and Ambapali (Gopapura), enacting Krishna Leela.',
    ritualsSbp: 'କଂସ ଦରବାର୍, ନଗର୍ ପରିକ୍ରମା, ଗୋପପୁର କୃଷ୍ଣଲୀଳା ଆର୍ କଂସ ବଧ୍।',
    ritualsOr: 'ମହାରାଜା କଂସଙ୍କ ଦରବାର, ରାଜଅତିଥି ସ୍ୱାଗତ ଓ କୃଷ୍ଣଲୀଳା ଅଭିନୟ।',
    dishesSbp: 'ମୀନାବଜାର୍ ଚାଟ୍, ଗଜା, ଠୁଙ୍କା ପୁରୀ, ଖୁଆ ପେଡ଼ା।',
    dishesOr: 'ମେଳା ମିଷ୍ଟାନ୍ନ, ପେଡ଼ା ଓ ପାରମ୍ପରିକ ବ୍ୟଞ୍ଜନ।',
    folkArt: 'ମୁକ୍ତାକାଶ ନାଟ୍ୟକଳା, ସଂଚାର, ଗୋଟିପୁଅ, ସମ୍ବଲପୁରୀ ନୃତ୍ୟ',
  },
  {
    id: 'puspuni',
    monthIndex: 1,
    season: 'winter',
    nameSbp: 'ପୁଷ୍‌ପୁନି (ଛେର୍‌ଛେରା)',
    nameOr: 'ପୌଷ ପୂର୍ଣ୍ଣିମା (ପୁଷ୍‌ପୁନି)',
    nameEn: 'Puspuni (Winter Harvest Joy)',
    tithiSbp: 'ପୌଷ ପୂର୍ଣ୍ଣିମା (ଜାନୁଆରୀ)',
    tithiOr: 'ପୌଷ ପୂର୍ଣ୍ଣିମା',
    tithiEn: 'Pausha Purnima (January)',
    greetingSbp: 'ପୁଷ୍‌ପୁନି ଜୁହାର୍! ଛେର୍‌ଛେରା ମାଈଁ ଗୋ...',
    greetingOr: 'ପୌଷ ପୂର୍ଣ୍ଣିମା ଓ ପୁଷ୍‌ପୁନିର ଶୁଭେଚ୍ଛା!',
    regionHighlight: 'ସମ୍ବଲପୁର, ବଲାଙ୍ଗୀର, ସୁବର୍ଣ୍ଣପୁର, କଳାହାଣ୍ଡି, ବରଗଡ଼',
    summarySbp:
      'ଧାନ କଟା ସରିଲା ଉତାରୁ ଚାଷୀ ଆର୍ ଶ୍ରମିକ୍ ମାନଙ୍କର୍ ଖୁସିର୍ ତିହାର୍। ପିଲାମାନେ ଘରେ ଘରେ ବୁଲି "ଛେର୍‌ଛେରା" ଗୀତ୍ ଗାଇ ଧାନ-ପିଠା ମାଗସନ୍।',
    summaryOr:
      'ଧାନ ଅମଳ ଶେଷ ହେବା ପରେ କୃଷକ ସମାଜର ଆନନ୍ଦର ପର୍ବ। ପିଲାମାନେ ଛେରଛେରା ଗୀତ ଗାଇ ଘରେ ଘରେ ବୁଲନ୍ତି ଓ ପ୍ରତି ଘରେ ସୁଆଦିଆ ପିଠାପଣା ହୁଏ।',
    summaryEn:
      'Post-harvest celebration of abundance and gratitude where children sing Chherchhera songs door-to-door and families feast together.',
    ritualsSbp: 'ଛେର୍‌ଛେରା ମଗା, ଘରେ ଘରେ ପିଠାପଣା, ଗାଁରେ ଢୋଲ୍-ନୃତ୍ୟ।',
    ritualsOr: 'ଛେରଛେରା ପରମ୍ପରା, ପାରମ୍ପରିକ ଭୋଜି ଓ ସାଂସ୍କୃତିକ ଆସର।',
    dishesSbp: 'ମଣ୍ଡା, ଆରିସା, ଚକୁଳି, ମାଂସ-ପିଠା, ଖିରି।',
    dishesOr: 'ମଣ୍ଡା ପିଠା, ଚକୁଳି, ଆରିସା ଓ ସୁସ୍ୱାଦୁ ବ୍ୟଞ୍ଜନ।',
    folkArt: 'ଛେର୍‌ଛେରା ଗୀତ୍, ଦଣ୍ଡନାଚ, ଢୋଲ୍-ମହୁରି',
  },
  {
    id: 'bhai-jiuntia',
    monthIndex: 10,
    season: 'autumn',
    nameSbp: 'ଭାଇ ଜିଉଁତିଆ',
    nameOr: 'ଭାଇ ଜିଉଁତିଆ (ଦୁର୍ଗାଷ୍ଟମୀ)',
    nameEn: 'Bhai Jiuntia',
    tithiSbp: 'ଆଶ୍ୱିନ ଶୁକ୍ଳ ଅଷ୍ଟମୀ (ଦୁର୍ଗାପୂଜା ଅଷ୍ଟମୀ)',
    tithiOr: 'ଆଶ୍ୱିନ ଶୁକ୍ଳ ଅଷ୍ଟମୀ',
    tithiEn: 'Ashwina Shukla Ashtami (Oct)',
    greetingSbp: 'ଭାଇ ଜିଉଁତିଆର୍ ଶୁଭେଚ୍ଛା!',
    greetingOr: 'ଭାଇ ଜିଉଁତିଆର ହାର୍ଦ୍ଦିକ ଶୁଭେଚ୍ଛା!',
    regionHighlight: 'ସମଗ୍ର ପଶ୍ଚିମ ଓଡ଼ିଶା',
    summarySbp:
      'ଭଉଣୀମାନେ ଭାଇର୍ ଦୀର୍ଘାୟୁ ଆର୍ ମଙ୍ଗଳ୍ ଲାଗି ନିର୍ଜଳା ଉପବାସ୍ କରି ମାଁ ଦୁର୍ଗାଙ୍କୁ ପୂଜା କରସନ୍ ଆର୍ ଭାଇ ହାତେ ଜିଉଁତିଆ ଡୋରି ବାନ୍ଧସନ୍।',
    summaryOr:
      'ଭଉଣୀମାନେ ଭାଇର ମଙ୍ଗଳ ଓ ଦୀର୍ଘାୟୁ କାମନା କରି ଉପବାସ ରହି ମାଁ ଦୁର୍ଗାଙ୍କ ପୂଜା କରନ୍ତି ଏବଂ ୧୦୮ ଦୁବ ଓ ଅରୁଆ ଚାଉଳରେ ଭାଇଙ୍କୁ ବନ୍ଦାପନା କରନ୍ତି।',
    summaryEn:
      'Sisters observe a sacred fast praying to Goddess Durga for their brothers’ long life and tie the sacred Jiuntia thread with 108 blades of grass.',
    ritualsSbp: 'ନିର୍ଜଳା ବ୍ରତ, ୧୦୮ ଦୁବ-ଅରୁଆ ଚାଉଳ୍ ପୂଜା, ଭାଇକୁ ବନ୍ଦାପନା।',
    ritualsOr: 'ମାଁ ଦୁର୍ଗାଙ୍କ ପୂଜା, ଜିଉଁତିଆ ଡୋରି ବାନ୍ଧିବା ଓ ଭାଇର ଆଶୀର୍ବାଦ।',
    dishesSbp: 'ଫଳମୂଳ, ପଣା, ଗୁଡ଼-ଚୁଡ଼ା, ପିଠା।',
    dishesOr: 'ପୂଜା ପ୍ରସାଦ, ପିଠା ଓ ମିଷ୍ଟାନ୍ନ।',
    folkArt: 'ଓଷା କଥା ପାଠ, ଝୋଟି-ଚିତା',
  },
  {
    id: 'puo-jiuntia',
    monthIndex: 10,
    season: 'autumn',
    nameSbp: 'ପୁଅ ଜିଉଁତିଆ (ଦୁତୀବାହନ ଓଷା)',
    nameOr: 'ପୁଅ ଜିଉଁତିଆ (ଦୁତୀବାହନ ଓଷା)',
    nameEn: 'Puo Jiuntia (Dutibahana Osha)',
    tithiSbp: 'ଆଶ୍ୱିନ କୃଷ୍ଣ ଅଷ୍ଟମୀ',
    tithiOr: 'ଆଶ୍ୱିନ କୃଷ୍ଣ ଅଷ୍ଟମୀ',
    tithiEn: 'Ashwina Krishna Ashtami (Sep–Oct)',
    greetingSbp: 'ପୁଅ ଜିଉଁତିଆର୍ ଜୁହାର୍!',
    greetingOr: 'ପୁଅ ଜିଉଁତିଆ ଓଷାର ଶୁଭେଚ୍ଛା!',
    regionHighlight: 'ପଶ୍ଚିମ ଓଡ଼ିଶାର ପ୍ରତି ଘର',
    summarySbp:
      'ମାଁମାନେ ନିଜର୍ ଛୁଆପିଲାର୍ ନିରାମୟ ଜୀବନ୍ ଆର୍ ଦୀର୍ଘାୟୁ ଲାଗି ନିର୍ଜଳା ଉପବାସ୍ କରି ଦୁତୀବାହନ୍ ଦେବତାଙ୍କୁ ପୂଜା କରସନ୍।',
    summaryOr:
      'ମାଆମାନେ ସନ୍ତାନର ମଙ୍ଗଳ ଓ ଦୀର୍ଘାୟୁ କାମନା କରି ନିର୍ଜଳା ଉପବାସ ରଖି ଦୁତୀବାହନ ପୂଜା କରନ୍ତି।',
    summaryEn:
      'Mothers observe a day-long fast praying to Lord Dutibahana for the health, protection, and prosperity of their children.',
    ritualsSbp: 'ନିର୍ଜଳା ଓଷା, ୨୧ ପ୍ରକାର୍ ଫଳ-ପତ୍ର ପୂଜା, ବ୍ରତକଥା ଶ୍ରବଣ।',
    ritualsOr: 'ଦୁତୀବାହନ ପୂଜା, ବ୍ରତକଥା ଶ୍ରବଣ ଓ ସନ୍ତାନଙ୍କୁ ଆଶୀର୍ବାଦ।',
    dishesSbp: 'ପୂଜା ପରଦିନ୍ ପାରଣା — ଖିରି, ପିଠା, ଶାଗ-ଭାତ।',
    dishesOr: 'ପାରଣା ଦିନ ପାରମ୍ପରିକ ପିଠା ଓ ଖିରି।',
    folkArt: 'ଲୋକକଥା ଶ୍ରବଣ, ପାରମ୍ପରିକ ମୁରୁଜ',
  },
  {
    id: 'karma-parab',
    monthIndex: 9,
    season: 'monsoon',
    nameSbp: 'କରମା ପରବ୍ (କରମ୍‌ସାନୀ ପୂଜା)',
    nameOr: 'କରମା ପର୍ବ',
    nameEn: 'Karma Parab',
    tithiSbp: 'ଭାଦ୍ରବ ଶୁକ୍ଳ ଏକାଦଶୀ (ନୂଆଁଖାଇ ପରେ)',
    tithiOr: 'ଭାଦ୍ରବ ଶୁକ୍ଳ ଏକାଦଶୀ',
    tithiEn: 'Bhadraba Shukla Ekadashi (Sep)',
    greetingSbp: 'କରମା ପରବ୍‌ର୍ ଜୁହାର୍!',
    greetingOr: 'କରମା ପର୍ବର ହାର୍ଦ୍ଦିକ ଶୁଭେଚ୍ଛା!',
    regionHighlight: 'ସମ୍ବଲପୁର, ସୁନ୍ଦରଗଡ଼, ଝାରସୁଗୁଡ଼ା, ଦେବଗଡ଼, ବରଗଡ଼',
    summarySbp:
      'ପ୍ରକୃତି ଆର୍ କର୍ମର୍ ଦେବୀ କରମ୍‌ସାନୀଙ୍କର୍ ପୂଜା। କରମ୍ ଡାଲ୍ ଆଣି ଅଗଣାରେ ପୋତି ରାତିସାରା ମାଦଳ୍ ତାଳେ କରମା ନାଚ୍ ହୁଏସି।',
    summaryOr:
      'ପ୍ରକୃତି ଓ ସମୃଦ୍ଧିର ପର୍ବ। କରମ ଗଛର ଡାଳକୁ ପୂଜା କରି ମାଦଳ ଓ ଢୋଲ ତାଳରେ ସାମୂହିକ କରମା ନୃତ୍ୟ ପରିବେଷଣ କରାଯାଏ।',
    summaryEn:
      'Nature and community harmony festival venerating the sacred Karam branch with all-night rhythmic Madal drumming and Karma folk dance.',
    ritualsSbp: 'କରମ୍ ଡାଲ୍ ସ୍ଥାପନା, କରମ୍‌ସାନୀ କଥା, ସାମୂହିକ ନୃତ୍ୟ ଆର୍ ବିସର୍ଜନ୍।',
    ritualsOr: 'କରମ ଡାଳ ପୂଜା, ସାମୂହିକ ଲୋକନୃତ୍ୟ ଓ ବନ୍ଧୁ ମିଳନ।',
    dishesSbp: 'ପିଠା, ଗୁଡ଼-ଚୁଡ଼ା, ଖେଚୁଡ଼ି ଭୋଗ।',
    dishesOr: 'ପାରମ୍ପରିକ ପିଠା ଓ ଖେଚୁଡ଼ି ପ୍ରସାଦ।',
    folkArt: 'କରମା ନାଚ, ମାଦଳ୍-ଝାଞ୍ଜ, ସମ୍ବଲପୁରୀ ଲୋକଗୀତ୍',
  },
  {
    id: 'rajo-parba',
    monthIndex: 6,
    season: 'summer',
    nameSbp: 'ରଜ ପରବ୍',
    nameOr: 'ରଜ ପର୍ବ (ଓଡ଼ିଶାର ଗଣପର୍ବ)',
    nameEn: 'Rajo Parba (Festival of Earth & Womanhood)',
    tithiSbp: 'ମିଥୁନ ସଂକ୍ରାନ୍ତି (ଜୁନ୍ ୧୪–୧୬)',
    tithiOr: 'ମିଥୁନ ସଂକ୍ରାନ୍ତି (୩ ଦିନିଆ ପର୍ବ)',
    tithiEn: 'Mid-June (3 Days)',
    greetingSbp: 'ରଜ ପରବ୍‌ର୍ ଜୁହାର୍ ଆର୍ ଶୁଭେଚ୍ଛା!',
    greetingOr: 'ରଜ ପର୍ବର ହାର୍ଦ୍ଦିକ ଶୁଭେଚ୍ଛା!',
    regionHighlight: 'ସମଗ୍ର ଓଡ଼ିଶା',
    summarySbp:
      'ଧରିତ୍ରୀ ମାଁ ଆର୍ ନାରୀ ଶକ୍ତିର୍ ସମ୍ମାନ୍‌ର୍ ପର୍ବ। ଦୋଳି ଖେଳ୍, ପୋଡ଼ପିଠା ଆର୍ ରଜ ପାନ୍ ଏ ପର୍ବର୍ ମଜା।',
    summaryOr:
      'ଧରିତ୍ରୀ ମାତା ଓ ନାରୀତ୍ୱର ସମ୍ମାନରେ ପାଳିତ ତିନି ଦିନିଆ ଗଣପର୍ବ। ଦୋଳି ଖେଳ, ପୋଡ଼ପିଠା ଓ ରଜ ପାନ ଏହାର ଅନନ୍ୟ ଆକର୍ଷଣ।',
    summaryEn:
      'Three-day celebration honoring Mother Earth before monsoon farming, filled with swings, Poda Pitha, and sweet Rajo Paan.',
    ritualsSbp: 'ପହିଲି ରଜ, ରଜ ସଂକ୍ରାନ୍ତି, ଭୂମିଦହନ୍, ବସୁମତୀ ସ୍ନାନ୍।',
    ritualsOr: 'ପହିଲି ରଜ, ରଜ ସଂକ୍ରାନ୍ତି ଓ ବସୁମତୀ ସ୍ନାନ।',
    dishesSbp: 'ପୋଡ଼ପିଠା, ଚକୁଳି, ଆରିସା, ମିଠା ରଜ ପାନ୍।',
    dishesOr: 'ପୋଡ଼ପିଠା, ମଣ୍ଡା, କାକରା ଓ ରଜ ପାନ।',
    folkArt: 'ରଜ ଦୋଳି ଗୀତ, ପୁଚି ଖେଳ, ବାଗୁଡ଼ି',
  },
  {
    id: 'ratha-yatra',
    monthIndex: 7,
    season: 'monsoon',
    nameSbp: 'ରଥଯାତ୍ରା (ଗୁଣ୍ଡିଚା)',
    nameOr: 'ଶ୍ରୀଗୁଣ୍ଡିଚା ରଥଯାତ୍ରା',
    nameEn: 'Ratha Yatra (Chariot Festival)',
    tithiSbp: 'ଆଷାଢ଼ ଶୁକ୍ଳ ଦ୍ୱିତୀୟା (ଜୁନ୍–ଜୁଲାଇ)',
    tithiOr: 'ଆଷାଢ଼ ଶୁକ୍ଳ ଦ୍ୱିତୀୟା',
    tithiEn: 'Ashadha Shukla Dwitiya (Jun–Jul)',
    greetingSbp: 'ଜୟ ଜଗନ୍ନାଥ! ରଥଯାତ୍ରାର୍ ଜୁହାର୍!',
    greetingOr: 'ଜୟ ଜଗନ୍ନାଥ! ପବିତ୍ର ରଥଯାତ୍ରାର ଶୁଭେଚ୍ଛା!',
    regionHighlight: 'ପୁରୀ, ବାରିପଦା, ସମ୍ବଲପୁର, ବଲାଙ୍ଗୀର, ସୁବର୍ଣ୍ଣପୁର ସମେତ ସମଗ୍ର ଓଡ଼ିଶା',
    summarySbp:
      'ମହାପ୍ରଭୁ ଶ୍ରୀଜଗନ୍ନାଥ, ବଳଭଦ୍ର ଆର୍ ମାଁ ସୁଭଦ୍ରା ରଥେ ଚଢ଼ି ଭକ୍ତମାନଙ୍କୁ ଦର୍ଶନ୍ ଦେବାକେ ବଡ଼ଦାଣ୍ଡକେ ବାହାରସନ୍।',
    summaryOr:
      'ମହାପ୍ରଭୁ ଶ୍ରୀଜଗନ୍ନାଥ, ବଳଭଦ୍ର ଓ ଦେବୀ ସୁଭଦ୍ରାଙ୍କ ବିଶ୍ୱପ୍ରସିଦ୍ଧ ରଥଯାତ୍ରା ଓଡ଼ିଆ ଓ ସମ୍ବଲପୁରୀ ଜନଜୀବନର ଆଧ୍ୟାତ୍ମିକ ପ୍ରାଣକେନ୍ଦ୍ର।',
    summaryEn:
      'Odisha’s iconic festival of brotherhood as Lord Jagannath, Balabhadra, and Subhadra ride their grand wooden chariots.',
    ritualsSbp: 'ପହଣ୍ଡି ବିଜେ, ଛେରାପହଁରା, ରଥଟଣା, ବାହୁଡ଼ା ଯାତ୍ରା।',
    ritualsOr: 'ପହଣ୍ଡି, ଛେରାପହଁରା, ରଥଟଣା ଓ ସୁନାବେଶ।',
    dishesSbp: 'ମହାପ୍ରସାଦ, ପୋଡ଼ପିଠା, ଖଜା, ରସଗୋଲା।',
    dishesOr: 'ଅବଢ଼ା, ମାଉସୀମାଆ ପୋଡ଼ପିଠା ଓ ନୀଳାଦ୍ରି ବିଜେ ରସଗୋଲା।',
    folkArt: 'ସଂକୀର୍ତ୍ତନ, ଘଣ୍ଟ-ମୃଦଙ୍ଗ, ଓଡିଶୀ',
  },
  {
    id: 'makar-sankranti',
    monthIndex: 1,
    season: 'winter',
    nameSbp: 'ମକର୍ ସଂକ୍ରାନ୍ତି',
    nameOr: 'ମକର ସଂକ୍ରାନ୍ତି',
    nameEn: 'Makar Sankranti',
    tithiSbp: 'ଜାନୁଆରୀ ୧୪ (ମକର୍ ମାସ ପହିଲା)',
    tithiOr: 'ଜାନୁଆରୀ ୧୪ ତାରିଖ',
    tithiEn: 'January 14',
    greetingSbp: 'ମକର୍ ଜୁହାର୍! ମକର୍ ଚାଉଳ୍ ଖାଉନ୍!',
    greetingOr: 'ମକର ସଂକ୍ରାନ୍ତିର ହାର୍ଦ୍ଦିକ ଶୁଭେଚ୍ଛା!',
    regionHighlight: 'ସମଗ୍ର ଓଡ଼ିଶା',
    summarySbp:
      'ସୂର୍ଯ୍ୟଙ୍କର୍ ଉତ୍ତରାୟଣ ଆର୍ ଶୀତ ଦିନର୍ ନୂଆଁ ଫସଲ୍ ପର୍ବ। ମକର୍ ଚାଉଳ୍ ବନାଇ ବନ୍ଧୁ ବାନ୍ଧବଙ୍କ ସାଙ୍ଗେ ମକର୍ ବସସନ୍।',
    summaryOr:
      'ସୂର୍ଯ୍ୟଙ୍କ ଉତ୍ତରାୟଣ ଗତିର ପବିତ୍ର ପର୍ବ। ନୂଆ ଅରୁଆ ଚାଉଳ, ଗୁଡ଼, ନଡ଼ିଆ ଓ ରାଶିରେ ମକର ଚାଉଳ ପ୍ରସ୍ତୁତ କରି ବନ୍ଧୁତ୍ୱ ସ୍ଥାପନ କରାଯାଏ।',
    summaryEn:
      'Solar harvest festival marking Uttarayana, celebrated with freshly prepared Makara Chaula, sesame sweets, and lifelong friendship pledges.',
    ritualsSbp: 'ବୁଡ଼ ପକାଇ ସୂର୍ଯ୍ୟ ପୂଜା, ମକର୍ ଚାଉଳ୍ ଭୋଗ, ମକର୍ ବସା।',
    ritualsOr: 'ପବିତ୍ର ସ୍ନାନ, ସୂର୍ଯ୍ୟ ଉପାସନା ଓ ମକର ଚାଉଳ ବଣ୍ଟନ।',
    dishesSbp: 'ମକର୍ ଚାଉଳ୍, ରାଶି ଲଡ଼ୁ, ଗୁଡ଼ ପିଠା, ଖଇ ଉଖୁଡ଼ା।',
    dishesOr: 'ମକର ଚାଉଳ, ରାଶି ଲଡ଼ୁ ଓ ପାରମ୍ପରିକ ପିଠା।',
    folkArt: 'ମକର ମେଳା, ଗୁଡ଼ି ଉଡ଼ା, ଲୋକସଙ୍ଗୀତ',
  },
  {
    id: 'kumar-purnima',
    monthIndex: 10,
    season: 'autumn',
    nameSbp: 'କୁମାର୍ ପୁନି (ଗଜଲକ୍ଷ୍ମୀ ପୂଜା)',
    nameOr: 'କୁମାର ପୂର୍ଣ୍ଣିମା ଓ ଗଜଲକ୍ଷ୍ମୀ ପୂଜା',
    nameEn: 'Kumar Purnima & Gajalaxmi Puja',
    tithiSbp: 'ଆଶ୍ୱିନ ପୂର୍ଣ୍ଣିମା (ଅକ୍ଟୋବର୍)',
    tithiOr: 'ଆଶ୍ୱିନ ପୂର୍ଣ୍ଣିମା',
    tithiEn: 'Ashwina Purnima (October)',
    greetingSbp: 'କୁମାର୍ ପୁନି ଜୁହାର୍!',
    greetingOr: 'କୁମାର ପୂର୍ଣ୍ଣିମାର ଶୁଭେଚ୍ଛା!',
    regionHighlight: 'ସମଗ୍ର ଓଡ଼ିଶା',
    summarySbp:
      'ଜହ୍ନ ଆଲୁଅରେ ଝିଅମାନେ "କୁଆଁର ପୁନେଇଁ ଜହ୍ନ ଗୋ" ଗୀତ୍ ଗାଇ ଖେଳସନ୍ ଆର୍ ଘରେ ଘରେ ମାଁ ଲକ୍ଷ୍ମୀଙ୍କର୍ ପୂଜା ହୁଏସି।',
    summaryOr:
      'ଶରତ ଋତୁର ଜ୍ୟୋତ୍ସ୍ନାମୟ ପୂର୍ଣ୍ଣିମାରେ କୁମାରୀମାନେ ଜହ୍ନ ପୂଜା ଓ ପୁଚି ଖେଳ କରନ୍ତି ଏବଂ ମାଁ ଗଜଲକ୍ଷ୍ମୀଙ୍କ ଆରାଧନା ହୁଏ।',
    summaryEn:
      'Autumn full-moon festival of youth, moonlight songs, traditional games, and worship of Goddess Gajalaxmi.',
    ritualsSbp: 'ସକାଳୁ ଆଞ୍ଜୁଳି ଟେକା, ସଞ୍ଜେ ଜହ୍ନ ପୂଜା, ଲକ୍ଷ୍ମୀ ପୂଜା।',
    ritualsOr: 'ଆଞ୍ଜୁଳି ଟେକା, ଚାନ୍ଦ ଚକଟା ଭୋଗ ଓ ଗଜଲକ୍ଷ୍ମୀ ପୂଜା।',
    dishesSbp: 'ଖଇ-ନଡ଼ିଆ-ଗୁଡ଼ ଚାନ୍ଦ ଚକଟା, ମଣ୍ଡା, ଖିରି।',
    dishesOr: 'ଚାନ୍ଦ ଚକଟା, ଖଇ, ଗୁଡ଼ ଓ ପିଠା।',
    folkArt: 'କୁଆଁର ପୁନେଇଁ ଗୀତ, ପୁଚି ଖେଳ, ଝୋଟି',
  },
];

export type DictionaryCategory =
  | 'all'
  | 'greetings'
  | 'family'
  | 'farming'
  | 'home'
  | 'daily'
  | 'proverbs';

export interface SambalpuriDictionaryEntry {
  id: string;
  category: Exclude<DictionaryCategory, 'all'>;
  sambalpuri: string;
  pronunciation: string;
  odia: string;
  english: string;
  exampleSbp: string;
  exampleOr: string;
}

export const SAMBALPURI_DICTIONARY: SambalpuriDictionaryEntry[] = [
  // Greetings & Sambalpuri Pride
  {
    id: 'w-juhar',
    category: 'greetings',
    sambalpuri: 'ଜୁହାର୍',
    pronunciation: 'Juhar',
    odia: 'ନମସ୍କାର / ପ୍ରଣାମ',
    english: 'Respectful greeting / Namaskar',
    exampleSbp: 'ସମସ୍ତଙ୍କୁ ମୋର୍ ହୃଦୟନୁ ଜୁହାର୍।',
    exampleOr: 'ସମସ୍ତଙ୍କୁ ମୋର ହୃଦୟରୁ ନମସ୍କାର।',
  },
  {
    id: 'w-kenta-achha',
    category: 'greetings',
    sambalpuri: 'କେନ୍ତା ଅଛନ୍ / କେନ୍ତା ଅଛ?',
    pronunciation: 'Kenta achhan / Kenta achha?',
    odia: 'କେମିତି ଅଛନ୍ତି / କେମିତି ଅଛ?',
    english: 'How are you?',
    exampleSbp: 'ଭାଇ, ଘରେ ସଭେ କେନ୍ତା ଅଛନ୍?',
    exampleOr: 'ଭାଇ, ଘରେ ସମସ୍ତେ କେମିତି ଅଛନ୍ତି?',
  },
  {
    id: 'w-bhal-achhen',
    category: 'greetings',
    sambalpuri: 'ଭଲ୍ ଅଛେଁ',
    pronunciation: 'Bhal achhen',
    odia: 'ଭଲ ଅଛି',
    english: 'I am doing well',
    exampleSbp: 'ମାଁ ସମଲେଇଙ୍କର୍ କୃପାନୁ ଆମେ ସଭେ ଭଲ୍ ଅଛୁଁ।',
    exampleOr: 'ମାଁ ସମଲେଶ୍ୱରୀଙ୍କ କୃପାରୁ ଆମେ ସମସ୍ତେ ଭଲ ଅଛୁ।',
  },
  {
    id: 'w-kaen-hela',
    category: 'greetings',
    sambalpuri: 'କାଏଁ ହେଲା?',
    pronunciation: 'Kaen hela?',
    odia: 'କ’ଣ ହେଲା?',
    english: 'What happened?',
    exampleSbp: 'ଆଜି ଗାଁ ଛକେ କାଏଁ ହେଲା?',
    exampleOr: 'ଆଜି ଗାଁ ଛକରେ କ’ଣ ହେଲା?',
  },
  {
    id: 'w-badhia',
    category: 'greetings',
    sambalpuri: 'ବଢ଼ିଆ / ଜବର୍‌ଦସ୍ତ୍',
    pronunciation: 'Badhia / Jabardast',
    odia: 'ଖୁବ୍ ସୁନ୍ଦର / ଚମତ୍କାର',
    english: 'Wonderful / Excellent',
    exampleSbp: 'ଆମର୍ ସମ୍ବଲପୁରୀ ଗୀତ୍ ବଢ଼ିଆ ଲାଗସି।',
    exampleOr: 'ଆମର ସମ୍ବଲପୁରୀ ଗୀତ ଖୁବ୍ ସୁନ୍ଦର ଲାଗେ।',
  },
  {
    id: 'w-swabhiman',
    category: 'greetings',
    sambalpuri: 'ଆମର୍ ମାଏଟ୍, ଆମର୍ ଭାଷା',
    pronunciation: 'Amar maet, amar bhasa',
    odia: 'ଆମ ମାଟି, ଆମ ଭାଷା',
    english: 'Our soil, our language (pride phrase)',
    exampleSbp: 'ଆମର୍ ମାଏଟ୍, ଆମର୍ ଭାଷା ଆମର୍ ସବୁନୁ ବଡ଼୍ ପରିଚୟ।',
    exampleOr: 'ଆମ ମାଟି ଓ ଆମ ଭାଷା ଆମର ସବୁଠାରୁ ବଡ଼ ପରିଚୟ।',
  },

  // Family & Society
  {
    id: 'w-bua',
    category: 'family',
    sambalpuri: 'ବୁଆ / ବପା',
    pronunciation: 'Bua / Bapa',
    odia: 'ବାପା / ପିତା',
    english: 'Father',
    exampleSbp: 'ବୁଆ ସକାଳୁ ଖେତ୍‌କେ ଯାଇଛନ୍।',
    exampleOr: 'ବାପା ସକାଳୁ କ୍ଷେତକୁ ଯାଇଛନ୍ତି।',
  },
  {
    id: 'w-bua-ma',
    category: 'family',
    sambalpuri: 'ମାଁ / ଆଈ',
    pronunciation: 'Maan / Aai',
    odia: 'ମାଆ / ଜେଜେମା',
    english: 'Mother / Grandmother',
    exampleSbp: 'ମାଁ ଆଜି ଆରିସା ପିଠା ବନେଇଛନ୍।',
    exampleOr: 'ମାଆ ଆଜି ଆରିସା ପିଠା ତିଆରି କରିଛନ୍ତି।',
  },
  {
    id: 'w-nani',
    category: 'family',
    sambalpuri: 'ନାନୀ / ଟୁକେଲ୍',
    pronunciation: 'Nani / Tukel',
    odia: 'ଭଉଣୀ / ଝିଅ',
    english: 'Elder sister / Young girl',
    exampleSbp: 'ନାନୀ କଲେଜ୍‌ନୁ ଘର୍‌କେ ଆଏଲା।',
    exampleOr: 'ଭଉଣୀ କଲେଜରୁ ଘରକୁ ଆସିଲା।',
  },
  {
    id: 'w-pila-tuka',
    category: 'family',
    sambalpuri: 'ଟୁକା / ଛୁଆ',
    pronunciation: 'Tuka / Chhua',
    odia: 'ପୁଅ / ପିଲା',
    english: 'Boy / Child',
    exampleSbp: 'ଗାଁର୍ ଛୁଆମାନେ ଇସ୍କୁଲ୍‌କେ ଯାଉଛନ୍।',
    exampleOr: 'ଗାଁର ପିଲାମାନେ ବିଦ୍ୟାଳୟକୁ ଯାଉଛନ୍ତି।',
  },
  {
    id: 'w-sang',
    category: 'family',
    sambalpuri: 'ସାଙ୍ଗ୍ / ସହି',
    pronunciation: 'Sang / Sahi',
    odia: 'ବନ୍ଧୁ / ସଖୀ',
    english: 'Friend / Close companion',
    exampleSbp: 'ସବୁ ସାଙ୍ଗ୍ ମିଶି ନୂଆଁଖାଇ ଭେଟ୍‌ଘାଟ୍ କଲୁଁ।',
    exampleOr: 'ସବୁ ବନ୍ଧୁ ମିଶି ନୂଆଁଖାଇ ଭେଟ୍‌ଘାଟ୍ କଲୁ।',
  },
  {
    id: 'w-kaka',
    category: 'family',
    sambalpuri: 'କକା / ବଡ଼୍‌ବାପା',
    pronunciation: 'Kaka / Badbapa',
    odia: 'ଦାଦା / ବଡ଼ବାପା',
    english: 'Paternal uncle',
    exampleSbp: 'କକା ପଞ୍ଚାୟତ୍ ଅଫିସ୍‌ନୁ ଖବର୍ ଆନିଛନ୍।',
    exampleOr: 'ଦାଦା ପଞ୍ଚାୟତ ଅଫିସରୁ ଖବର ଆଣିଛନ୍ତି।',
  },

  // Farming, Nature & Village Life
  {
    id: 'w-khet-bahal',
    category: 'farming',
    sambalpuri: 'ବାହାଲ୍ / ବେର୍‌ଣା / ଆଟ୍',
    pronunciation: 'Bahal / Berna / Aat',
    odia: 'ଖାଲୁଆ, ମଧ୍ୟମ ଓ ଢିପ ଚାଷଜମି',
    english: 'Lowland, medium & upland paddy farmland',
    exampleSbp: 'ବାହାଲ୍ ଜମିରେ ଏଥର୍ ଧାନ୍ ଭଲ୍ ହେଇଛେ।',
    exampleOr: 'ଖାଲୁଆ ଜମିରେ ଏଥର ଧାନ ଭଲ ହୋଇଛି।',
  },
  {
    id: 'w-baen',
    category: 'farming',
    sambalpuri: 'ପାଏନ୍ / ବରଷା',
    pronunciation: 'Paen / Barasha',
    odia: 'ପାଣି / ବର୍ଷା',
    english: 'Water / Rain',
    exampleSbp: 'ଆଜି ଠିକ୍ ସମିଆଁରେ ବରଷା ପଡ଼ିଗଲା।',
    exampleOr: 'ଆଜି ଠିକ୍ ସମୟରେ ବର୍ଷା ହୋଇଗଲା।',
  },
  {
    id: 'w-khalha',
    category: 'farming',
    sambalpuri: 'ଖଳା',
    pronunciation: 'Khala',
    odia: 'ଧାନ ଅମଳ ଓ ବେଙ୍ଗଳା ସ୍ଥାନ',
    english: 'Threshing floor / Harvest yard',
    exampleSbp: 'ସବୁ ଧାନ୍ କାଟି ଖଳାକେ ଆନି ସାର୍‌ଲୁଁ।',
    exampleOr: 'ସବୁ ଧାନ କାଟି ଖଳାକୁ ଆଣି ସାରିଲୁ।',
  },
  {
    id: 'w-mandi',
    category: 'farming',
    sambalpuri: 'ମଣ୍ଡି / ଟୋକନ୍',
    pronunciation: 'Mandi / Token',
    odia: 'ଧାନ କ୍ରୟ କେନ୍ଦ୍ର / ବିକ୍ରି ଟୋକନ୍',
    english: 'Paddy procurement market / Token',
    exampleSbp: 'କାଲି ସକାଳୁ ମଣ୍ଡିରେ ଧାନ୍ ବିକା ହେବା।',
    exampleOr: 'ଆସନ୍ତାକାଲି ସକାଳୁ ମଣ୍ଡିରେ ଧାନ ବିକ୍ରି ହେବ।',
  },
  {
    id: 'w-gahir',
    category: 'farming',
    sambalpuri: 'ଗହିର୍ / ବିଲ୍',
    pronunciation: 'Gahir / Bil',
    odia: 'ବିସ୍ତୀର୍ଣ୍ଣ ଚାଷଜମି',
    english: 'Open agricultural fields',
    exampleSbp: 'ଗହିର୍ ସାରା ସୁନେଲି ଧାନ୍ ଲହରଉଛେ।',
    exampleOr: 'ସାରା ଚାଷଜମିରେ ସୁନେଲି ଧାନ ଲହରୀ ଖେଳୁଛି।',
  },
  {
    id: 'w-kud',
    category: 'farming',
    sambalpuri: 'କୁଦ୍ / ବନ୍ଧ',
    pronunciation: 'Kud / Bandha',
    odia: 'ଜଳାଶୟ / ଗ୍ରାମ୍ୟ ପୋଖରୀ-ବନ୍ଧ',
    english: 'Village pond / Water tank',
    exampleSbp: 'ଗାଁର୍ ବନ୍ଧେ ପାଏନ୍ ଭରି ରହିଛେ।',
    exampleOr: 'ଗାଁର ପୋଖରୀରେ ପାଣି ଭରି ରହିଛି।',
  },

  // Food, Handloom & Home
  {
    id: 'w-patalghanta',
    category: 'home',
    sambalpuri: 'ପାତଳଘଣ୍ଟା',
    pronunciation: 'Patalghanta',
    odia: 'ବିଲାତି ବାଇଗଣ (ଟମାଟୋ)',
    english: 'Tomato',
    exampleSbp: 'ପାତଳଘଣ୍ଟା ଖଟା ସାଙ୍ଗେ ପଖାଳ୍ ଭଲ୍ ଲାଗସି।',
    exampleOr: 'ଟମାଟୋ ଖଟା ସହିତ ପଖାଳ ଭଲ ଲାଗେ।',
  },
  {
    id: 'w-mircha',
    category: 'home',
    sambalpuri: 'ମିର୍‌ଚା',
    pronunciation: 'Mircha',
    odia: 'ଲଙ୍କା',
    english: 'Chili pepper',
    exampleSbp: 'କଞ୍ଚା ମିର୍‌ଚା ଆର୍ ପିଆଜ୍ ଦିଅ।',
    exampleOr: 'କଞ୍ଚା ଲଙ୍କା ଓ ପିଆଜ ଦିଅ।',
  },
  {
    id: 'w-kandul',
    category: 'home',
    sambalpuri: 'କାନ୍ଦୁଲ୍',
    pronunciation: 'Kandul',
    odia: 'ହରଡ଼ ଡାଲି',
    english: 'Pigeon pea / Arhar dal',
    exampleSbp: 'କାନ୍ଦୁଲ୍ ଡାଲ୍ ଆର୍ ଭାତ୍ ରନ୍ଧା ହେଇଛେ।',
    exampleOr: 'ହରଡ଼ ଡାଲି ଓ ଭାତ ରନ୍ଧା ହୋଇଛି।',
  },
  {
    id: 'w-sarsatia',
    category: 'home',
    sambalpuri: 'ସରସତିଆ',
    pronunciation: 'Sarsatia',
    odia: 'ପାରମ୍ପରିକ ପଶ୍ଚିମ ଓଡ଼ିଶା ମିଠା ପିଠା',
    english: 'Traditional crispy sweet delicacy of Sambalpur',
    exampleSbp: 'ନୂଆଁଖାଇରେ ଘରେ ସରସତିଆ ବନାଯାଏସି।',
    exampleOr: 'ନୂଆଁଖାଇରେ ଘରେ ସରସତିଆ ପ୍ରସ୍ତୁତ କରାଯାଏ।',
  },
  {
    id: 'w-pasapalli',
    category: 'home',
    sambalpuri: 'ପାସାପାଲି / ବାନ୍ଧ ଶାଢ଼ୀ',
    pronunciation: 'Pasapalli / Bandha Sadhi',
    odia: 'ସମ୍ବଲପୁରୀ ପାସାପାଲି ହସ୍ତତନ୍ତ ଶାଢ଼ୀ',
    english: 'Iconic checkerboard Sambalpuri Ikat saree',
    exampleSbp: 'ବରପାଲି ଆର୍ ସୋନପୁରର୍ ପାସାପାଲି ଶାଢ଼ୀ ବିଶ୍ୱପ୍ରସିଦ୍ଧ।',
    exampleOr: 'ବରପାଲି ଓ ସୋନପୁରର ପାସାପାଲି ଶାଢ଼ୀ ବିଶ୍ୱପ୍ରସିଦ୍ଧ।',
  },
  {
    id: 'w-bakhra',
    category: 'home',
    sambalpuri: 'ବଖରା / କୁରିଆ',
    pronunciation: 'Bakhra / Kuria',
    odia: 'ଘର / କୋଠରୀ',
    english: 'Room / Home dwelling',
    exampleSbp: 'ବଖରା ସଫା କରି ଝୋଟି ପକା ହେଇଛେ।',
    exampleOr: 'ଘର ସଫା କରି ଝୋଟି ପକାଯାଇଛି।',
  },

  // Daily Actions & Expressions
  {
    id: 'w-khaeba',
    category: 'daily',
    sambalpuri: 'ଖାଏବା / ଖାଏସନ୍',
    pronunciation: 'Khaeba / Khaesan',
    odia: 'ଖାଇବା / ଖାଆନ୍ତି',
    english: 'To eat / They eat',
    exampleSbp: 'ଆସ, ସଭେ ମିଶି ଭାତ୍ ଖାଏମା।',
    exampleOr: 'ଆସ, ସମସ୍ତେ ମିଶି ଭାତ ଖାଇବା।',
  },
  {
    id: 'w-jiba',
    category: 'daily',
    sambalpuri: 'ଯିମା / ଯିବୁ',
    pronunciation: 'Jima / Jibu',
    odia: 'ଯିବା / ଯିବୁ',
    english: 'We will go / You will go',
    exampleSbp: 'କାଲି ଆମେ ସମ୍ବଲପୁର୍ ଯିମା।',
    exampleOr: 'ଆସନ୍ତାକାଲି ଆମେ ସମ୍ବଲପୁର ଯିବା।',
  },
  {
    id: 'w-kahiba',
    category: 'daily',
    sambalpuri: 'କହ / ବତା',
    pronunciation: 'Kaha / Bata',
    odia: 'କୁହ / ଜଣାନ୍ତୁ',
    english: 'Tell / Inform',
    exampleSbp: 'ତୁମର୍ ଅସୁବିଧା କାଏଁ ଅଛେ ଖୋଲି ବତା।',
    exampleOr: 'ତୁମର ଅସୁବିଧା କ’ଣ ଅଛି ଖୋଲି କୁହ।',
  },
  {
    id: 'w-tike',
    category: 'daily',
    sambalpuri: 'ଟିକେ / ଇତା',
    pronunciation: 'Tike / Ita',
    odia: 'ଟିକିଏ / ଏହା',
    english: 'A little / This one',
    exampleSbp: 'ଇତା ଟିକେ ଦେଖ, କେତେ ସୁନ୍ଦର୍ ହେଇଛେ।',
    exampleOr: 'ଏହା ଟିକିଏ ଦେଖ, କେତେ ସୁନ୍ଦର ହୋଇଛି।',
  },
  {
    id: 'w-uha',
    category: 'daily',
    sambalpuri: 'ସେତା / କେନ୍‌ଠାନେ',
    pronunciation: 'Seta / Kenthane',
    odia: 'ସେହା / କେଉଁଠାରେ',
    english: 'That one / Where',
    exampleSbp: 'ଡାକ୍ତରଖାନା ଇନୁ କେନ୍‌ଠାନେ ଅଛେ?',
    exampleOr: 'ଡାକ୍ତରଖାନା ଏଠାରୁ କେଉଁଠାରେ ଅଛି?',
  },
  {
    id: 'w-darji-help',
    category: 'daily',
    sambalpuri: 'ଦରକାର୍ / ସାହାଜ୍ୟ',
    pronunciation: 'Darkar / Sahajya',
    odia: 'ଆବଶ୍ୟକ / ସହାୟତା',
    english: 'Needed / Help',
    exampleSbp: 'ଯେତେବେଳେ ସାହାଜ୍ୟ ଦରକାର୍, ଗ୍ରୁପ୍‌ରେ ବତାଇ ଦିଅ।',
    exampleOr: 'ଯେତେବେଳେ ସହାୟତା ଆବଶ୍ୟକ, ଗ୍ରୁପ୍‌ରେ ଜଣାଇ ଦିଅନ୍ତୁ।',
  },

  // Sambalpuri Proverbs & Folk Wisdom (ଢଗଢମାଳି)
  {
    id: 'p-1',
    category: 'proverbs',
    sambalpuri: 'ମାଏଟ୍ ଆର୍ ମାଁ କେ କେଭେ ଭୁଲ୍‌ବାର୍ ନାଇଁ',
    pronunciation: 'Maet ar maan ke kebhe bhulbar nain',
    odia: 'ନିଜ ମାଟି ଓ ମାଆଙ୍କୁ କେବେ ଭୁଲିବା ଉଚିତ୍ ନୁହେଁ।',
    english: 'Never forget your motherland and your mother.',
    exampleSbp: 'ଯେତେ ବଡ଼୍ ଚାକିରି କଲେ ବି ମାଏଟ୍ ଆର୍ ମାଁ କେ ଭୁଲ୍‌ବାର୍ ନାଇଁ।',
    exampleOr: 'ଯେତେ ବଡ଼ ଚାକିରି କଲେ ମଧ୍ୟ ନିଜ ମାଟି ଓ ମାଆଙ୍କୁ ଭୁଲିବା ଉଚିତ୍ ନୁହେଁ।',
  },
  {
    id: 'p-2',
    category: 'proverbs',
    sambalpuri: 'ଦଶର୍ ଲାଠି, ଏକର୍ ବୋଝ୍',
    pronunciation: 'Dashar lathi, ekar bojh',
    odia: 'ଏକତା ହିଁ ବଳ — ମିଳିମିଶି କାମ କଲେ କଷ୍ଟ ସହଜ ହୁଏ।',
    english: 'Unity is strength; shared effort lightens every burden.',
    exampleSbp: 'ଗାଁର୍ ସବୁ ଲୋକ୍ ମିଶିଲେ ସବୁ କାମ ସହଜ୍ ହେସି — ଦଶର୍ ଲାଠି, ଏକର୍ ବୋଝ୍।',
    exampleOr: 'ଗାଁର ସମସ୍ତେ ମିଶିଲେ ସବୁ କାମ ସହଜ ହୁଏ — ଏକତା ହିଁ ବଳ।',
  },
  {
    id: 'p-3',
    category: 'proverbs',
    sambalpuri: 'ଯେନ୍ତା କର୍ମ, ସେନ୍ତା ଫଳ୍',
    pronunciation: 'Jenta karma, senta phal',
    odia: 'ଯେପରି କର୍ମ, ସେହିପରି ଫଳ।',
    english: 'As you sow, so shall you reap.',
    exampleSbp: 'ଭଲ୍ ପରିଶ୍ରମ୍ କଲେ ଭଲ୍ ଫଳ୍ ମିଲ୍‌ବା — ଯେନ୍ତା କର୍ମ, ସେନ୍ତା ଫଳ୍।',
    exampleOr: 'ଭଲ ପରିଶ୍ରମ କଲେ ଭଲ ଫଳ ମିଳିବ — ଯେପରି କର୍ମ ସେପରି ଫଳ।',
  },
  {
    id: 'p-4',
    category: 'proverbs',
    sambalpuri: 'କଥା କମ୍, କାମ ବେଶି',
    pronunciation: 'Katha kam, kam beshi',
    odia: 'କଥା କମ୍, କାମ ଅଧିକ।',
    english: 'Actions speak louder than words.',
    exampleSbp: 'ଆମର୍ ସମାଜ୍‌ର୍ ଉନ୍ନତି ଲାଗି କଥା କମ୍, କାମ ବେଶି ଦରକାର୍।',
    exampleOr: 'ଆମ ସମାଜର ଉନ୍ନତି ପାଇଁ କଥା କମ୍ ଓ କାମ ଅଧିକ ଆବଶ୍ୟକ।',
  },
  {
    id: 'p-5',
    category: 'proverbs',
    sambalpuri: 'ସମିଆଁ ଥାଉ ଥାଉ ବନ୍ଧ୍ ବାନ୍ଧ୍',
    pronunciation: 'Samian thau thau bandh bandh',
    odia: 'ସମୟ ଥାଉ ଥାଉ ପ୍ରସ୍ତୁତି ଓ ସତର୍କତା ଅବଲମ୍ବନ କର।',
    english: 'Build the embankment while there is still time (prepare early).',
    exampleSbp: 'ବରଷା ଆଏବାର୍ ଆଗରୁ ନାଳ ସଫା କର — ସମିଆଁ ଥାଉ ଥାଉ ବନ୍ଧ୍ ବାନ୍ଧ୍।',
    exampleOr: 'ବର୍ଷା ଆସିବା ପୂର୍ବରୁ ନାଳ ସଫା କର — ସମୟ ଥାଉ ଥାଉ ପ୍ରସ୍ତୁତ ରୁହ।',
  },
  {
    id: 'p-6',
    category: 'proverbs',
    sambalpuri: 'ଆମର୍ ରଙ୍ଗବତୀ, ଆମର୍ ଗର୍ବ',
    pronunciation: 'Amar Rangabati, amar garba',
    odia: 'ରଙ୍ଗବତୀ ସଙ୍ଗୀତ ଓ ସମ୍ବଲପୁରୀ କଳା ଆମର ବିଶ୍ୱସ୍ତରୀୟ ଗର୍ବ।',
    english: 'Our Rangabati heritage is our global pride.',
    exampleSbp: 'ଦେଶ ବିଦେଶେ ଆମର୍ ରଙ୍ଗବତୀ ଆର୍ ସମ୍ବଲପୁରୀ ଶାଢ଼ୀ ଆମର୍ ନାଁ ଉଜ୍ଜ୍ୱଳ୍ କରିଛେ।',
    exampleOr: 'ଦେଶ ବିଦେଶରେ ରଙ୍ଗବତୀ ସଙ୍ଗୀତ ଓ ସମ୍ବଲପୁରୀ ଶାଢ଼ୀ ଓଡ଼ିଶାର ଗୌରବ ବଢ଼ାଇଛି।',
  },
];

export const REGIONAL_UI_STRINGS: Record<
  RegionalUiLang,
  {
    juharKicker: string;
    heroTitle: string;
    heroSubtitle: string;
    part1Tab: string;
    part1Sub: string;
    part2Tab: string;
    part2Sub: string;
    calendarTitle: string;
    calendarSub: string;
    dictionaryTitle: string;
    dictionarySub: string;
    searchPlaceholder: string;
    listenLabel: string;
    shareToChat: string;
    allSeasons: string;
    monsoon: string;
    autumn: string;
    winter: string;
    summer: string;
    ritualsLabel: string;
    dishesLabel: string;
    folkArtLabel: string;
    regionLabel: string;
    greetingLabel: string;
  }
> = {
  sbp: {
    juharKicker: 'ଜୁହାର୍ · ସମ୍ବଲପୁରୀ ସ୍ୱାଭିମାନ୍ ଆର୍ ସ୍ଥାନୀୟ ସମାଜ୍',
    heroTitle: 'ଆଞ୍ଚଳିକ ସମାଜ୍ ଆର୍ ଚାଟିଂ',
    heroSubtitle:
      'ଆମର୍ ମାଏଟ୍, ଆମର୍ ଭାଷା ଆର୍ ଆମର୍ ସମାଜ୍ — ସମ୍ବଲପୁରୀ-ଓଡ଼ିଆ ତିହାର୍ କ୍ୟାଲେଣ୍ଡର୍, ଶବ୍ଦକୋଷ ଆର୍ ଭଏସ୍ ଅଟୋ-ଟ୍ରାନ୍ସଲେସନ୍ ସହ ଗ୍ରୁପ୍ ଚାଟିଂ।',
    part1Tab: 'ଭାଗ ୧: ସମ୍ବଲପୁରୀ ସଂସ୍କୃତି, କ୍ୟାଲେଣ୍ଡର୍ ଆର୍ ଅଭିଧାନ୍',
    part1Sub: 'ତିହାର୍ ପର୍ବପର୍ବାଣୀ, ସମ୍ବଲପୁରୀ-ଓଡ଼ିଆ ଶବ୍ଦକୋଷ ଆର୍ ଢଗଢମାଳି',
    part2Tab: 'ଭାଗ ୨: ଗୋପନୀୟ ଓ ସୁରକ୍ଷିତ୍ ସମାଜ୍ ଚାଟ୍ (@handle)',
    part2Sub: 'SIM-ଯାଞ୍ଚିତ୍ @handle ଗୋପନୀୟତା, ଭଏସ୍ ଅନୁବାଦ୍, ସ୍କୁଲ୍ କ୍ଲାସ୍ ଆର୍ 1-ଟ୍ୟାପ୍ ସେବା',
    calendarTitle: 'ସାଂସ୍କୃତିକ ତିହାର୍ କ୍ୟାଲେଣ୍ଡର୍',
    calendarSub: 'ପଶ୍ଚିମ ଓଡ଼ିଶା ଆର୍ ଓଡ଼ିଶାର୍ ଗଣପର୍ବ, ଶୁଭ ତିଥି, ପିଠାପଣା ଆର୍ ଲୋକକଳା',
    dictionaryTitle: 'ସମ୍ବଲପୁରୀ – ଓଡ଼ିଆ ଅଭିଧାନ୍ (ଶବ୍ଦକୋଷ)',
    dictionarySub: 'ସମ୍ବଲପୁରୀ ଶବ୍ଦ, ଉଚ୍ଚାରଣ, ଓଡ଼ିଆ ଅର୍ଥ, ବାକ୍ୟ ଆର୍ ଲୋକବାଣୀ ଖୋଜୁନ୍ ଆର୍ ଶୁଣୁନ୍',
    searchPlaceholder: 'ସମ୍ବଲପୁରୀ, ଓଡ଼ିଆ ବା English ଶବ୍ଦ ଖୋଜୁନ୍ (ଯଥା: ଜୁହାର୍, ପାତଳଘଣ୍ଟା, ବାହାଲ୍)...',
    listenLabel: 'ଶୁଣୁନ୍',
    shareToChat: 'ଚାଟ୍‌ରେ ପଠାଉନ୍',
    allSeasons: 'ସବୁ ଋତୁ',
    monsoon: 'ବର୍ଷା ଋତୁ',
    autumn: 'ଶରତ୍ ଋତୁ',
    winter: 'ଶୀତ ଋତୁ',
    summer: 'ଗ୍ରୀଷ୍ମ ଋତୁ',
    ritualsLabel: 'ପରମ୍ପରା ଆର୍ ପୂଜା',
    dishesLabel: 'ପିଠାପଣା ଆର୍ ଖାଦ୍ୟ',
    folkArtLabel: 'ଲୋକକଳା ଆର୍ ବାଦ୍ୟ',
    regionLabel: 'ମୁଖ୍ୟ ଅଞ୍ଚଳ୍',
    greetingLabel: 'ପରବ୍ ଜୁହାର୍',
  },
  or: {
    juharKicker: 'ଜୁହାର · ସମ୍ବଲପୁରୀ ସ୍ୱାଭିମାନ ଓ ଆଞ୍ଚଳିକ ସମାଜ',
    heroTitle: 'ଆଞ୍ଚଳିକ ସମାଜ ଓ ଚାଟିଂ',
    heroSubtitle:
      'ସମ୍ବଲପୁରୀ ଓ ଓଡ଼ିଆ ଭାଷାରେ ସାଂସ୍କୃତିକ କ୍ୟାଲେଣ୍ଡର, ସମ୍ବଲପୁରୀ-ଓଡ଼ିଆ ଅଭିଧାନ ଏବଂ ଭଏସ୍-ଫାଷ୍ଟ୍ ଅଟୋ-ଟ୍ରାନ୍ସଲେସନ୍ ସହ WhatsApp ଭଳି ଗ୍ରୁପ୍ ଚାଟିଂ ବ୍ୟବସ୍ଥା।',
    part1Tab: 'ଭାଗ ୧: ସମ୍ବଲପୁରୀ-ଓଡ଼ିଆ ସଂସ୍କୃତି, କ୍ୟାଲେଣ୍ଡର ଓ ଅଭିଧାନ',
    part1Sub: 'ପର୍ବପର୍ବାଣୀ, ସମ୍ବଲପୁରୀ-ଓଡ଼ିଆ ଶବ୍ଦକୋଷ ଓ ଲୋକବାଣୀ',
    part2Tab: 'ଭାଗ ୨: ଗୋପନୀୟ ଓ ସୁରକ୍ଷିତ ସମାଜ ଚାଟ୍ (@handle)',
    part2Sub: 'SIM-ଯାଞ୍ଚିତ @handle ସୁରକ୍ଷା, ଭଏସ୍ ଅନୁବାଦ, ସ୍କୁଲ୍ ଶ୍ରେଣୀ ଓ 1-ଟ୍ୟାପ୍ ସେବା',
    calendarTitle: 'ସାଂସ୍କୃତିକ କ୍ୟାଲେଣ୍ଡର',
    calendarSub: 'ନୂଆଁଖାଇ, ସମ୍ବଲପୁରୀ ଦିବସ, ଶୀତଳଷଷ୍ଠୀ, ଧନୁଯାତ୍ରା, ପୁଷ୍‌ପୁନି ଓ ଓଡ଼ିଶାର ପର୍ବପର୍ବାଣୀ',
    dictionaryTitle: 'ସମ୍ବଲପୁରୀ – ଓଡ଼ିଆ ଅଭିଧାନ',
    dictionarySub: 'ସମ୍ବଲପୁରୀ ଶବ୍ଦ, ଉଚ୍ଚାରଣ, ଓଡ଼ିଆ ଅର୍ଥ, ଉଦାହରଣ ଓ ଢଗଢମାଳି ଖୋଜନ୍ତୁ',
    searchPlaceholder: 'ଶବ୍ଦ ଖୋଜନ୍ତୁ (ଯଥା: ଜୁହାର୍, ପାତଳଘଣ୍ଟା, ନାନୀ, ବୁଆ, ବାହାଲ୍)...',
    listenLabel: 'ଶୁଣନ୍ତୁ',
    shareToChat: 'ଚାଟ୍‌ରେ ପଠାନ୍ତୁ',
    allSeasons: 'ସମସ୍ତ ଋତୁ',
    monsoon: 'ବର୍ଷା',
    autumn: 'ଶରତ',
    winter: 'ଶୀତ',
    summer: 'ଗ୍ରୀଷ୍ମ',
    ritualsLabel: 'ରୀତିନୀତି ଓ ପୂଜା',
    dishesLabel: 'ପାରମ୍ପରିକ ବ୍ୟଞ୍ଜନ',
    folkArtLabel: 'ଲୋକକଳା ଓ ସଙ୍ଗୀତ',
    regionLabel: 'ପ୍ରମୁଖ ଅଞ୍ଚଳ',
    greetingLabel: 'ପର୍ବ ଶୁଭେଚ୍ଛା',
  },
  en: {
    juharKicker: 'Juhar · Sambalpuri Pride & Regional Community',
    heroTitle: 'Regional Society & Chat',
    heroSubtitle:
      'Celebrating Sambalpuri & Odia heritage with a Cultural Calendar, Sambalpuri–Odia Dictionary, and WhatsApp-style Group Chat featuring Voice-First Auto-Translation.',
    part1Tab: 'Part 1: Culture, Calendar & Dictionary',
    part1Sub: 'Festivals, Sambalpuri–Odia glossary & proverbs',
    part2Tab: 'Part 2: Privacy-First Community Chat (@handle)',
    part2Sub: 'SIM-verified handles, voice translation, school classes & 1-tap services',
    calendarTitle: 'Western Odisha & Odisha Cultural Calendar',
    calendarSub: 'Nuakhai, Sambalpuri Day, Sital Sasthi, Dhanu Yatra, Puspuni & local heritage',
    dictionaryTitle: 'Sambalpuri – Odia Dictionary',
    dictionarySub: 'Search Sambalpuri words, pronunciation, Odia meanings, examples & folk proverbs',
    searchPlaceholder: 'Search in Sambalpuri, Odia, or English (e.g., Juhar, Patalghanta, Bahal)...',
    listenLabel: 'Listen',
    shareToChat: 'Share in Chat',
    allSeasons: 'All Seasons',
    monsoon: 'Monsoon',
    autumn: 'Autumn',
    winter: 'Winter',
    summer: 'Summer',
    ritualsLabel: 'Traditions & Rituals',
    dishesLabel: 'Festive Dishes',
    folkArtLabel: 'Folk Art & Music',
    regionLabel: 'Heartland',
    greetingLabel: 'Festival Greeting',
  },
};
