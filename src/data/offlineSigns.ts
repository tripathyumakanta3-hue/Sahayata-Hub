import type { Language, SignGuideResult } from '../types';

export interface BuiltInSignPhrase {
  id: string;
  labelEn: string;
  labelOr: string;
  keywords: string[];
  en: SignGuideResult;
  or: SignGuideResult;
}

export const BUILT_IN_OFFLINE_SIGNS: BuiltInSignPhrase[] = [
  {
    id: 'hello',
    labelEn: 'Hello / Namaste',
    labelOr: 'ନମସ୍କାର',
    keywords: ['hello', 'hi', 'namaste', 'greetings', 'ନମସ୍କାର'],
    en: {
      originalSentence: 'Hello / Namaste',
      simplifiedGloss: 'HELLO',
      steps: [
        {
          word: 'Hello / Namaste',
          handShape: 'Open palms pressed together (or one open hand raised)',
          movement: 'Join palms at chest height with a slight gentle nod, or wave open palm side to side.',
          facialExpression: 'Warm friendly smile with eye contact',
          instruction: 'Join both palms at chest level (Namaste) or raise your right open hand near shoulder height and wave gently.',
          visualIconType: 'wave',
        },
      ],
    },
    or: {
      originalSentence: 'ନମସ୍କାର',
      simplifiedGloss: 'ନମସ୍କାର',
      steps: [
        {
          word: 'ନମସ୍କାର',
          handShape: 'ଦୁଇ ହାତ ପାପୁଲି ଯୋଡ଼ି ରଖନ୍ତୁ (କିମ୍ବା ଡାହାଣ ହାତ ଖୋଲି ଉଠାନ୍ତୁ)',
          movement: 'ଛାତି ପାଖରେ ଦୁଇ ହାତ ଯୋଡ଼ି ମୁଣ୍ଡ ସାମାନ୍ୟ ନୁଆଁନ୍ତୁ କିମ୍ବା ଖୋଲା ହାତ ହଲାନ୍ତୁ।',
          facialExpression: 'ସ୍ମିତ ହାସ୍ୟ ସହ ଆଖିରେ ଆଖି ମିଳାନ୍ତୁ',
          instruction: 'ଛାତି ପାଖରେ ଦୁଇ ହାତ ଯୋଡ଼ି ନମସ୍କାର କରନ୍ତୁ କିମ୍ବା ଡାହାଣ ହାତ କାନ୍ଧ ଉଚ୍ଚତାରେ ରଖି ଧୀରେ ହଲାନ୍ତୁ।',
          visualIconType: 'wave',
        },
      ],
    },
  },
  {
    id: 'help',
    labelEn: 'I need help / Emergency',
    labelOr: 'ମୋତେ ସାହାଯ୍ୟ ଦରକାର',
    keywords: ['help', 'emergency', 'assist', 'save', 'ସାହାଯ୍ୟ', 'ଜରୁରୀ'],
    en: {
      originalSentence: 'I need help',
      simplifiedGloss: 'ME + HELP',
      steps: [
        {
          word: 'I / Me',
          handShape: 'Index finger extended',
          movement: 'Point clearly to the center of your own chest.',
          facialExpression: 'Urgent, attentive look',
          instruction: 'Tap the center of your chest with your index finger.',
          visualIconType: 'point_self',
        },
        {
          word: 'Help',
          handShape: 'Right hand in thumbs-up fist resting on flat left palm',
          movement: 'Lift both hands upward together toward chest/shoulder height.',
          facialExpression: 'Raised eyebrows showing request',
          instruction: 'Place a closed thumbs-up fist on top of your open opposite palm, then lift both hands up together twice.',
          visualIconType: 'help',
        },
      ],
    },
    or: {
      originalSentence: 'ମୋତେ ସାହାଯ୍ୟ ଦରକାର',
      simplifiedGloss: 'ମୁଁ + ସାହାଯ୍ୟ',
      steps: [
        {
          word: 'ମୁଁ / ମୋତେ',
          handShape: 'ତର୍ଜନୀ ଆଙ୍ଗୁଠି ସିଧା ରଖନ୍ତୁ',
          movement: 'ନିଜ ଛାତିର ମଝିକୁ ଆଙ୍ଗୁଠି ଦେଖାନ୍ତୁ।',
          facialExpression: 'ଗମ୍ଭୀର ଓ ଅନୁରୋଧ ଭାବ',
          instruction: 'ତର୍ଜନୀ ଆଙ୍ଗୁଠିରେ ନିଜ ଛାତିକୁ ସ୍ପଷ୍ଟ ଭାବେ ଇସାରା କରନ୍ତୁ।',
          visualIconType: 'point_self',
        },
        {
          word: 'ସାହାଯ୍ୟ',
          handShape: 'ବାମ ପାପୁଲି ଖୋଲା ରଖି ତା ଉପରେ ଡାହାଣ ହାତର ବୁଢ଼ା ଆଙ୍ଗୁଠି ଉପରକୁ ଥିବା ମୁଠା ରଖନ୍ତୁ',
          movement: 'ଦୁଇ ହାତକୁ ଏକାସାଙ୍ଗରେ ଉପରକୁ ଉଠାନ୍ତୁ।',
          facialExpression: 'ଭ୍ରୁଲତା ଉଠାଇ ସାହାଯ୍ୟ ମାଗିବା ଭାବ',
          instruction: 'ଖୋଲା ବାମ ହାତ ଉପରେ ଡାହାଣ ମୁଠା ରଖି ଦୁଇ ହାତକୁ ଉପରକୁ ଦୁଇଥର ଉଠାନ୍ତୁ।',
          visualIconType: 'help',
        },
      ],
    },
  },
  {
    id: 'water',
    labelEn: 'Do you want water?',
    labelOr: 'ଆପଣଙ୍କୁ ପାଣି ଦରକାର କି?',
    keywords: ['water', 'drink', 'thirsty', 'ପାଣି', 'ପିଇବା'],
    en: {
      originalSentence: 'Do you want water?',
      simplifiedGloss: 'YOU + WATER + QUESTION',
      steps: [
        {
          word: 'You',
          handShape: 'Index finger extended',
          movement: 'Point politely toward the other person.',
          facialExpression: 'Friendly, attentive eye contact',
          instruction: 'Point gently toward the person you are speaking with.',
          visualIconType: 'point_forward',
        },
        {
          word: 'Water / Drink',
          handShape: 'Curved C-shape hand as if holding a cup',
          movement: 'Bring the cupped hand toward your mouth and tilt slightly upward twice.',
          facialExpression: 'Raise eyebrows to form a yes/no question',
          instruction: 'Curve your fingers like holding a glass and tip it gently toward your lips while raising your eyebrows.',
          visualIconType: 'drink',
        },
      ],
    },
    or: {
      originalSentence: 'ଆପଣଙ୍କୁ ପାଣି ଦରକାର କି?',
      simplifiedGloss: 'ଆପଣ + ପାଣି + ପ୍ରଶ୍ନ',
      steps: [
        {
          word: 'ଆପଣ',
          handShape: 'ତର୍ଜନୀ ଆଙ୍ଗୁଠି ସିଧା ରଖନ୍ତୁ',
          movement: 'ସମ୍ମୁଖ ବ୍ୟକ୍ତିଙ୍କ ଆଡ଼କୁ ଭଦ୍ର ଭାବରେ ଇସାରା କରନ୍ତୁ।',
          facialExpression: 'ବନ୍ଧୁତ୍ୱପୂର୍ଣ୍ଣ ଦୃଷ୍ଟି',
          instruction: 'ଯାହାଙ୍କ ସହ କଥା ହେଉଛନ୍ତି ତାଙ୍କ ଆଡ଼କୁ ହାତ ଦେଖାନ୍ତୁ।',
          visualIconType: 'point_forward',
        },
        {
          word: 'ପାଣି / ପିଇବା',
          handShape: 'ଗ୍ଲାସ୍ ଧରିବା ଭଳି ହାତକୁ ବଙ୍କା (C-ଆକୃତି) କରନ୍ତୁ',
          movement: 'ହାତକୁ ପାଟି ପାଖକୁ ଆଣି ଦୁଇଥର ପାଣି ପିଇବା ଭଳି ଉପରକୁ ଢାଳନ୍ତୁ।',
          facialExpression: 'ପ୍ରଶ୍ନ ପଚାରିବା ଭଳି ଭ୍ରୁଲତା ଉଠାନ୍ତୁ',
          instruction: 'ଗ୍ଲାସ୍ ଧରିବା ଠାଣିରେ ହାତ ପାଟି ପାଖକୁ ଆଣି ଭ୍ରୁଲତା ଉଠାଇ ପ୍ରଶ୍ନ କରନ୍ତୁ।',
          visualIconType: 'drink',
        },
      ],
    },
  },
  {
    id: 'doctor',
    labelEn: 'Where is the doctor / hospital?',
    labelOr: 'ଡାକ୍ତର କିମ୍ବା ଡାକ୍ତରଖାନା କେଉଁଠି?',
    keywords: ['doctor', 'hospital', 'pain', 'medicine', 'sick', 'ଡାକ୍ତର', 'ଔଷଧ', 'ଯନ୍ତ୍ରଣା'],
    en: {
      originalSentence: 'Doctor / Medicine needed',
      simplifiedGloss: 'DOCTOR + MEDICINE + WHERE',
      steps: [
        {
          word: 'Doctor',
          handShape: 'Two fingers of right hand tapping left wrist',
          movement: 'Tap the inside of your opposite wrist twice (checking pulse).',
          facialExpression: 'Concerned and attentive',
          instruction: 'Touch the inside of your left wrist with two fingertips of your right hand like checking a pulse.',
          visualIconType: 'medical',
        },
        {
          word: 'Where?',
          handShape: 'Both hands open, palms facing upward',
          movement: 'Hold hands apart at waist height and shrug shoulders slightly.',
          facialExpression: 'Furrowed brows indicating a question',
          instruction: 'Turn both open palms upward with a gentle questioning shrug.',
          visualIconType: 'question',
        },
      ],
    },
    or: {
      originalSentence: 'ଡାକ୍ତର କିମ୍ବା ଡାକ୍ତରଖାନା କେଉଁଠି?',
      simplifiedGloss: 'ଡାକ୍ତର + କେଉଁଠି',
      steps: [
        {
          word: 'ଡାକ୍ତର',
          handShape: 'ଡାହାଣ ହାତର ଦୁଇ ଆଙ୍ଗୁଠି ବାମ ହାତ ମଣିବନ୍ଧରେ ରଖନ୍ତୁ',
          movement: 'ନାଡ଼ି ଦେଖିବା ଭଳି ବାମ ହାତ କଲାଇ ଭିତର ପାଖକୁ ଦୁଇଥର ଛୁଅଁନ୍ତୁ।',
          facialExpression: 'ଚିନ୍ତିତ ଓ ଧ୍ୟାନପୂର୍ଣ୍ଣ',
          instruction: 'ନାଡ଼ି ପରୀକ୍ଷା କରିବା ଭଳି ଡାହାଣ ହାତର ଦୁଇ ଆଙ୍ଗୁଠିରେ ବାମ ହାତ କଲାଇକୁ ଛୁଅଁନ୍ତୁ।',
          visualIconType: 'medical',
        },
        {
          word: 'କେଉଁଠି?',
          handShape: 'ଦୁଇ ହାତର ପାପୁଲି ଉପରକୁ ଖୋଲା ରଖନ୍ତୁ',
          movement: 'ଦୁଇ ହାତକୁ ବାହାରକୁ ଖୋଲି କାନ୍ଧ ସାମାନ୍ୟ ଉଠାନ୍ତୁ।',
          facialExpression: 'ପ୍ରଶ୍ନବାଚୀ ମୁଖଭଙ୍ଗୀ',
          instruction: 'ଦୁଇ ପାପୁଲି ଉପରକୁ ଖୋଲି ପ୍ରଶ୍ନ ପଚାରିବା ଭଳି ଭଙ୍ଗୀ କରନ୍ତୁ।',
          visualIconType: 'question',
        },
      ],
    },
  },
  {
    id: 'thankyou',
    labelEn: 'Thank you',
    labelOr: 'ଧନ୍ୟବାଦ',
    keywords: ['thank', 'thanks', 'grateful', 'ଧନ୍ୟବାଦ'],
    en: {
      originalSentence: 'Thank you',
      simplifiedGloss: 'THANK YOU',
      steps: [
        {
          word: 'Thank You',
          handShape: 'Flat open hand with fingers together',
          movement: 'Touch fingertips lightly to your chin, then move hand smoothly forward and slightly down toward the person.',
          facialExpression: 'Genuine grateful smile',
          instruction: 'Place flat fingertips near your chin and sweep your hand forward toward the person with a smile.',
          visualIconType: 'heart',
        },
      ],
    },
    or: {
      originalSentence: 'ଧନ୍ୟବାଦ',
      simplifiedGloss: 'ଧନ୍ୟବାଦ',
      steps: [
        {
          word: 'ଧନ୍ୟବାଦ',
          handShape: 'ଆଙ୍ଗୁଠି ମିଶାଇ ହାତ ପାପୁଲି ସିଧା ରଖନ୍ତୁ',
          movement: 'ଆଙ୍ଗୁଠି ଅଗକୁ ଥୋଡ଼ିରେ ଛୁଆଁଇ ସମ୍ମୁଖ ବ୍ୟକ୍ତିଙ୍କ ଆଡ଼କୁ ଆଗକୁ ବଢ଼ାନ୍ତୁ।',
          facialExpression: 'କୃତଜ୍ଞତାପୂର୍ଣ୍ଣ ହସ',
          instruction: 'ସିଧା ହାତକୁ ଥୋଡ଼ି ପାଖରୁ ଆଗକୁ ବଢ଼ାଇ ହସି ଧନ୍ୟବାଦ ଜଣାନ୍ତୁ।',
          visualIconType: 'heart',
        },
      ],
    },
  },
  {
    id: 'wait_stop',
    labelEn: 'Please wait / Stop',
    labelOr: 'ଦୟାକରି ଅପେକ୍ଷା କରନ୍ତୁ / ରୁହନ୍ତୁ',
    keywords: ['stop', 'wait', 'halt', 'danger', 'ରୁହନ୍ତୁ', 'ଅପେକ୍ଷା'],
    en: {
      originalSentence: 'Please wait / Stop',
      simplifiedGloss: 'STOP / WAIT',
      steps: [
        {
          word: 'Stop / Wait',
          handShape: 'Flat open palm facing outward',
          movement: 'Hold open palm firmly forward at chest level, fingers upright.',
          facialExpression: 'Calm and clear attention',
          instruction: 'Raise your open palm facing the other person clearly to signal stop or wait a moment.',
          visualIconType: 'stop',
        },
      ],
    },
    or: {
      originalSentence: 'ଦୟାକରି ଅପେକ୍ଷା କରନ୍ତୁ / ରୁହନ୍ତୁ',
      simplifiedGloss: 'ରୁହନ୍ତୁ / ଅପେକ୍ଷା',
      steps: [
        {
          word: 'ରୁହନ୍ତୁ / ଅପେକ୍ଷା',
          handShape: 'ଖୋଲା ପାପୁଲି ସମ୍ମୁଖ ଆଡ଼କୁ ରଖନ୍ତୁ',
          movement: 'ଛାତି ଉଚ୍ଚତାରେ ଆଙ୍ଗୁଠି ଉପରକୁ କରି ଖୋଲା ପାପୁଲି ସ୍ଥିର ଭାବରେ ଦେଖାନ୍ତୁ।',
          facialExpression: 'ଶାନ୍ତ ଓ ସ୍ପଷ୍ଟ ଭାବ',
          instruction: 'ସମ୍ମୁଖ ବ୍ୟକ୍ତିଙ୍କ ଆଡ଼କୁ ଖୋଲା ପାପୁଲି ଦେଖାଇ ଅପେକ୍ଷା କରିବାକୁ ସଙ୍କେତ ଦିଅନ୍ତୁ।',
          visualIconType: 'stop',
        },
      ],
    },
  },
  {
    id: 'food',
    labelEn: 'Have you eaten food?',
    labelOr: 'ଆପଣ ଖାଇଛନ୍ତି କି?',
    keywords: ['food', 'eat', 'hungry', 'meal', 'ଖାଇବା', 'ଭୋକ'],
    en: {
      originalSentence: 'Have you eaten food?',
      simplifiedGloss: 'YOU + EAT + QUESTION',
      steps: [
        {
          word: 'You',
          handShape: 'Index finger extended',
          movement: 'Point gently toward the person.',
          facialExpression: 'Caring smile',
          instruction: 'Point softly toward the listener.',
          visualIconType: 'point_forward',
        },
        {
          word: 'Eat / Food',
          handShape: 'Fingertips gathered together like holding a morsel',
          movement: 'Bring gathered fingertips to your mouth twice.',
          facialExpression: 'Raised eyebrows to ask a question',
          instruction: 'Pinch your fingertips together and tap near your mouth twice while raising your eyebrows.',
          visualIconType: 'eat',
        },
      ],
    },
    or: {
      originalSentence: 'ଆପଣ ଖାଇଛନ୍ତି କି?',
      simplifiedGloss: 'ଆପଣ + ଖାଇବା + ପ୍ରଶ୍ନ',
      steps: [
        {
          word: 'ଆପଣ',
          handShape: 'ତର୍ଜନୀ ଆଙ୍ଗୁଠି ସିଧା ରଖନ୍ତୁ',
          movement: 'ସମ୍ମୁଖ ବ୍ୟକ୍ତିଙ୍କ ଆଡ଼କୁ ଇସାରା କରନ୍ତୁ।',
          facialExpression: 'ସ୍ନେହପୂର୍ଣ୍ଣ ହସ',
          instruction: 'ସମ୍ମୁଖ ବ୍ୟକ୍ତିଙ୍କ ଆଡ଼କୁ ଧୀରେ ଇସାରା କରନ୍ତୁ।',
          visualIconType: 'point_forward',
        },
        {
          word: 'ଖାଇବା',
          handShape: 'ପାଞ୍ଚ ଆଙ୍ଗୁଠି ଅଗକୁ ଏକାଠି ମିଶାନ୍ତୁ',
          movement: 'ଏକାଠି ଆଙ୍ଗୁଠିକୁ ପାଟି ପାଖକୁ ଦୁଇଥର ନିଅନ୍ତୁ।',
          facialExpression: 'ଭ୍ରୁଲତା ଉଠାଇ ପ୍ରଶ୍ନ ପଚାରନ୍ତୁ',
          instruction: 'ଖାଇବା ଠାଣିରେ ଆଙ୍ଗୁଠି ପାଟି ପାଖକୁ ଦୁଇଥର ନେଇ ପ୍ରଶ୍ନ କରନ୍ତୁ।',
          visualIconType: 'eat',
        },
      ],
    },
  },
  {
    id: 'yes_no',
    labelEn: 'Yes / I understand',
    labelOr: 'ହଁ / ମୁଁ ବୁଝିପାରିଲି',
    keywords: ['yes', 'ok', 'understand', 'agree', 'ହଁ', 'ବୁଝିଲି'],
    en: {
      originalSentence: 'Yes, I understand',
      simplifiedGloss: 'YES + OK',
      steps: [
        {
          word: 'Yes / Understood',
          handShape: 'Closed fist (or thumbs up)',
          movement: 'Nod your fist up and down gently at shoulder height while nodding your head.',
          facialExpression: 'Warm reassuring nod and smile',
          instruction: 'Nod your head clearly while bobbing your closed fist up and down like a head nod.',
          visualIconType: 'yes_nod',
        },
      ],
    },
    or: {
      originalSentence: 'ହଁ / ମୁଁ ବୁଝିପାରିଲି',
      simplifiedGloss: 'ହଁ + ଠିକ୍ ଅଛି',
      steps: [
        {
          word: 'ହଁ / ବୁଝିଲି',
          handShape: 'ହାତ ମୁଠା (କିମ୍ବା ବୁଢ଼ା ଆଙ୍ଗୁଠି ଉପରକୁ)',
          movement: 'ମୁଣ୍ଡ ହଲାଇବା ସହ କାନ୍ଧ ପାଖରେ ମୁଠାକୁ ଉପର-ତଳ କରନ୍ତୁ।',
          facialExpression: 'ଆଶ୍ୱାସନାପୂର୍ଣ୍ଣ ହସ ଓ ମୁଣ୍ଡ ହଲାଇବା',
          instruction: 'ସ୍ପଷ୍ଟ ଭାବେ ମୁଣ୍ଡ ହଲାଇ ହାତ ମୁଠାକୁ ଉପର-ତଳ କରି ସହମତି ଜଣାନ୍ତୁ।',
          visualIconType: 'yes_nod',
        },
      ],
    },
  },
];

const CACHE_KEY = 'sahayata_hub_sign_cache_v1';

export interface CachedSignEntry {
  key: string;
  lang: Language;
  result: SignGuideResult;
}

export function loadOfflineSignCache(): CachedSignEntry[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineSignEntry(sentence: string, lang: Language, result: SignGuideResult): CachedSignEntry[] {
  const normalized = sentence.trim().toLowerCase();
  const existing = loadOfflineSignCache().filter(
    (entry) => !(entry.key === normalized && entry.lang === lang)
  );
  const next: CachedSignEntry[] = [
    {
      key: normalized,
      lang,
      result: { ...result, cachedAt: new Date().toISOString() },
    },
    ...existing,
  ].slice(0, 30);

  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return next;
}

export function findOfflineSignMatch(sentence: string, lang: Language): SignGuideResult | null {
  const normalized = sentence.trim().toLowerCase();
  if (!normalized) return null;

  const cached = loadOfflineSignCache().find(
    (entry) => entry.key === normalized && entry.lang === lang
  );
  if (cached) return cached.result;

  const builtIn = BUILT_IN_OFFLINE_SIGNS.find(
    (item) =>
      item.labelEn.toLowerCase() === normalized ||
      item.labelOr.toLowerCase() === normalized ||
      item.keywords.some((kw) => normalized === kw)
  );
  if (builtIn) return builtIn[lang];

  return null;
}
