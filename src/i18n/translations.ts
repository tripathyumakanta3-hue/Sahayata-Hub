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
    helpdesk: string;
    krishi: string;
    learner: string;
    vision: string;
    weather: string;
    sign: string;
    rojgar: string;
    calculator: string;
    swasthya: string;
    routine: string;
    traffic: string;
    kaushal: string;
    schemes: string;
    career: string;
    civic: string;
    energy: string;
    regional: string;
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
    helpdesk: { title: string; subtitle: string; desc: string };
    krishi: { title: string; subtitle: string; desc: string };
    learner: { title: string; subtitle: string; desc: string };
    vision: { title: string; subtitle: string; desc: string };
    weather: { title: string; subtitle: string; desc: string };
    sign: { title: string; subtitle: string; desc: string };
    rojgar: { title: string; subtitle: string; desc: string };
    calculator: { title: string; subtitle: string; desc: string };
    swasthya: { title: string; subtitle: string; desc: string };
    routine: { title: string; subtitle: string; desc: string };
    traffic: { title: string; subtitle: string; desc: string };
    kaushal: { title: string; subtitle: string; desc: string };
    schemes: { title: string; subtitle: string; desc: string };
    career: { title: string; subtitle: string; desc: string };
    civic: { title: string; subtitle: string; desc: string };
    energy: { title: string; subtitle: string; desc: string };
    regional: { title: string; subtitle: string; desc: string };
  };
  krishi: {
    tabDisease: string;
    tabSoil: string;
    tabMonitor: string;
    tabMandi: string;
    cropSelectLabel: string;
    diseasePrompt: string;
    diagnoseBtn: string;
    diagnosing: string;
    confidence: string;
    severity: string;
    symptoms: string;
    organicRemedies: string;
    chemicalRemedies: string;
    dosagePerLiter: string;
    application: string;
    preventiveMeasures: string;
    healthyCrop: string;
    soilCardUploadTitle: string;
    soilCardUploadDesc: string;
    extractingSoil: string;
    extractBtn: string;
    manualEntryTitle: string;
    nitrogenLabel: string;
    phosphorusLabel: string;
    potassiumLabel: string;
    phLabel: string;
    ocLabel: string;
    landAreaLabel: string;
    unitAcres: string;
    unitHectares: string;
    calculateBtn: string;
    calculatingAdvice: string;
    fertilizerPlanTitle: string;
    urea: string;
    dap: string;
    mop: string;
    zinc: string;
    kgUnit: string;
    bags50kg: string;
    packs5kg: string;
    statusLow: string;
    statusMedium: string;
    statusHigh: string;
    phAcidic: string;
    phNeutral: string;
    phAlkaline: string;
    splitScheduleTitle: string;
    soilHealthAdviceTitle: string;
    getAiScheduleBtn: string;
    loadDemoDiseaseBtn: string;
    loadDemoSoilBtn: string;
    demoSoilNote: string;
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
  vision: {
    modeScene: string;
    modeMedicine: string;
    autoVoiceNote: string;
    sceneBtnCapture: string;
    sceneBtnUpload: string;
    sceneAnalyzing: string;
    hazardsHeading: string;
    currencyHeading: string;
    visibleTextHeading: string;
    objectsHeading: string;
    medicineBtnCapture: string;
    medicineBtnUpload: string;
    medicineAnalyzing: string;
    medicineName: string;
    composition: string;
    purpose: string;
    dosageWarning: string;
    expiryDate: string;
    statusExpired: string;
    statusExpiringSoon: string;
    statusSafe: string;
    statusNotVisible: string;
    replayAudio: string;
  };
  weather: {
    searchLabel: string;
    searchPlaceholder: string;
    checkWeatherBtn: string;
    useLocationBtn: string;
    locating: string;
    fetchingWeather: string;
    quickDistricts: string;
    temperature: string;
    feelsLike: string;
    humidity: string;
    windSpeed: string;
    rainToday: string;
    forecast3Day: string;
    rainChance: string;
    pesticideAdvice: string;
    spraySafe: string;
    sprayCaution: string;
    sprayAvoid: string;
    farmingAdvisories: string;
    safetyPrecautions: string;
    alertNormal: string;
    alertAdvisory: string;
    alertWarning: string;
    alertSevere: string;
  };
  sign: {
    tabSignToSpeech: string;
    tabTextToSign: string;
    signCaptureDesc: string;
    interpretBtn: string;
    interpreting: string;
    detectedSignLabel: string;
    spokenPhraseLabel: string;
    gestureObservedLabel: string;
    alternativesLabel: string;
    textToSignPlaceholder: string;
    speakSentenceBtn: string;
    listeningBtn: string;
    convertToSignBtn: string;
    convertingSign: string;
    offlineReadyBadge: string;
    offlineModeNotice: string;
    cachedSourceNotice: string;
    quickOfflinePhrases: string;
    savedOfflinePhrases: string;
    handShape: string;
    movement: string;
    expression: string;
    stepLabel: string;
    glossLabel: string;
    speechUnsupported: string;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    appName: 'Sahayata Hub',
    appTagline: 'AI for Human Welfare',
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
    backToDashboard: 'All Services',
    nav: {
      home: 'Home',
      helpdesk: 'HELPDESK',
      krishi: 'Krishi Mitra',
      learner: 'Learner Hub',
      vision: 'Smart Vision',
      weather: 'Weather Alert',
      sign: 'Sign Bridge',
      rojgar: 'Rojgar Seba',
      calculator: 'Finance & Calculators',
      swasthya: 'Swasthya',
      routine: 'Smart Routine',
      traffic: 'Traffic AI',
      kaushal: 'Kaushal Hub',
      schemes: 'Scheme Helpdesk',
      career: 'Career & Job',
      civic: 'Civic Report',
      energy: 'Energy Alert',
      regional: 'Regional Society & Chat',
    },
    hero: {
      heading: 'Practical AI assistance for every village home, farm, and classroom',
      subtitle:
        'Bilingual English and Odia support across HELPDESK (Kaushal Hub, Rojgar Seba, Civic Report, Career & Job, Scheme Helpdesk), Krishi Mitra, Learner Hub, Smart Vision, Weather Alert, Sign Bridge, Finance & Calculators, Swasthya, Smart Routine, Traffic AI, and Energy Conservation Alert.',
      primaryCta: 'Open Krishi Mitra',
      secondaryCta: 'Smart Vision Assist',
      selectService: 'Community Welfare Services',
      openModule: 'Open Service',
    },
    modules: {
      helpdesk: {
        title: 'HELPDESK',
        subtitle: 'Kaushal, Rojgar Seba, Civic Report, Career & Schemes',
        desc: 'Unified citizen desk combining Kaushal Hub skill courses, Rojgar Seba local trades directory, 30-district Odisha Civic Report, Career & Job guidance, and Government Scheme Helpdesk.',
      },
      krishi: {
        title: 'Krishi Mitra',
        subtitle: 'Farmer Assistant',
        desc: 'Identify rice and crop leaf diseases with dosages, calculate Soil Health Card fertilizers, and monitor plot disease timelines to spot recurring patterns.',
      },
      learner: {
        title: 'Learner Hub',
        subtitle: 'Student & Teacher Portal',
        desc: 'Solve textbook doubts, generate quizzes, build slide & audio study kits, grade OMR sheets, manage school timetables, and track daily study goals with Pomodoro reminders.',
      },
      vision: {
        title: 'Smart Vision',
        subtitle: 'Blind & Elderly Assistant',
        desc: 'Extra-large voice-guided controls that narrate surroundings, identify currency notes, and read medicine strips with red expiry warnings.',
      },
      weather: {
        title: 'Weather & Disaster Alert',
        subtitle: 'Live Forecast & Farm Safety',
        desc: 'Real-time local weather and 3-day rain forecast for Odisha districts with actionable pesticide spray advice and heatwave or storm precautions.',
      },
      sign: {
        title: 'AI Sign Language Bridge',
        subtitle: 'Two-Way Accessible Communication',
        desc: 'Interpret hand gestures into speech via camera, and translate spoken or typed sentences into step-by-step visual sign guides with offline caching.',
      },
      rojgar: {
        title: 'Krishi Rojgar & Seva Bazar',
        subtitle: 'Employment & Machinery Rental',
        desc: 'Dual-role rural marketplace where farmers post labor jobs & book nearby tractors or harvesters, and verified workers accept shifts with instant offline confirmations.',
      },
      calculator: {
        title: 'Finance & Calculators',
        subtitle: 'Expense Tracker & Smart Calculators',
        desc: 'Track multi-account balances, log daily income, expenses & savings offline with visual reports and PDF/CSV export, plus EMI, GST, FD/RD, construction, converter & MDM calculators.',
      },
      swasthya: {
        title: 'Swasthya',
        subtitle: '100% Offline Health & Emergency Care',
        desc: 'Schedule medications with audio alarms & refill alerts, log daily water intake & sensor-based steps, and access offline Medical ID and one-tap emergency helplines.',
      },
      routine: {
        title: 'Smart Routine & Daily Planner',
        subtitle: 'Audio Briefings, Agenda Alerts & Sleep Care',
        desc: 'Wake up to synthetic audio briefings with quotes, headlines & date significance, set audible timed agenda alerts, and wind down with ambient sounds, bhajans, or mythological stories.',
      },
      traffic: {
        title: 'Traffic AI',
        subtitle: 'Smart Signals, Green Corridor & Bus Tracker',
        desc: 'Count road vehicles with AI to run adaptive 4-way traffic signals, activate emergency ambulance green corridors, track school & city buses, and inspect helmet and zebra-crossing safety.',
      },
      kaushal: {
        title: 'Kaushal Hub',
        subtitle: 'General Services & Skilled Trades',
        desc: 'Searchable directory of verified electricians, plumbers, mechanics, carpenters, painters, masons, and household technicians with geofenced dispatch, quotes, and ratings.',
      },
      schemes: {
        title: 'Government Scheme Helpdesk',
        subtitle: 'Welfare Directory, Documents & Eligibility Match',
        desc: 'Browse Central and Odisha welfare schemes, check eligibility criteria and document checklists, access official application portals, and flag your profile for assisted eligibility matching.',
      },
      career: {
        title: 'Career & Opportunity',
        subtitle: 'Govt & Private Job Feed, Profile Matching & Live Alerts',
        desc: 'Manage your qualifications, skills, and preferences to receive real-time matched Government and Private vacancies from automated scraping and API pipelines.',
      },
      civic: {
        title: 'Civic Issues Reporter',
        subtitle: 'Geo-Tagged Grievance Photos, Authority Routing & Live Tracking',
        desc: 'Capture geo-tagged photos for sanitation, roads, streetlights, or water issues, route directly to Municipal Corporations, Panchayats, or Utility Boards, and track live status updates.',
      },
      energy: {
        title: 'Energy Conservation Alert',
        subtitle: 'Classroom & Home Power Saver (Demo)',
        desc: '100% software alert-only energy monitor with webcam person detection, school bell sync, Odia & English voice alerts, one-tap WhatsApp/SMS, and live electricity & ₹ savings tracker.',
      },
      regional: {
        title: 'Regional Society & Chat',
        subtitle: 'Sambalpuri–Odia Heritage, Dictionary & Voice-Translate Chat',
        desc: 'Celebrate Sambalpuri pride with a Cultural Calendar, Sambalpuri–Odia Dictionary, and WhatsApp-style Group Chat with Photo/Video sharing and Voice-First Auto-Translation.',
      },
    },
    krishi: {
      tabDisease: 'Rice & Crop Disease Doctor',
      tabSoil: 'Soil Health & Fertilizer Calculator',
      tabMonitor: 'Crop Health Monitor',
      tabMandi: 'Mandi Price',
      cropSelectLabel: 'Select Crop',
      diseasePrompt: 'Take a clear close-up photo of the affected leaf in daylight.',
      diagnoseBtn: 'Diagnose Leaf Disease',
      diagnosing: 'Analyzing leaf symptoms...',
      confidence: 'Confidence',
      severity: 'Severity',
      symptoms: 'Observed Symptoms',
      organicRemedies: 'Organic & Natural Remedies',
      chemicalRemedies: 'Recommended Chemical Treatment',
      dosagePerLiter: 'Dosage / Liter Water',
      application: 'How to Apply',
      preventiveMeasures: 'Preventive Measures',
      healthyCrop: 'Healthy Crop',
      soilCardUploadTitle: 'Upload Soil Health Card (Photo or PDF)',
      soilCardUploadDesc: 'AI will read N, P, K, pH, and Organic Carbon automatically, or enter values manually below.',
      extractingSoil: 'Reading Soil Health Card...',
      extractBtn: 'Extract Values from Card',
      manualEntryTitle: 'Soil Parameters & Land Area',
      nitrogenLabel: 'Nitrogen (N) kg/ha',
      phosphorusLabel: 'Phosphorus (P) kg/ha',
      potassiumLabel: 'Potassium (K) kg/ha',
      phLabel: 'Soil pH',
      ocLabel: 'Organic Carbon (%)',
      landAreaLabel: 'Land Area',
      unitAcres: 'Acres',
      unitHectares: 'Hectares',
      calculateBtn: 'Calculate Fertilizer Plan',
      calculatingAdvice: 'Preparing split schedule...',
      fertilizerPlanTitle: 'Exact Fertilizer Requirement for Your Field',
      urea: 'Urea (46% N)',
      dap: 'DAP (18% N, 46% P)',
      mop: 'MOP (60% K)',
      zinc: 'Zinc Sulphate (21% Zn)',
      kgUnit: 'kg',
      bags50kg: '50 kg bags',
      packs5kg: '5 kg packs',
      statusLow: 'Low',
      statusMedium: 'Medium',
      statusHigh: 'High',
      phAcidic: 'Acidic',
      phNeutral: 'Neutral',
      phAlkaline: 'Alkaline',
      splitScheduleTitle: 'Recommended Split Application Schedule',
      soilHealthAdviceTitle: 'Soil Amendment & pH Advice',
      getAiScheduleBtn: 'Generate AI Split Schedule & Advice',
      loadDemoDiseaseBtn: 'Load Demo Sample (Rice Blast)',
      loadDemoSoilBtn: 'Load Demo Sample (3 Acres Odisha Paddy)',
      demoSoilNote: 'Demo Soil Health Card loaded: Typical Odisha alluvial-red paddy soil (N: 195, P: 9.5, K: 142 kg/ha, pH: 5.6, OC: 0.42%) for 3 Acres of Paddy.',
    },
    learner: {
      roleStudents: 'Students',
      roleStudentsSub: 'Self-Learning & Study Utilities',
      roleTeachers: 'Teachers',
      roleTeachersSub: 'Classroom & School Administration',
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
    vision: {
      modeScene: 'Scene & Object Narrator',
      modeMedicine: 'Medicine & Expiry Reader',
      autoVoiceNote: 'Voice Narration turns on automatically as soon as results are ready.',
      sceneBtnCapture: 'Open Camera to Describe Scene',
      sceneBtnUpload: 'Upload Scene Photo',
      sceneAnalyzing: 'Looking at your surroundings...',
      hazardsHeading: 'Immediate Obstacles & Safety',
      currencyHeading: 'Currency Note Detected',
      visibleTextHeading: 'Visible Sign / Text',
      objectsHeading: 'Objects Nearby',
      medicineBtnCapture: 'Open Camera to Scan Medicine',
      medicineBtnUpload: 'Upload Medicine Photo',
      medicineAnalyzing: 'Reading medicine name & expiry date...',
      medicineName: 'Medicine Name',
      composition: 'Active Ingredients',
      purpose: 'Purpose / Use',
      dosageWarning: 'Dosage & Safety Warning',
      expiryDate: 'Expiry Date',
      statusExpired: 'EXPIRED — DO NOT CONSUME',
      statusExpiringSoon: 'EXPIRING SOON — CHECK CAREFULLY',
      statusSafe: 'Within Safe Validity',
      statusNotVisible: 'Expiry Date Not Clearly Visible',
      replayAudio: 'Speak Result Again',
    },
    weather: {
      searchLabel: 'District or Block Name',
      searchPlaceholder: 'Enter District (e.g., Sambalpur, Subarnapur, Puri)',
      checkWeatherBtn: 'Get Live Weather & Advisory',
      useLocationBtn: 'Use My GPS Location',
      locating: 'Finding your location...',
      fetchingWeather: 'Fetching live Open-Meteo data & AI advisory...',
      quickDistricts: 'Quick Odisha Districts',
      temperature: 'Temperature',
      feelsLike: 'Feels Like',
      humidity: 'Humidity',
      windSpeed: 'Wind Speed',
      rainToday: 'Current Rain',
      forecast3Day: '3-Day Rain & Temperature Forecast',
      rainChance: 'Rain Chance',
      pesticideAdvice: 'Pesticide Spraying Advice Today',
      spraySafe: 'Safe to Spray',
      sprayCaution: 'Spray with Caution',
      sprayAvoid: 'Do Not Spray Today',
      farmingAdvisories: 'Actionable Farming Advisories',
      safetyPrecautions: 'Heatwave, Storm & Safety Precautions',
      alertNormal: 'Normal Weather',
      alertAdvisory: 'Weather Advisory',
      alertWarning: 'Weather Warning',
      alertSevere: 'Severe Weather Alert',
    },
    sign: {
      tabSignToSpeech: 'Sign-to-Text & Speech',
      tabTextToSign: 'Text / Speech-to-Sign Guide',
      signCaptureDesc: 'Hold hand gesture clearly in front of the camera (Hello, Help, Water, Pain, Yes, No, Thank You, numbers, or letters).',
      interpretBtn: 'Interpret Sign & Speak',
      interpreting: 'Recognizing hand gesture...',
      detectedSignLabel: 'Detected Sign',
      spokenPhraseLabel: 'Spoken Message',
      gestureObservedLabel: 'Handshape Observed',
      alternativesLabel: 'Possible Alternatives',
      textToSignPlaceholder: 'Type a sentence (e.g., Do you need water or a doctor?)',
      speakSentenceBtn: 'Speak Sentence',
      listeningBtn: 'Listening...',
      convertToSignBtn: 'Show Sign Steps',
      convertingSign: 'Generating visual sign guide...',
      offlineReadyBadge: 'Offline Phrasebook & Auto-Cache Active',
      offlineModeNotice: 'You are currently offline. Showing cached & built-in emergency sign guides.',
      cachedSourceNotice: 'Loaded instantly from offline cache.',
      quickOfflinePhrases: 'Instant Offline Emergency & Daily Signs',
      savedOfflinePhrases: 'Your Saved Offline Translations',
      handShape: 'Hand Shape',
      movement: 'Movement',
      expression: 'Facial Cue',
      stepLabel: 'Step',
      glossLabel: 'Sign Sequence',
      speechUnsupported: 'Voice input is not supported in this browser. Please type your sentence.',
    },
  },
  or: {
    appName: 'ସହାୟତା ହବ୍',
    appTagline: 'ମାନବ କଲ୍ୟାଣ ପାଇଁ କୃତ୍ରିମ ବୁଦ୍ଧିମତ୍ତା',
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
    backToDashboard: 'ସମସ୍ତ ସେବା',
    nav: {
      home: 'ମୁଖ୍ୟ ପୃଷ୍ଠା',
      helpdesk: 'ହେଲ୍ପଡେସ୍କ',
      krishi: 'କୃଷି ମିତ୍ର',
      learner: 'ଶିକ୍ଷାର୍ଥୀ କେନ୍ଦ୍ର',
      vision: 'ଦିବ୍ୟ ଦୃଷ୍ଟି',
      weather: 'ପାଣିପାଗ ସତର୍କତା',
      sign: 'ସଙ୍କେତ ସେତୁ',
      rojgar: 'ରୋଜଗାର ସେବା',
      calculator: 'ଅର୍ଥ ଓ କାଲକୁଲେଟର୍',
      swasthya: 'ସ୍ୱାସ୍ଥ୍ୟ',
      routine: 'ସ୍ମାର୍ଟ ରୁଟିନ୍',
      traffic: 'ଟ୍ରାଫିକ୍ AI',
      kaushal: 'କୌଶଳ ହବ୍',
      schemes: 'ଯୋଜନା ହେଲ୍ପଡେସ୍କ',
      career: 'କ୍ୟାରିଅର ଓ ଚାକିରି',
      civic: 'ନାଗରିକ ରିପୋର୍ଟ',
      energy: 'ଶକ୍ତି ସଞ୍ଚୟ',
      regional: 'ଆଞ୍ଚଳିକ ସମାଜ ଓ ଚାଟିଂ',
    },
    hero: {
      heading: 'ପ୍ରତ୍ୟେକ ଗ୍ରାମୀଣ ଘର, ଚାଷଜମି ଓ ଶ୍ରେଣୀଗୃହ ପାଇଁ ସହଜ AI ସହାୟତା',
      subtitle:
        'ହେଲ୍ପଡେସ୍କ (କୌଶଳ ହବ୍, ରୋଜଗାର ସେବା, ନାଗରିକ ରିପୋର୍ଟ, କ୍ୟାରିଅର ଓ ଯୋଜନା), କୃଷି ମିତ୍ର, ଶିକ୍ଷାର୍ଥୀ କେନ୍ଦ୍ର, ଦିବ୍ୟ ଦୃଷ୍ଟି, ପାଣିପାଗ ସତର୍କତା, ସଙ୍କେତ ସେତୁ, ଅର୍ଥ ଓ କାଲକୁଲେଟର୍, ସ୍ୱାସ୍ଥ୍ୟ, ସ୍ମାର୍ଟ ରୁଟିନ୍, ଟ୍ରାଫିକ୍ AI ଏବଂ ଶକ୍ତି ସଞ୍ଚୟ ସତର୍କତା।',
      primaryCta: 'କୃଷି ମିତ୍ର ଖୋଲନ୍ତୁ',
      secondaryCta: 'ଦିବ୍ୟ ଦୃଷ୍ଟି ସହାୟତା',
      selectService: 'ଜନକଲ୍ୟାଣ ସେବା ସମୂହ',
      openModule: 'ସେବା ଖୋଲନ୍ତୁ',
    },
    modules: {
      helpdesk: {
        title: 'ହେଲ୍ପଡେସ୍କ (HELPDESK)',
        subtitle: 'କୌଶଳ, ରୋଜଗାର ସେବା, ନାଗରିକ ରିପୋର୍ଟ, ଚାକିରି ଓ ଯୋଜନା',
        desc: 'କୌଶଳ ହବ୍ ପ୍ରଶିକ୍ଷଣ କୋର୍ସ, ରୋଜଗାର ସେବା କାରିଗର ତାଲିକା, ଓଡ଼ିଶାର ୩୦ ଜିଲ୍ଲା ନାଗରିକ ଅଭିଯୋଗ, କ୍ୟାରିଅର ଓ ଚାକିରି ଏବଂ ସରକାରୀ ଯୋଜନା ହେଲ୍ପଡେସ୍କ ଗୋଟିଏ ସ୍ଥାନରେ।',
      },
      krishi: {
        title: 'କୃଷି ମିତ୍ର',
        subtitle: 'ଚାଷୀ ସହାୟକ',
        desc: 'ଧାନ ଓ ଫସଲର ପତ୍ର ରୋଗ ଚିହ୍ନଟ, ମୃତ୍ତିକା ସ୍ୱାସ୍ଥ୍ୟ କାର୍ଡରୁ ସାର ହିସାବ ଏବଂ ଜମି-ଭିତ୍ତିକ ରୋଗ ସମୟରେଖା (Crop Health Monitor) ମାଧ୍ୟମରେ ବାରମ୍ବାର ରୋଗ ଧାରା ଦେଖନ୍ତୁ।',
      },
      learner: {
        title: 'ଶିକ୍ଷାର୍ଥୀ କେନ୍ଦ୍ର',
        subtitle: 'ଛାତ୍ର ଓ ଶିକ୍ଷକ ପୋର୍ଟାଲ୍',
        desc: 'ପାଠ୍ୟପୁସ୍ତକ ପ୍ରଶ୍ନ ସମାଧାନ, ଅଧ୍ୟାୟ କୁଇଜ୍, ସ୍ଲାଇଡ୍ ଓ ଅଡିଓ କିଟ୍, OMR ମୂଲ୍ୟାଙ୍କନ, ବିଦ୍ୟାଳୟ ସମୟସାରଣୀ ଏବଂ ପୋମୋଡୋରୋ ସ୍ମାରକ ସହ ଦୈନିକ ଅଧ୍ୟୟନ ଯୋଜନା।',
      },
      vision: {
        title: 'ଦିବ୍ୟ ଦୃଷ୍ଟି',
        subtitle: 'ଦୃଷ୍ଟିବାଧିତ ଓ ବୟସ୍କ ସହାୟକ',
        desc: 'ବଡ଼ ବଟନ୍ ଓ ସ୍ୱୟଂଚାଳିତ ସ୍ୱର ମାଧ୍ୟମରେ ଆଖପାଖ ଦୃଶ୍ୟ, ଟଙ୍କା ନୋଟ୍ ଏବଂ ଔଷଧର ନାମ ଓ ମିଆଦ ତାରିଖ (Expiry) ଜାଣନ୍ତୁ।',
      },
      weather: {
        title: 'ପାଣିପାଗ ସତର୍କତା',
        subtitle: 'ସଦ୍ୟ ପାଣିପାଗ ଓ କୃଷି ପରାମର୍ଶ',
        desc: 'ଓଡ଼ିଶାର ଜିଲ୍ଲା ଓ ବ୍ଲକ୍ ପାଇଁ ସଦ୍ୟ ପାଣିପାଗ, ୩ ଦିନିଆ ବର୍ଷା ପୂର୍ବାନୁମାନ, କୀଟନାଶକ ସିଞ୍ଚନ ପରାମର୍ଶ ଓ ବାତ୍ୟା/ଗ୍ରୀଷ୍ମ ପ୍ରବାହ ସତର୍କତା।',
      },
      sign: {
        title: 'ସଙ୍କେତ ଭାଷା ସେତୁ',
        subtitle: 'ଦ୍ୱିମୁଖୀ ଯୋଗାଯୋଗ ସହାୟକ',
        desc: 'କ୍ୟାମେରାରେ ହାତ ଠାର ଦେଖାଇ କଥାରେ ପ୍ରକାଶ କରନ୍ତୁ ଏବଂ ଲେଖା ବା କଥାକୁ ଅଫଲାଇନ୍ ସୁବିଧା ସହ ସଙ୍କେତ ଭାଷାରେ ଶିଖନ୍ତୁ।',
      },
      rojgar: {
        title: 'କୃଷି ରୋଜଗାର ଓ ସେବା ବଜାର',
        subtitle: 'ଶ୍ରମିକ ଓ ଯନ୍ତ୍ରପାତି ଭଡ଼ା ବଜାର',
        desc: 'ଚାଷୀମାନେ ଶ୍ରମିକ ଆବଶ୍ୟକତା ପୋଷ୍ଟ କରିପାରିବେ ଓ ଟ୍ରାକ୍ଟର/ହାର୍ଭେଷ୍ଟର୍ ବୁକ୍ କରିପାରିବେ, ଏବଂ ଯାଞ୍ଚିତ ଶ୍ରମିକମାନେ ତୁରନ୍ତ କାର୍ଯ୍ୟ ଗ୍ରହଣ କରିପାରିବେ।',
      },
      calculator: {
        title: 'ଅର୍ଥ ଓ କାଲକୁଲେଟର୍',
        subtitle: 'ଖର୍ଚ୍ଚ ଟ୍ରାକର୍ ଓ ସ୍ମାର୍ଟ କାଲକୁଲେଟର୍',
        desc: 'ନଗଦ, ବ୍ୟାଙ୍କ, UPI ଓ ସଞ୍ଚୟ ବାଲାନ୍ସ ଅଫଲାଇନ୍ ଟ୍ରାକ୍ କରନ୍ତୁ, ଦୈନିକ ଆୟ-ଖର୍ଚ୍ଚ ଚାର୍ଟ ଓ PDF/CSV ରିପୋର୍ଟ ଦେଖନ୍ତୁ ଏବଂ ନିର୍ମାଣ, FD/RD, ଆୟକର, ରୂପାନ୍ତର ଓ MDM କାଲକୁଲେଟର୍ ବ୍ୟବହାର କରନ୍ତୁ।',
      },
      swasthya: {
        title: 'ସ୍ୱାସ୍ଥ୍ୟ (Swasthya)',
        subtitle: '୧୦୦% ଅଫଲାଇନ୍ ସ୍ୱାସ୍ଥ୍ୟ ଓ ଜରୁରୀକାଳୀନ ସେବା',
        desc: 'ଅଡିଓ ଆଲାର୍ମ ଓ ରିଫିଲ୍ ସତର୍କତା ସହ ଔଷଧ ସୂଚୀ, ଜଳ ପାନ ଓ ସେନ୍ସର୍ ପାଦ ଗଣକ ଏବଂ ଅଫଲାଇନ୍ ମେଡିକାଲ୍ ID ଓ ୱାନ୍-ଟ୍ୟାପ୍ ଜରୁରୀକାଳୀନ ନମ୍ବର।',
      },
      routine: {
        title: 'ସ୍ମାର୍ଟ ରୁଟିନ୍ ଓ ଦୈନିକ ଯୋଜନା',
        subtitle: 'ସକାଳ ଅଡିଓ ବ୍ରିଫିଂ, କାର୍ଯ୍ୟ ଆଲର୍ଟ ଓ ରାତ୍ରି ଶାନ୍ତି',
        desc: 'ସୁବିଚାର, ଖବର ଓ ତାରିଖ ମହତ୍ତ୍ୱ ସହ ସକାଳ ଅଡିଓ ଆଲାର୍ମ, ସମୟ-ଭିତ୍ତିକ କାର୍ଯ୍ୟ ସୂଚୀ ଆଲର୍ଟ ଏବଂ ଶାନ୍ତ ସ୍ୱର, ଭଜନ ଓ ପୌରାଣିକ କାହାଣୀ ସହ ରାତ୍ରି ରୁଟିନ୍।',
      },
      traffic: {
        title: 'ଟ୍ରାଫିକ୍ AI',
        subtitle: 'ସ୍ମାର୍ଟ ସିଗ୍ନାଲ୍, ଗ୍ରୀନ୍ କରିଡର୍ ଓ ବସ୍ ଟ୍ରାକର୍',
        desc: 'AI ଯାନ ଗଣନା ଦ୍ୱାରା ୪-ମୁଖୀ ସ୍ମାର୍ଟ ସିଗ୍ନାଲ୍, ଆମ୍ବୁଲାନ୍ସ ଗ୍ରୀନ୍ କରିଡର୍, ବସ୍ ଓ ସ୍କୁଲ୍ ଜୋନ୍ ସତର୍କତା ଏବଂ ହେଲମେଟ୍ ଓ ସଡ଼କ ସୁରକ୍ଷା ଯାଞ୍ଚ।',
      },
      kaushal: {
        title: 'କୌଶଳ ହବ୍ (ସାଧାରଣ ସେବା)',
        subtitle: 'ଇଲେକ୍ଟ୍ରିସିଆନ୍, ପ୍ଲମ୍ବର, ମେକାନିକ୍ ଓ ଘରୋଇ ସେବା',
        desc: 'ବିଦ୍ୟୁତ୍, ପ୍ଲମ୍ବିଂ, କାର୍/ଟ୍ରାକ୍ଟର ମେକାନିକ୍, ବଢ଼େଇ, ପେଣ୍ଟର ଓ ଘରୋଇ ଯନ୍ତ୍ର ମରାମତି କାରିଗରଙ୍କୁ ଜିଓ-ଫେନ୍ସ ବୁକିଂ ଓ ଯାଞ୍ଚ ରେଟିଂ ସହ ଖୋଜନ୍ତୁ।',
      },
      schemes: {
        title: 'ସରକାରୀ ଯୋଜନା ହେଲ୍ପଡେସ୍କ',
        subtitle: 'କଲ୍ୟାଣ ଯୋଜନା, କାଗଜପତ୍ର ଓ ଯୋଗ୍ୟତା ଯାଞ୍ଚ',
        desc: 'କେନ୍ଦ୍ର ଓ ଓଡ଼ିଶା ସରକାରୀ ଯୋଜନା ଖୋଜନ୍ତୁ, ଯୋଗ୍ୟତା ମାନଦଣ୍ଡ ଓ କାଗଜପତ୍ର ତାଲିକା ଯାଞ୍ଚ କରନ୍ତୁ, ସରକାରୀ ପୋର୍ଟାଲରେ ଆବେଦନ କରନ୍ତୁ ଏବଂ ଯୋଗ୍ୟତା ମେଳ ପାଇଁ ପ୍ରୋଫାଇଲ୍ ଫ୍ଲାଗ୍ କରନ୍ତୁ।',
      },
      career: {
        title: 'କ୍ୟାରିଅର ଓ ସୁଯୋଗ',
        subtitle: 'ସରକାରୀ ଓ ବେସରକାରୀ ଚାକିରି, ପ୍ରୋଫାଇଲ୍ ମ୍ୟାଚ୍ ଓ ଲାଇଭ୍ ଆଲର୍ଟ',
        desc: 'ଆପଣଙ୍କ ଶିକ୍ଷାଗତ ଯୋଗ୍ୟତା, ଦକ୍ଷତା ଓ ପସନ୍ଦ ସେଭ୍ କରନ୍ତୁ ଏବଂ ସ୍ୱୟଂଚାଳିତ ପାଇପଲାଇନ୍ ମାଧ୍ୟମରେ ସରକାରୀ ଓ ବେସରକାରୀ ଚାକିରିର ରିଅଲ୍-ଟାଇମ୍ ସୂଚନା ପାଆନ୍ତୁ।',
      },
      civic: {
        title: 'ନାଗରିକ ସମସ୍ୟା ରିପୋର୍ଟର',
        subtitle: 'ଜିଓ-ଟ୍ୟାଗ୍ ଫଟୋ, କର୍ତ୍ତୃପକ୍ଷ ରାଉଟିଂ ଓ ଲାଇଭ୍ ଟ୍ରାକିଂ',
        desc: 'ପରିମଳ, ରାସ୍ତା, ଷ୍ଟ୍ରିଟ୍‌ଲାଇଟ୍ ଓ ଜଳ ସମସ୍ୟାର ଜିଓ-ଟ୍ୟାଗ୍ ଫଟୋ ପଠାନ୍ତୁ, ମହାନଗର ନିଗମ, ପଞ୍ଚାୟତ ବା ୟୁଟିଲିଟି ବୋର୍ଡକୁ ପ୍ରେରଣ କରନ୍ତୁ ଏବଂ ଲାଇଭ୍ ସ୍ଥିତି ଦେଖନ୍ତୁ।',
      },
      energy: {
        title: 'ଶକ୍ତି ସଞ୍ଚୟ ସତର୍କତା',
        subtitle: 'ଶ୍ରେଣୀଗୃହ ଓ ଘର ବିଦ୍ୟୁତ୍ ସଞ୍ଚୟ (ଡେମୋ)',
        desc: 'ୱେବ୍‌କ୍ୟାମ୍ ବ୍ୟକ୍ତି ଚିହ୍ନଟ, ବିଦ୍ୟାଳୟ ବେଲ୍ ସିଙ୍କ୍, ଓଡ଼ିଆ-ଇଂରାଜୀ ଭଏସ୍, ୱାନ୍-ଟ୍ୟାପ୍ WhatsApp/SMS ଓ ଲାଇଭ୍ ବିଦ୍ୟୁତ୍-ଟଙ୍କା ସଞ୍ଚୟ ଟ୍ରାକର୍ ସହ ୧୦୦% ସଫ୍ଟୱେର୍ ଶକ୍ତି ସଞ୍ଚୟ ପ୍ରଣାଳୀ।',
      },
      regional: {
        title: 'ଆଞ୍ଚଳିକ ସମାଜ ଓ ଚାଟିଂ',
        subtitle: 'ସମ୍ବଲପୁରୀ-ଓଡ଼ିଆ ସଂସ୍କୃତି, ଅଭିଧାନ ଓ ଭଏସ୍ ଅଟୋ-ଟ୍ରାନ୍ସଲେଟ୍ ଚାଟ୍',
        desc: 'ସମ୍ବଲପୁରୀ ସ୍ୱାଭିମାନ ସହ ସାଂସ୍କୃତିକ କ୍ୟାଲେଣ୍ଡର, ସମ୍ବଲପୁରୀ-ଓଡ଼ିଆ ଅଭିଧାନ ଏବଂ ଫଟୋ-ଭିଡିଓ ଓ ଭଏସ୍-ଫାଷ୍ଟ୍ ଅଟୋ-ଟ୍ରାନ୍ସଲେସନ୍ ସହ WhatsApp ଭଳି ଗ୍ରୁପ୍ ଚାଟିଂ।',
      },
    },
    krishi: {
      tabDisease: 'ଧାନ ଓ ଫସଲ ରୋଗ ଡାକ୍ତର',
      tabSoil: 'ମୃତ୍ତିକା ସ୍ୱାସ୍ଥ୍ୟ ଓ ସାର ହିସାବ',
      tabMonitor: 'ଫସଲ ସ୍ୱାସ୍ଥ୍ୟ ନିରୀକ୍ଷଣ',
      tabMandi: 'ମଣ୍ଡି ଦର',
      cropSelectLabel: 'ଫସଲ ବାଛନ୍ତୁ',
      diseasePrompt: 'ଦିନ ଆଲୋକରେ ରୋଗାକ୍ରାନ୍ତ ପତ୍ରର ସ୍ପଷ୍ଟ ଫଟୋ ଉଠାନ୍ତୁ କିମ୍ବା ଅପଲୋଡ୍ କରନ୍ତୁ।',
      diagnoseBtn: 'ପତ୍ର ରୋଗ ଚିହ୍ନଟ କରନ୍ତୁ',
      diagnosing: 'ପତ୍ରର ଲକ୍ଷଣ ପରୀକ୍ଷା ଚାଲିଛି...',
      confidence: 'ନିଶ୍ଚିତତା',
      severity: 'ତୀବ୍ରତା',
      symptoms: 'ଦେଖାଯାଇଥିବା ଲକ୍ଷଣ',
      organicRemedies: 'ଜୈବିକ ଓ ଘରୋଇ ଉପଚାର',
      chemicalRemedies: 'ରାସାୟନିକ ଔଷଧ ଓ ମାତ୍ରା',
      dosagePerLiter: 'ପ୍ରତି ଲିଟର ପାଣିରେ ମାତ୍ରା',
      application: 'ପ୍ରୟୋଗ ବିଧି',
      preventiveMeasures: 'ପ୍ରତିଷେଧକ ବ୍ୟବସ୍ଥା',
      healthyCrop: 'ସୁସ୍ଥ ଫସଲ',
      soilCardUploadTitle: 'ମୃତ୍ତିକା ସ୍ୱାସ୍ଥ୍ୟ କାର୍ଡ ଅପଲୋଡ୍ କରନ୍ତୁ (ଫଟୋ କିମ୍ବା PDF)',
      soilCardUploadDesc: 'AI ଆପେ N, P, K, pH ଓ ଜୈବିକ ଅଙ୍ଗାରକ ପଢ଼ିନେବ, କିମ୍ବା ତଳେ ନିଜେ ତଥ୍ୟ ଭରନ୍ତୁ।',
      extractingSoil: 'ମୃତ୍ତିକା କାର୍ଡ ପଢ଼ା ଚାଲିଛି...',
      extractBtn: 'କାର୍ଡରୁ ତଥ୍ୟ ବାହାର କରନ୍ତୁ',
      manualEntryTitle: 'ମୃତ୍ତିକା ତଥ୍ୟ ଓ ଜମିର ପରିମାଣ',
      nitrogenLabel: 'ଯବକ୍ଷାରଜାନ (N) କି.ଗ୍ରା./ହେକ୍ଟର',
      phosphorusLabel: 'ଫସଫରସ୍ (P) କି.ଗ୍ରା./ହେକ୍ଟର',
      potassiumLabel: 'ପଟାସ୍ (K) କି.ଗ୍ରା./ହେକ୍ଟର',
      phLabel: 'ମାଟିର pH',
      ocLabel: 'ଜୈବିକ ଅଙ୍ଗାରକ (%)',
      landAreaLabel: 'ଜମିର ପରିମାଣ',
      unitAcres: 'ଏକର',
      unitHectares: 'ହେକ୍ଟର',
      calculateBtn: 'ସାର ପରିମାଣ ହିସାବ କରନ୍ତୁ',
      calculatingAdvice: 'ସାର ପ୍ରୟୋଗ ତାଲିକା ପ୍ରସ୍ତୁତ ହେଉଛି...',
      fertilizerPlanTitle: 'ଆପଣଙ୍କ ଜମି ପାଇଁ ସଠିକ୍ ସାର ପରିମାଣ',
      urea: 'ୟୁରିଆ (Urea)',
      dap: 'ଡି.ଏ.ପି. (DAP)',
      mop: 'ପଟାସ୍ (MOP)',
      zinc: 'ଜିଙ୍କ୍ ସଲଫେଟ୍ (Zinc)',
      kgUnit: 'କି.ଗ୍ରା.',
      bags50kg: '୫୦ କି.ଗ୍ରା. ବସ୍ତା',
      packs5kg: '୫ କି.ଗ୍ରା. ପ୍ୟାକେଟ୍',
      statusLow: 'କମ୍',
      statusMedium: 'ମଧ୍ୟମ',
      statusHigh: 'ଅଧିକ',
      phAcidic: 'ଅମ୍ଳୀୟ',
      phNeutral: 'ସ୍ୱାଭାବିକ',
      phAlkaline: 'କ୍ଷାରୀୟ',
      splitScheduleTitle: 'ସାର ପ୍ରୟୋଗ ସମୟସାରଣୀ',
      soilHealthAdviceTitle: 'ମୃତ୍ତିକା ସଂଶୋଧନ ଓ pH ପରାମର୍ଶ',
      getAiScheduleBtn: 'AI ସାର ପ୍ରୟୋଗ ପରାମର୍ଶ ପାଆନ୍ତୁ',
      loadDemoDiseaseBtn: 'ନମୁନା ଲୋଡ୍ କରନ୍ତୁ (ଧାନ ବ୍ଲାଷ୍ଟ ରୋଗ)',
      loadDemoSoilBtn: 'ନମୁନା ଲୋଡ୍ କରନ୍ତୁ (ଓଡ଼ିଶା ୩ ଏକର ଧାନ ମାଟି)',
      demoSoilNote: 'ନମୁନା ମୃତ୍ତିକା କାର୍ଡ ଲୋଡ୍ ହେଲା: ଓଡ଼ିଶାର ପଟୁ/ଲାଲ୍ ଧାନ ମାଟି (N: 195, P: 9.5, K: 142 kg/ha, pH: 5.6, OC: 0.42%) — ୩ ଏକର ଧାନ ପାଇଁ।',
    },
    learner: {
      roleStudents: 'ଛାତ୍ରଛାତ୍ରୀ',
      roleStudentsSub: 'ସ୍ୱ-ଅଧ୍ୟୟନ ଓ ଛାତ୍ର ସାଧନ',
      roleTeachers: 'ଶିକ୍ଷକ',
      roleTeachersSub: 'ଶ୍ରେଣୀଗୃହ ଓ ବିଦ୍ୟାଳୟ ପରିଚାଳନା',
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
    vision: {
      modeScene: 'ଦୃଶ୍ୟ ଓ ବସ୍ତୁ ବର୍ଣ୍ଣନା',
      modeMedicine: 'ଔଷଧ ଓ ମିଆଦ (Expiry) ପଠନ',
      autoVoiceNote: 'ଫଳାଫଳ ଆସିବା ମାତ୍ରେ ଆପେ ଶୁଣାଇ ଦିଆଯିବ।',
      sceneBtnCapture: 'ଦୃଶ୍ୟ ଜାଣିବାକୁ କ୍ୟାମେରା ଖୋଲନ୍ତୁ',
      sceneBtnUpload: 'ଦୃଶ୍ୟ ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ',
      sceneAnalyzing: 'ଆପଣଙ୍କ ସମ୍ମୁଖ ଦୃଶ୍ୟ ପରୀକ୍ଷା ଚାଲିଛି...',
      hazardsHeading: 'ସମ୍ମୁଖ ବାଧା ଓ ସତର୍କତା',
      currencyHeading: 'ଟଙ୍କା ନୋଟ୍ ଚିହ୍ନଟ',
      visibleTextHeading: 'ଦେଖାଯାଉଥିବା ଲେଖା / ବୋର୍ଡ',
      objectsHeading: 'ପାଖରେ ଥିବା ବସ୍ତୁ',
      medicineBtnCapture: 'ଔଷଧ ପଢ଼ିବାକୁ କ୍ୟାମେରା ଖୋଲନ୍ତୁ',
      medicineBtnUpload: 'ଔଷଧ ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ',
      medicineAnalyzing: 'ଔଷଧର ନାମ ଓ ମିଆଦ ତାରିଖ ପଢ଼ା ଚାଲିଛି...',
      medicineName: 'ଔଷଧର ନାମ',
      composition: 'ଉପାଦାନ',
      purpose: 'ବ୍ୟବହାର / ଉପକାର',
      dosageWarning: 'ମାତ୍ରା ଓ ସତର୍କତା',
      expiryDate: 'ମିଆଦ ଶେଷ ତାରିଖ (Expiry)',
      statusExpired: 'ମିଆଦ ଶେଷ ହୋଇଯାଇଛି — ଖାଆନ୍ତୁ ନାହିଁ!',
      statusExpiringSoon: 'ଶୀଘ୍ର ମିଆଦ ଶେଷ ହେବ — ସାବଧାନ!',
      statusSafe: 'ବ୍ୟବହାର ଉପଯୋଗୀ (ସୁରକ୍ଷିତ)',
      statusNotVisible: 'ମିଆଦ ତାରିଖ ସ୍ପଷ୍ଟ ଦେଖାଯାଉନାହିଁ',
      replayAudio: 'ପୁଣି ଥରେ ଶୁଣନ୍ତୁ',
    },
    weather: {
      searchLabel: 'ଜିଲ୍ଲା କିମ୍ବା ବ୍ଲକ୍ ନାମ',
      searchPlaceholder: 'ଜିଲ୍ଲା ଲେଖନ୍ତୁ (ଯଥା: ସମ୍ବଲପୁର, ସୁବର୍ଣ୍ଣପୁର, ପୁରୀ)',
      checkWeatherBtn: 'ପାଣିପାଗ ଓ ପରାମର୍ଶ ଦେଖନ୍ତୁ',
      useLocationBtn: 'ମୋ ବର୍ତ୍ତମାନ ସ୍ଥାନ ବ୍ୟବହାର କରନ୍ତୁ',
      locating: 'ଆପଣଙ୍କ ସ୍ଥାନ ଖୋଜା ଚାଲିଛି...',
      fetchingWeather: 'ସଦ୍ୟ ପାଣିପାଗ ଓ କୃଷି ପରାମର୍ଶ ଅଣାଯାଉଛି...',
      quickDistricts: 'ଓଡ଼ିଶାର ପ୍ରମୁଖ ଜିଲ୍ଲା',
      temperature: 'ତାପମାତ୍ରା',
      feelsLike: 'ଅନୁଭୂତ ତାପ',
      humidity: 'ଆର୍ଦ୍ରତା',
      windSpeed: 'ପବନ ବେଗ',
      rainToday: 'ବର୍ତ୍ତମାନ ବର୍ଷା',
      forecast3Day: 'ଆଗାମୀ ୩ ଦିନର ବର୍ଷା ଓ ତାପମାତ୍ରା',
      rainChance: 'ବର୍ଷା ସମ୍ଭାବନା',
      pesticideAdvice: 'ଆଜି କୀଟନାଶକ ସିଞ୍ଚନ ପରାମର୍ଶ',
      spraySafe: 'ସିଞ୍ଚନ ପାଇଁ ଉପଯୁକ୍ତ',
      sprayCaution: 'ସତର୍କତାର ସହ ସିଞ୍ଚନ କରନ୍ତୁ',
      sprayAvoid: 'ଆଜି ସିଞ୍ଚନ କରନ୍ତୁ ନାହିଁ',
      farmingAdvisories: 'କୃଷି କାର୍ଯ୍ୟ ପାଇଁ ପରାମର୍ଶ',
      safetyPrecautions: 'ଗ୍ରୀଷ୍ମ ପ୍ରବାହ, ବାତ୍ୟା ଓ ସୁରକ୍ଷା ସତର୍କତା',
      alertNormal: 'ସ୍ୱାଭାବିକ ପାଣିପାଗ',
      alertAdvisory: 'ପାଣିପାଗ ପରାମର୍ଶ',
      alertWarning: 'ପାଣିପାଗ ସତର୍କତା',
      alertSevere: 'ଗୁରୁତର ବିପଦ ସତର୍କତା',
    },
    sign: {
      tabSignToSpeech: 'ସଙ୍କେତରୁ କଥା ଓ ଲେଖା',
      tabTextToSign: 'କଥା / ଲେଖାରୁ ସଙ୍କେତ ଶିକ୍ଷା',
      signCaptureDesc: 'କ୍ୟାମେରା ସମ୍ମୁଖରେ ସ୍ପଷ୍ଟ ହାତ ଠାର ଦେଖାନ୍ତୁ (ନମସ୍କାର, ସାହାଯ୍ୟ, ପାଣି, ଯନ୍ତ୍ରଣା, ହଁ, ନାଁ, ଧନ୍ୟବାଦ, ସଂଖ୍ୟା କିମ୍ବା ଅକ୍ଷର)।',
      interpretBtn: 'ସଙ୍କେତ ବୁଝନ୍ତୁ ଓ ଶୁଣାନ୍ତୁ',
      interpreting: 'ହାତ ଠାର ଚିହ୍ନଟ ଚାଲିଛି...',
      detectedSignLabel: 'ଚିହ୍ନଟ ହୋଇଥିବା ସଙ୍କେତ',
      spokenPhraseLabel: 'ପ୍ରକାଶିତ ବାକ୍ୟ',
      gestureObservedLabel: 'ହାତର ଆକୃତି',
      alternativesLabel: 'ଅନ୍ୟ ସମ୍ଭାବ୍ୟ ଅର୍ଥ',
      textToSignPlaceholder: 'ବାକ୍ୟ ଲେଖନ୍ତୁ (ଯଥା: ଆପଣଙ୍କୁ ପାଣି କିମ୍ବା ଡାକ୍ତର ଦରକାର କି?)',
      speakSentenceBtn: 'କହି ଜଣାନ୍ତୁ',
      listeningBtn: 'ଶୁଣୁଛି...',
      convertToSignBtn: 'ସଙ୍କେତ ପଦକ୍ଷେପ ଦେଖନ୍ତୁ',
      convertingSign: 'ସଙ୍କେତ ନିର୍ଦ୍ଦେଶିକା ପ୍ରସ୍ତୁତ ହେଉଛି...',
      offlineReadyBadge: 'ଅଫଲାଇନ୍ ସଙ୍କେତ ଭଣ୍ଡାର ସକ୍ରିୟ',
      offlineModeNotice: 'ଆପଣ ବର୍ତ୍ତମାନ ଅଫଲାଇନ୍ ଅଛନ୍ତି। ସଂରକ୍ଷିତ ଜରୁରୀକାଳୀନ ସଙ୍କେତ ଦେଖାଯାଉଛି।',
      cachedSourceNotice: 'ଅଫଲାଇନ୍ ସଂରକ୍ଷଣରୁ ତୁରନ୍ତ ଲୋଡ୍ ହେଲା।',
      quickOfflinePhrases: 'ତୁରନ୍ତ ଅଫଲାଇନ୍ ଜରୁରୀକାଳୀନ ଓ ଦୈନନ୍ଦିନ ସଙ୍କେତ',
      savedOfflinePhrases: 'ଆପଣଙ୍କ ସଂରକ୍ଷିତ ଅଫଲାଇନ୍ ସଙ୍କେତ',
      handShape: 'ହାତର ଆକୃତି',
      movement: 'ଗତିବିଧି',
      expression: 'ମୁଖଭଙ୍ଗୀ',
      stepLabel: 'ପଦକ୍ଷେପ',
      glossLabel: 'ସଙ୍କେତ କ୍ରମ',
      speechUnsupported: 'ଏହି ବ୍ରାଉଜରରେ ଭଏସ୍ ଇନପୁଟ୍ ଉପଲବ୍ଧ ନାହିଁ। ଦୟାକରି ବାକ୍ୟ ଲେଖନ୍ତୁ।',
    },
  },
};
