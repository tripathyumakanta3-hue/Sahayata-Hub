export type TlmLanguage = 'or' | 'hi' | 'en';

export type TlmAssetType =
  | 'chapter_pdf'
  | 'lesson_plan'
  | 'notes'
  | 'slides'
  | 'flashcards'
  | 'quiz'
  | 'simulation'
  | 'audio_overview'
  | 'video_overview';

export type TlmAssetStatus = 'draft' | 'published';

export interface TlmLessonPlanStep {
  stepNumber: number;
  phaseTitle: string;
  durationMinutes: number;
  teacherAction: string;
  studentActivity: string;
}

export interface TlmLessonPlanContent {
  title: string;
  summary: string;
  durationMinutes: number;
  learningObjectives: string[];
  materialsNeeded: string[];
  steps: TlmLessonPlanStep[];
  assessmentCheck: string;
  homeworkTask: string;
}

export interface TlmNotesContent {
  title: string;
  summary: string;
  sections: Array<{
    heading: string;
    points: string[];
    example: string;
  }>;
  keyTerms: Array<{
    term: string;
    meaning: string;
  }>;
  recapPoints: string[];
}

export interface TlmSlidesContent {
  title: string;
  summary: string;
  slides: Array<{
    slideNumber: number;
    heading: string;
    layoutBlueprint?: string;
    bullets: string[];
    visualIdea: string;
    speakerNotes: string;
  }>;
}

export interface TlmFlashcardsContent {
  title: string;
  summary: string;
  cards: Array<{
    cardNumber: number;
    front: string;
    back: string;
    hint: string;
  }>;
}

export type TlmQuizQuestionType = 'mcq' | 'true_false' | 'assertion_reason' | 'short_concept';

export interface TlmQuizContent {
  title: string;
  summary: string;
  questions: Array<{
    questionNumber: number;
    questionType?: TlmQuizQuestionType;
    difficulty?: 'easy' | 'medium' | 'hard';
    question: string;
    options: string[];
    correctIndex: number;
    correctAnswerText?: string;
    diagnosticHint?: string;
    explanation: string;
  }>;
}

export interface TlmSimulationContent {
  title: string;
  summary: string;
  learningGoal: string;
  instructions: string;
  variables: string[];
  subjectTag?: string;
  htmlCode: string;
}

export interface TlmAudioOverviewContent {
  title: string;
  summary: string;
  durationLabel: string;
  audioUrl?: string | null;
  voicePair?: string;
  audioDurationHint?: string;
  dialogue: Array<{
    speaker: string;
    role?: 'teacher' | 'student';
    style?: string;
    line: string;
  }>;
  keyTakeaways: string[];
}

export type TlmVideoDurationMode = 'auto' | 'short' | 'medium' | 'deep';
export type TlmVideoThemeAccent = 'emerald' | 'sky' | 'amber' | 'violet' | 'rose';

export interface TlmVideoOverviewScene {
  sceneNumber: number;
  heading: string;
  durationSec: number;
  visualDescription: string;
  narration: string;
  onScreenText: string;
  bulletPoints?: string[];
  funAnalogy?: string;
  themeAccent?: TlmVideoThemeAccent;
  audioUrl?: string | null;
  audioDurationSec?: number;
}

export interface TlmVideoOverviewContent {
  title: string;
  summary: string;
  durationLabel: string;
  targetDurationMode?: TlmVideoDurationMode;
  totalDurationSec?: number;
  narratorVoice?: string;
  scenes: TlmVideoOverviewScene[];
}

export interface TlmAsset {
  id: string;
  schoolId: string;
  className: string;
  subject: string;
  chapterId: string;
  chapterTitle: string;
  assetType: TlmAssetType;
  language: TlmLanguage;
  title: string;
  summary: string;
  content: Record<string, unknown>;
  pdfUrl?: string | null;
  status: TlmAssetStatus;
  authorName: string;
  publishedBy?: string | null;
  publishedAt: string | null;
  groundedChunkCount?: number;
  createdAt?: string;
  updatedAt: string;
}

export const TLM_LANGUAGES: Array<{
  id: TlmLanguage;
  nativeLabel: string;
  englishLabel: string;
  fontCss: string;
  pptxFont: string;
}> = [
  {
    id: 'or',
    nativeLabel: 'ଓଡ଼ିଆ',
    englishLabel: 'Odia',
    fontCss: "'Noto Sans Oriya', 'Nirmala UI', sans-serif",
    pptxFont: 'Nirmala UI',
  },
  {
    id: 'hi',
    nativeLabel: 'हिन्दी',
    englishLabel: 'Hindi',
    fontCss: "'Noto Sans Devanagari', 'Nirmala UI', sans-serif",
    pptxFont: 'Nirmala UI',
  },
  {
    id: 'en',
    nativeLabel: 'English',
    englishLabel: 'English',
    fontCss: "'Plus Jakarta Sans', system-ui, sans-serif",
    pptxFont: 'Calibri',
  },
];

export function getTlmLangMeta(lang: TlmLanguage) {
  return TLM_LANGUAGES.find((l) => l.id === lang) ?? TLM_LANGUAGES[2];
}

export const TLM_ASSET_TYPES: Array<{
  id: TlmAssetType;
  labelEn: string;
  labelOr: string;
  labelHi: string;
}> = [
  { id: 'lesson_plan', labelEn: 'Lesson Plan', labelOr: 'ପାଠ୍ୟ ଯୋଜନା', labelHi: 'पाठ योजना' },
  { id: 'notes', labelEn: 'Notes', labelOr: 'ନୋଟ୍ସ', labelHi: 'नोट्स' },
  { id: 'slides', labelEn: 'Slides / PPT', labelOr: 'ସ୍ଲାଇଡ୍ / PPT', labelHi: 'स्लाइड्स / PPT' },
  { id: 'flashcards', labelEn: 'Flashcards', labelOr: 'ଫ୍ଲାସ୍‌କାର୍ଡ', labelHi: 'फ़्लैशकार्ड' },
  { id: 'quiz', labelEn: 'Quiz', labelOr: 'କୁଇଜ୍', labelHi: 'क्विज़' },
  { id: 'simulation', labelEn: 'HTML Simulation', labelOr: 'HTML ସିମୁଲେସନ୍', labelHi: 'HTML सिमुलेशन' },
  { id: 'audio_overview', labelEn: 'Audio Overview', labelOr: 'ଅଡିଓ ସାରାଂଶ', labelHi: 'ऑडियो सारांश' },
  { id: 'video_overview', labelEn: 'Video Overview', labelOr: 'ଭିଡିଓ ସାରାଂଶ', labelHi: 'वीडियो सारांश' },
  { id: 'chapter_pdf', labelEn: 'Chapter PDF', labelOr: 'ଅଧ୍ୟାୟ PDF', labelHi: 'अध्याय PDF' },
];

export function getTlmTypeLabel(type: TlmAssetType, lang: TlmLanguage): string {
  const meta = TLM_ASSET_TYPES.find((t) => t.id === type);
  if (!meta) return type;
  if (lang === 'or') return meta.labelOr;
  if (lang === 'hi') return meta.labelHi;
  return meta.labelEn;
}

/**
 * Localized structural headings used inside preview cards, PDF exports, and PPTX exports
 * so Odia and Hindi assets never leak English section headers.
 */
export interface TlmStrings {
  objectives: string;
  materials: string;
  phase: string;
  duration: string;
  teacherAction: string;
  studentActivity: string;
  assessment: string;
  homework: string;
  minutes: string;
  seconds: string;
  example: string;
  keyTerms: string;
  quickRecap: string;
  slide: string;
  visualIdea: string;
  speakerNotes: string;
  card: string;
  front: string;
  back: string;
  hint: string;
  question: string;
  answerKey: string;
  correctAnswer: string;
  explanation: string;
  takeaways: string;
  scene: string;
  visual: string;
  narration: string;
  onScreen: string;
  overview: string;
  tapToFlip: string;
  checkScore: string;
  resetQuiz: string;
  yourScore: string;
  layoutBlueprint: string;
  flipAll: string;
  resetDeck: string;
  diagnosticHint: string;
  revealAnswer: string;
  learningGoal: string;
  instructions: string;
  variables: string;
  downloadHtml: string;
  expandPreview: string;
  closePreview: string;
  synthesizeAudio: string;
  synthesizingAudio: string;
  downloadAudio: string;
  teacherSpeaker: string;
  studentSpeaker: string;
  generateVoiceover: string;
  generatingVoiceover: string;
  downloadVideo: string;
  renderingVideo: string;
  watchRenderedVideo: string;
  interactivePlayer: string;
  funAnalogy: string;
  captions: string;
  videoScript: string;
  cancel: string;
  play: string;
  pause: string;
}

export function getTlmStrings(lang: TlmLanguage): TlmStrings {
  if (lang === 'or') {
    return {
      objectives: 'ଶିକ୍ଷଣ ଉଦ୍ଦେଶ୍ୟ',
      materials: 'ଆବଶ୍ୟକ ସାମଗ୍ରୀ',
      phase: 'ସୋପାନ',
      duration: 'ସମୟ',
      teacherAction: 'ଶିକ୍ଷକଙ୍କ କାର୍ଯ୍ୟ',
      studentActivity: 'ଛାତ୍ରଙ୍କ କାର୍ଯ୍ୟକଳାପ',
      assessment: 'ମୂଲ୍ୟାଙ୍କନ ଯାଞ୍ଚ',
      homework: 'ଗୃହକାର୍ଯ୍ୟ',
      minutes: 'ମିନିଟ୍',
      seconds: 'ସେକେଣ୍ଡ',
      example: 'ଉଦାହରଣ',
      keyTerms: 'ମୁଖ୍ୟ ଶବ୍ଦାବଳୀ',
      quickRecap: 'ସଂକ୍ଷିପ୍ତ ପୁନରାବୃତ୍ତି',
      slide: 'ସ୍ଲାଇଡ୍',
      visualIdea: 'ଚିତ୍ର ଧାରଣା',
      speakerNotes: 'ଶିକ୍ଷକ ନୋଟ୍',
      card: 'କାର୍ଡ',
      front: 'ପ୍ରଶ୍ନ',
      back: 'ଉତ୍ତର',
      hint: 'ସଙ୍କେତ',
      question: 'ପ୍ରଶ୍ନ',
      answerKey: 'ଉତ୍ତର ସୂଚୀ',
      correctAnswer: 'ସଠିକ୍ ଉତ୍ତର',
      explanation: 'ବ୍ୟାଖ୍ୟା',
      takeaways: 'ମୁଖ୍ୟ ସାରାଂଶ',
      scene: 'ଦୃଶ୍ୟ',
      visual: 'ଦୃଶ୍ୟ ବିବରଣୀ',
      narration: 'ବର୍ଣ୍ଣନା',
      onScreen: 'ପରଦାରେ ଲେଖା',
      overview: 'ସାରାଂଶ',
      tapToFlip: 'ଉତ୍ତର ଦେଖିବାକୁ ଟ୍ୟାପ୍ କରନ୍ତୁ',
      checkScore: 'ଉତ୍ତର ଯାଞ୍ଚ କରନ୍ତୁ',
      resetQuiz: 'ପୁଣି ଆରମ୍ଭ କରନ୍ତୁ',
      yourScore: 'ଆପଣଙ୍କ ସ୍କୋର୍',
      layoutBlueprint: 'ଲେଆଉଟ୍ ବିନ୍ୟାସ',
      flipAll: 'ସମସ୍ତ ଓଲଟାନ୍ତୁ',
      resetDeck: 'ରିସେଟ୍ କରନ୍ତୁ',
      diagnosticHint: 'ଧାରଣା ସଙ୍କେତ',
      revealAnswer: 'ଉତ୍ତର ଦେଖନ୍ତୁ',
      learningGoal: 'ଶିକ୍ଷଣ ଲକ୍ଷ୍ୟ',
      instructions: 'ବ୍ୟବହାର ନିର୍ଦ୍ଦେଶ',
      variables: 'ପରିବର୍ତ୍ତନଶୀଳ ନିୟନ୍ତ୍ରଣ',
      downloadHtml: 'HTML ଡାଉନଲୋଡ୍',
      expandPreview: 'ବଡ଼ କରି ଦେଖନ୍ତୁ',
      closePreview: 'ବନ୍ଦ କରନ୍ତୁ',
      synthesizeAudio: 'ସ୍ୱାଭାବିକ କଥୋପକଥନ ଅଡିଓ ତିଆରି',
      synthesizingAudio: 'ଅଡିଓ ପ୍ରସ୍ତୁତ ହେଉଛି...',
      downloadAudio: 'WAV ଅଡିଓ ଡାଉନଲୋଡ୍',
      teacherSpeaker: 'ଶିକ୍ଷକ',
      studentSpeaker: 'ଛାତ୍ର',
      generateVoiceover: 'ସ୍ୱର (Voiceover) ତିଆରି',
      generatingVoiceover: 'ସ୍ୱର ତିଆରି ହେଉଛି...',
      downloadVideo: 'ଭିଡିଓ ଡାଉନଲୋଡ୍',
      renderingVideo: 'ଭିଡିଓ ପ୍ରସ୍ତୁତ ହେଉଛି...',
      watchRenderedVideo: 'ପ୍ରସ୍ତୁତ ଭିଡିଓ ଦେଖନ୍ତୁ',
      interactivePlayer: 'ଇଣ୍ଟରାକ୍ଟିଭ୍ ପ୍ଲେୟାର୍',
      funAnalogy: 'ସହଜ ଉଦାହରଣ',
      captions: 'କ୍ୟାପସନ୍',
      videoScript: 'ଭିଡିଓ ସ୍କ୍ରିପ୍ଟ',
      cancel: 'ବାତିଲ୍',
      play: 'ଚଲାନ୍ତୁ',
      pause: 'ଅଟକାନ୍ତୁ',
    };
  }

  if (lang === 'hi') {
    return {
      objectives: 'शिक्षण उद्देश्य',
      materials: 'आवश्यक सामग्री',
      phase: 'चरण',
      duration: 'समय',
      teacherAction: 'शिक्षक की गतिविधि',
      studentActivity: 'छात्र की गतिविधि',
      assessment: 'मूल्यांकन जाँच',
      homework: 'गृहकार्य',
      minutes: 'मिनट',
      seconds: 'सेकंड',
      example: 'उदाहरण',
      keyTerms: 'प्रमुख शब्दावली',
      quickRecap: 'संक्षिप्त पुनरावृत्ति',
      slide: 'स्लाइड',
      visualIdea: 'चित्र सुझाव',
      speakerNotes: 'वक्ता नोट्स',
      card: 'कार्ड',
      front: 'प्रश्न',
      back: 'उत्तर',
      hint: 'संकेत',
      question: 'प्रश्न',
      answerKey: 'उत्तर कुंजी',
      correctAnswer: 'सही उत्तर',
      explanation: 'व्याख्या',
      takeaways: 'मुख्य बिंदु',
      scene: 'दृश्य',
      visual: 'दृश्य विवरण',
      narration: 'वाचन',
      onScreen: 'स्क्रीन पर पाठ',
      overview: 'सारांश',
      tapToFlip: 'उत्तर देखने के लिए टैप करें',
      checkScore: 'उत्तर जाँचें',
      resetQuiz: 'पुनः प्रयास करें',
      yourScore: 'आपका स्कोर',
      layoutBlueprint: 'लेआउट रूपरेखा',
      flipAll: 'सभी पलटें',
      resetDeck: 'रीसेट करें',
      diagnosticHint: 'संकेत',
      revealAnswer: 'उत्तर देखें',
      learningGoal: 'सीखने का लक्ष्य',
      instructions: 'उपयोग निर्देश',
      variables: 'नियंत्रण चर',
      downloadHtml: 'HTML डाउनलोड',
      expandPreview: 'बड़ा देखें',
      closePreview: 'बंद करें',
      synthesizeAudio: 'संवाद ऑडियो बनाएँ',
      synthesizingAudio: 'ऑडियो बन रहा है...',
      downloadAudio: 'WAV ऑडियो डाउनलोड',
      teacherSpeaker: 'शिक्षक',
      studentSpeaker: 'छात्र',
      generateVoiceover: 'आवाज़ (Voiceover) बनाएँ',
      generatingVoiceover: 'आवाज़ बन रही है...',
      downloadVideo: 'वीडियो डाउनलोड',
      renderingVideo: 'वीडियो बन रहा है...',
      watchRenderedVideo: 'तैयार वीडियो देखें',
      interactivePlayer: 'इंटरएक्टिव प्लेयर',
      funAnalogy: 'आसान उदाहरण',
      captions: 'कैप्शन',
      videoScript: 'वीडियो स्क्रिप्ट',
      cancel: 'रद्द करें',
      play: 'चलाएँ',
      pause: 'रोकें',
    };
  }

  return {
    objectives: 'Learning Objectives',
    materials: 'Materials Needed',
    phase: 'Phase',
    duration: 'Duration',
    teacherAction: 'Teacher Action',
    studentActivity: 'Student Activity',
    assessment: 'Assessment Check',
    homework: 'Homework Task',
    minutes: 'min',
    seconds: 'sec',
    example: 'Example',
    keyTerms: 'Key Terms',
    quickRecap: 'Quick Recap',
    slide: 'Slide',
    visualIdea: 'Visual Idea',
    speakerNotes: 'Speaker Notes',
    card: 'Card',
    front: 'Front',
    back: 'Back',
    hint: 'Hint',
    question: 'Question',
    answerKey: 'Answer Key',
    correctAnswer: 'Correct Answer',
    explanation: 'Explanation',
    takeaways: 'Key Takeaways',
    scene: 'Scene',
    visual: 'Visual Description',
    narration: 'Narration',
    onScreen: 'On-Screen Text',
    overview: 'Overview',
    tapToFlip: 'Tap card to flip',
    checkScore: 'Check Answers',
    resetQuiz: 'Reset Quiz',
    yourScore: 'Your Score',
    layoutBlueprint: 'Visual Layout',
    flipAll: 'Flip All',
    resetDeck: 'Reset Deck',
    diagnosticHint: 'Diagnostic Hint',
    revealAnswer: 'Reveal Answer',
    learningGoal: 'Learning Goal',
    instructions: 'How to Interact',
    variables: 'Interactive Controls',
    downloadHtml: 'Download HTML',
    expandPreview: 'Full View',
    closePreview: 'Close',
    synthesizeAudio: 'Generate Natural Dialogue Audio',
    synthesizingAudio: 'Synthesizing dialogue...',
    downloadAudio: 'Download WAV',
    teacherSpeaker: 'Teacher',
    studentSpeaker: 'Student',
    generateVoiceover: 'Generate Voiceover',
    generatingVoiceover: 'Generating voiceover...',
    downloadVideo: 'Download Video',
    renderingVideo: 'Rendering video...',
    watchRenderedVideo: 'Rendered Video',
    interactivePlayer: 'Interactive Player',
    funAnalogy: 'Simple Example',
    captions: 'Captions',
    videoScript: 'Video Script',
    cancel: 'Cancel',
    play: 'Play',
    pause: 'Pause',
  };
}
