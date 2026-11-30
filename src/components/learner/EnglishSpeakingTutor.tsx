import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  Send,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RotateCcw,
  BookOpen,
  MessagesSquare,
  Sparkles,
  TrainFront,
  UtensilsCrossed,
  Stethoscope,
  MapPin,
  GraduationCap,
  Landmark,
  Languages,
} from 'lucide-react';
import type {
  EnglishRoleplayCoaching,
  EnglishRoleplayResponse,
  EnglishRoleplaySuggestedReply,
  EnglishTranslationEvaluation,
  Language,
} from '../../types';
import {
  createSpeechRecognition,
  speakText,
  stopSpeaking,
  type SpeechRecognitionLike,
} from '../../utils/speech';

interface EnglishSpeakingTutorProps {
  lang: Language;
}

interface TranslationPromptItem {
  id: string;
  odia: string;
  referenceEn: string;
  hintEn: string;
  hintOr: string;
}

interface GrammarStage {
  id: string;
  order: number;
  titleEn: string;
  titleOr: string;
  pattern: string;
  levelLabelEn: string;
  levelLabelOr: string;
  prompts: TranslationPromptItem[];
}

interface SpeakingScenario {
  id: string;
  titleEn: string;
  titleOr: string;
  settingEn: string;
  settingOr: string;
  aiRole: string;
  studentRole: string;
  openingEn: string;
  openingOr: string;
  starterReplies: EnglishRoleplaySuggestedReply[];
  icon: typeof TrainFront;
}

interface RoleplayMessage {
  id: string;
  role: 'ai' | 'student';
  text: string;
  odiaMeaning?: string;
  coaching?: EnglishRoleplayCoaching;
}

const STORAGE_KEY_ENGLISH_PROGRESS = 'sahayata_english_tutor_progress_v1';

const GRAMMAR_STAGES: GrammarStage[] = [
  {
    id: 'simple-present',
    order: 1,
    titleEn: 'Simple Present',
    titleOr: 'ସାଧାରଣ ବର୍ତ୍ତମାନ କାଳ',
    pattern: 'Subject + V1 (s/es) + Object',
    levelLabelEn: 'Foundation',
    levelLabelOr: 'ମୂଳ ସ୍ତର',
    prompts: [
      {
        id: 'sp-1',
        odia: 'ମୁଁ ପ୍ରତିଦିନ ସକାଳେ ବିଦ୍ୟାଳୟକୁ ଯାଏ।',
        referenceEn: 'I go to school every morning.',
        hintEn: 'Use "go" (base verb) with "I" and place "every morning" at the end.',
        hintOr: '"I" ସହ "go" ବ୍ୟବହାର କରନ୍ତୁ ଏବଂ "every morning" ଶେଷରେ ରଖନ୍ତୁ।',
      },
      {
        id: 'sp-2',
        odia: 'ସେ ଭଲ ଇଂରାଜୀ କହେ।',
        referenceEn: 'He speaks good English.',
        hintEn: 'Remember to add "-s" to the verb for He/She/It: "speaks".',
        hintOr: 'He/She ସହ କ୍ରିୟାରେ "-s" ଯୋଗ କରନ୍ତୁ: "speaks"।',
      },
      {
        id: 'sp-3',
        odia: 'ସୂର୍ଯ୍ୟ ପୂର୍ବ ଦିଗରେ ଉଦୟ ହୁଏ।',
        referenceEn: 'The sun rises in the east.',
        hintEn: 'Universal truth uses Simple Present with "The sun" + "rises".',
        hintOr: 'ଚିରନ୍ତନ ସତ୍ୟ ପାଇଁ "The sun rises in the east" ବ୍ୟବହାର ହୁଏ।',
      },
      {
        id: 'sp-4',
        odia: 'ଆମେ ସନ୍ଧ୍ୟାରେ କ୍ରିକେଟ୍ ଖେଳୁ।',
        referenceEn: 'We play cricket in the evening.',
        hintEn: 'Use "in the evening" for time of day with "We play".',
        hintOr: 'ସନ୍ଧ୍ୟା ସମୟ ପାଇଁ "in the evening" ବ୍ୟବହାର କରନ୍ତୁ।',
      },
    ],
  },
  {
    id: 'present-progressive',
    order: 2,
    titleEn: 'Present Progressive',
    titleOr: 'ଅସମ୍ପୂର୍ଣ୍ଣ ବର୍ତ୍ତମାନ (V-ing)',
    pattern: 'Subject + am / is / are + V-ing',
    levelLabelEn: 'Beginner+',
    levelLabelOr: 'ପ୍ରାରମ୍ଭିକ+',
    prompts: [
      {
        id: 'pp-1',
        odia: 'ମାଆ ରୋଷେଇ ଘରେ ଭାତ ରାନ୍ଧୁଛନ୍ତି।',
        referenceEn: 'Mother is cooking rice in the kitchen.',
        hintEn: 'Use "is + cooking" for an action happening right now.',
        hintOr: 'ବର୍ତ୍ତମାନ ଚାଲିଥିବା କାମ ପାଇଁ "is cooking" ବ୍ୟବହାର କରନ୍ତୁ।',
      },
      {
        id: 'pp-2',
        odia: 'ମୁଁ ଏବେ ଗଣିତ ଅଭ୍ୟାସ କରୁଛି।',
        referenceEn: 'I am practicing mathematics right now.',
        hintEn: 'Pair "I am" with the -ing form "practicing" or "studying".',
        hintOr: '"I am" ସହ "practicing" କିମ୍ବା "studying" ବ୍ୟବହାର କରନ୍ତୁ।',
      },
      {
        id: 'pp-3',
        odia: 'ପିଲାମାନେ ପଡ଼ିଆରେ ଫୁଟବଲ୍ ଖେଳୁଛନ୍ତି।',
        referenceEn: 'The children are playing football on the field.',
        hintEn: '"Children" is plural, so use "are playing".',
        hintOr: '"Children" ବହୁବଚନ, ତେଣୁ "are playing" ବ୍ୟବହାର କରନ୍ତୁ।',
      },
      {
        id: 'pp-4',
        odia: 'ବାହାରେ ଜୋରରେ ବର୍ଷା ହେଉଛି।',
        referenceEn: 'It is raining heavily outside.',
        hintEn: 'Weather sentences start with "It is" + V-ing.',
        hintOr: 'ପାଣିପାଗ ବାକ୍ୟ "It is raining" ରୁ ଆରମ୍ଭ ହୁଏ।',
      },
    ],
  },
  {
    id: 'simple-past',
    order: 3,
    titleEn: 'Simple Past & Past Continuous',
    titleOr: 'ଅତୀତ କାଳ (V2 / was-were)',
    pattern: 'Subject + V2  |  was/were + V-ing',
    levelLabelEn: 'Intermediate',
    levelLabelOr: 'ମଧ୍ୟମ ସ୍ତର',
    prompts: [
      {
        id: 'past-1',
        odia: 'ଗତକାଲି ମୁଁ ବଜାରରୁ ଏକ ବହି କିଣିଲି।',
        referenceEn: 'Yesterday I bought a book from the market.',
        hintEn: 'Past tense of "buy" is "bought".',
        hintOr: '"Buy" ର ଅତୀତ ରୂପ ହେଉଛି "bought"।',
      },
      {
        id: 'past-2',
        odia: 'ଆମେ ଗତ ସପ୍ତାହରେ ପୁରୀ ଯାଇଥିଲୁ।',
        referenceEn: 'We went to Puri last week.',
        hintEn: 'Past tense of "go" is "went".',
        hintOr: '"Go" ର ଅତୀତ ରୂପ ହେଉଛି "went"।',
      },
      {
        id: 'past-3',
        odia: 'ଯେତେବେଳେ ତୁମେ ଫୋନ୍ କଲ, ମୁଁ ପଢ଼ୁଥିଲି।',
        referenceEn: 'When you called, I was studying.',
        hintEn: 'Combine Simple Past ("called") with Past Continuous ("was studying").',
        hintOr: 'ଅତୀତର ଚାଲୁ କାମ ପାଇଁ "was studying" ବ୍ୟବହାର କରନ୍ତୁ।',
      },
    ],
  },
  {
    id: 'future-plans',
    order: 4,
    titleEn: 'Future Tense (Will & Going to)',
    titleOr: 'ଭବିଷ୍ୟତ କାଳ (Will / Going to)',
    pattern: 'Subject + will / am-is-are going to + V1',
    levelLabelEn: 'Intermediate',
    levelLabelOr: 'ମଧ୍ୟମ ସ୍ତର',
    prompts: [
      {
        id: 'fut-1',
        odia: 'ଆସନ୍ତାକାଲି ମୁଁ ଭୁବନେଶ୍ୱର ଯିବି।',
        referenceEn: 'Tomorrow I will go to Bhubaneswar.',
        hintEn: 'Use "will + base verb (go)" for future actions.',
        hintOr: 'ଭବିଷ୍ୟତ ପାଇଁ "will go" ବ୍ୟବହାର କରନ୍ତୁ।',
      },
      {
        id: 'fut-2',
        odia: 'ଆମେ ପରୀକ୍ଷା ପାଇଁ କଠିନ ପରିଶ୍ରମ କରିବୁ।',
        referenceEn: 'We will work hard for the examination.',
        hintEn: 'Use "work hard for the exam".',
        hintOr: '"Work hard for the exam" ବାକ୍ୟାଂଶ ବ୍ୟବହାର କରନ୍ତୁ।',
      },
      {
        id: 'fut-3',
        odia: 'ସେ ଆଜି ସନ୍ଧ୍ୟାରେ ତାଙ୍କ ବନ୍ଧୁଙ୍କୁ ଭେଟିବାକୁ ଯାଉଛନ୍ତି।',
        referenceEn: 'He is going to meet his friend this evening.',
        hintEn: 'For planned intentions, use "is going to meet".',
        hintOr: 'ପୂର୍ବ ଯୋଜନା ପାଇଁ "is going to meet" ବ୍ୟବହାର କରନ୍ତୁ।',
      },
    ],
  },
  {
    id: 'modals',
    order: 5,
    titleEn: 'Modals (Can, Should, Must, May)',
    titleOr: 'ମୋଡାଲ୍ କ୍ରିୟା (Can / Should / Must)',
    pattern: 'Subject + can / should / must / may + V1',
    levelLabelEn: 'Upper Intermediate',
    levelLabelOr: 'ଉଚ୍ଚ ମଧ୍ୟମ',
    prompts: [
      {
        id: 'mod-1',
        odia: 'ଦୟାକରି ମୋତେ ଟିକିଏ ସାହାଯ୍ୟ କରିପାରିବେ କି?',
        referenceEn: 'Could you please help me a little?',
        hintEn: 'Use "Could you please..." or "Can you please..." for polite requests.',
        hintOr: 'ନମ୍ର ଅନୁରୋଧ ପାଇଁ "Could you please..." ବ୍ୟବହାର କରନ୍ତୁ।',
      },
      {
        id: 'mod-2',
        odia: 'ଆମକୁ ପ୍ରତିଦିନ ପର୍ଯ୍ୟାପ୍ତ ପାଣି ପିଇବା ଉଚିତ୍।',
        referenceEn: 'We should drink enough water every day.',
        hintEn: 'Use "should + drink" for healthy advice.',
        hintOr: 'ପରାମର୍ଶ ପାଇଁ "should drink" ବ୍ୟବହାର କରନ୍ତୁ।',
      },
      {
        id: 'mod-3',
        odia: 'ଛାତ୍ରମାନେ ସଡ଼କ ସୁରକ୍ଷା ନିୟମ ମାନିବା ନିହାତି ଜରୁରୀ।',
        referenceEn: 'Students must follow road safety rules.',
        hintEn: 'Use "must + follow" for strong obligation.',
        hintOr: 'ଅତ୍ୟାବଶ୍ୟକ ନିୟମ ପାଇଁ "must follow" ବ୍ୟବହାର କରନ୍ତୁ।',
      },
      {
        id: 'mod-4',
        odia: 'ମୁଁ ଭିତରକୁ ଆସିପାରେ କି, ସାର୍?',
        referenceEn: 'May I come in, sir?',
        hintEn: 'Formal permission starts with "May I...".',
        hintOr: 'ଅନୁମତି ମାଗିବା ପାଇଁ "May I..." ବ୍ୟବହାର କରନ୍ତୁ।',
      },
    ],
  },
  {
    id: 'complex-conditionals',
    order: 6,
    titleEn: 'Complex & Conditional Sentences',
    titleOr: 'ଜଟିଳ ଓ ସର୍ତ୍ତମୂଳକ ବାକ୍ୟ (If / Because)',
    pattern: 'If + Simple Present, Subject + will + V1',
    levelLabelEn: 'Advanced Fluency',
    levelLabelOr: 'ଉନ୍ନତ ସ୍ତର',
    prompts: [
      {
        id: 'cmp-1',
        odia: 'ଯଦି ତୁମେ ମନ ଦେଇ ପଢ଼ିବ, ତେବେ ନିଶ୍ଚୟ ଭଲ ନମ୍ବର ରଖିବ।',
        referenceEn: 'If you study attentively, you will surely get good marks.',
        hintEn: 'First conditional: "If + Simple Present (study)" + "will get".',
        hintOr: '"If" ଅଂଶରେ ବର୍ତ୍ତମାନ କାଳ ("If you study") ଏବଂ ଦ୍ୱିତୀୟ ଅଂଶରେ "will" ରଖନ୍ତୁ।',
      },
      {
        id: 'cmp-2',
        odia: 'ବର୍ଷା ହେଉଥିବାରୁ ଆମେ ବାହାରକୁ ଯାଇପାରିଲୁ ନାହିଁ।',
        referenceEn: 'We could not go outside because it was raining.',
        hintEn: 'Connect cause and effect using "because" and "could not".',
        hintOr: 'କାରଣ ଦର୍ଶାଇବାକୁ "because" ବ୍ୟବହାର କରନ୍ତୁ।',
      },
      {
        id: 'cmp-3',
        odia: 'ଯଦିଓ ପ୍ରଶ୍ନଟି କଷ୍ଟକର ଥିଲା, ମୁଁ ଏହାକୁ ସମାଧାନ କରିଦେଲି।',
        referenceEn: 'Although the question was difficult, I solved it.',
        hintEn: 'Use "Although..." (without adding "but" in the second clause).',
        hintOr: '"Although" ସହ ଦ୍ୱିତୀୟ ଅଂଶରେ "but" ଲଗାନ୍ତୁ ନାହିଁ।',
      },
    ],
  },
];

const SPEAKING_SCENARIOS: SpeakingScenario[] = [
  {
    id: 'railway-station',
    titleEn: 'At a Railway Station',
    titleOr: 'ରେଳ ଷ୍ଟେସନ୍ ଟିକେଟ୍ କାଉଣ୍ଟର୍',
    settingEn: 'Booking a train ticket from Cuttack to Puri and asking about platform & departure time.',
    settingOr: 'କଟକରୁ ପୁରୀ ଯିବା ପାଇଁ ଟ୍ରେନ୍ ଟିକେଟ୍ କାଟିବା ଏବଂ ପ୍ଲାଟଫର୍ମ ଓ ସମୟ ପଚାରିବା।',
    aiRole: 'Railway Ticket Clerk',
    studentRole: 'Passenger',
    openingEn: 'Good morning! Welcome to the ticket counter. How may I help you today?',
    openingOr: 'ଶୁଭ ସକାଳ! ଟିକେଟ୍ କାଉଣ୍ଟରକୁ ସ୍ୱାଗତ। ଆଜି ମୁଁ ଆପଣଙ୍କୁ କିପରି ସାହାଯ୍ୟ କରିପାରିବି?',
    starterReplies: [
      {
        english: 'Good morning! I need two tickets to Puri, please.',
        odia: 'ଶୁଭ ସକାଳ! ଦୟାକରି ମୋତେ ପୁରୀ ପାଇଁ ଦୁଇଟି ଟିକେଟ୍ ଦିଅନ୍ତୁ।',
      },
      {
        english: 'Excuse me, when is the next train to Bhubaneswar?',
        odia: 'କ୍ଷମା କରିବେ, ଭୁବନେଶ୍ୱର ଯିବା ପାଇଁ ପରବର୍ତ୍ତୀ ଟ୍ରେନ୍ କେତେବେଳେ ଅଛି?',
      },
    ],
    icon: TrainFront,
  },
  {
    id: 'ordering-food',
    titleEn: 'Ordering Food at a Restaurant',
    titleOr: 'ରେଷ୍ଟୁରାଣ୍ଟରେ ଖାଦ୍ୟ ଅର୍ଡର୍ କରିବା',
    settingEn: 'Ordering a meal, asking for less spicy food, and requesting the bill politely.',
    settingOr: 'ଖାଦ୍ୟ ଅର୍ଡର୍ କରିବା, କମ୍ ରାଗ ମାଗିବା ଏବଂ ବିଲ୍ ଆଣିବାକୁ କହିବା।',
    aiRole: 'Restaurant Waiter',
    studentRole: 'Customer',
    openingEn: 'Hello and welcome! Here is the menu. Would you like to start with water or order your meal right away?',
    openingOr: 'ନମସ୍କାର ଓ ସ୍ୱାଗତ! ଏଇଠି ମେନୁ ଅଛି। ଆପଣ ପ୍ରଥମେ ପାଣି ନେବେ ନା ସିଧାସଳଖ ଖାଦ୍ୟ ଅର୍ଡର୍ କରିବେ?',
    starterReplies: [
      {
        english: 'Please bring a bottle of water and one vegetable thali.',
        odia: 'ଦୟାକରି ଗୋଟିଏ ପାଣି ବୋତଲ ଏବଂ ଗୋଟିଏ ଭେଜ୍ ଥାଳି ଆଣନ୍ତୁ।',
      },
      {
        english: 'Could you please make the curry less spicy?',
        odia: 'ଦୟାକରି ତରକାରୀଟି ଟିକେ କମ୍ ରାଗ କରିପାରିବେ କି?',
      },
    ],
    icon: UtensilsCrossed,
  },
  {
    id: 'visiting-doctor',
    titleEn: 'Visiting a Doctor',
    titleOr: 'ଡାକ୍ତରଙ୍କ ପାଖକୁ ଯିବା',
    settingEn: 'Explaining fever, cough, or headache symptoms and asking how to take the prescribed medicine.',
    settingOr: 'ଜ୍ୱର, କାଶ କିମ୍ବା ମୁଣ୍ଡବିନ୍ଧା ବିଷୟରେ କହିବା ଏବଂ ଔଷଧ ଖାଇବା ନିୟମ ପଚାରିବା।',
    aiRole: 'Clinic Doctor',
    studentRole: 'Patient',
    openingEn: 'Please have a seat. What seems to be troubling you today, and since when have you felt unwell?',
    openingOr: 'ଦୟାକରି ବସନ୍ତୁ। ଆଜି ଆପଣଙ୍କର କ’ଣ ଅସୁବିଧା ହେଉଛି, ଏବଂ କେବେଠାରୁ ଦେହ ଖରାପ ଲାଗୁଛି?',
    starterReplies: [
      {
        english: 'Doctor, I have had a mild fever and cough since yesterday evening.',
        odia: 'ଡାକ୍ତର ବାବୁ, ଗତକାଲି ସନ୍ଧ୍ୟାରୁ ମୋତେ ହାଲୁକା ଜ୍ୱର ଓ କାଶ ହେଉଛି।',
      },
      {
        english: 'I have a severe headache and body pain since this morning.',
        odia: 'ଆଜି ସକାଳୁ ମୋର ପ୍ରବଳ ମୁଣ୍ଡବିନ୍ଧା ଓ ଦେହ ଦରଜ ହେଉଛି।',
      },
    ],
    icon: Stethoscope,
  },
  {
    id: 'asking-directions',
    titleEn: 'Asking for Directions',
    titleOr: 'ରାସ୍ତା ପଚାରିବା',
    settingEn: 'Politely asking a local resident how to reach the nearest bus stand or public library.',
    settingOr: 'ନିକଟତମ ବସ୍ ଷ୍ଟାଣ୍ଡ କିମ୍ବା ଲାଇବ୍ରେରୀକୁ ଯିବା ରାସ୍ତା ନମ୍ର ଭାବେ ପଚାରିବା।',
    aiRole: 'Helpful Local Resident',
    studentRole: 'Visitor',
    openingEn: 'Yes, hello! You look like you are looking for a place nearby. Can I help you find your way?',
    openingOr: 'ହଁ ନମସ୍କାର! ଆପଣ ବୋଧହୁଏ ପାଖରେ କୌଣସି ସ୍ଥାନ ଖୋଜୁଛନ୍ତି। ରାସ୍ତା ଦେଖାଇବାରେ ସାହାଯ୍ୟ କରିପାରିବି କି?',
    starterReplies: [
      {
        english: 'Excuse me, could you tell me the way to the main bus stand?',
        odia: 'କ୍ଷମା କରିବେ, ମୁଖ୍ୟ ବସ୍ ଷ୍ଟାଣ୍ଡକୁ ଯିବା ରାସ୍ତା ଟିକେ କହିପାରିବେ କି?',
      },
      {
        english: 'How far is the district library from here on foot?',
        odia: 'ଏଠାରୁ ଚାଲିକି ଗଲେ ଜିଲ୍ଲା ଲାଇବ୍ରେରୀ କେତେ ଦୂର ହେବ?',
      },
    ],
    icon: MapPin,
  },
  {
    id: 'scholarship-interview',
    titleEn: 'Student Scholarship Interview',
    titleOr: 'ଛାତ୍ରବୃତ୍ତି ସାକ୍ଷାତକାର (Interview)',
    settingEn: 'Introducing yourself confidently, sharing your favorite subject, and explaining your career goal.',
    settingOr: 'ନିଜ ପରିଚୟ ଦେବା, ପ୍ରିୟ ବିଷୟ କହିବା ଏବଂ ଭବିଷ୍ୟତ ଲକ୍ଷ୍ୟ ବର୍ଣ୍ଣନା କରିବା।',
    aiRole: 'Scholarship Panel Teacher',
    studentRole: 'Student Applicant',
    openingEn: 'Good morning! Please sit down and tell me a little about yourself, your school, and your favorite subject.',
    openingOr: 'ଶୁଭ ସକାଳ! ଦୟାକରି ବସନ୍ତୁ ଏବଂ ନିଜ ବିଷୟରେ, ନିଜ ବିଦ୍ୟାଳୟ ଓ ପ୍ରିୟ ବିଷୟ ବିଷୟରେ ଟିକେ କୁହନ୍ତୁ।',
    starterReplies: [
      {
        english: 'Good morning sir. I am a Class 10 student and my favorite subject is Science.',
        odia: 'ଶୁଭ ସକାଳ ସାର୍। ମୁଁ ଦଶମ ଶ୍ରେଣୀର ଛାତ୍ର ଏବଂ ମୋର ପ୍ରିୟ ବିଷୟ ହେଉଛି ବିଜ୍ଞାନ।',
      },
      {
        english: 'Thank you for this opportunity. I enjoy solving mathematics problems and want to become an engineer.',
        odia: 'ଏହି ସୁଯୋଗ ପାଇଁ ଧନ୍ୟବାଦ। ମୋତେ ଗଣିତ ସମାଧାନ କରିବାକୁ ଭଲ ଲାଗେ ଏବଂ ମୁଁ ଇଞ୍ଜିନିୟର୍ ହେବାକୁ ଚାହେଁ।',
      },
    ],
    icon: GraduationCap,
  },
  {
    id: 'bank-counter',
    titleEn: 'At a Bank / Post Office',
    titleOr: 'ବ୍ୟାଙ୍କ୍ କିମ୍ବା ଡାକଘର କାଉଣ୍ଟର୍',
    settingEn: 'Asking to update a passbook or open a student savings account for scholarship transfers.',
    settingOr: 'ଛାତ୍ରବୃତ୍ତି ପାଇଁ ପାସବୁକ୍ ଅପଡେଟ୍ କରିବା କିମ୍ବା ନୂଆ ସେଭିଂସ୍ ଆକାଉଣ୍ଟ୍ ଖୋଲିବା।',
    aiRole: 'Bank Helpdesk Officer',
    studentRole: 'Student Customer',
    openingEn: 'Good afternoon! Welcome to the helpdesk. Are you here for a passbook update or to open a new account?',
    openingOr: 'ଶୁଭ ଅପରାହ୍ନ! ହେଲ୍ପଡେସ୍କକୁ ସ୍ୱାଗତ। ଆପଣ ପାସବୁକ୍ ଅପଡେଟ୍ କରିବାକୁ ନା ନୂଆ ଆକାଉଣ୍ଟ୍ ଖୋଲିବାକୁ ଆସିଛନ୍ତି?',
    starterReplies: [
      {
        english: 'Good afternoon. I would like to open a student savings account for my scholarship.',
        odia: 'ଶୁଭ ଅପରାହ୍ନ। ମୋର ଛାତ୍ରବୃତ୍ତି ପାଇଁ ମୁଁ ଗୋଟିଏ ଛାତ୍ର ସେଭିଂସ୍ ଆକାଉଣ୍ଟ୍ ଖୋଲିବାକୁ ଚାହୁଁଛି।',
      },
      {
        english: 'Could you please tell me which documents I need for KYC verification?',
        odia: 'ଦୟାକରି କହିବେ କି KYC ଯାଞ୍ଚ ପାଇଁ ମୋତେ କେଉଁ କାଗଜପତ୍ର ଦରକାର?',
      },
    ],
    icon: Landmark,
  },
];

export function EnglishSpeakingTutor({ lang }: EnglishSpeakingTutorProps) {
  const isOr = lang === 'or';

  const [mode, setMode] = useState<'translation' | 'scenarios'>('translation');

  // ============================================================================
  // MODE 1: STRUCTURED SENTENCE TRANSLATION PROGRESSION
  // ============================================================================
  const [stageIdx, setStageIdx] = useState(0);
  const [promptIdx, setPromptIdx] = useState(0);
  const [studentInput, setStudentInput] = useState('');
  const [usedVoiceForAnswer, setUsedVoiceForAnswer] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [evalResult, setEvalResult] = useState<EnglishTranslationEvaluation | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [completedScores, setCompletedScores] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_ENGLISH_PROGRESS);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });

  // ============================================================================
  // MODE 2: SITUATIONAL SPEAKING SCENARIOS (ROLE-PLAY)
  // ============================================================================
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(SPEAKING_SCENARIOS[0].id);
  const activeScenario =
    SPEAKING_SCENARIOS.find((s) => s.id === selectedScenarioId) ?? SPEAKING_SCENARIOS[0];
  const [rpMessages, setRpMessages] = useState<RoleplayMessage[]>(() => [
    {
      id: 'opening-0',
      role: 'ai',
      text: SPEAKING_SCENARIOS[0].openingEn,
      odiaMeaning: SPEAKING_SCENARIOS[0].openingOr,
    },
  ]);
  const [rpInput, setRpInput] = useState('');
  const [rpUsedVoice, setRpUsedVoice] = useState(false);
  const [rpSuggestions, setRpSuggestions] = useState<EnglishRoleplaySuggestedReply[]>(
    SPEAKING_SCENARIOS[0].starterReplies
  );
  const [rpSending, setRpSending] = useState(false);
  const [rpComplete, setRpComplete] = useState(false);
  const [rpError, setRpError] = useState<string | null>(null);
  const [showOdiaSubtitles, setShowOdiaSubtitles] = useState(true);

  // Voice Recognition state (shared cleanly between both modes)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [listeningTarget, setListeningTarget] = useState<'translation' | 'roleplay' | null>(null);
  const [micUnsupportedNotice, setMicUnsupportedNotice] = useState<string | null>(null);

  const activeStage = GRAMMAR_STAGES[stageIdx] ?? GRAMMAR_STAGES[0];
  const activePrompt = activeStage.prompts[promptIdx] ?? activeStage.prompts[0];

  useEffect(() => {
    return () => {
      stopSpeaking();
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const stopVoiceCapture = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setListeningTarget(null);
  };

  const startEnglishVoiceCapture = (target: 'translation' | 'roleplay') => {
    setMicUnsupportedNotice(null);
    if (listeningTarget === target) {
      stopVoiceCapture();
      return;
    }

    stopSpeaking();
    stopVoiceCapture();

    const recognition = createSpeechRecognition('en');
    if (!recognition) {
      setMicUnsupportedNotice(
        isOr
          ? 'ଏହି ବ୍ରାଉଜରରେ ମାଇକ୍ରୋଫୋନ୍ ଭଏସ୍ ଇନପୁଟ୍ ଉପଲବ୍ଧ ନାହିଁ। ଦୟାକରି ତଳେ ଇଂରାଜୀରେ ଟାଇପ୍ କରନ୍ତୁ।'
          : 'Browser voice recognition is not available on this device. Please type your English response below.'
      );
      return;
    }

    recognition.lang = 'en-IN';
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      let combined = '';
      for (let i = 0; i < event.results.length; i++) {
        const piece = event.results[i]?.[0]?.transcript || '';
        combined += (combined ? ' ' : '') + piece;
      }
      const cleaned = combined.trim();
      if (!cleaned) return;
      if (target === 'translation') {
        setStudentInput(cleaned);
        setUsedVoiceForAnswer(true);
      } else {
        setRpInput(cleaned);
        setRpUsedVoice(true);
      }
    };

    recognition.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setMicUnsupportedNotice(
          isOr
            ? 'ମାଇକ୍ରୋଫୋନ୍ ଅନୁମତି ଦିଆଯାଇନାହିଁ। ଦୟାକରି ବ୍ରାଉଜର୍ ସେଟିଂରେ ମାଇକ୍ ଅନୁମତି ଦିଅନ୍ତୁ କିମ୍ବା ଟାଇପ୍ କରନ୍ତୁ।'
            : 'Microphone permission was denied. Allow mic access in browser settings or type your response.'
        );
      }
      setListeningTarget(null);
      recognitionRef.current = null;
    };

    recognition.onend = () => {
      setListeningTarget(null);
      recognitionRef.current = null;
    };

    try {
      recognitionRef.current = recognition;
      setListeningTarget(target);
      recognition.start();
    } catch {
      setListeningTarget(null);
      recognitionRef.current = null;
    }
  };

  const speakPhrase = (text: string, targetLang: Language, rate = 1) => {
    stopVoiceCapture();
    speakText(text, targetLang, { playbackRate: rate });
  };

  // Evaluate Translation Attempt
  const handleEvaluateTranslation = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!studentInput.trim() || evaluating) return;
    stopVoiceCapture();
    stopSpeaking();
    setEvaluating(true);
    setEvalError(null);

    try {
      const resp = await fetch('/api/learner/english-translate-eval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          odiaSentence: activePrompt.odia,
          grammarStage: `${activeStage.titleEn} (${activeStage.levelLabelEn})`,
          grammarPattern: activeStage.pattern,
          referenceEnglish: activePrompt.referenceEn,
          studentAnswer: studentInput.trim(),
          usedVoiceInput: usedVoiceForAnswer,
          lang,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not evaluate translation.');
      const parsed = data as EnglishTranslationEvaluation;
      setEvalResult(parsed);

      // Save best score for progression tracking
      setCompletedScores((prev) => {
        const best = Math.max(prev[activePrompt.id] ?? 0, parsed.overallScore);
        const updated = { ...prev, [activePrompt.id]: best };
        try {
          localStorage.setItem(STORAGE_KEY_ENGLISH_PROGRESS, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
    } catch (err) {
      setEvalError(
        err instanceof Error
          ? err.message
          : isOr
          ? 'ମୂଲ୍ୟାଙ୍କନ ହୋଇପାରିଲା ନାହିଁ।'
          : 'Evaluation failed.'
      );
    } finally {
      setEvaluating(false);
    }
  };

  const handleSelectStage = (nextStageIdx: number) => {
    stopVoiceCapture();
    stopSpeaking();
    setStageIdx(nextStageIdx);
    setPromptIdx(0);
    setStudentInput('');
    setUsedVoiceForAnswer(false);
    setShowHint(false);
    setEvalResult(null);
    setEvalError(null);
  };

  const handleSelectPrompt = (nextPromptIdx: number) => {
    stopVoiceCapture();
    stopSpeaking();
    setPromptIdx(nextPromptIdx);
    setStudentInput('');
    setUsedVoiceForAnswer(false);
    setShowHint(false);
    setEvalResult(null);
    setEvalError(null);
  };

  const handleNextSentence = () => {
    if (promptIdx + 1 < activeStage.prompts.length) {
      handleSelectPrompt(promptIdx + 1);
    } else if (stageIdx + 1 < GRAMMAR_STAGES.length) {
      handleSelectStage(stageIdx + 1);
    }
  };

  // Switch Roleplay Scenario
  const handlePickScenario = (scenario: SpeakingScenario) => {
    stopVoiceCapture();
    stopSpeaking();
    setSelectedScenarioId(scenario.id);
    setRpMessages([
      {
        id: `opening-${scenario.id}-${Date.now()}`,
        role: 'ai',
        text: scenario.openingEn,
        odiaMeaning: scenario.openingOr,
      },
    ]);
    setRpSuggestions(scenario.starterReplies);
    setRpInput('');
    setRpUsedVoice(false);
    setRpComplete(false);
    setRpError(null);
  };

  // Send Roleplay Turn
  const handleSendRoleplay = async (overrideText?: string, wasVoice = rpUsedVoice) => {
    const messageToSend = (overrideText ?? rpInput).trim();
    if (!messageToSend || rpSending) return;
    stopVoiceCapture();
    stopSpeaking();

    const studentMsgId = `st-${Date.now()}`;
    const priorHistory = rpMessages.map((m) => ({ role: m.role, text: m.text }));
    setRpMessages((prev) => [...prev, { id: studentMsgId, role: 'student', text: messageToSend }]);
    setRpInput('');
    setRpUsedVoice(false);
    setRpSending(true);
    setRpError(null);

    try {
      const resp = await fetch('/api/learner/english-roleplay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioTitle: activeScenario.titleEn,
          aiRole: activeScenario.aiRole,
          studentRole: activeScenario.studentRole,
          setting: activeScenario.settingEn,
          history: priorHistory,
          studentMessage: messageToSend,
          usedVoiceInput: wasVoice,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not continue conversation.');
      const parsed = data as EnglishRoleplayResponse;

      setRpMessages((prev) => [
        ...prev.map((m) => (m.id === studentMsgId ? { ...m, coaching: parsed.coaching } : m)),
        {
          id: `ai-${Date.now()}`,
          role: 'ai',
          text: parsed.characterReply,
          odiaMeaning: parsed.characterReplyOdia,
        },
      ]);
      setRpSuggestions(parsed.suggestedReplies);
      setRpComplete(parsed.conversationComplete);

      // Speak character's natural English response aloud automatically
      speakText(parsed.characterReply, 'en', { playbackRate: 0.96 });
    } catch (err) {
      setRpError(
        err instanceof Error
          ? err.message
          : isOr
          ? 'କଥୋପକଥନ ଆଗକୁ ବଢ଼ିପାରିଲା ନାହିଁ।'
          : 'Could not get role-play reply.'
      );
    } finally {
      setRpSending(false);
    }
  };

  const totalPromptsCount = GRAMMAR_STAGES.reduce((acc, s) => acc + s.prompts.length, 0);
  const completedCount = Object.values(completedScores).filter((sc) => sc >= 60).length;

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-950">
              {isOr
                ? 'ଇଂରାଜୀ କଥୋପକଥନ ଓ ଅନୁବାଦ ଶିକ୍ଷକ'
                : 'English Speaking & Translation Tutor'}
            </h2>
            <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
              {isOr
                ? 'ସରଳ ଓଡ଼ିଆ ବାକ୍ୟରୁ ଜଟିଳ ଇଂରାଜୀ ବ୍ୟାକରଣ ପର୍ଯ୍ୟନ୍ତ କ୍ରମିକ ଅଭ୍ୟାସ କରନ୍ତୁ, ମାଇକ୍‌ରେ କହି ଉଚ୍ଚାରଣ ଓ ବ୍ୟାକରଣ ତୁରନ୍ତ ଯାଞ୍ଚ କରନ୍ତୁ, ଏବଂ ଦୈନନ୍ଦିନ ପରିସ୍ଥିତିରେ ଇଂରାଜୀ କଥାବାର୍ତ୍ତା ଶିଖନ୍ତୁ।'
                : 'Master spoken English step-by-step from Simple Present to Modals & Complex sentences by translating Odia prompts aloud, with instant AI grammar/pronunciation feedback and real-world speaking role-plays.'}
            </p>
          </div>

          <p className="text-xs font-bold text-emerald-900 font-mono-tabular whitespace-nowrap shrink-0">
            {isOr
              ? `ଅଭ୍ୟାସ ସମ୍ପୂର୍ଣ୍ଣ: ${completedCount} / ${totalPromptsCount}`
              : `Completed: ${completedCount} / ${totalPromptsCount} sentences`}
          </p>
        </div>

        {/* Two Primary Learning Modes */}
        <div
          role="tablist"
          className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 rounded-xl bg-slate-100 border border-slate-200"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'translation'}
            onClick={() => {
              stopVoiceCapture();
              stopSpeaking();
              setMode('translation');
            }}
            className={`flex items-center justify-center sm:justify-start gap-3 px-4 py-3 rounded-lg text-left transition-colors cursor-pointer min-h-[52px] ${
              mode === 'translation'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white hover:text-slate-950'
            }`}
          >
            <BookOpen className="w-5 h-5 shrink-0" />
            <span className="min-w-0">
              <span className="block text-sm font-bold whitespace-nowrap truncate">
                {isOr ? '୧. ଓଡ଼ିଆରୁ ଇଂରାଜୀ ଅନୁବାଦ ପଥ' : '1. Translation Progression Path'}
              </span>
              <span
                className={`block text-xs truncate ${
                  mode === 'translation' ? 'text-emerald-100' : 'text-slate-500'
                }`}
              >
                {isOr
                  ? 'Simple Present ରୁ Modals ଓ Complex ବାକ୍ୟ'
                  : '6 stages: Simple Present → Progressive → Modals → Complex'}
              </span>
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'scenarios'}
            onClick={() => {
              stopVoiceCapture();
              stopSpeaking();
              setMode('scenarios');
            }}
            className={`flex items-center justify-center sm:justify-start gap-3 px-4 py-3 rounded-lg text-left transition-colors cursor-pointer min-h-[52px] ${
              mode === 'scenarios'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white hover:text-slate-950'
            }`}
          >
            <MessagesSquare className="w-5 h-5 shrink-0" />
            <span className="min-w-0">
              <span className="block text-sm font-bold whitespace-nowrap truncate">
                {isOr ? '୨. ବାସ୍ତବ ପରିସ୍ଥିତି କଥୋପକଥନ (Role-Play)' : '2. Situational Speaking Scenarios'}
              </span>
              <span
                className={`block text-xs truncate ${
                  mode === 'scenarios' ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {isOr
                  ? 'ରେଳ ଷ୍ଟେସନ୍, ରେଷ୍ଟୁରାଣ୍ଟ, ଡାକ୍ତର, ବ୍ୟାଙ୍କ୍ ଓ ଇଣ୍ଟରଭ୍ୟୁ'
                  : 'Railway station, restaurant, doctor, directions, interview & bank'}
              </span>
            </span>
          </button>
        </div>

        {micUnsupportedNotice && (
          <div
            role="status"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs sm:text-sm font-medium text-amber-950 flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>{micUnsupportedNotice}</span>
          </div>
        )}
      </section>

      {/* ================================================================== */}
      {/* MODE 1: SENTENCE TRANSLATION PROGRESSION + VOICE AI FEEDBACK LOOP  */}
      {/* ================================================================== */}
      {mode === 'translation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Rail: 6-Stage Grammar Progression Path */}
          <aside className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="pb-2 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-950">
                {isOr ? 'କ୍ରମିକ ବ୍ୟାକରଣ ଶିକ୍ଷା ପଥ (୬ ସ୍ତର)' : 'Structured Learning Path (6 Stages)'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOr ? 'ସରଳରୁ ଜଟିଳ ବାକ୍ୟ ଗଠନ' : 'Progress from simple to complex grammar'}
              </p>
            </div>

            <div className="space-y-2">
              {GRAMMAR_STAGES.map((stage, idx) => {
                const isSelected = idx === stageIdx;
                const stageDone = stage.prompts.filter(
                  (p) => (completedScores[p.id] ?? 0) >= 60
                ).length;
                const isMastered = stageDone === stage.prompts.length;

                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => handleSelectStage(idx)}
                    className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer space-y-1 ${
                      isSelected
                        ? 'border-emerald-700 bg-emerald-50/80'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono-tabular font-bold text-emerald-800">
                        {isOr ? `ସ୍ତର ${stage.order}` : `Stage 0${stage.order}`} ·{' '}
                        {isOr ? stage.levelLabelOr : stage.levelLabelEn}
                      </span>
                      <span className="text-xs font-mono-tabular font-semibold text-slate-600 inline-flex items-center gap-1">
                        {isMastered && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />}
                        {stageDone}/{stage.prompts.length}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-950">
                      {isOr ? stage.titleOr : stage.titleEn}
                    </p>
                    <p className="text-xs font-mono-tabular text-slate-500 truncate">
                      {stage.pattern}
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Stage: Active Odia Prompt, Voice Recorder & Instant AI Evaluation */}
          <div className="lg:col-span-8 space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 space-y-6">
              {/* Stage Header & Sentence Selector */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-xs font-bold text-emerald-800 font-mono-tabular">
                    {isOr ? `ସ୍ତର ${activeStage.order}` : `Stage 0${activeStage.order}`} ·{' '}
                    {activeStage.pattern}
                  </p>
                  <h3 className="text-lg sm:text-xl font-bold text-slate-950 mt-0.5">
                    {isOr ? activeStage.titleOr : activeStage.titleEn}
                  </h3>
                </div>

                {/* Sentence Step Buttons */}
                <div className="flex items-center gap-1.5">
                  {activeStage.prompts.map((p, idx) => {
                    const done = (completedScores[p.id] ?? 0) >= 60;
                    const active = idx === promptIdx;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectPrompt(idx)}
                        className={`w-9 h-9 rounded-lg text-xs font-bold font-mono-tabular cursor-pointer transition-colors border ${
                          active
                            ? 'bg-emerald-800 text-white border-emerald-900'
                            : done
                            ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Odia Task Card */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-600">
                    {isOr
                      ? 'ଏହି ଓଡ଼ିଆ ବାକ୍ୟକୁ ଇଂରାଜୀରେ କୁହନ୍ତୁ କିମ୍ବା ଲେଖନ୍ତୁ:'
                      : 'Translate this Odia sentence into spoken or written English:'}
                  </p>
                  <button
                    type="button"
                    onClick={() => speakPhrase(activePrompt.odia, 'or', 0.95)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer min-h-[36px] whitespace-nowrap"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{isOr ? 'ଓଡ଼ିଆରେ ଶୁଣନ୍ତୁ' : 'Listen in Odia'}</span>
                  </button>
                </div>

                <p className="text-xl sm:text-2xl font-bold text-slate-950 leading-snug">
                  “{activePrompt.odia}”
                </p>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="text-xs font-bold text-indigo-800 hover:underline cursor-pointer"
                  >
                    {showHint
                      ? isOr
                        ? 'ବ୍ୟାକରଣ ସଂକେତ ଲୁଚାନ୍ତୁ'
                        : 'Hide grammar hint'
                      : isOr
                      ? 'ବ୍ୟାକରଣ ସଂକେତ ଦେଖନ୍ତୁ (Hint)'
                      : 'Show grammar structure hint'}
                  </button>
                  {showHint && (
                    <p className="mt-2 text-xs sm:text-sm text-indigo-950 bg-indigo-50 border border-indigo-200 rounded-lg px-3.5 py-2.5 leading-relaxed">
                      {isOr ? activePrompt.hintOr : activePrompt.hintEn}
                    </p>
                  )}
                </div>
              </div>

              {/* Voice Input & Text Form */}
              <form onSubmit={handleEvaluateTranslation} className="space-y-4">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={() => startEnglishVoiceCapture('translation')}
                    className={`inline-flex items-center justify-center gap-2.5 rounded-xl px-5 py-3.5 text-sm font-bold cursor-pointer min-h-[52px] whitespace-nowrap transition-colors ${
                      listeningTarget === 'translation'
                        ? 'bg-red-700 text-white hover:bg-red-800 ring-4 ring-red-200'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    {listeningTarget === 'translation' ? (
                      <>
                        <MicOff className="w-5 h-5 shrink-0" />
                        <span>{isOr ? 'ଶୁଣୁଛି... ବନ୍ଦ କରିବାକୁ କ୍ଲିକ୍' : 'Listening... Tap to Stop'}</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-5 h-5 shrink-0" />
                        <span>{isOr ? 'ଇଂରାଜୀରେ କୁହନ୍ତୁ (Speak)' : 'Speak Your Translation'}</span>
                      </>
                    )}
                  </button>

                  <p className="text-xs text-slate-500">
                    {listeningTarget === 'translation'
                      ? isOr
                        ? 'ସ୍ପଷ୍ଟ ଭାବେ ଇଂରାଜୀରେ କୁହନ୍ତୁ — ଆପଣଙ୍କ କଥା ତଳେ ଲେଖାହେବ।'
                        : 'Speak clearly in English — your words will appear below in real time.'
                      : isOr
                      ? 'ମାଇକ୍‌ରେ କୁହନ୍ତୁ କିମ୍ବା ତଳେ ନିଜେ ଇଂରାଜୀରେ ଟାଇପ୍ କରନ୍ତୁ।'
                      : 'Tap the microphone to speak in English (en-IN) or type directly below.'}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                    <label htmlFor="english-translation-input">
                      {isOr ? 'ଆପଣଙ୍କ ଇଂରାଜୀ ଅନୁବାଦ' : 'Your English Translation'}
                    </label>
                    {usedVoiceForAnswer && (
                      <span className="text-emerald-800 font-bold">
                        {isOr ? 'ଭଏସ୍ ଇନପୁଟ୍ କ୍ୟାପଚର୍ ହୋଇଛି' : 'Captured via voice'}
                      </span>
                    )}
                  </div>
                  <textarea
                    id="english-translation-input"
                    rows={2}
                    value={studentInput}
                    onChange={(e) => {
                      setStudentInput(e.target.value);
                      setUsedVoiceForAnswer(false);
                    }}
                    placeholder={
                      isOr
                        ? 'ଏଠାରେ ଇଂରାଜୀ ଅନୁବାଦ ଲେଖନ୍ତୁ କିମ୍ବା ଉପରେ ମାଇକ୍ ବଟନ୍ ଦବାନ୍ତୁ...'
                        : 'Type your English translation here or tap "Speak Your Translation" above...'
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-950 leading-relaxed"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="submit"
                    disabled={evaluating || !studentInput.trim()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-6 py-3.5 text-sm sm:text-base font-bold hover:bg-emerald-900 disabled:opacity-50 cursor-pointer min-h-[48px] whitespace-nowrap"
                  >
                    {evaluating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>
                          {isOr ? 'ବ୍ୟାକରଣ ଓ ଉଚ୍ଚାରଣ ଯାଞ୍ଚ ହେଉଛି...' : 'Evaluating grammar & pronunciation...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>{isOr ? 'ଅନୁବାଦ ଯାଞ୍ଚ କରନ୍ତୁ' : 'Check My Translation'}</span>
                      </>
                    )}
                  </button>

                  {studentInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setStudentInput('');
                        setUsedVoiceForAnswer(false);
                        setEvalResult(null);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-950 px-3 py-2 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ପୁଣି ଲେଖନ୍ତୁ' : 'Clear & Retry'}</span>
                    </button>
                  )}
                </div>
              </form>

              {evalError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
                >
                  {evalError}
                </div>
              )}
            </div>

            {/* Instant AI Corrective Feedback Card */}
            {evalResult && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
                {/* Score Summary Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-slate-500">
                      {isOr ? 'AI ମୂଲ୍ୟାଙ୍କନ ଫଳାଫଳ' : 'AI Speaking & Grammar Evaluation'}
                    </p>
                    <div className="flex items-baseline gap-3">
                      <span className="text-3xl font-extrabold text-slate-950 font-mono-tabular">
                        {evalResult.overallScore} / 100
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          evalResult.verdict === 'EXCELLENT'
                            ? 'text-emerald-800'
                            : evalResult.verdict === 'GOOD'
                            ? 'text-amber-800'
                            : 'text-red-700'
                        }`}
                      >
                        {evalResult.verdict === 'EXCELLENT'
                          ? isOr
                            ? 'ଉତ୍କୃଷ୍ଟ · ସଠିକ୍ ଅନୁବାଦ'
                            : 'EXCELLENT · Natural & Accurate'
                          : evalResult.verdict === 'GOOD'
                          ? isOr
                            ? 'ଭଲ ଚେଷ୍ଟା · ସାମାନ୍ୟ ସୁଧାର ଦରକାର'
                            : 'GOOD · Minor Polish Needed'
                          : isOr
                          ? 'ଅଧିକ ଅଭ୍ୟାସ ଆବଶ୍ୟକ'
                          : 'NEEDS PRACTICE · Review Pattern'}
                      </span>
                    </div>
                  </div>

                  {/* Grammar vs Pronunciation Mini Bars */}
                  <div className="grid grid-cols-2 gap-4 min-w-[230px]">
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold text-slate-700 font-mono-tabular">
                        <span>{isOr ? 'ବ୍ୟାକରଣ' : 'Grammar'}</span>
                        <span>{evalResult.grammarScore}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-emerald-700 rounded-full"
                          style={{ width: `${evalResult.grammarScore}%` }}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold text-slate-700 font-mono-tabular">
                        <span>{isOr ? 'ଉଚ୍ଚାରଣ' : 'Fluency'}</span>
                        <span>{evalResult.pronunciationFluencyScore}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-indigo-700 rounded-full"
                          style={{ width: `${evalResult.pronunciationFluencyScore}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Ideal English Translation + Listen Slow / Normal */}
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-emerald-900">
                      {isOr ? 'ସଠିକ୍ ଆଦର୍ଶ ଇଂରାଜୀ ବାକ୍ୟ (Ideal Translation)' : 'Ideal English Translation'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => speakPhrase(evalResult.idealTranslation, 'en', 0.78)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 cursor-pointer min-h-[36px] whitespace-nowrap"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{isOr ? 'ଧୀରେ ଶୁଣନ୍ତୁ (0.8×)' : 'Slow (0.8×)'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => speakPhrase(evalResult.idealTranslation, 'en', 1)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-900 cursor-pointer min-h-[36px] whitespace-nowrap"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{isOr ? 'ସ୍ପଷ୍ଟ ଉଚ୍ଚାରଣ ଶୁଣନ୍ତୁ' : 'Listen & Repeat'}</span>
                      </button>
                    </div>
                  </div>
                  <p className="text-lg sm:text-xl font-bold text-slate-950">
                    “{evalResult.idealTranslation}”
                  </p>
                  {evalResult.alternativeTranslations.length > 0 && (
                    <p className="text-xs text-slate-700">
                      <strong className="text-slate-900">
                        {isOr ? 'ଅନ୍ୟ ସଠିକ୍ ରୂପ: ' : 'Also natural: '}
                      </strong>
                      {evalResult.alternativeTranslations.join('  ·  ')}
                    </p>
                  )}
                </div>

                {/* Detailed Grammar & Pronunciation Coaching */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                    <p className="text-xs font-bold text-slate-900">
                      {isOr ? 'ବ୍ୟାକରଣ ସୁଧାର (Grammar Accuracy)' : 'Grammar Correction'}
                    </p>
                    <p className="text-sm text-slate-800 leading-relaxed">
                      {evalResult.grammarFeedback}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                    <p className="text-xs font-bold text-slate-900">
                      {isOr ? 'ଉଚ୍ଚାରଣ ପରାମର୍ଶ (Pronunciation Guide)' : 'Pronunciation & Fluency Coaching'}
                    </p>
                    <p className="text-sm text-slate-800 leading-relaxed">
                      {evalResult.pronunciationCoaching}
                    </p>
                  </div>
                </div>

                {/* Odia Explanation */}
                {evalResult.odiaExplanation && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-indigo-900">
                        {isOr ? 'ଓଡ଼ିଆରେ ସହଜ ବ୍ୟାଖ୍ୟା' : 'Odia Tutor Explanation'}
                      </p>
                      <p className="text-sm text-slate-900 leading-relaxed">
                        {evalResult.odiaExplanation}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakPhrase(evalResult.odiaExplanation, 'or', 0.96)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-2 text-xs font-bold text-indigo-900 hover:bg-indigo-100 cursor-pointer shrink-0 min-h-[38px] whitespace-nowrap self-start sm:self-center"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{isOr ? 'ଶୁଣନ୍ତୁ' : 'Hear Odia'}</span>
                    </button>
                  </div>
                )}

                {/* Next Task Button */}
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={handleNextSentence}
                    disabled={
                      stageIdx === GRAMMAR_STAGES.length - 1 &&
                      promptIdx === activeStage.prompts.length - 1
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 text-white px-5 py-3 text-sm font-bold hover:bg-slate-800 disabled:opacity-40 cursor-pointer min-h-[46px] whitespace-nowrap"
                  >
                    <span>
                      {promptIdx + 1 < activeStage.prompts.length
                        ? isOr
                          ? 'ପରବର୍ତ୍ତୀ ବାକ୍ୟ ଅଭ୍ୟାସ କରନ୍ତୁ'
                          : 'Next Sentence'
                        : isOr
                        ? 'ପରବର୍ତ୍ତୀ ବ୍ୟାକରଣ ସ୍ତରକୁ ଯାଆନ୍ତୁ'
                        : 'Advance to Next Stage'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODE 2: SITUATIONAL SPEAKING SCENARIOS (INTERACTIVE ROLE-PLAY)     */}
      {/* ================================================================== */}
      {mode === 'scenarios' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Scenario Selector Sidebar */}
          <aside className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
            <div className="pb-2 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-950">
                {isOr ? 'ବାସ୍ତବ ପରିସ୍ଥିତି ବାଛନ୍ତୁ (୬ଟି ଅଭ୍ୟାସ)' : 'Choose a Real-World Scenario'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOr ? 'କଥାବାର୍ତ୍ତା କରି ଇଂରାଜୀ ଆତ୍ମବିଶ୍ୱାସ ବଢ଼ାନ୍ତୁ' : 'Practice everyday conversations aloud'}
              </p>
            </div>

            <div className="space-y-2">
              {SPEAKING_SCENARIOS.map((sc) => {
                const Icon = sc.icon;
                const active = sc.id === selectedScenarioId;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => handlePickScenario(sc)}
                    className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer flex items-start gap-3 ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50/70 hover:bg-white text-slate-900'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-lg inline-flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white border border-slate-200 text-emerald-800'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="min-w-0 space-y-0.5">
                      <span className="block text-sm font-bold leading-snug">
                        {isOr ? sc.titleOr : sc.titleEn}
                      </span>
                      <span
                        className={`block text-xs leading-relaxed line-clamp-2 ${
                          active ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        {isOr ? sc.settingOr : sc.settingEn}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Interactive Role-Play Conversation Stage */}
          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
            {/* Role-Play Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-emerald-800">
                  {activeScenario.aiRole} ↔ {activeScenario.studentRole}
                </p>
                <h3 className="text-lg font-bold text-slate-950">
                  {isOr ? activeScenario.titleOr : activeScenario.titleEn}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowOdiaSubtitles((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer min-h-[36px] whitespace-nowrap ${
                    showOdiaSubtitles
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ଓଡ଼ିଆ ଅର୍ଥ' : 'Odia Subtitles'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePickScenario(activeScenario)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[36px] whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ପୁଣି ଆରମ୍ଭ' : 'Restart'}</span>
                </button>
              </div>
            </div>

            {/* Dialogue Stream */}
            <div className="p-5 sm:p-6 space-y-4 min-h-[340px] max-h-[500px] overflow-y-auto">
              {rpMessages.map((msg) => {
                const isStudent = msg.role === 'student';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isStudent ? 'items-end' : 'items-start'} space-y-2`}
                  >
                    <div
                      className={`max-w-2xl rounded-2xl p-4 sm:p-5 space-y-2 ${
                        isStudent
                          ? 'bg-emerald-800 text-white'
                          : 'bg-slate-50 border border-slate-200 text-slate-950'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span
                          className={`text-xs font-bold ${
                            isStudent ? 'text-emerald-200' : 'text-slate-500'
                          }`}
                        >
                          {isStudent ? activeScenario.studentRole : activeScenario.aiRole}
                        </span>
                        {!isStudent && (
                          <button
                            type="button"
                            onClick={() => speakPhrase(msg.text, 'en', 0.94)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 hover:text-emerald-950 cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{isOr ? 'ଶୁଣନ୍ତୁ' : 'Listen'}</span>
                          </button>
                        )}
                      </div>

                      <p className="text-sm sm:text-base leading-relaxed font-medium">{msg.text}</p>

                      {!isStudent && showOdiaSubtitles && msg.odiaMeaning && (
                        <p className="text-xs sm:text-sm text-slate-600 pt-1.5 border-t border-slate-200/80 leading-relaxed">
                          {msg.odiaMeaning}
                        </p>
                      )}
                    </div>

                    {/* Inline AI Speaking Coach Strip for Student's Spoken Line */}
                    {isStudent && msg.coaching && (
                      <div className="max-w-2xl w-full rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs space-y-1.5 text-slate-800">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-indigo-950">
                            {isOr ? 'AI ସ୍ପୋକେନ୍ କୋଚ୍ ଟିପ୍' : 'Speaking Coach Feedback'} ·{' '}
                            <span className="font-mono-tabular">{msg.coaching.score}/100</span>
                          </span>
                          <span className="text-emerald-800 font-semibold">{msg.coaching.praise}</span>
                        </div>
                        <p className="text-slate-900">
                          <strong>{isOr ? 'ଆହୁରି ସ୍ୱାଭାବିକ ରୂପ: ' : 'Polished English: '}</strong>“
                          {msg.coaching.correctedSentence}”{' '}
                          <button
                            type="button"
                            onClick={() => speakPhrase(msg.coaching!.correctedSentence, 'en', 0.92)}
                            className="inline-flex items-center gap-1 text-indigo-800 font-bold hover:underline ml-1 cursor-pointer"
                          >
                            <Volume2 className="w-3 h-3" />
                            <span>{isOr ? 'ଶୁଣନ୍ତୁ' : 'Hear'}</span>
                          </button>
                        </p>
                        <p className="text-slate-700 leading-relaxed">
                          {msg.coaching.grammarTip} {msg.coaching.pronunciationTip}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}

              {rpSending && (
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-800">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {isOr ? 'ପ୍ରତିକ୍ରିୟା ଓ କୋଚିଂ ପ୍ରସ୍ତୁତ ହେଉଛି...' : 'Preparing reply & speaking tip...'}
                  </span>
                </div>
              )}

              {rpComplete && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                    <span>
                      {isOr
                        ? 'ଅଭିନନ୍ଦନ! ଆପଣ ଏହି କଥୋପକଥନ ସଫଳତାର ସହ ସମ୍ପୂର୍ଣ୍ଣ କଲେ।'
                        : 'Great job! You completed this real-world conversation.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePickScenario(activeScenario)}
                    className="rounded-lg bg-emerald-800 text-white px-3.5 py-2 text-xs font-bold hover:bg-emerald-900 cursor-pointer"
                  >
                    {isOr ? 'ପୁଣି ଅଭ୍ୟାସ କରନ୍ତୁ' : 'Practice Again'}
                  </button>
                </div>
              )}
            </div>

            {/* Suggested Next Replies (Helpful Confidence Boosters) */}
            {rpSuggestions.length > 0 && !rpSending && (
              <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 space-y-2">
                <p className="text-xs font-bold text-slate-600">
                  {isOr
                    ? 'ସହାୟତା ଦରକାର କି? ଏହି ବାକ୍ୟଗୁଡ଼ିକ କହି ଚେଷ୍ଟା କରନ୍ତୁ:'
                    : 'Need ideas? Tap a phrase to listen or send:'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {rpSuggestions.map((sug, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-white p-2.5 flex items-start justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => void handleSendRoleplay(sug.english, false)}
                        className="text-left min-w-0 flex-1 cursor-pointer group"
                      >
                        <p className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-emerald-800 leading-snug">
                          “{sug.english}”
                        </p>
                        {showOdiaSubtitles && sug.odia && (
                          <p className="text-xs text-slate-500 mt-0.5 leading-snug">{sug.odia}</p>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => speakPhrase(sug.english, 'en', 0.9)}
                        aria-label={`Listen to suggestion ${idx + 1}`}
                        className="p-2 rounded-lg text-emerald-800 hover:bg-emerald-50 cursor-pointer shrink-0"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Voice + Text Reply Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendRoleplay();
              }}
              className="border-t border-slate-200 p-4 sm:p-5 bg-white space-y-3"
            >
              {rpError && (
                <p className="text-xs sm:text-sm font-semibold text-red-700">{rpError}</p>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => startEnglishVoiceCapture('roleplay')}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold cursor-pointer min-h-[48px] whitespace-nowrap shrink-0 ${
                    listeningTarget === 'roleplay'
                      ? 'bg-red-700 text-white ring-4 ring-red-200'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {listeningTarget === 'roleplay' ? (
                    <>
                      <MicOff className="w-4 h-4" />
                      <span>{isOr ? 'ଶୁଣୁଛି...' : 'Stop Mic'}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4" />
                      <span>{isOr ? 'କୁହନ୍ତୁ' : 'Speak'}</span>
                    </>
                  )}
                </button>

                <input
                  type="text"
                  value={rpInput}
                  onChange={(e) => {
                    setRpInput(e.target.value);
                    setRpUsedVoice(false);
                  }}
                  placeholder={
                    isOr
                      ? 'ଇଂରାଜୀରେ ଉତ୍ତର କୁହନ୍ତୁ କିମ୍ବା ଲେଖନ୍ତୁ...'
                      : 'Speak with the mic or type your English reply...'
                  }
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm sm:text-base text-slate-950 min-h-[48px]"
                />

                <button
                  type="submit"
                  disabled={rpSending || !rpInput.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-5 py-3 text-sm font-bold hover:bg-emerald-900 disabled:opacity-50 cursor-pointer min-h-[48px] whitespace-nowrap shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span>{isOr ? 'ପଠାନ୍ତୁ' : 'Reply'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
