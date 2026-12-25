export type Language = 'en' | 'hi' | 'or';

export type ModuleId =
  | 'home'
  | 'setup'
  | 'teachers'
  | 'settings';

export type UserRoleId = 'student' | 'teacher' | 'admin' | 'developer';

export interface UserProfilePreferences {
  preferredRole: UserRoleId;
  displayName: string;
  schoolOrClass: string;
  contactInfo: string;
  updatedAt: string;
}

export interface StudentSession {
  name: string;
  grade: string;
  section: string;
  rollNumber: string;
  loggedInAt: string;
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
  uid?: string;
  userId?: string;
  schoolId?: string;
  rollNumber: string;
  name: string;
  guardianName?: string;
  parentContact?: string;
  admissionNo?: string;
}

export interface OmrClassSection {
  id: string;
  schoolId?: string;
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
  subject?: string;
  section?: string;
  examDate: string; // YYYY-MM-DD
  classSectionId: string;
  classSectionLabel: string;
  questionCount: number; // 1..100
  marksPerQuestion?: number; // 0.25..10 (default 1)
  negativeMarks?: number; // 0..5 (default 0)
  rollDigits: RollDigitCount;
  useSetCodes?: boolean;
  enabledSetCodes?: OmrSetCode[];
  activeSetCode: OmrSetCode;
  answerKeys: Record<OmrSetCode, string>;
  examGraceQuestions?: number[];
  savedKeySets?: OmrSetCode[];
  isLocked?: boolean;
  savedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OmrResult {
  totalQuestions: number;
  attemptedCount?: number;
  detectedCount?: number;
  missingQuestionNumbers?: number[];
  incompleteScanWarning?: string | null;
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
  schoolId?: string;
  studentUid?: string;
  userId?: string;
  examId?: string;
  examTitle?: string;
  examDate?: string;
  subject?: string;
  className?: string;
  section?: string;
  marksObtained?: number;
  maxMarks?: number;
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
