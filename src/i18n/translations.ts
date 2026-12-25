import type { Language } from '../types';

export interface Translations {
  appName: string;
  appTagline: string;
  home: string;
  readAloud: string;
  stopReading: string;
  ttsFallbackNotice: string;
  loading: string;
  analyze: string;
  uploadFile: string;
  openCamera: string;
  capturePhoto: string;
  switchCamera: string;
  closeCamera: string;
  retakePhoto: string;
  removeFile: string;
  cameraError: string;
  errorPrefix: string;
  backToDashboard: string;
  nav: {
    home: string;
    learner: string;
    settings: string;
  };
  hero: {
    heading: string;
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
    selectService: string;
    openModule: string;
  };
  modules: {
    learner: { title: string; subtitle: string; desc: string };
  };
  learner: {
    roleStudents: string;
    roleStudentsSub: string;
    roleTeachers: string;
    roleTeachersSub: string;
    tabDoubt: string;
    tabQuiz: string;
    tabStudyKit: string;
    tabOmr: string;
    tabTimetable: string;
    tabPlanner: string;
    tabQuestionPaper: string;
    tabPhotoSolver: string;
    tabPdfNotes: string;
    tabMultimedia: string;
    tabEnglishTutor: string;
    tabReportCard: string;
    tabAttendance: string;
    tabMdm: string;
    tabMorningAssembly: string;
    tabResources: string;
    doubtPlaceholder: string;
    doubtEmpty: string;
    attachTextbook: string;
    sendQuestion: string;
    thinking: string;
    clearChat: string;
    classLabel: string;
    subjectLabel: string;
    chapterLabel: string;
    chapterPlaceholder: string;
    numQuestionsLabel: string;
    generateQuizBtn: string;
    generatingQuiz: string;
    submitQuiz: string;
    resetQuiz: string;
    yourScore: string;
    correctAnswer: string;
    explanation: string;
    studyKitUploadLabel: string;
    studyKitNotesPlaceholder: string;
    generateKitBtn: string;
    generatingKit: string;
    kitTabSlides: string;
    kitTabQuiz: string;
    kitTabAudio: string;
    exportSlidesBtn: string;
    exportSlidesHtmlBtn: string;
    speakerNotes: string;
    slideLabel: string;
    audioOverviewTitle: string;
    omrUploadLabel: string;
    downloadOmrBtn: string;
    omr10Q: string;
    omr20Q: string;
    omrKeyLabel: string;
    omrKeyPlaceholder: string;
    omrKeyHint: string;
    evaluateOmrBtn: string;
    evaluatingOmr: string;
    totalScore: string;
    accuracy: string;
    correct: string;
    incorrect: string;
    unattempted: string;
    questionCol: string;
    markedCol: string;
    keyCol: string;
    resultCol: string;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    appName: 'School Sahayak',
    appTagline: 'Education & Classroom Management',
    home: 'Home',
    readAloud: 'Read Aloud',
    stopReading: 'Stop Audio',
    ttsFallbackNotice: 'Using Indian-English voice (Odia voice pack not installed in browser)',
    loading: 'Processing...',
    analyze: 'Analyze',
    uploadFile: 'Upload Photo / File',
    openCamera: 'Open Camera',
    capturePhoto: 'Capture Photo',
    switchCamera: 'Switch Camera',
    closeCamera: 'Cancel',
    retakePhoto: 'Change Photo',
    removeFile: 'Remove',
    cameraError: 'Could not access camera. Please allow camera permission or upload an image instead.',
    errorPrefix: 'Notice:',
    backToDashboard: 'Home',
    nav: {
      home: 'Home',
      learner: 'School Sahayak',
      settings: 'Settings',
    },
    hero: {
      heading: 'Focused digital workspace for Students, Teachers & Admins',
      subtitle:
        'Trilingual English, Hindi and Odia support across School Sahayak (Student Hub, Teacher Hub & Admin Provisioning).',
      primaryCta: 'Open School Sahayak',
      secondaryCta: 'Open Settings',
      selectService: 'Choose Workspace',
      openModule: 'Open Module',
    },
    modules: {
      learner: {
        title: 'School Sahayak',
        subtitle: 'Student & Teacher Portal',
        desc: 'Solve textbook doubts, explore the Resource Library, build Study Kits, grade OMR sheets, run Face-Scan Attendance, calculate MDM, and manage school timetables.',
      },
    },
    learner: {
      roleStudents: 'Students',
      roleStudentsSub: 'Self-Learning & Study Utilities',
      roleTeachers: 'Teachers',
      roleTeachersSub: 'PIN-Protected Classroom & School Admin',
      tabDoubt: 'AI Tutor & Doubt Solver',
      tabQuiz: 'Interactive Quizzes',
      tabStudyKit: 'Study Kits',
      tabOmr: 'OMR Scanner',
      tabTimetable: 'School Timetable',
      tabPlanner: 'Study Planner & Pomodoro',
      tabQuestionPaper: 'Question Generator',
      tabPhotoSolver: 'Photo Solver',
      tabPdfNotes: 'Subject Notes & PDFs',
      tabMultimedia: 'Multimedia Study Studio',
      tabEnglishTutor: 'English Speaking & Translation',
      tabReportCard: 'Progress Card Generator',
      tabAttendance: 'Smart Attendance',
      tabMdm: 'MDM Calculator',
      tabMorningAssembly: 'Morning Assembly',
      tabResources: 'Flashcards, Exam Prep & Career',
      doubtPlaceholder: 'Ask any science, math, or school textbook question...',
      doubtEmpty: 'Type a question or upload a photo of a textbook problem to receive a step-by-step explanation with a daily-life example.',
      attachTextbook: 'Attach Textbook Photo',
      sendQuestion: 'Ask Tutor',
      thinking: 'Preparing step-by-step explanation...',
      clearChat: 'Clear Chat',
      classLabel: 'Class / Grade',
      subjectLabel: 'Subject',
      chapterLabel: 'Chapter Name',
      chapterPlaceholder: 'e.g., Light - Reflection and Refraction',
      numQuestionsLabel: 'Number of Questions',
      generateQuizBtn: 'Generate Interactive Quiz',
      generatingQuiz: 'Creating chapter questions...',
      submitQuiz: 'Check Answers & Score',
      resetQuiz: 'Retry Quiz',
      yourScore: 'Your Score',
      correctAnswer: 'Correct Answer',
      explanation: 'Explanation',
      studyKitUploadLabel: 'Upload Study Notes, Document (PDF/TXT), or Textbook Photo',
      studyKitNotesPlaceholder: 'Or paste chapter notes, lesson text, or summary points here...',
      generateKitBtn: 'Generate Study Kit',
      generatingKit: 'Building slides, practice quiz, and audio overview...',
      kitTabSlides: 'Slide-by-Slide PPT Outline',
      kitTabQuiz: 'Practice Quiz',
      kitTabAudio: 'Video Script & Audio Overview',
      exportSlidesBtn: 'Download Outline (.txt)',
      exportSlidesHtmlBtn: 'Download Presentation (.html)',
      speakerNotes: 'Speaker Notes',
      slideLabel: 'Slide',
      audioOverviewTitle: '2-Minute Teacher-Student Audio Overview',
      omrUploadLabel: 'Upload or Capture Filled OMR Bubble Sheet',
      downloadOmrBtn: 'Download Printable Sample OMR Sheet',
      omr10Q: '10 Questions (A4)',
      omr20Q: '20 Questions (A4)',
      omrKeyLabel: 'Answer Key',
      omrKeyPlaceholder: 'Example: 1:A, 2:C, 3:B, 4:D, 5:A',
      omrKeyHint: 'Enter question number and correct option separated by a colon (e.g., 1:A, 2:B, 3:C).',
      evaluateOmrBtn: 'Evaluate OMR Sheet',
      evaluatingOmr: 'Detecting marked bubbles & scoring...',
      totalScore: 'Total Score',
      accuracy: 'Accuracy',
      correct: 'Correct',
      incorrect: 'Incorrect',
      unattempted: 'Unattempted',
      questionCol: 'Q. No.',
      markedCol: 'Student Mark',
      keyCol: 'Answer Key',
      resultCol: 'Result',
    },
  },
  hi: {
    appName: 'स्कूल सहायक',
    appTagline: 'शिक्षा और कक्षा प्रबंधन',
    home: 'होम',
    readAloud: 'सुनें',
    stopReading: 'बंद करें',
    ttsFallbackNotice: 'भारतीय अंग्रेजी आवाज़ में पढ़ा जा रहा है (ब्राउज़र में स्थानीय वॉइस पैक उपलब्ध नहीं है)',
    loading: 'प्रक्रिया चल रही है...',
    analyze: 'विश्लेषण करें',
    uploadFile: 'फ़ोटो / फ़ाइल अपलोड करें',
    openCamera: 'कैमरा खोलें',
    capturePhoto: 'फ़ोटो खींचें',
    switchCamera: 'कैमरा बदलें',
    closeCamera: 'रद्द करें',
    retakePhoto: 'फ़ोटो बदलें',
    removeFile: 'हटाएं',
    cameraError: 'कैमरा एक्सेस नहीं हो सका। कृपया अनुमति दें या फ़ोटो अपलोड करें।',
    errorPrefix: 'सूचना:',
    backToDashboard: 'होम',
    nav: {
      home: 'होम',
      learner: 'स्कूल सहायक',
      settings: 'सेटिंग्स',
    },
    hero: {
      heading: 'छात्रों, शिक्षकों और प्रशासकों के लिए केंद्रित डिजिटल कार्यक्षेत्र',
      subtitle:
        'अंग्रेजी, हिंदी और ओड़िया में स्कूल सहायक (छात्र केंद्र, शिक्षक केंद्र और प्रशासक)।',
      primaryCta: 'स्कूल सहायक खोलें',
      secondaryCta: 'सेटिंग्स खोलें',
      selectService: 'कार्यक्षेत्र चुनें',
      openModule: 'मॉड्यूल खोलें',
    },
    modules: {
      learner: {
        title: 'स्कूल सहायक',
        subtitle: 'छात्र व शिक्षक पोर्टल',
        desc: 'पाठ्यपुस्तक संदेह समाधान, रिसोर्स लाइब्रेरी, स्टडी किट, OMR मूल्यांकन, स्मार्ट उपस्थिति, MDM और स्कूल समय-सारणी।',
      },
    },
    learner: {
      roleStudents: 'छात्र',
      roleStudentsSub: 'स्व-अध्ययन और अभ्यास उपकरण',
      roleTeachers: 'शिक्षक',
      roleTeachersSub: 'कक्षा और विद्यालय प्रबंधन',
      tabDoubt: 'AI शिक्षक और संदेह समाधान',
      tabQuiz: 'अभ्यास क्विज़',
      tabStudyKit: 'स्टडी किट',
      tabOmr: 'OMR स्कैनर',
      tabTimetable: 'स्कूल समय-सारणी',
      tabPlanner: 'अध्ययन योजना और रिमाइंडर',
      tabQuestionPaper: 'प्रश्न पत्र निर्माता',
      tabPhotoSolver: 'फ़ोटो प्रश्न समाधान',
      tabPdfNotes: 'विषय नोट्स और PDF',
      tabMultimedia: 'मल्टीमीडिया अध्ययन स्टूडियो',
      tabEnglishTutor: 'अंग्रेजी संवाद और अनुवाद',
      tabReportCard: 'प्रगति पत्र (Report Card)',
      tabAttendance: 'स्मार्ट उपस्थिति',
      tabMdm: 'MDM कैलकुलेटर',
      tabMorningAssembly: 'प्रातः प्रार्थना सभा',
      tabResources: 'फ्लैशकार्ड, परीक्षा और करियर',
      doubtPlaceholder: 'विज्ञान, गणित या किसी भी पाठ्यपुस्तक का प्रश्न पूछें...',
      doubtEmpty: 'प्रश्न लिखें या पाठ्यपुस्तक का फ़ोटो अपलोड करके सरल उदाहरण के साथ समाधान पाएं।',
      attachTextbook: 'पुस्तक फ़ोटो जोड़ें',
      sendQuestion: 'प्रश्न पूछें',
      thinking: 'सरल व्याख्या तैयार हो रही है...',
      clearChat: 'चैट साफ़ करें',
      classLabel: 'कक्षा',
      subjectLabel: 'विषय',
      chapterLabel: 'अध्याय का नाम',
      chapterPlaceholder: 'उदाहरण: प्रकाश - परावर्तन और अपवर्तन',
      numQuestionsLabel: 'प्रश्नों की संख्या',
      generateQuizBtn: 'क्विज़ बनाएं',
      generatingQuiz: 'प्रश्न तैयार हो रहे हैं...',
      submitQuiz: 'उत्तर जांचें',
      resetQuiz: 'पुनः प्रयास करें',
      yourScore: 'आपका स्कोर',
      correctAnswer: 'सही उत्तर',
      explanation: 'व्याख्या',
      studyKitUploadLabel: 'नोट्स, दस्तावेज़ (PDF/TXT) या पाठ्यपुस्तक का फ़ोटो अपलोड करें',
      studyKitNotesPlaceholder: 'या यहां अध्याय के नोट्स पेस्ट करें...',
      generateKitBtn: 'स्टडी किट बनाएं',
      generatingKit: 'स्लाइड, क्विज़ और ऑडियो सारांश तैयार हो रहा है...',
      kitTabSlides: 'स्लाइड (PPT) रूपरेखा',
      kitTabQuiz: 'अभ्यास क्विज़',
      kitTabAudio: 'वीडियो स्क्रिप्ट और ऑडियो सारांश',
      exportSlidesBtn: 'रूपरेखा डाउनलोड (.txt)',
      exportSlidesHtmlBtn: 'प्रस्तुति डाउनलोड (.html)',
      speakerNotes: 'वक्ता नोट्स',
      slideLabel: 'स्लाइड',
      audioOverviewTitle: '2-मिनट शिक्षक-छात्र ऑडियो सारांश',
      omrUploadLabel: 'भरी हुई OMR शीट अपलोड या कैप्चर करें',
      downloadOmrBtn: 'प्रिंट योग्य नमूना OMR शीट डाउनलोड करें',
      omr10Q: '10 प्रश्न (A4)',
      omr20Q: '20 प्रश्न (A4)',
      omrKeyLabel: 'उत्तर कुंजी (Answer Key)',
      omrKeyPlaceholder: 'उदाहरण: 1:A, 2:C, 3:B, 4:D, 5:A',
      omrKeyHint: 'प्रश्न संख्या और सही विकल्प लिखें (जैसे 1:A, 2:B, 3:C)।',
      evaluateOmrBtn: 'OMR शीट जांचें',
      evaluatingOmr: 'चिह्नित विकल्प पढ़कर अंक गिने जा रहे हैं...',
      totalScore: 'कुल अंक',
      accuracy: 'सटीकता',
      correct: 'सही',
      incorrect: 'गलत',
      unattempted: 'छोड़े गए',
      questionCol: 'प्र. सं.',
      markedCol: 'छात्र का चिह्न',
      keyCol: 'सही उत्तर',
      resultCol: 'परिणाम',
    },
  },
  or: {
    appName: 'ସ୍କୁଲ୍ ସହାୟକ',
    appTagline: 'ଶିକ୍ଷା ଓ ଶ୍ରେଣୀ ପରିଚାଳନା',
    home: 'ମୁଖ୍ୟ ପୃଷ୍ଠା',
    readAloud: 'ଶୁଣନ୍ତୁ',
    stopReading: 'ବନ୍ଦ କରନ୍ତୁ',
    ttsFallbackNotice: 'ଭାରତୀୟ ଇଂରାଜୀ ସ୍ୱରରେ ପଢ଼ାଯାଉଛି (ବ୍ରାଉଜରରେ ଓଡ଼ିଆ ଭଏସ୍ ପ୍ୟାକ୍ ନାହିଁ)',
    loading: 'ପ୍ରକ୍ରିୟାକରଣ ଚାଲିଛି...',
    analyze: 'ବିଶ୍ଳେଷଣ କରନ୍ତୁ',
    uploadFile: 'ଫଟୋ / ଫାଇଲ୍ ଅପଲୋଡ୍ କରନ୍ତୁ',
    openCamera: 'କ୍ୟାମେରା ଖୋଲନ୍ତୁ',
    capturePhoto: 'ଫଟୋ ଉଠାନ୍ତୁ',
    switchCamera: 'କ୍ୟାମେରା ବଦଳାନ୍ତୁ',
    closeCamera: 'ବାତିଲ୍ କରନ୍ତୁ',
    retakePhoto: 'ଫଟୋ ବଦଳାନ୍ତୁ',
    removeFile: 'ହଟାନ୍ତୁ',
    cameraError: 'କ୍ୟାମେରା ଖୋଲିପାରିଲା ନାହିଁ। ଦୟାକରି ଅନୁମତି ଦିଅନ୍ତୁ କିମ୍ବା ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ।',
    errorPrefix: 'ସୂଚନା:',
    backToDashboard: 'ମୁଖ୍ୟ ପୃଷ୍ଠା',
    nav: {
      home: 'ହୋମ୍',
      learner: 'ସ୍କୁଲ୍ ସହାୟକ',
      settings: 'ସେଟିଂସ୍',
    },
    hero: {
      heading: 'ଛାତ୍ରଛାତ୍ରୀ, ଶିକ୍ଷକ ଓ ପ୍ରଶାସକଙ୍କ ପାଇଁ ସୁବିଧାଜନକ ଡିଜିଟାଲ୍ କେନ୍ଦ୍ର',
      subtitle:
        'ଇଂରାଜୀ, ହିନ୍ଦୀ ଓ ଓଡ଼ିଆରେ ସ୍କୁଲ୍ ସହାୟକ (ଛାତ୍ର କେନ୍ଦ୍ର, ଶିକ୍ଷକ କେନ୍ଦ୍ର ଓ ପ୍ରଶାସନ)।',
      primaryCta: 'ସ୍କୁଲ୍ ସହାୟକ ଖୋଲନ୍ତୁ',
      secondaryCta: 'ସେଟିଂସ୍ ଖୋଲନ୍ତୁ',
      selectService: 'କାର୍ଯ୍ୟକ୍ଷେତ୍ର ବାଛନ୍ତୁ',
      openModule: 'ଖୋଲନ୍ତୁ',
    },
    modules: {
      learner: {
        title: 'ସ୍କୁଲ୍ ସହାୟକ',
        subtitle: 'ଛାତ୍ର ଓ ଶିକ୍ଷକ ପୋର୍ଟାଲ୍',
        desc: 'ପାଠ୍ୟପୁସ୍ତକ ପ୍ରଶ୍ନ ସମାଧାନ, ରିସୋର୍ସ ଲାଇବ୍ରେରୀ, ଅଧ୍ୟୟନ କିଟ୍, OMR ମୂଲ୍ୟାଙ୍କନ, ଫେସ୍-ସ୍କାନ୍ ଉପସ୍ଥାନ, MDM ହିସାବ ଓ ବିଦ୍ୟାଳୟ ସମୟସାରଣୀ।',
      },
    },
    learner: {
      roleStudents: 'ଛାତ୍ରଛାତ୍ରୀ',
      roleStudentsSub: 'ସ୍ୱ-ଅଧ୍ୟୟନ ଓ ଛାତ୍ର ସାଧନ',
      roleTeachers: 'ଶିକ୍ଷକ',
      roleTeachersSub: 'PIN-ସୁରକ୍ଷିତ ଶ୍ରେଣୀ ଓ ବିଦ୍ୟାଳୟ ପରିଚାଳନା',
      tabDoubt: 'AI ଶିକ୍ଷକ ଓ ସନ୍ଦେହ ସମାଧାନ',
      tabQuiz: 'ଅଭ୍ୟାସ କୁଇଜ୍',
      tabStudyKit: 'ଅଧ୍ୟୟନ କିଟ୍ (Study Kits)',
      tabOmr: 'OMR ସ୍କାନର୍',
      tabTimetable: 'ବିଦ୍ୟାଳୟ ସମୟସାରଣୀ',
      tabPlanner: 'ଅଧ୍ୟୟନ ଯୋଜନା ଓ ସ୍ମାରକ',
      tabQuestionPaper: 'ପ୍ରଶ୍ନପତ୍ର ନିର୍ମାତା',
      tabPhotoSolver: 'ଫଟୋ ପ୍ରଶ୍ନ ସମାଧାନ',
      tabPdfNotes: 'ବିଷୟ ନୋଟ୍ସ ଓ PDF',
      tabMultimedia: 'ଡକ୍ୟୁମେଣ୍ଟ୍ ରୁ ଅଡିଓ ଓ ସ୍ଲାଇଡ୍',
      tabEnglishTutor: 'ଇଂରାଜୀ କଥୋପକଥନ ଓ ଅନୁବାଦ',
      tabReportCard: 'ପ୍ରଗତି ପତ୍ର (Progress Card)',
      tabAttendance: 'ସ୍ମାର୍ଟ ଉପସ୍ଥାନ',
      tabMdm: 'MDM ହିସାବ (ମଧ୍ୟାହ୍ନ ଭୋଜନ)',
      tabMorningAssembly: 'ପ୍ରାତଃ ପ୍ରାର୍ଥନା ସଭା (Morning Assembly)',
      tabResources: 'ଫ୍ଲାସ୍‌କାର୍ଡ, ପରୀକ୍ଷା ଓ ବୃତ୍ତି',
      doubtPlaceholder: 'ବିଜ୍ଞାନ, ଗଣିତ କିମ୍ବା ଯେକୌଣସି ବିଷୟର ପ୍ରଶ୍ନ ପଚାରନ୍ତୁ...',
      doubtEmpty: 'ପ୍ରଶ୍ନ ଲେଖନ୍ତୁ କିମ୍ବା ପାଠ୍ୟପୁସ୍ତକର ଫଟୋ ଅପଲୋଡ୍ କରି ଦୈନନ୍ଦିନ ଉଦାହରଣ ସହ ସହଜ ସମାଧାନ ପାଆନ୍ତୁ।',
      attachTextbook: 'ବହି ଫଟୋ ଯୋଡ଼ନ୍ତୁ',
      sendQuestion: 'ପ୍ରଶ୍ନ ପଚାରନ୍ତୁ',
      thinking: 'ସହଜ ବ୍ୟାଖ୍ୟା ପ୍ରସ୍ତୁତ ହେଉଛି...',
      clearChat: 'ଚାଟ୍ ସଫା କରନ୍ତୁ',
      classLabel: 'ଶ୍ରେଣୀ',
      subjectLabel: 'ବିଷୟ',
      chapterLabel: 'ଅଧ୍ୟାୟର ନାମ',
      chapterPlaceholder: 'ଉଦାହରଣ: ଆଲୋକ - ପ୍ରତିଫଳନ ଓ ପ୍ରତିସରଣ',
      numQuestionsLabel: 'ପ୍ରଶ୍ନ ସଂଖ୍ୟା',
      generateQuizBtn: 'କୁଇଜ୍ ତିଆରି କରନ୍ତୁ',
      generatingQuiz: 'ପ୍ରଶ୍ନ ପ୍ରସ୍ତୁତ ହେଉଛି...',
      submitQuiz: 'ଉତ୍ତର ଯାଞ୍ଚ କରନ୍ତୁ',
      resetQuiz: 'ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ',
      yourScore: 'ଆପଣଙ୍କ ନମ୍ବର',
      correctAnswer: 'ସଠିକ୍ ଉତ୍ତର',
      explanation: 'ବ୍ୟାଖ୍ୟା',
      studyKitUploadLabel: 'ନୋଟ୍ସ, ଡକ୍ୟୁମେଣ୍ଟ୍ (PDF/TXT) କିମ୍ବା ବହି ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ',
      studyKitNotesPlaceholder: 'କିମ୍ବା ଏଠାରେ ଅଧ୍ୟାୟର ନୋଟ୍ସ ଲେଖନ୍ତୁ କିମ୍ବା ପେଷ୍ଟ୍ କରନ୍ତୁ...',
      generateKitBtn: 'ଅଧ୍ୟୟନ କିଟ୍ ତିଆରି କରନ୍ତୁ',
      generatingKit: 'ସ୍ଲାଇଡ୍, କୁଇଜ୍ ଏବଂ ଅଡିଓ ସ୍କ୍ରିପ୍ଟ ପ୍ରସ୍ତୁତ ହେଉଛି...',
      kitTabSlides: 'ସ୍ଲାଇଡ୍ (PPT) ରୂପରେଖା',
      kitTabQuiz: 'ଅଭ୍ୟାସ କୁଇଜ୍',
      kitTabAudio: 'ଭିଡିଓ ସ୍କ୍ରିପ୍ଟ ଓ ଅଡିଓ ସାରାଂଶ',
      exportSlidesBtn: 'ନୋଟ୍ ଡାଉନଲୋଡ୍ (.txt)',
      exportSlidesHtmlBtn: 'ସ୍ଲାଇଡ୍ ଶୋ ଡାଉନଲୋଡ୍ (.html)',
      speakerNotes: 'ଶିକ୍ଷକଙ୍କ ବକ୍ତବ୍ୟ ନୋଟ୍',
      slideLabel: 'ସ୍ଲାଇଡ୍',
      audioOverviewTitle: '୨ ମିନିଟ୍ ଶିକ୍ଷକ-ଛାତ୍ର ଅଡିଓ ସାରାଂଶ',
      omrUploadLabel: 'ପୂରଣ ହୋଇଥିବା OMR ଉତ୍ତର ପତ୍ରର ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ',
      downloadOmrBtn: 'ପ୍ରିଣ୍ଟ ଯୋଗ୍ୟ ନମୁନା OMR ପତ୍ର ଡାଉନଲୋଡ୍',
      omr10Q: '୧୦ ପ୍ରଶ୍ନ (A4)',
      omr20Q: '୨୦ ପ୍ରଶ୍ନ (A4)',
      omrKeyLabel: 'ସଠିକ୍ ଉତ୍ତର ସୂଚୀ (Answer Key)',
      omrKeyPlaceholder: 'ଉଦାହରଣ: 1:A, 2:C, 3:B, 4:D, 5:A',
      omrKeyHint: 'ପ୍ରଶ୍ନ ନମ୍ବର ଓ ସଠିକ୍ ବିକଳ୍ପ ଲେଖନ୍ତୁ (ଯଥା: 1:A, 2:B, 3:C)।',
      evaluateOmrBtn: 'OMR ଖାତା ଯାଞ୍ଚ କରନ୍ତୁ',
      evaluatingOmr: 'ଗୋଲ ଚିହ୍ନ ପଢ଼ି ନମ୍ବର ହିସାବ ଚାଲିଛି...',
      totalScore: 'ମୋଟ ନମ୍ବର',
      accuracy: 'ସଠିକତା ହାର',
      correct: 'ସଠିକ୍',
      incorrect: 'ଭୁଲ୍',
      unattempted: 'ଛାଡ଼ିଥିବା',
      questionCol: 'ପ୍ରଶ୍ନ ନଂ.',
      markedCol: 'ଛାତ୍ରଙ୍କ ଚିହ୍ନ',
      keyCol: 'ସଠିକ୍ ଉତ୍ତର',
      resultCol: 'ଫଳାଫଳ',
    },
  },
};
