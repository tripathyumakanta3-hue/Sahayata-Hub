import type { Language, UserRoleId } from '../types';

export const LANG_STORAGE_KEY = 'sahayata_lang_v1';

export const LANGUAGE_OPTIONS: Array<{
  code: Language;
  shortLabel: string;
  nativeLabel: string;
}> = [
  { code: 'en', shortLabel: 'EN', nativeLabel: 'English' },
  { code: 'hi', shortLabel: 'हिन्दी', nativeLabel: 'हिन्दी' },
  { code: 'or', shortLabel: 'ଓଡ଼ିଆ', nativeLabel: 'ଓଡ଼ିଆ' },
];

export function normalizeAppLanguage(raw: unknown): Language {
  if (raw === 'hi' || raw === 'or' || raw === 'en') return raw;
  return 'en';
}

export function readStoredLanguage(): Language {
  try {
    if (typeof window === 'undefined') return 'en';
    return normalizeAppLanguage(window.localStorage.getItem(LANG_STORAGE_KEY));
  } catch {
    return 'en';
  }
}

export function storeLanguage(lang: Language): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

export interface TrilingualCopy {
  roleLabels: Record<UserRoleId, string>;
  nav: {
    home: string;
    students: string;
    studentsShort: string;
    teachers: string;
    teachersShort: string;
    admin: string;
    developer: string;
    developerShort: string;
    settings: string;
    signOut: string;
  };
  auth: {
    title: string;
    subtitle: string;
    tabSignIn: string;
    tabRegister: string;
    tabForgot: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    confirmPasswordLabel: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    rolePickerLabel: string;
    studentRoleOption: string;
    studentRoleHint: string;
    teacherRoleOption: string;
    teacherRoleHint: string;
    adminLockedNotice: string;
    gradeLabel: string;
    sectionLabel: string;
    schoolIdLabel: string;
    signInBtn: string;
    signingIn: string;
    registerBtn: string;
    registering: string;
    sendResetBtn: string;
    sendingReset: string;
    resetSentMsg: string;
    forgotPasswordLink: string;
    backToSignIn: string;
    googleSignInBtn: string;
    orDivider: string;
    verifyEmailNotice: string;
    firebaseEnableNote: string;
    errInvalidEmail: string;
    errPasswordShort: string;
    errPasswordMismatch: string;
    errNameRequired: string;
    errGeneric: string;
    verifyingSession: string;
  };
  guard: {
    deniedTitle: string;
    deniedBody: string;
    developerOnlyBody: string;
    backBtn: string;
  };
  developer: {
    title: string;
    subtitle: string;
    ownerBadge: string;
    tabIngestion: string;
    tabConfig: string;
    tabAccess: string;
    configTitle: string;
    configSubtitle: string;
    ragTopKLabel: string;
    strictLangLabel: string;
    promptEnLabel: string;
    promptHiLabel: string;
    promptOrLabel: string;
    saveConfigBtn: string;
    savingConfig: string;
    configSaved: string;
    accessTitle: string;
    accessSubtitle: string;
    inspectStudent: string;
    inspectTeacher: string;
    inspectAdmin: string;
  };
}

export const TRILINGUAL: Record<Language, TrilingualCopy> = {
  en: {
    roleLabels: {
      student: 'Student',
      teacher: 'Teacher',
      admin: 'Admin',
      developer: 'Developer',
    },
    nav: {
      home: 'Home',
      students: 'Students Hub',
      studentsShort: 'Students',
      teachers: 'Teachers Hub',
      teachersShort: 'Teachers',
      admin: 'Admin',
      developer: 'Developer',
      developerShort: 'Dev',
      settings: 'Settings',
      signOut: 'Sign Out',
    },
    auth: {
      title: 'Welcome to School Sahayak',
      subtitle: 'Sign in with your verified email and password to open your role dashboard.',
      tabSignIn: 'Sign In',
      tabRegister: 'Register',
      tabForgot: 'Reset Password',
      emailLabel: 'User ID or Email',
      emailPlaceholder: 'e.g. 9a01 or you@school.edu.in',
      passwordLabel: 'Password',
      passwordPlaceholder: 'Enter password (min. 6 characters)',
      confirmPasswordLabel: 'Confirm Password',
      fullNameLabel: 'Full Name',
      fullNamePlaceholder: 'Enter your full name',
      rolePickerLabel: 'Select Account Role',
      studentRoleOption: 'Student',
      studentRoleHint: 'Read-only published chapters, Joyful Learning & Doubt Solver',
      teacherRoleOption: 'Teacher',
      teacherRoleHint: 'Teaching TLM, Panchapadi plans, OMR, Attendance & MDM',
      adminLockedNotice:
        'Admin accounts can only be assigned by an existing Admin or Developer. Developer access is owner-locked.',
      gradeLabel: 'Class / Grade',
      sectionLabel: 'Section',
      schoolIdLabel: 'School ID',
      signInBtn: 'Sign In',
      signingIn: 'Signing in...',
      registerBtn: 'Create Account',
      registering: 'Creating account...',
      sendResetBtn: 'Send Reset Link',
      sendingReset: 'Sending...',
      resetSentMsg: 'Password reset link sent to your email address. Please check your inbox.',
      forgotPasswordLink: 'Forgot password?',
      backToSignIn: 'Back to Sign In',
      googleSignInBtn: 'Continue with Google',
      orDivider: 'or',
      verifyEmailNotice: 'A verification link has been sent to your email address.',
      firebaseEnableNote: 'Sign-in uses secure Email & Password authentication.',
      errInvalidEmail: 'Please enter your simple User ID (e.g., 9a01) or email address.',
      errPasswordShort: 'Password must be at least 6 characters long.',
      errPasswordMismatch: 'Passwords do not match.',
      errNameRequired: 'Please enter your full name.',
      errGeneric: 'Authentication failed. Please check your credentials and try again.',
      verifyingSession: 'Verifying secure session...',
    },
    guard: {
      deniedTitle: 'Access Denied (403 Forbidden)',
      deniedBody: 'This workspace is restricted to authorized accounts for your school.',
      developerOnlyBody:
        'This console (including textbook ingestion and AI indexing) is strictly locked to the verified developer owner account.',
      backBtn: 'Return to My Dashboard',
    },
    developer: {
      title: 'Developer Console',
      subtitle: 'Owner-locked textbook ingestion, AI indexing, and global system configuration.',
      ownerBadge: 'Verified Owner Lock',
      tabIngestion: 'Textbook Ingestion & Indexing',
      tabConfig: 'System & AI Prompt Config',
      tabAccess: 'Dashboards & Access',
      configTitle: 'Global AI & RAG Configuration',
      configSubtitle: 'Manage language instructions and retrieval settings for all workspaces.',
      ragTopKLabel: 'RAG Top-K Chunks',
      strictLangLabel: 'Enforce strict Odia / Hindi / English output script',
      promptEnLabel: 'English System Prompt Prefix',
      promptHiLabel: 'Hindi (Devanagari) System Prompt Prefix',
      promptOrLabel: 'Odia System Prompt Prefix',
      saveConfigBtn: 'Save Configuration',
      savingConfig: 'Saving...',
      configSaved: 'System configuration saved.',
      accessTitle: 'Role Dashboard Inspection',
      accessSubtitle: 'Switch directly to verify each role-isolated workspace.',
      inspectStudent: 'Open Student Dashboard',
      inspectTeacher: 'Open Teacher Dashboard',
      inspectAdmin: 'Open Admin Dashboard',
    },
  },
  hi: {
    roleLabels: {
      student: 'छात्र',
      teacher: 'शिक्षक',
      admin: 'प्रशासक',
      developer: 'डेवलपर',
    },
    nav: {
      home: 'होम',
      students: 'छात्र केंद्र',
      studentsShort: 'छात्र',
      teachers: 'शिक्षक केंद्र',
      teachersShort: 'शिक्षक',
      admin: 'प्रशासन',
      developer: 'डेवलपर',
      developerShort: 'डेव',
      settings: 'सेटिंग्स',
      signOut: 'साइन आउट',
    },
    auth: {
      title: 'स्कूल सहायक में आपका स्वागत है',
      subtitle: 'अपना डैशबोर्ड खोलने के लिए अपने ईमेल और पासवर्ड से साइन इन करें।',
      tabSignIn: 'साइन इन',
      tabRegister: 'नया खाता',
      tabForgot: 'पासवर्ड रीसेट',
      emailLabel: 'यूज़र आईडी या ईमेल',
      emailPlaceholder: 'जैसे 9a01 या you@school.edu.in',
      passwordLabel: 'पासवर्ड',
      passwordPlaceholder: 'पासवर्ड दर्ज करें (कम से कम 6 अक्षर)',
      confirmPasswordLabel: 'पासवर्ड की पुष्टि करें',
      fullNameLabel: 'पूरा नाम',
      fullNamePlaceholder: 'अपना पूरा नाम लिखें',
      rolePickerLabel: 'अपनी भूमिका चुनें',
      studentRoleOption: 'छात्र',
      studentRoleHint: 'प्रकाशित अध्याय, जॉयफुल लर्निंग और डाउट सॉल्वर (केवल पढ़ने के लिए)',
      teacherRoleOption: 'शिक्षक',
      teacherRoleHint: 'शिक्षण TLM, पंचपदी योजना, OMR, उपस्थिति और MDM',
      adminLockedNotice:
        'प्रशासक (Admin) भूमिका केवल मौजूदा प्रशासक या डेवलपर द्वारा दी जा सकती है। डेवलपर एक्सेस मालिक के लिए लॉक है।',
      gradeLabel: 'कक्षा',
      sectionLabel: 'सेक्शन',
      schoolIdLabel: 'स्कूल आईडी',
      signInBtn: 'साइन इन करें',
      signingIn: 'साइन इन हो रहा है...',
      registerBtn: 'खाता बनाएं',
      registering: 'खाता बन रहा है...',
      sendResetBtn: 'रीसेट लिंक भेजें',
      sendingReset: 'भेजा जा रहा है...',
      resetSentMsg: 'पासवर्ड रीसेट लिंक आपके ईमेल पर भेज दिया गया है।',
      forgotPasswordLink: 'पासवर्ड भूल गए?',
      backToSignIn: 'साइन इन पर लौटें',
      googleSignInBtn: 'Google से जारी रखें',
      orDivider: 'या',
      verifyEmailNotice: 'सत्यापन लिंक आपके ईमेल पते पर भेजा गया है।',
      firebaseEnableNote: 'साइन-इन सुरक्षित ईमेल और पासवर्ड प्रमाणीकरण का उपयोग करता है।',
      errInvalidEmail: 'कृपया सही यूज़र आईडी (जैसे 9a01) या ईमेल पता दर्ज करें।',
      errPasswordShort: 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।',
      errPasswordMismatch: 'दोनों पासवर्ड मेल नहीं खाते।',
      errNameRequired: 'कृपया अपना पूरा नाम दर्ज करें।',
      errGeneric: 'लॉगिन विफल रहा। कृपया अपना ईमेल और पासवर्ड जांचें।',
      verifyingSession: 'सुरक्षित सत्र की जांच हो रही है...',
    },
    guard: {
      deniedTitle: 'प्रवेश अस्वीकृत (403 Forbidden)',
      deniedBody: 'यह कार्यक्षेत्र केवल अधिकृत खातों के लिए सीमित है।',
      developerOnlyBody:
        'यह कंसोल (पाठ्यपुस्तक इंजेक्शन और AI इंडेक्सिंग सहित) केवल सत्यापित डेवलपर स्वामी के लिए लॉक है।',
      backBtn: 'मेरे डैशबोर्ड पर लौटें',
    },
    developer: {
      title: 'डेवलपर कंसोल',
      subtitle: 'स्वामी-लॉक पाठ्यपुस्तक इंजेक्शन, AI इंडेक्सिंग और वैश्विक सिस्टम सेटिंग्स।',
      ownerBadge: 'सत्यापित स्वामी लॉक',
      tabIngestion: 'पाठ्यपुस्तक इंजेक्शन और इंडेक्सिंग',
      tabConfig: 'सिस्टम और AI प्रॉम्प्ट कॉन्फ़िगरेशन',
      tabAccess: 'डैशबोर्ड और पहुंच',
      configTitle: 'वैश्विक AI और RAG कॉन्फ़िगरेशन',
      configSubtitle: 'सभी कार्यक्षेत्रों के लिए भाषा निर्देश और रिट्रीवल सेटिंग्स प्रबंधित करें।',
      ragTopKLabel: 'RAG Top-K चंक्स',
      strictLangLabel: 'सख्त ओड़िया / हिंदी / अंग्रेजी लिपि लागू करें',
      promptEnLabel: 'अंग्रेजी सिस्टम प्रॉम्प्ट प्रीफिक्स',
      promptHiLabel: 'हिंदी (देवनागरी) सिस्टम प्रॉम्प्ट प्रीफिक्स',
      promptOrLabel: 'ओड़िया सिस्टम प्रॉम्प्ट प्रीफिक्स',
      saveConfigBtn: 'कॉन्फ़िगरेशन सहेजें',
      savingConfig: 'सहेजा जा रहा है...',
      configSaved: 'सिस्टम कॉन्फ़िगरेशन सहेजा गया।',
      accessTitle: 'रोल डैशबोर्ड निरीक्षण',
      accessSubtitle: 'प्रत्येक भूमिका-आधारित कार्यक्षेत्र को सीधे खोलकर जांचें।',
      inspectStudent: 'छात्र डैशबोर्ड खोलें',
      inspectTeacher: 'शिक्षक डैशबोर्ड खोलें',
      inspectAdmin: 'प्रशासक डैशबोर्ड खोलें',
    },
  },
  or: {
    roleLabels: {
      student: 'ଛାତ୍ର',
      teacher: 'ଶିକ୍ଷକ',
      admin: 'ପ୍ରଶାସକ',
      developer: 'ଡେଭଲପର୍',
    },
    nav: {
      home: 'ହୋମ୍',
      students: 'ଛାତ୍ର କେନ୍ଦ୍ର',
      studentsShort: 'ଛାତ୍ର',
      teachers: 'ଶିକ୍ଷକ କେନ୍ଦ୍ର',
      teachersShort: 'ଶିକ୍ଷକ',
      admin: 'ପ୍ରଶାସନ',
      developer: 'ଡେଭଲପର୍',
      developerShort: 'ଡେଭ୍',
      settings: 'ସେଟିଂସ୍',
      signOut: 'ଲଗ୍ ଆଉଟ୍',
    },
    auth: {
      title: 'ସ୍କୁଲ୍ ସହାୟକ କୁ ସ୍ୱାଗତ',
      subtitle: 'ଆପଣଙ୍କ ଡ୍ୟାଶବୋର୍ଡ ଖୋଲିବା ପାଇଁ ଇମେଲ୍ ଓ ପାସୱାର୍ଡ ଦେଇ ସାଇନ୍ ଇନ୍ କରନ୍ତୁ।',
      tabSignIn: 'ସାଇନ୍ ଇନ୍',
      tabRegister: 'ନୂତନ ଖାତା',
      tabForgot: 'ପାସୱାର୍ଡ ରିସେଟ୍',
      emailLabel: 'ୟୁଜର୍ ID କିମ୍ବା ଇମେଲ୍',
      emailPlaceholder: 'ଯଥା 9a01 କିମ୍ବା you@school.edu.in',
      passwordLabel: 'ପାସୱାର୍ଡ',
      passwordPlaceholder: 'ପାସୱାର୍ଡ ଲେଖନ୍ତୁ (ସର୍ବନିମ୍ନ ୬ ଅକ୍ଷର)',
      confirmPasswordLabel: 'ପାସୱାର୍ଡ ପୁନଶ୍ଚ ଲେଖନ୍ତୁ',
      fullNameLabel: 'ପୂରା ନାମ',
      fullNamePlaceholder: 'ଆପଣଙ୍କ ପୂରା ନାମ ଲେଖନ୍ତୁ',
      rolePickerLabel: 'ଆପଣଙ୍କ ଭୂମିକା ବାଛନ୍ତୁ',
      studentRoleOption: 'ଛାତ୍ରଛାତ୍ରୀ',
      studentRoleHint: 'ପ୍ରକାଶିତ ଅଧ୍ୟାୟ, ଆନନ୍ଦଦାୟକ ଶିକ୍ଷା ଓ ସନ୍ଦେହ ସମାଧାନ (କେବଳ ପଢ଼ିବା ପାଇଁ)',
      teacherRoleOption: 'ଶିକ୍ଷକ',
      teacherRoleHint: 'ଶିକ୍ଷଣ TLM, ପଞ୍ଚପଦୀ ଯୋଜନା, OMR, ଉପସ୍ଥାନ ଓ MDM',
      adminLockedNotice:
        'ପ୍ରଶାସକ (Admin) ଭୂମିକା କେବଳ ବର୍ତ୍ତମାନର ପ୍ରଶାସକ କିମ୍ବା ଡେଭଲପର୍ ଦେଇପାରିବେ। ଡେଭଲପର୍ ପ୍ରବେଶ ମାଲିକଙ୍କ ପାଇଁ ଲକ୍ ଅଛି।',
      gradeLabel: 'ଶ୍ରେଣୀ',
      sectionLabel: 'ସେକ୍ସନ୍',
      schoolIdLabel: 'ବିଦ୍ୟାଳୟ ID',
      signInBtn: 'ସାଇନ୍ ଇନ୍ କରନ୍ତୁ',
      signingIn: 'ସାଇନ୍ ଇନ୍ ହେଉଛି...',
      registerBtn: 'ଖାତା ତିଆରି କରନ୍ତୁ',
      registering: 'ଖାତା ତିଆରି ହେଉଛି...',
      sendResetBtn: 'ରିସେଟ୍ ଲିଙ୍କ୍ ପଠାନ୍ତୁ',
      sendingReset: 'ପଠାଯାଉଛି...',
      resetSentMsg: 'ଆପଣଙ୍କ ଇମେଲ୍ କୁ ପାସୱାର୍ଡ ରିସେଟ୍ ଲିଙ୍କ୍ ପଠାଯାଇଛି।',
      forgotPasswordLink: 'ପାସୱାର୍ଡ ଭୁଲିଗଲେ କି?',
      backToSignIn: 'ସାଇନ୍ ଇନ୍ କୁ ଫେରନ୍ତୁ',
      googleSignInBtn: 'Google ସହିତ ଜାରି ରଖନ୍ତୁ',
      orDivider: 'କିମ୍ବା',
      verifyEmailNotice: 'ଆପଣଙ୍କ ଇମେଲ୍ ଠିକଣାକୁ ଯାଞ୍ଚ ଲିଙ୍କ୍ ପଠାଯାଇଛି।',
      firebaseEnableNote: 'ସାଇନ୍-ଇନ୍ ସୁରକ୍ଷିତ ଇମେଲ୍ ଓ ପାସୱାର୍ଡ ପ୍ରମାଣୀକରଣ ବ୍ୟବହାର କରେ।',
      errInvalidEmail: 'ଦୟାକରି ଆପଣଙ୍କ ୟୁଜର୍ ID (ଯଥା 9a01) କିମ୍ବା ଇମେଲ୍ ଠିକଣା ଲେଖନ୍ତୁ।',
      errPasswordShort: 'ପାସୱାର୍ଡ ସର୍ବନିମ୍ନ ୬ ଅକ୍ଷର ହେବା ଆବଶ୍ୟକ।',
      errPasswordMismatch: 'ପାସୱାର୍ଡ ଦ୍ୱୟ ମେଳ ଖାଉନାହିଁ।',
      errNameRequired: 'ଦୟାକରି ଆପଣଙ୍କ ପୂରା ନାମ ଲେଖନ୍ତୁ।',
      errGeneric: 'ଲଗଇନ୍ ବିଫଳ ହେଲା। ଦୟାକରି ଇମେଲ୍ ଓ ପାସୱାର୍ଡ ଯାଞ୍ଚ କରନ୍ତୁ।',
      verifyingSession: 'ସୁରକ୍ଷିତ ସତ୍ର ଯାଞ୍ଚ ହେଉଛି...',
    },
    guard: {
      deniedTitle: 'ପ୍ରବେଶ ଅନୁମତି ନାହିଁ (403 Forbidden)',
      deniedBody: 'ଏହି ବିଭାଗ କେବଳ ଅନୁମୋଦିତ ବ୍ୟବହାରକାରୀଙ୍କ ପାଇଁ ସୀମିତ।',
      developerOnlyBody:
        'ଏହି କନସୋଲ୍ (ପାଠ୍ୟପୁସ୍ତକ ଇଞ୍ଜେସନ୍ ଓ AI ଇଣ୍ଡେକ୍ସିଂ ସହ) କେବଳ ଯାଞ୍ଚ ହୋଇଥିବା ଡେଭଲପର୍ ମାଲିକଙ୍କ ପାଇଁ ସୀମିତ।',
      backBtn: 'ମୋ ଡ୍ୟାଶବୋର୍ଡ କୁ ଫେରନ୍ତୁ',
    },
    developer: {
      title: 'ଡେଭଲପର୍ କନସୋଲ୍',
      subtitle: 'ମାଲିକ-ଲକ୍ ପାଠ୍ୟପୁସ୍ତକ ଇଞ୍ଜେସନ୍, AI ଇଣ୍ଡେକ୍ସିଂ ଓ ସିଷ୍ଟମ୍ ସେଟିଂସ୍।',
      ownerBadge: 'ଯାଞ୍ଚ ହୋଇଥିବା ମାଲିକ ଲକ୍',
      tabIngestion: 'ପାଠ୍ୟପୁସ୍ତକ ଇଞ୍ଜେସନ୍ ଓ ଇଣ୍ଡେକ୍ସିଂ',
      tabConfig: 'ସିଷ୍ଟମ୍ ଓ AI ପ୍ରମ୍ପ୍ଟ କନଫିଗ୍',
      tabAccess: 'ଡ୍ୟାଶବୋର୍ଡ ଓ ପ୍ରବେଶ',
      configTitle: 'ଗ୍ଲୋବାଲ୍ AI ଓ RAG କନଫିଗରେସନ୍',
      configSubtitle: 'ସମସ୍ତ କାର୍ଯ୍ୟକ୍ଷେତ୍ର ପାଇଁ ଭାଷା ନିର୍ଦ୍ଦେଶ ଓ ରିଟ୍ରାଇଭାଲ୍ ସେଟିଂସ୍ ପରିଚାଳନା କରନ୍ତୁ।',
      ragTopKLabel: 'RAG Top-K ଚଙ୍କ୍',
      strictLangLabel: 'କଡ଼ା ଓଡ଼ିଆ / ହିନ୍ଦୀ / ଇଂରାଜୀ ଲିପି ଲାଗୁ କରନ୍ତୁ',
      promptEnLabel: 'ଇଂରାଜୀ ସିଷ୍ଟମ୍ ପ୍ରମ୍ପ୍ଟ ପ୍ରିଫିକ୍ସ',
      promptHiLabel: 'ହିନ୍ଦୀ (ଦେବନାଗରୀ) ସିଷ୍ଟମ୍ ପ୍ରମ୍ପ୍ଟ ପ୍ରିଫିକ୍ସ',
      promptOrLabel: 'ଓଡ଼ିଆ ସିଷ୍ଟମ୍ ପ୍ରମ୍ପ୍ଟ ପ୍ରିଫିକ୍ସ',
      saveConfigBtn: 'କନଫିଗ୍ ସେଭ୍ କରନ୍ତୁ',
      savingConfig: 'ସେଭ୍ ହେଉଛି...',
      configSaved: 'ସିଷ୍ଟମ୍ କନଫିଗରେସନ୍ ସେଭ୍ ହେଲା।',
      accessTitle: 'ଭୂମିକା ଡ୍ୟାଶବୋର୍ଡ ଯାଞ୍ଚ',
      accessSubtitle: 'ପ୍ରତ୍ୟେକ ଭୂମିକା-ଆଧାରିତ କାର୍ଯ୍ୟକ୍ଷେତ୍ରକୁ ସିଧାସଳଖ ଯାଞ୍ଚ କରନ୍ତୁ।',
      inspectStudent: 'ଛାତ୍ର ଡ୍ୟାଶବୋର୍ଡ ଖୋଲନ୍ତୁ',
      inspectTeacher: 'ଶିକ୍ଷକ ଡ୍ୟାଶବୋର୍ଡ ଖୋଲନ୍ତୁ',
      inspectAdmin: 'ପ୍ରଶାସକ ଡ୍ୟାଶବୋର୍ଡ ଖୋଲନ୍ତୁ',
    },
  },
};
