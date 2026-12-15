export type Language = 'en' | 'or';

export type ModuleId = 'home' | 'regional' | 'helpdesk' | 'krishi' | 'learner' | 'vision' | 'weather' | 'sign' | 'rojgar' | 'calculator' | 'swasthya' | 'routine' | 'traffic' | 'kaushal' | 'schemes' | 'career' | 'civic' | 'energy';

export type UserRoleId = 'farmer' | 'teacher' | 'student' | 'citizen';

export type UserIdType = 'mobile' | 'email';

export interface UserOnboardingProfile {
  role: UserRoleId;
  userId: string;
  userIdType: UserIdType;
  onboardedAt: string;
  updatedAt: string;
}

export interface DiseaseDiagnosis {
  diseaseName: string;
  scientificName: string;
  isHealthy: boolean;
  confidenceLevel: string;
  confidencePercent: number;
  severity: string;
  symptomsObserved: string;
  organicRemedies: string[];
  chemicalRemedies: Array<{
    name: string;
    dosagePerLiter: string;
    applicationMethod: string;
  }>;
  preventiveMeasures: string[];
  spokenSummary: string;
}

export interface SoilCardExtraction {
  nitrogen: number | null;
  phosphorus: number | null;
  potassium: number | null;
  ph: number | null;
  organicCarbon: number | null;
  farmerOrVillage?: string | null;
  notes: string;
}

export interface SoilAdvisory {
  splitSchedule: Array<{
    stage: string;
    timing: string;
    instruction: string;
  }>;
  soilHealthAdvice: string;
  spokenSummary: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface StudyKitResult {
  kitTitle: string;
  summary: string;
  slides: Array<{
    slideNumber: number;
    title: string;
    bullets: string[];
    speakerNotes: string;
  }>;
  quiz: QuizQuestion[];
  audioScript: {
    title: string;
    durationEstimate: string;
    dialogue: Array<{
      speaker: string;
      line: string;
    }>;
  };
}

export type OmrBreakdownStatus =
  | 'CORRECT'
  | 'INCORRECT'
  | 'UNATTEMPTED'
  | 'INVALID_MULTIPLE'
  | 'GRACE';

export interface OmrBreakdownRow {
  questionNumber: number;
  markedOption: string;
  originalMarkedOption?: string;
  correctOption: string;
  status: OmrBreakdownStatus;
  isOverridden?: boolean;
  isGrace?: boolean;
  isStudentGrace?: boolean;
  marksAwarded?: number;
}

export type RollDigitCount = 2 | 3 | 4 | 5;

export type OmrSetCode = 'A' | 'B' | 'C' | 'D';

export type OmrPdfLayoutMode = '1-up-portrait' | '2-up-landscape';

export type OmrPrintMode = 'blank' | 'personalized';

export type OmrRosterMatchStatus = 'MATCHED' | 'UNMAPPED' | 'MANUAL';

export interface OmrRosterStudent {
  id: string;
  rollNumber: string;
  name: string;
  guardianName?: string;
  parentContact?: string;
  admissionNo?: string;
}

export interface OmrClassSection {
  id: string;
  className: string;
  section: string;
  academicYear: string;
  rollDigits: RollDigitCount;
  students: OmrRosterStudent[];
  createdAt: string;
  updatedAt: string;
}

export interface OmrExam {
  id: string;
  name: string;
  examDate: string; // YYYY-MM-DD
  classSectionId: string;
  classSectionLabel: string;
  questionCount: number; // 20..100
  rollDigits: RollDigitCount;
  activeSetCode: OmrSetCode;
  answerKeys: Record<OmrSetCode, string>;
  examGraceQuestions?: number[];
  createdAt: string;
  updatedAt: string;
}

export interface OmrResult {
  totalQuestions: number;
  score: number;
  correctCount: number;
  graceCount?: number;
  incorrectCount: number;
  invalidMultipleCount?: number;
  unattemptedCount: number;
  accuracyPercent: number;
  sheetNotes: string;
  scanDurationMs?: number;
  detectedRollNumber?: string | null;
  detectedClassSection?: string | null;
  detectedSetCode?: OmrSetCode | null;
  setCodeConfidence?: number;
  rollConfidence?: number;
  alignmentInfo?: {
    marksDetected: number;
    skewAngleDeg: number;
    perspectiveSkewPercent: number;
    gridLockConfidence: number;
    overallCertaintyPercent?: number;
    teacherVerified?: boolean;
    flaggedQuestionCount?: number;
    autoCroppedToFiducials?: boolean;
    adaptiveThresholdUsed?: number;
    engine: 'OPTICAL_FIDUCIAL' | 'DESKEWED_AI' | 'AI_FALLBACK';
  };
  breakdown: OmrBreakdownRow[];
}

export interface OmrBatchRecord {
  id: string;
  examId?: string;
  examTitle?: string;
  examDate?: string;
  questionSetCode?: OmrSetCode;
  studentName: string;
  rollNumber: string;
  classSectionId?: string;
  classSectionLabel?: string;
  detectedRollNumber?: string;
  rosterMatchStatus?: OmrRosterMatchStatus;
  scannedAt: string;
  scanDurationMs: number;
  result: OmrResult;
}

export interface OmrMasterKeyResult {
  totalQuestions: number;
  answerKeyString: string;
  answers: Array<{
    questionNumber: number;
    correctOption: string;
  }>;
  detectedCount: number;
  sheetNotes: string;
  scanDurationMs?: number;
}

export interface SceneNarration {
  spokenNarration: string;
  hazards: string[];
  currencyDetected?: string | null;
  visibleText?: string | null;
  objectsDetected: string[];
}

export interface MedicineReadResult {
  medicineName: string;
  composition: string;
  purpose: string;
  dosageWarning: string;
  expiryDate: string;
  expiryStatus: 'EXPIRED' | 'EXPIRING_SOON' | 'SAFE' | 'NOT_VISIBLE';
  expiryMessage: string;
  spokenSummary: string;
}

export interface WeatherResponse {
  location: {
    name: string;
    latitude: number;
    longitude: number;
  };
  current: {
    temperature: number;
    feelsLike: number;
    humidity: number;
    windSpeed: number;
    precipitation: number;
    weatherCode: number;
    condition: string;
    observedAt: string;
  };
  forecast: Array<{
    date: string;
    tempMax: number;
    tempMin: number;
    rainMm: number;
    rainChance: number;
    maxWind: number;
    weatherCode: number;
    condition: string;
  }>;
  advisory: {
    alertLevel: 'NORMAL' | 'ADVISORY' | 'WARNING' | 'SEVERE';
    headline: string;
    pesticideSprayStatus: 'SAFE' | 'CAUTION' | 'AVOID';
    pesticideSprayReason: string;
    farmingAdvisories: string[];
    safetyPrecautions: string[];
    spokenSummary: string;
  };
}

export type SignIconType =
  | 'wave'
  | 'open_palm'
  | 'point_self'
  | 'point_forward'
  | 'drink'
  | 'eat'
  | 'heart'
  | 'help'
  | 'stop'
  | 'yes_nod'
  | 'no_shake'
  | 'question'
  | 'medical'
  | 'number';

export interface SignInterpretResult {
  detectedSign: string;
  spokenPhrase: string;
  confidence: string;
  gestureObserved: string;
  alternatives: string[];
}

export interface SignGuideStep {
  word: string;
  handShape: string;
  movement: string;
  facialExpression: string;
  instruction: string;
  visualIconType: SignIconType;
}

export interface SignGuideResult {
  originalSentence: string;
  simplifiedGloss: string;
  steps: SignGuideStep[];
  cachedAt?: string;
}

export interface QuestionPaperResult {
  schoolName: string;
  examTitle: string;
  grade: string;
  subject: string;
  chapter: string;
  duration: string;
  totalMarks: number;
  marksPerQuestion: {
    mcq: number;
    fill: number;
    short: number;
    long: number;
  };
  instructions: string[];
  mcqs: Array<{
    question: string;
    options: string[];
    correctOptionLabel: string;
    answer: string;
    explanation: string;
  }>;
  fillBlanks: Array<{
    question: string;
    answer: string;
  }>;
  shortAnswers: Array<{
    question: string;
    modelAnswer: string;
    markingPoints: string[];
  }>;
  longAnswers: Array<{
    question: string;
    modelAnswer: string;
    markingPoints: string[];
  }>;
}

export interface PhotoSolverResult {
  detectedProblem: string;
  subject: string;
  topic: string;
  difficulty: string;
  finalAnswer: string;
  steps: Array<{
    stepNumber: number;
    title: string;
    working: string;
    explanation: string;
  }>;
  coreConceptTitle: string;
  coreConceptExplanation: string;
  dailyLifeExample: string;
  commonMistakeTip: string;
  spokenSummary: string;
}

export interface PdfStudyNotesResult {
  title: string;
  subject: string;
  estimatedReadTime: string;
  executiveSummary: string;
  keyDefinitions: Array<{
    term: string;
    definition: string;
    example: string;
  }>;
  structuredSections: Array<{
    heading: string;
    keyTakeaway: string;
    bulletPoints: string[];
  }>;
  importantFormulasOrFacts: string[];
  revisionQuestions: Array<{
    question: string;
    answer: string;
  }>;
  spokenSummary: string;
}

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

export interface AttendanceStudentEntry {
  studentId: string;
  rollNumber: string;
  studentName: string;
  guardianName?: string;
  status: AttendanceStatus;
}

export interface AttendanceDailyRecord {
  id: string;
  classId: string;
  grade: string;
  section: string;
  date: string; // YYYY-MM-DD
  entries: AttendanceStudentEntry[];
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  totalStudents: number;
  attendanceRate: number; // 0-100
  updatedAt: string;
}

export interface StudentAttendanceSummary {
  studentId: string;
  rollNumber: string;
  studentName: string;
  guardianName?: string;
  classId: string;
  grade: string;
  section: string;
  daysPresent: number;
  daysLate: number;
  daysExcused: number;
  daysAbsent: number;
  totalDays: number;
  attendancePercent: number;
  isLowAttendance: boolean;
  recentStatuses: Array<{ date: string; status: AttendanceStatus }>;
}

export type AttendanceNotificationStatus = 'QUEUED' | 'SENT' | 'ACKNOWLEDGED';

export type AttendanceNotificationChannel = 'SMS' | 'WHATSAPP' | 'IN_APP';

export interface AttendanceFollowUpNotification {
  id: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  guardianName?: string;
  classId: string;
  grade: string;
  section: string;
  attendancePercent: number;
  daysPresent: number;
  totalDays: number;
  triggerMode: 'AUTO' | 'MANUAL';
  channel: AttendanceNotificationChannel;
  status: AttendanceNotificationStatus;
  message: string;
  triggeredDate: string;
  createdAt: string;
  updatedAt: string;
}

export type TrafficCongestionLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';

export type TrafficDirection = 'NORTH' | 'EAST' | 'SOUTH' | 'WEST';

export interface TrafficDensityAnalysis {
  twoWheelers: number;
  carsAndAutos: number;
  busesAndTrucks: number;
  emergencyVehicles: number;
  totalVehicles: number;
  emergencyType: 'NONE' | 'AMBULANCE' | 'FIRE_ENGINE' | 'POLICE';
  congestionLevel: TrafficCongestionLevel;
  recommendedGreenSeconds: number;
  confidencePercent: number;
  sceneSummary: string;
  signalAdvisory: string;
  spokenSummary: string;
  sourceEngine: 'GEMINI_VISION' | 'LOCAL_SIMULATION';
}

export type TrafficHazardType = 'ACCIDENT' | 'ROADBLOCK' | 'WATERLOGGING' | 'FALLEN_TREE';

export type TrafficSeverityLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';

export type TrafficIncidentStatus = 'ACTIVE' | 'DISPATCHED' | 'RESOLVED';

export interface TrafficIncident {
  id: string;
  hazardType: TrafficHazardType;
  severity: TrafficSeverityLevel;
  status: TrafficIncidentStatus;
  locationLabel: string;
  latitude?: number;
  longitude?: number;
  reporterRole: 'CITIZEN' | 'VOLUNTEER';
  description: string;
  reportedAt: string;
  updatedAt: string;
}

export type TrafficBusType = 'PUBLIC_BUS' | 'SCHOOL_BUS';

export type TrafficArrivalStatus = 'ON_TIME' | 'DELAYED' | 'CROWDED';

export type TrafficCrowdLevel = 'LOW' | 'MEDIUM' | 'FULL';

export interface TrafficBusRoute {
  id: string;
  routeCode: string;
  routeName: string;
  busType: TrafficBusType;
  origin: string;
  destination: string;
  nextStop: string;
  scheduledTime: string;
  etaMinutes: number;
  arrivalStatus: TrafficArrivalStatus;
  crowdLevel: TrafficCrowdLevel;
  seatsAvailable: number;
  schoolZoneName?: string;
  distanceToSchoolZoneM?: number;
  updatedAt: string;
}

export interface TrafficSafetyAnalysis {
  complianceStatus: 'SAFE' | 'CAUTION' | 'VIOLATION';
  overallScore: number;
  helmetCheck: {
    detectedRiders: number;
    withoutHelmetCount: number;
    status: 'COMPLIANT' | 'VIOLATION' | 'NOT_APPLICABLE';
    detailEn: string;
    detailOr: string;
  };
  zebraCrossingCheck: {
    status: 'CLEAR' | 'OBSTRUCTED' | 'NOT_VISIBLE';
    detailEn: string;
    detailOr: string;
  };
  roadSignage: Array<{
    signName: string;
    meaningEn: string;
    meaningOr: string;
  }>;
  violationsFound: Array<{
    titleEn: string;
    titleOr: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH';
    ruleReference: string;
  }>;
  safetyTipsEn: string[];
  safetyTipsOr: string[];
  citizenAdvisoryEn: string;
  citizenAdvisoryOr: string;
  spokenSummaryEn: string;
  spokenSummaryOr: string;
  sourceEngine: 'GEMINI_VISION' | 'LOCAL_SIMULATION';
}

export type MultimediaOutputLanguage = 'or' | 'en' | 'bilingual';

export type MultimediaSlideTheme = 'concept' | 'formula' | 'process' | 'comparison' | 'summary';

export interface MultimediaStudyConcept {
  title: string;
  explanation: string;
  realLifeExample: string;
}

export interface MultimediaStudyDefinition {
  term: string;
  definition: string;
  memoryHint: string;
}

export interface MultimediaStudyFormula {
  name: string;
  expression: string;
  variables: string;
  usageNote: string;
}

export interface MultimediaAudioSegment {
  id: string;
  heading: string;
  speaker: 'Tutor' | 'Student';
  text: string;
  langHint: 'or' | 'en';
}

export interface MultimediaStudySlide {
  slideNumber: number;
  title: string;
  subtitle: string;
  layoutTheme: MultimediaSlideTheme;
  visualCue: string;
  bullets: string[];
  speakerNotes: string;
  keyTakeaway: string;
}

export interface MultimediaStudyPack {
  id?: string;
  createdAt?: string;
  sourceFiles?: string[];
  outputLanguage: MultimediaOutputLanguage;
  title: string;
  subject: string;
  classLevel: string;
  estimatedStudyMinutes: number;
  chapterSummary: string;
  examTips: string[];
  keyConcepts: MultimediaStudyConcept[];
  definitions: MultimediaStudyDefinition[];
  formulas: MultimediaStudyFormula[];
  audioOverview: {
    title: string;
    durationEstimate: string;
    segments: MultimediaAudioSegment[];
  };
  slides: MultimediaStudySlide[];
}

export interface EnglishTranslationEvaluation {
  overallScore: number;
  grammarScore: number;
  pronunciationFluencyScore: number;
  verdict: 'EXCELLENT' | 'GOOD' | 'NEEDS_PRACTICE';
  idealTranslation: string;
  alternativeTranslations: string[];
  grammarFeedback: string;
  pronunciationCoaching: string;
  odiaExplanation: string;
  spokenFeedback: string;
}

export interface EnglishRoleplaySuggestedReply {
  english: string;
  odia: string;
}

export interface EnglishRoleplayCoaching {
  score: number;
  correctedSentence: string;
  grammarTip: string;
  pronunciationTip: string;
  praise: string;
}

export interface EnglishRoleplayResponse {
  characterReply: string;
  characterReplyOdia: string;
  coaching: EnglishRoleplayCoaching;
  suggestedReplies: EnglishRoleplaySuggestedReply[];
  conversationComplete: boolean;
}




