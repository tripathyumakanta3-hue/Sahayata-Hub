export type QuestStageKind = 'mcq' | 'sequence' | 'match';

export interface QuestStage {
  id: string;
  levelNumber: number;
  stageIndex: number;
  kind: QuestStageKind;
  chatChannelId: string;
  xpReward: number;
  topicEn: string;
  topicOr: string;
  promptEn: string;
  promptOr: string;
  hintEn: string;
  hintOr: string;
  explanationEn: string;
  explanationOr: string;
  /** For MCQ & Match choices */
  options?: Array<{ id: string; en: string; or: string }>;
  /** Correct option ID (for mcq/match) */
  correctOptionId?: string;
  /** For interactive sequence puzzle (order tokens correctly) */
  sequenceTokens?: Array<{ id: string; label: string; subOr?: string }>;
  /** Correct ordered token IDs */
  correctSequence?: string[];
}

export interface QuestLevel {
  levelNumber: number;
  id: string;
  titleEn: string;
  titleOr: string;
  subtitleEn: string;
  subtitleOr: string;
  subjectTag: 'Biology' | 'Physics' | 'Chemistry' | 'Optics';
  rewardBadgeId: string;
  rewardUnlockType: 'virtual_lab' | 'mini_game';
  rewardUnlockId: string;
  rewardSummaryEn: string;
  rewardSummaryOr: string;
  stages: QuestStage[];
}

export interface ScienceExpressionItem {
  id: string;
  chatChannelId: string;
  category: 'Biology' | 'Physics' | 'Chemistry';
  formula: string;
  nameEn: string;
  nameOr: string;
  conceptEn: string;
  conceptOr: string;
  variablesEn: string;
  variablesOr: string;
  realLifeEn: string;
  realLifeOr: string;
  xpReward: number;
  questPromptEn: string;
  questPromptOr: string;
  questOptions: Array<{ id: string; en: string; or: string }>;
  correctOptionId: string;
  questExplanationEn: string;
  questExplanationOr: string;
}

export interface DigitalBadgeDef {
  id: string;
  titleEn: string;
  titleOr: string;
  criteriaEn: string;
  criteriaOr: string;
  accentColor: string;
  ringBg: string;
  iconKey: 'leaf' | 'zap' | 'flask' | 'sun' | 'sigma' | 'heart';
}

export interface ChatChannelMeta {
  id: string;
  group: 'quest' | 'expression';
  badgeLabel: string;
  titleEn: string;
  titleOr: string;
  contextEn: string;
  contextOr: string;
  formula?: string;
}

export const QUEST_LEVELS: QuestLevel[] = [
  {
    levelNumber: 1,
    id: 'level-1-solar-garden',
    titleEn: 'Level 1: Solar Garden & Plant Life',
    titleOr: 'ସ୍ତର ୧: ସୌର ବଗିଚା ଓ ଉଦ୍ଭିଦ ଜୀବନ',
    subtitleEn: 'Solve photosynthesis & plant transport challenges as a team',
    subtitleOr: 'ଦଳଗତ ଭାବେ ଆଲୋକ ସଂଶ୍ଳେଷଣ ଓ ଉଦ୍ଭିଦ ପରିବହନ ପ୍ରହେଳିକା ସମାଧାନ କରନ୍ତୁ',
    subjectTag: 'Biology',
    rewardBadgeId: 'badge-chlorophyll',
    rewardUnlockType: 'virtual_lab',
    rewardUnlockId: 'lab-photosynthesis',
    rewardSummaryEn: 'Unlocks Chlorophyll Champion Badge + Virtual Photosynthesis Lab',
    rewardSummaryOr: 'କ୍ଲୋରୋଫିଲ୍ ଚାମ୍ପିଅନ୍ ବ୍ୟାଜ୍ + ଭର୍ଚୁଆଲ୍ ଆଲୋକ ସଂଶ୍ଳେଷଣ ଲ୍ୟାବ୍ ଅନଲକ୍ ହୁଏ',
    stages: [
      {
        id: 'L1-S1',
        levelNumber: 1,
        stageIndex: 0,
        kind: 'mcq',
        chatChannelId: 'quest-L1-S1',
        xpReward: 40,
        topicEn: 'Photosynthesis Essentials',
        topicOr: 'ଆଲୋକ ସଂଶ୍ଳେଷଣର ଆବଶ୍ୟକୀୟ ଉପାଦାନ',
        promptEn:
          'A green Hydrilla plant is placed in water under bright sunlight. Which gas bubbles rise steadily from its leaves during photosynthesis?',
        promptOr:
          'ଏକ ସବୁଜ ହାଇଡ୍ରିଲା ଉଦ୍ଭିଦକୁ ଜଳ ମଧ୍ୟରେ ଉଜ୍ଜ୍ୱଳ ସୂର୍ଯ୍ୟାଲୋକରେ ରଖାଯାଇଛି। ଆଲୋକ ସଂଶ୍ଳେଷଣ ସମୟରେ ପତ୍ରରୁ କେଉଁ ଗ୍ୟାସ୍ ବୁଦ୍‌ବୁଦ୍ ବାହାରେ?',
        hintEn: 'Green plants absorb CO₂ and release the life-supporting gas we breathe.',
        hintOr: 'ସବୁଜ ଉଦ୍ଭିଦ CO₂ ଗ୍ରହଣ କରି ଆମେ ଶ୍ୱାସକ୍ରିୟାରେ ନେଉଥିବା ଗ୍ୟାସ୍ ଛାଡ଼ନ୍ତି।',
        explanationEn:
          'During photosynthesis, chlorophyll captures solar energy to convert CO₂ and H₂O into glucose (C₆H₁₂O₆) and release Oxygen (O₂) bubbles.',
        explanationOr:
          'ଆଲୋକ ସଂଶ୍ଳେଷଣ ସମୟରେ କ୍ଲୋରୋଫିଲ୍ ସୂର୍ଯ୍ୟାଲୋକ ଶକ୍ତି ବ୍ୟବହାର କରି CO₂ ଓ ଜଳରୁ ଗ୍ଲୁକୋଜ୍ ତିଆରି କରେ ଏବଂ ଅମ୍ଳଜାନ (O₂) ଗ୍ୟାସ୍ ନିର୍ଗତ କରେ।',
        options: [
          { id: 'a', en: 'Carbon Dioxide (CO₂)', or: 'ଅଙ୍ଗାରକାମ୍ଳ (CO₂)' },
          { id: 'b', en: 'Oxygen (O₂)', or: 'ଅମ୍ଳଜାନ (O₂)' },
          { id: 'c', en: 'Nitrogen (N₂)', or: 'ଯବକ୍ଷାରଜାନ (N₂)' },
          { id: 'd', en: 'Methane (CH₄)', or: 'ମିଥେନ୍ (CH₄)' },
        ],
        correctOptionId: 'b',
      },
      {
        id: 'L1-S2',
        levelNumber: 1,
        stageIndex: 1,
        kind: 'sequence',
        chatChannelId: 'quest-L1-S2',
        xpReward: 60,
        topicEn: 'Team Puzzle: Build the Photosynthesis Equation',
        topicOr: 'ଦଳଗତ ପ୍ରହେଳିକା: ଆଲୋକ ସଂଶ୍ଳେଷଣ ସମୀକରଣ ସଜାନ୍ତୁ',
        promptEn:
          'Tap the tiles in the exact order to assemble the balanced photosynthesis pathway from reactants to products:',
        promptOr:
          'ସନ୍ତୁଳିତ ଆଲୋକ ସଂଶ୍ଳେଷଣ ସମୀକରଣ ତିଆରି କରିବା ପାଇଁ କାର୍ଡଗୁଡ଼ିକୁ ସଠିକ୍ କ୍ରମରେ ବାଛନ୍ତୁ:',
        hintEn: 'Start with 6CO₂ + 6H₂O, pass through Sunlight & Chlorophyll, and end with Glucose + 6O₂.',
        hintOr: 'ପ୍ରଥମେ 6CO₂ + 6H₂O ରୁ ଆରମ୍ଭ କରି ସୂର୍ଯ୍ୟାଲୋକ/କ୍ଲୋରୋଫିଲ୍ ଦେଇ ଗ୍ଲୁକୋଜ୍ + 6O₂ ରେ ଶେଷ କରନ୍ତୁ।',
        explanationEn:
          'Balanced equation: 6CO₂ + 6H₂O —(Sunlight + Chlorophyll)→ C₆H₁₂O₆ + 6O₂.',
        explanationOr:
          'ସନ୍ତୁଳିତ ସମୀକରଣ: 6CO₂ + 6H₂O —(ସୂର୍ଯ୍ୟାଲୋକ + କ୍ଲୋରୋଫିଲ୍)→ C₆H₁₂O₆ + 6O₂।',
        sequenceTokens: [
          { id: 't-prod-o2', label: '+ 6O₂', subOr: 'ଅମ୍ଳଜାନ' },
          { id: 't-co2', label: '6CO₂ + 6H₂O', subOr: 'ଅଙ୍ଗାରକାମ୍ଳ + ଜଳ' },
          { id: 't-gluc', label: 'C₆H₁₂O₆', subOr: 'ଗ୍ଲୁକୋଜ୍' },
          { id: 't-arrow', label: '—(Sunlight / Chlorophyll)→', subOr: 'ସୂର୍ଯ୍ୟାଲୋକ + କ୍ଲୋରୋଫିଲ୍' },
        ],
        correctSequence: ['t-co2', 't-arrow', 't-gluc', 't-prod-o2'],
      },
      {
        id: 'L1-S3',
        levelNumber: 1,
        stageIndex: 2,
        kind: 'mcq',
        chatChannelId: 'quest-L1-S3',
        xpReward: 50,
        topicEn: 'Vascular Transport in Plants',
        topicOr: 'ଉଦ୍ଭିଦରେ ଜଳ ଓ ଖାଦ୍ୟ ପରିବହନ',
        promptEn:
          'Which plant tissue carries water and dissolved soil minerals upward from the roots to the leaves?',
        promptOr:
          'କେଉଁ ଉଦ୍ଭିଦ ଟିସୁ ଚେରରୁ ପତ୍ର ପର୍ଯ୍ୟନ୍ତ ଜଳ ଏବଂ ଖଣିଜ ଲବଣ ଉପରକୁ ପରିବହନ କରେ?',
        hintEn: 'Think "Xy-lem = Water high", while Phloem carries Food.',
        hintOr: 'ଜାଇଲେମ୍ ଜଳ ପରିବହନ କରେ ଏବଂ ଫ୍ଲୋଏମ୍ ପତ୍ରରେ ପ୍ରସ୍ତୁତ ଖାଦ୍ୟ ପରିବହନ କରେ।',
        explanationEn:
          'Xylem vessels conduct water and minerals unidirectionally upward from roots to leaves, whereas Phloem transports prepared food (sucrose) to all plant parts.',
        explanationOr:
          'ଜାଇଲେମ୍ (Xylem) ଚେରରୁ ପତ୍ରକୁ ଜଳ ଓ ଖଣିଜ ଲବଣ ନେଇଥାଏ, ଏବଂ ଫ୍ଲୋଏମ୍ (Phloem) ପ୍ରସ୍ତୁତ ଖାଦ୍ୟକୁ ସବୁ ଅଂଶକୁ ପହଞ୍ଚାଏ।',
        options: [
          { id: 'a', en: 'Phloem (ଫ୍ଲୋଏମ୍)', or: 'ଫ୍ଲୋଏମ୍ (Phloem)' },
          { id: 'b', en: 'Xylem (ଜାଇଲେମ୍)', or: 'ଜାଇଲେମ୍ (Xylem)' },
          { id: 'c', en: 'Stomata Guard Cells', or: 'ଷ୍ଟୋମାଟା ରକ୍ଷୀ କୋଷ' },
          { id: 'd', en: 'Epidermis', or: 'ବାହ୍ୟ ଆବରଣ (Epidermis)' },
        ],
        correctOptionId: 'b',
      },
    ],
  },
  {
    levelNumber: 2,
    id: 'level-2-electric-spark',
    titleEn: "Level 2: Electric Spark & Ohm's Circuit",
    titleOr: 'ସ୍ତର ୨: ବିଦ୍ୟୁତ୍ ପ୍ରବାହ ଓ ଓମ୍‌ଙ୍କ ପରିପଥ',
    subtitleEn: 'Power up classroom circuits and master current, voltage & resistance',
    subtitleOr: 'ଭୋଲ୍ଟେଜ୍, ବିଦ୍ୟୁତ୍ ସ୍ରୋତ ଓ ପ୍ରତିରୋଧ ଗଣନା କରି ପରିପଥ ଚଳାନ୍ତୁ',
    subjectTag: 'Physics',
    rewardBadgeId: 'badge-circuit',
    rewardUnlockType: 'virtual_lab',
    rewardUnlockId: 'lab-ohms-circuit',
    rewardSummaryEn: "Unlocks Circuit Master Badge + Ohm's Law Lab + Formula Sprint Mini-Game",
    rewardSummaryOr: 'ସର୍କିଟ୍ ମାଷ୍ଟର୍ ବ୍ୟାଜ୍ + ଓମ୍‌ଙ୍କ ନିୟମ ଲ୍ୟାବ୍ + ସୂତ୍ର ସ୍ପ୍ରିଣ୍ଟ୍ ମିନି-ଗେମ୍ ଅନଲକ୍ ହୁଏ',
    stages: [
      {
        id: 'L2-S1',
        levelNumber: 2,
        stageIndex: 0,
        kind: 'mcq',
        chatChannelId: 'quest-L2-S1',
        xpReward: 45,
        topicEn: "Ohm's Law Calculation",
        topicOr: 'ଓମ୍‌ଙ୍କ ନିୟମ ଗଣନା',
        promptEn:
          'A 12 V battery is connected across a 4 Ω resistor in a science kit. What electric current flows through the circuit?',
        promptOr:
          'ଏକ ବିଜ୍ଞାନ କିଟ୍‌ରେ 12 V ବ୍ୟାଟେରୀ ସହ 4 Ω ପ୍ରତିରୋଧକ ସଂଯୁକ୍ତ ଅଛି। ପରିପଥରେ କେତେ ବିଦ୍ୟୁତ୍ ସ୍ରୋତ ପ୍ରବାହିତ ହେବ?',
        hintEn: 'Use Ohm’s Law: I = V / R.',
        hintOr: 'ଓମ୍‌ଙ୍କ ସୂତ୍ର ବ୍ୟବହାର କରନ୍ତୁ: I = V / R।',
        explanationEn: 'By Ohm’s Law, I = V / R = 12 V / 4 Ω = 3 Ampere (3 A).',
        explanationOr: 'ଓମ୍‌ଙ୍କ ନିୟମ ଅନୁସାରେ I = V / R = 12 / 4 = 3 ଆମ୍ପିୟର୍ (3 A)।',
        options: [
          { id: 'a', en: '48 A', or: '48 A' },
          { id: 'b', en: '3 A', or: '3 A' },
          { id: 'c', en: '8 A', or: '8 A' },
          { id: 'd', en: '0.33 A', or: '0.33 A' },
        ],
        correctOptionId: 'b',
      },
      {
        id: 'L2-S2',
        levelNumber: 2,
        stageIndex: 1,
        kind: 'sequence',
        chatChannelId: 'quest-L2-S2',
        xpReward: 65,
        topicEn: 'Team Puzzle: Safe Circuit Assembly Order',
        topicOr: 'ଦଳଗତ ପ୍ରହେଳିକା: ସୁରକ୍ଷିତ ବିଦ୍ୟୁତ୍ ପରିପଥ କ୍ରମ',
        promptEn:
          'Order the steps to safely measure current through a resistor using an Ammeter in a school lab:',
        promptOr:
          'ବିଦ୍ୟାଳୟ ଲ୍ୟାବ୍‌ରେ ଆମିଟର୍ ଦ୍ୱାରା ବିଦ୍ୟୁତ୍ ସ୍ରୋତ ମାପିବାର ସଠିକ୍ ସୋପାନ ସଜାନ୍ତୁ:',
        hintEn: 'Always keep the switch OFF while wiring, connect Ammeter in series, then close switch and read.',
        hintOr: 'ତାର ସଂଯୋଗ ବେଳେ ସୁଇଚ୍ ବନ୍ଦ ରଖନ୍ତୁ, ଆମିଟର୍‌କୁ ଶ୍ରେଣୀ ସଂଯୋଗରେ ଯୋଡ଼ି ପରେ ସୁଇଚ୍ ଅନ କରନ୍ତୁ।',
        explanationEn:
          'Safety first: Keep switch open while connecting battery, resistor, and ammeter in series, then close the switch to read steady current.',
        explanationOr:
          'ପ୍ରଥମେ ସୁଇଚ୍ ବନ୍ଦ ରଖି ବ୍ୟାଟେରୀ, ପ୍ରତିରୋଧକ ଓ ଆମିଟର୍‌କୁ ଶ୍ରେଣୀ (Series) ସଂଯୋଗରେ ଯୋଡ଼ନ୍ତୁ, ତାପରେ ସୁଇଚ୍ ଅନ କରି ପାଠ୍ୟାଙ୍କ ପଢ଼ନ୍ତୁ।',
        sequenceTokens: [
          { id: 'c-read', label: '4. Close switch & note Ammeter (A)', subOr: 'ସୁଇଚ୍ ଅନ କରି ଆମିଟର୍ ପଢ଼ନ୍ତୁ' },
          { id: 'c-series', label: '2. Connect Ammeter in Series', subOr: 'ଆମିଟର୍‌କୁ ଶ୍ରେଣୀ ସଂଯୋଗରେ ଯୋଡ଼ନ୍ତୁ' },
          { id: 'c-off', label: '1. Keep Switch OFF first', subOr: 'ପ୍ରଥମେ ସୁଇଚ୍ ବନ୍ଦ ରଖନ୍ତୁ' },
          { id: 'c-check', label: '3. Verify + to + polarity', subOr: 'ଧନାତ୍ମକ (+ ରୁ +) ଯାଞ୍ଚ କରନ୍ତୁ' },
        ],
        correctSequence: ['c-off', 'c-series', 'c-check', 'c-read'],
      },
      {
        id: 'L2-S3',
        levelNumber: 2,
        stageIndex: 2,
        kind: 'mcq',
        chatChannelId: 'quest-L2-S3',
        xpReward: 55,
        topicEn: 'Household Parallel Wiring',
        topicOr: 'ଘରୋଇ ସମାନ୍ତର ବିଦ୍ୟୁତ୍ ସଂଯୋଗ',
        promptEn:
          'Why are lights and ceiling fans in classrooms and homes connected in parallel instead of series?',
        promptOr:
          'ଶ୍ରେଣୀଗୃହ ଓ ଘରର ଲାଇଟ୍ ଏବଂ ପଙ୍ଖାଗୁଡ଼ିକୁ ଶ୍ରେଣୀ ବଦଳରେ ସମାନ୍ତର (Parallel) ସଂଯୋଗରେ କାହିଁକି ଯୋଡ଼ାଯାଏ?',
        hintEn: 'Think what happens in a classroom if one bulb fuses.',
        hintOr: 'ଗୋଟିଏ ବଲ୍ବ ଫ୍ୟୁଜ୍ ହୋଇଗଲେ ଅନ୍ୟ ଲାଇଟ୍ ଓ ପଙ୍ଖା ଚାଲିବା ଉଚିତ୍ କି?',
        explanationEn:
          'In a parallel circuit, every appliance receives the full mains voltage (220 V) and has its own switch—so if one bulb fuses, others continue working normally.',
        explanationOr:
          'ସମାନ୍ତର ସଂଯୋଗରେ ପ୍ରତ୍ୟେକ ଉପକରଣ ସମାନ ଭୋଲ୍ଟେଜ୍ (220 V) ପାଏ ଓ ଅଲଗା ସୁଇଚ୍ ଥାଏ; ତେଣୁ ଗୋଟିଏ ବଲ୍ବ ଖରାପ ହେଲେ ଅନ୍ୟଗୁଡ଼ିକ ବନ୍ଦ ହୁଏ ନାହିଁ।',
        options: [
          { id: 'a', en: 'Each appliance gets full voltage & works independently', or: 'ପ୍ରତ୍ୟେକ ଉପକରଣ ପୂର୍ଣ୍ଣ ଭୋଲ୍ଟେଜ୍ ପାଏ ଓ ସ୍ୱାଧୀନ ଭାବେ ଚାଲେ' },
          { id: 'b', en: 'Parallel circuits need zero copper wire', or: 'ସମାନ୍ତର ସଂଯୋଗରେ ତମ୍ବା ତାର ଲାଗେ ନାହିଁ' },
          { id: 'c', en: 'It stops electricity from flowing', or: 'ଏହା ବିଦ୍ୟୁତ୍ ପ୍ରବାହକୁ ଅଟକାଏ' },
          { id: 'd', en: 'All fans must stay on together', or: 'ସବୁ ପଙ୍ଖା ଏକାସାଙ୍ଗରେ ଚାଲିବାକୁ ବାଧ୍ୟ ହୁଏ' },
        ],
        correctOptionId: 'a',
      },
    ],
  },
  {
    levelNumber: 3,
    id: 'level-3-acid-base-lab',
    titleEn: 'Level 3: Acid-Base Alchemy Lab',
    titleOr: 'ସ୍ତର ୩: ଅମ୍ଳ, କ୍ଷାର ଓ ଲବଣ ପ୍ରୟୋଗଶାଳା',
    subtitleEn: 'Decode indicators, pH scales, and soil neutralization mysteries',
    subtitleOr: 'ସୂଚକ, pH ମାପକାଠି ଓ ମୃତ୍ତିକା ଅମ୍ଳତା ପ୍ରଶମନ ରହସ୍ୟ ଭେଦ କରନ୍ତୁ',
    subjectTag: 'Chemistry',
    rewardBadgeId: 'badge-alchemist',
    rewardUnlockType: 'virtual_lab',
    rewardUnlockId: 'lab-ph-neutralization',
    rewardSummaryEn: 'Unlocks pH Alchemist Badge + Virtual Acid-Base pH Beaker Lab',
    rewardSummaryOr: 'pH ଆଲକେମିଷ୍ଟ୍ ବ୍ୟାଜ୍ + ଭର୍ଚୁଆଲ୍ pH ଓ ପ୍ରଶମନ ଲ୍ୟାବ୍ ଅନଲକ୍ ହୁଏ',
    stages: [
      {
        id: 'L3-S1',
        levelNumber: 3,
        stageIndex: 0,
        kind: 'mcq',
        chatChannelId: 'quest-L3-S1',
        xpReward: 50,
        topicEn: 'Natural Indicators in Daily Life',
        topicOr: 'ଦୈନନ୍ଦିନ ଜୀବନରେ ପ୍ରାକୃତିକ ସୂଚକ',
        promptEn:
          'When yellow turmeric (ହଳଦୀ) curry stains on a shirt are rubbed with soap solution, the stain turns reddish-brown. Why?',
        promptOr:
          'ସାର୍ଟରେ ଲାଗିଥିବା ହଳଦୀ ଦାଗରେ ସାବୁନ ପାଣି ଲଗାଇଲେ ତାହା ଲାଲ୍-ବାଦାମୀ ରଙ୍ଗ ହୋଇଯାଏ। କାହିଁକି?',
        hintEn: 'Turmeric is a natural indicator that changes color in bases.',
        hintOr: 'ହଳଦୀ ଏକ ପ୍ରାକୃତିକ ସୂଚକ ଯାହା କ୍ଷାରୀୟ ଦ୍ରବଣରେ ରଙ୍ଗ ବଦଳାଏ।',
        explanationEn:
          'Soap solution is basic (alkaline) in nature. Turmeric acts as a natural acid-base indicator that stays yellow in acids/neutral liquids and turns reddish-brown in bases.',
        explanationOr:
          'ସାବୁନ ପାଣି କ୍ଷାରୀୟ (Basic) ଅଟେ। ହଳଦୀ ଏକ ପ୍ରାକୃତିକ ସୂଚକ ଯାହା କ୍ଷାର ସଂସ୍ପର୍ଶରେ ଆସିଲେ ଲାଲ୍-ବାଦାମୀ ହୋଇଯାଏ।',
        options: [
          { id: 'a', en: 'Soap is strongly acidic', or: 'ସାବୁନ ଅତ୍ୟଧିକ ଅମ୍ଳୀୟ' },
          { id: 'b', en: 'Soap is basic and turmeric turns reddish-brown in bases', or: 'ସାବୁନ କ୍ଷାରୀୟ ଓ ହଳଦୀ କ୍ଷାରରେ ଲାଲ୍-ବାଦାମୀ ହୁଏ' },
          { id: 'c', en: 'Water freezes turmeric', or: 'ପାଣି ହଳଦୀକୁ ବରଫ କରିଦିଏ' },
          { id: 'd', en: 'Turmeric turns blue in all liquids', or: 'ହଳଦୀ ସବୁ ତରଳରେ ନୀଳ ହୋଇଯାଏ' },
        ],
        correctOptionId: 'b',
      },
      {
        id: 'L3-S2',
        levelNumber: 3,
        stageIndex: 1,
        kind: 'sequence',
        chatChannelId: 'quest-L3-S2',
        xpReward: 70,
        topicEn: 'Team Puzzle: Arrange from Acidic to Basic (pH 2 → pH 12)',
        topicOr: 'ଦଳଗତ ପ୍ରହେଳିକା: ଅମ୍ଳୀୟରୁ କ୍ଷାରୀୟ କ୍ରମରେ ସଜାନ୍ତୁ (pH 2 → pH 12)',
        promptEn:
          'Arrange these four everyday solutions in increasing order of pH (from most acidic to most basic):',
        promptOr:
          'ନିମ୍ନଲିଖିତ ୪ଟି ଦ୍ରବଣକୁ ବଢ଼ୁଥିବା pH କ୍ରମରେ (ସର୍ବାଧିକ ଅମ୍ଳୀୟରୁ ସର୍ବାଧିକ କ୍ଷାରୀୟ) ସଜାନ୍ତୁ:',
        hintEn: 'Lemon juice is sour (acidic), pure water is neutral (7), baking soda is mildly basic, lime water is strongly basic.',
        hintOr: 'ଲେମ୍ବୁ ରସ ଅମ୍ଳୀୟ, ଶୁଦ୍ଧ ଜଳ ନିରପେକ୍ଷ (pH 7), ଖାଇବା ସୋଡ଼ା ମୃଦୁ କ୍ଷାର ଓ ଚୂନ ପାଣି ପ୍ରବଳ କ୍ଷାର।',
        explanationEn:
          'Increasing pH order: Lemon Juice (~2.2) < Pure Water (7.0) < Baking Soda (~8.5) < Lime Water (~12.4).',
        explanationOr:
          'ସଠିକ୍ pH କ୍ରମ: ଲେମ୍ବୁ ରସ (~2.2) < ଶୁଦ୍ଧ ଜଳ (7.0) < ଖାଇବା ସୋଡ଼ା (~8.5) < ଚୂନ ପାଣି (~12.4)।',
        sequenceTokens: [
          { id: 'p-soda', label: 'Baking Soda (pH ~8.5)', subOr: 'ଖାଇବା ସୋଡ଼ା' },
          { id: 'p-lemon', label: 'Lemon Juice (pH ~2.2)', subOr: 'ଲେମ୍ବୁ ରସ' },
          { id: 'p-lime', label: 'Lime Water (pH ~12.4)', subOr: 'ଚୂନ ପାଣି' },
          { id: 'p-water', label: 'Pure Water (pH 7.0)', subOr: 'ଶୁଦ୍ଧ ଜଳ' },
        ],
        correctSequence: ['p-lemon', 'p-water', 'p-soda', 'p-lime'],
      },
      {
        id: 'L3-S3',
        levelNumber: 3,
        stageIndex: 2,
        kind: 'mcq',
        chatChannelId: 'quest-L3-S3',
        xpReward: 55,
        topicEn: 'Neutralization in Odisha Farming',
        topicOr: 'ଓଡ଼ିଶା କୃଷିରେ ମୃତ୍ତିକା ପ୍ରଶମନ',
        promptEn:
          'A farmer’s Soil Health Card shows strongly acidic soil (pH 5.1). What should be added to neutralize excess soil acidity for better paddy growth?',
        promptOr:
          'ଜଣେ କୃଷକଙ୍କ ମୃତ୍ତିକା ସ୍ୱାସ୍ଥ୍ୟ କାର୍ଡରେ ମାଟି ଅମ୍ଳୀୟ (pH 5.1) ବୋଲି ଜଣାପଡ଼ିଛି। ମାଟିର ଅମ୍ଳତା ପ୍ରଶମିତ କରିବାକୁ କଣ ମିଶାଯିବ?',
        hintEn: 'An acid is neutralized by a mild base.',
        hintOr: 'ଅମ୍ଳକୁ ପ୍ରଶମିତ କରିବା ପାଇଁ ଏକ କ୍ଷାରୀୟ ପଦାର୍ଥ ଆବଶ୍ୟକ।',
        explanationEn:
          'Agricultural lime (slaked lime Ca(OH)₂ or quicklime CaO) is basic and neutralizes excess soil acidity, bringing pH closer to neutral (~6.5–7.0).',
        explanationOr:
          'କୃଷି ଚୂନ (Ca(OH)₂ ବା CaO) କ୍ଷାରୀୟ ହୋଇଥିବାରୁ ଏହା ଅମ୍ଳୀୟ ମାଟିକୁ ପ୍ରଶମିତ କରି ଫସଲ ପାଇଁ ଉପଯୋଗୀ କରେ।',
        options: [
          { id: 'a', en: 'Vinegar (Acetic Acid)', or: 'ଭିନେଗାର୍ (ଏସିଟିକ୍ ଏସିଡ୍)' },
          { id: 'b', en: 'Slaked Lime / Agricultural Lime (Base)', or: 'କୃଷି ଚୂନ / କ୍ୟାଲସିୟମ୍ ହାଇଡ୍ରକ୍ସାଇଡ୍ (କ୍ଷାର)' },
          { id: 'c', en: 'Lemon Extract', or: 'ଲେମ୍ବୁ ରସ' },
          { id: 'd', en: 'Hydrochloric Acid', or: 'ହାଇଡ୍ରୋକ୍ଲୋରିକ୍ ଏସିଡ୍' },
        ],
        correctOptionId: 'b',
      },
    ],
  },
  {
    levelNumber: 4,
    id: 'level-4-optics-voyager',
    titleEn: 'Level 4: Light, Mirrors & Cosmic Spectrum',
    titleOr: 'ସ୍ତର ୪: ଆଲୋକ, ଦର୍ପଣ ଓ ଇନ୍ଦ୍ରଧନୁ ବିଜ୍ଞାନ',
    subtitleEn: 'Master reflection, mirrors, and light dispersion to unlock the Optics Mini-Game',
    subtitleOr: 'ପ୍ରତିଫଳନ, ଦର୍ପଣ ଓ ଆଲୋକ ବିଚ୍ଛୁରଣ ସମାଧାନ କରି ଅପ୍ଟିକ୍ସ ମିନି-ଗେମ୍ ଅନଲକ୍ କରନ୍ତୁ',
    subjectTag: 'Optics',
    rewardBadgeId: 'badge-optics',
    rewardUnlockType: 'mini_game',
    rewardUnlockId: 'game-mirror-ray',
    rewardSummaryEn: 'Unlocks Optics Voyager Badge + Bonus Mirror & Light Beam Puzzle Mini-Game',
    rewardSummaryOr: 'ଅପ୍ଟିକ୍ସ ଭଏଜର୍ ବ୍ୟାଜ୍ + ବୋନସ୍ ଆଲୋକ-ଦର୍ପଣ ପଜଲ୍ ମିନି-ଗେମ୍ ଅନଲକ୍ ହୁଏ',
    stages: [
      {
        id: 'L4-S1',
        levelNumber: 4,
        stageIndex: 0,
        kind: 'mcq',
        chatChannelId: 'quest-L4-S1',
        xpReward: 55,
        topicEn: 'Spherical Mirrors in Real Life',
        topicOr: 'ଗୋଲାକାର ଦର୍ପଣର ବ୍ୟବହାର',
        promptEn:
          'Which mirror is used as a rear-view mirror in scooters and cars because it always forms an erect image with a wider field of view?',
        promptOr:
          'ସ୍କୁଟର୍ ଓ କାର୍‌ର ପଛ ଦୃଶ୍ୟ ଦେଖିବା ପାଇଁ କେଉଁ ଦର୍ପଣ ବ୍ୟବହୃତ ହୁଏ ଯାହା ସର୍ବଦା ସଳଖ ଓ ବ୍ୟାପକ ଦୃଶ୍ୟ ଦେଖାଏ?',
        hintEn: 'This mirror bulges outward and diverges light rays.',
        hintOr: 'ଏହି ଦର୍ପଣର ପ୍ରତିଫଳକ ପୃଷ୍ଠ ବାହାରକୁ ଉଠିଥାଏ।',
        explanationEn:
          'A Convex mirror always forms a virtual, erect, and diminished image, giving drivers a much wider rear field of view.',
        explanationOr:
          'ଉତ୍ତଳ ଦର୍ପଣ (Convex Mirror) ସର୍ବଦା ଆଭାସୀ, ସଳଖ ଓ ଛୋଟ ପ୍ରତିବିମ୍ବ ସୃଷ୍ଟି କରେ, ଫଳରେ ଡ୍ରାଇଭର୍ ପଛର ବଡ଼ ଅଞ୍ଚଳ ଦେଖିପାରନ୍ତି।',
        options: [
          { id: 'a', en: 'Concave Mirror (ଅବତଳ ଦର୍ପଣ)', or: 'ଅବତଳ ଦର୍ପଣ (Concave Mirror)' },
          { id: 'b', en: 'Convex Mirror (ଉତ୍ତଳ ଦର୍ପଣ)', or: 'ଉତ୍ତଳ ଦର୍ପଣ (Convex Mirror)' },
          { id: 'c', en: 'Opaque Black Plate', or: 'ଅସ୍ୱଚ୍ଛ କଳା ପ୍ଲେଟ୍' },
          { id: 'd', en: 'Glass Prism', or: 'କାଚ ପ୍ରିଜମ୍' },
        ],
        correctOptionId: 'b',
      },
      {
        id: 'L4-S2',
        levelNumber: 4,
        stageIndex: 1,
        kind: 'sequence',
        chatChannelId: 'quest-L4-S2',
        xpReward: 75,
        topicEn: 'Team Puzzle: Order the Rainbow Spectrum (Most Bent → Least Bent)',
        topicOr: 'ଦଳଗତ ପ୍ରହେଳିକା: ପ୍ରିଜମ୍ ବର୍ଣ୍ଣାଳୀ କ୍ରମ (ସର୍ବାଧିକ ବଙ୍କା → ସର୍ବନିମ୍ନ ବଙ୍କା)',
        promptEn:
          'When white sunlight passes through a glass prism, arrange these spectrum colors from MOST deviated (shortest wavelength) to LEAST deviated (longest wavelength):',
        promptOr:
          'ଧଳା ସୂର୍ଯ୍ୟାଲୋକ ପ୍ରିଜମ୍ ଦେଇ ଗଲାବେଳେ ରଙ୍ଗଗୁଡ଼ିକୁ ସର୍ବାଧିକ ବିଚ୍ୟୁତ ରଙ୍ଗରୁ ସର୍ବନିମ୍ନ ବିଚ୍ୟୁତ ରଙ୍ଗ କ୍ରମରେ ସଜାନ୍ତୁ:',
        hintEn: 'Remember VIBGYOR from bottom (most bent) to top (least bent): Violet → Blue → Green → Red.',
        hintOr: 'VIBGYOR ମନେରଖନ୍ତୁ: ବାଇଗଣୀ (ସର୍ବାଧିକ ବଙ୍କା) → ନୀଳ → ସବୁଜ → ଲାଲ୍ (ସର୍ବନିମ୍ନ ବଙ୍କା)।',
        explanationEn:
          'Violet light has the shortest wavelength so it bends the most in glass, while Red light has the longest wavelength and bends the least.',
        explanationOr:
          'ବାଇଗଣୀ ଆଲୋକର ତରଙ୍ଗଦୈର୍ଘ୍ୟ ସବୁଠୁ କମ୍ ତେଣୁ ଏହା ସର୍ବାଧିକ ବଙ୍କା ହୁଏ, ଏବଂ ଲାଲ୍ ଆଲୋକ ସବୁଠୁ କମ୍ ବଙ୍କା ହୁଏ।',
        sequenceTokens: [
          { id: 'r-green', label: 'Green (ସବୁଜ)', subOr: 'ମଧ୍ୟମ' },
          { id: 'r-red', label: 'Red (ଲାଲ୍)', subOr: 'ସର୍ବନିମ୍ନ ବଙ୍କା' },
          { id: 'r-violet', label: 'Violet (ବାଇଗଣୀ)', subOr: 'ସର୍ବାଧିକ ବଙ୍କା' },
          { id: 'r-blue', label: 'Blue (ନୀଳ)', subOr: 'ଅଧିକ ବଙ୍କା' },
        ],
        correctSequence: ['r-violet', 'r-blue', 'r-green', 'r-red'],
      },
      {
        id: 'L4-S3',
        levelNumber: 4,
        stageIndex: 2,
        kind: 'mcq',
        chatChannelId: 'quest-L4-S3',
        xpReward: 60,
        topicEn: 'Law of Reflection',
        topicOr: 'ଆଲୋକ ପ୍ରତିଫଳନ ନିୟମ',
        promptEn:
          'A ray of light strikes a plane mirror at an angle of incidence of 35° to the normal. What is the angle of reflection?',
        promptOr:
          'ଏକ ଆଲୋକ ରଶ୍ମି ସମତଳ ଦର୍ପଣରେ ଅଭିଲମ୍ବ ସହ 35° ଆପତନ କୋଣରେ ପଡ଼ିଲେ ପ୍ରତିଫଳନ କୋଣ କେତେ ହେବ?',
        hintEn: 'First Law of Reflection: Angle of incidence (∠i) equals Angle of reflection (∠r).',
        hintOr: 'ପ୍ରତିଫଳନ ନିୟମ: ଆପତନ କୋଣ (∠i) = ପ୍ରତିଫଳନ କୋଣ (∠r)।',
        explanationEn:
          'According to the Law of Reflection, ∠i = ∠r. Therefore, if ∠i = 35°, the angle of reflection ∠r is also 35°.',
        explanationOr:
          'ଆଲୋକ ପ୍ରତିଫଳନ ନିୟମ ଅନୁଯାୟୀ ∠i = ∠r। ତେଣୁ ପ୍ରତିଫଳନ କୋଣ ମଧ୍ୟ 35° ହେବ।',
        options: [
          { id: 'a', en: '55°', or: '55°' },
          { id: 'b', en: '35°', or: '35°' },
          { id: 'c', en: '70°', or: '70°' },
          { id: 'd', en: '90°', or: '90°' },
        ],
        correctOptionId: 'b',
      },
    ],
  },
];

export const SCIENCE_EXPRESSIONS: ScienceExpressionItem[] = [
  {
    id: 'expr-photosynthesis',
    chatChannelId: 'expr-photosynthesis',
    category: 'Biology',
    formula: '6CO₂ + 6H₂O —(Light / Chlorophyll)→ C₆H₁₂O₆ + 6O₂',
    nameEn: 'Photosynthesis Reaction',
    nameOr: 'ଆଲୋକ ସଂଶ୍ଳେଷଣ ସମୀକରଣ',
    conceptEn: 'Green plants convert solar energy into chemical energy stored as glucose while releasing oxygen.',
    conceptOr: 'ସବୁଜ ଉଦ୍ଭିଦ ସୂର୍ଯ୍ୟାଲୋକ ଶକ୍ତିକୁ ଗ୍ଲୁକୋଜ୍ ରୂପରେ ରାସାୟନିକ ଶକ୍ତିରେ ପରିଣତ କରି ଅମ୍ଳଜାନ ଛାଡ଼ନ୍ତି।',
    variablesEn: 'CO₂: Carbon Dioxide · H₂O: Water · C₆H₁₂O₆: Glucose · O₂: Oxygen',
    variablesOr: 'CO₂: ଅଙ୍ଗାରକାମ୍ଳ · H₂O: ଜଳ · C₆H₁₂O₆: ଗ୍ଲୁକୋଜ୍ · O₂: ଅମ୍ଳଜାନ',
    realLifeEn: 'Paddy fields across Odisha produce grain starch using sunlight during Kharif & Rabi seasons.',
    realLifeOr: 'ଓଡ଼ିଶାର ଧାନ କ୍ଷେତରେ ସୂର୍ଯ୍ୟାଲୋକ ଦ୍ୱାରା ଧାନ ଗଛ ଖାଦ୍ୟ ଓ ଶସ୍ୟ ପ୍ରସ୍ତୁତ କରେ।',
    xpReward: 25,
    questPromptEn: 'How many molecules of Oxygen (O₂) are released for every 1 molecule of Glucose formed?',
    questPromptOr: 'ଗୋଟିଏ ଗ୍ଲୁକୋଜ୍ ଅଣୁ ତିଆରି ହେବାବେଳେ କେତୋଟି ଅମ୍ଳଜାନ (O₂) ଅଣୁ ନିର୍ଗତ ହୁଏ?',
    questOptions: [
      { id: 'a', en: '2 molecules', or: '୨ଟି ଅଣୁ' },
      { id: 'b', en: '6 molecules', or: '୬ଟି ଅଣୁ' },
      { id: 'c', en: '12 molecules', or: '୧୨ଟି ଅଣୁ' },
    ],
    correctOptionId: 'b',
    questExplanationEn: 'The balanced equation yields exactly 6 molecules of O₂ per 1 molecule of C₆H₁₂O₆.',
    questExplanationOr: 'ସନ୍ତୁଳିତ ସମୀକରଣରେ ୧ଟି C₆H₁₂O₆ ସହ ଠିକ୍ ୬ଟି O₂ ଅଣୁ ନିର୍ଗତ ହୁଏ।',
  },
  {
    id: 'expr-ohms-law',
    chatChannelId: 'expr-ohms-law',
    category: 'Physics',
    formula: 'V = I × R',
    nameEn: "Ohm's Law",
    nameOr: 'ଓମ୍‌ଙ୍କ ନିୟମ',
    conceptEn: 'At constant temperature, voltage across a conductor is directly proportional to current through it.',
    conceptOr: 'ସ୍ଥିର ତାପମାତ୍ରାରେ ପରିବାହୀର ଦୁଇ ପ୍ରାନ୍ତର ବିଭବାନ୍ତର (V) ବିଦ୍ୟୁତ୍ ସ୍ରୋତ (I) ସହ ସମାନୁପାତୀ।',
    variablesEn: 'V: Voltage (Volts) · I: Current (Amperes) · R: Resistance (Ohms Ω)',
    variablesOr: 'V: ବିଭବାନ୍ତର (ଭୋଲ୍ଟ) · I: ବିଦ୍ୟୁତ୍ ସ୍ରୋତ (ଆମ୍ପିୟର୍) · R: ପ୍ରତିରୋଧ (ଓମ୍ Ω)',
    realLifeEn: 'Fan regulators add resistance to reduce current and slow down a classroom ceiling fan.',
    realLifeOr: 'ପଙ୍ଖା ରେଗୁଲେଟର୍ ପ୍ରତିରୋଧ ବଢ଼ାଇ ବିଦ୍ୟୁତ୍ ସ୍ରୋତ କମାଇ ପଙ୍ଖାର ବେଗ ନିୟନ୍ତ୍ରଣ କରେ।',
    xpReward: 25,
    questPromptEn: 'If current I = 2 A flows through a 9 Ω bulb, what is the battery voltage V?',
    questPromptOr: 'ଯଦି 9 Ω ବଲ୍ବ ଦେଇ 2 A ସ୍ରୋତ ପ୍ରବାହିତ ହୁଏ, ତେବେ ଭୋଲ୍ଟେଜ୍ V କେତେ?',
    questOptions: [
      { id: 'a', en: '4.5 V', or: '4.5 V' },
      { id: 'b', en: '18 V', or: '18 V' },
      { id: 'c', en: '11 V', or: '11 V' },
    ],
    correctOptionId: 'b',
    questExplanationEn: 'V = I × R = 2 A × 9 Ω = 18 V.',
    questExplanationOr: 'V = I × R = 2 × 9 = 18 V।',
  },
  {
    id: 'expr-newton-second',
    chatChannelId: 'expr-newton-second',
    category: 'Physics',
    formula: 'F = m × a',
    nameEn: "Newton's Second Law of Motion",
    nameOr: 'ନିଉଟନ୍‌ଙ୍କ ଦ୍ୱିତୀୟ ଗତି ନିୟମ',
    conceptEn: 'Net force acting on an object equals its mass multiplied by its acceleration.',
    conceptOr: 'କୌଣସି ବସ୍ତୁ ଉପରେ ପ୍ରୟୋଗ ବଳ (F) ତାହାର ବସ୍ତୁତ୍ୱ (m) ଓ ତ୍ୱରଣ (a) ର ଗୁଣଫଳ ସହ ସମାନ।',
    variablesEn: 'F: Force (Newtons N) · m: Mass (kg) · a: Acceleration (m/s²)',
    variablesOr: 'F: ବଳ (ନିଉଟନ୍ N) · m: ବସ୍ତୁତ୍ୱ (kg) · a: ତ୍ୱରଣ (m/s²)',
    realLifeEn: 'Pushing an empty bicycle accelerates much faster than pushing a loaded cart with the same force.',
    realLifeOr: 'ସମାନ ବଳ ଦେଲେ ଖାଲି ସାଇକେଲ୍ ଭାରି ଗାଡ଼ି ଅପେକ୍ଷା ଅଧିକ ବେଗରେ ତ୍ୱରିତ ହୁଏ।',
    xpReward: 25,
    questPromptEn: 'What force is required to accelerate a 5 kg school science trolley at 3 m/s²?',
    questPromptOr: '5 kg ବସ୍ତୁତ୍ୱ ବିଶିଷ୍ଟ ଟ୍ରଲିକୁ 3 m/s² ତ୍ୱରଣ ଦେବାକୁ କେତେ ବଳ ଦରକାର?',
    questOptions: [
      { id: 'a', en: '8 N', or: '8 N' },
      { id: 'b', en: '15 N', or: '15 N' },
      { id: 'c', en: '1.67 N', or: '1.67 N' },
    ],
    correctOptionId: 'b',
    questExplanationEn: 'F = m × a = 5 kg × 3 m/s² = 15 N.',
    questExplanationOr: 'F = m × a = 5 × 3 = 15 N।',
  },
  {
    id: 'expr-neutralization',
    chatChannelId: 'expr-neutralization',
    category: 'Chemistry',
    formula: 'HCl + NaOH → NaCl + H₂O',
    nameEn: 'Acid-Base Neutralization',
    nameOr: 'ଅମ୍ଳ-କ୍ଷାର ପ୍ରଶମନ ପ୍ରତିକ୍ରିୟା',
    conceptEn: 'An acid reacts with a base to form a neutral salt and water, releasing heat.',
    conceptOr: 'ଅମ୍ଳ ଓ କ୍ଷାର ପ୍ରତିକ୍ରିୟା କରି ଲବଣ ଓ ଜଳ ଉତ୍ପନ୍ନ କରନ୍ତି, ଏହାକୁ ପ୍ରଶମନ ପ୍ରତିକ୍ରିୟା କୁହାଯାଏ।',
    variablesEn: 'HCl: Hydrochloric Acid · NaOH: Sodium Hydroxide · NaCl: Common Salt · H₂O: Water',
    variablesOr: 'HCl: ହାଇଡ୍ରୋକ୍ଲୋରିକ୍ ଅମ୍ଳ · NaOH: ସୋଡ଼ିୟମ୍ ହାଇଡ୍ରକ୍ସାଇଡ୍ · NaCl: ଲୁଣ · H₂O: ଜଳ',
    realLifeEn: 'Antacid tablets (milk of magnesia) neutralize excess stomach acid during indigestion.',
    realLifeOr: 'ପେଟରେ ଅମ୍ଳତା ବଢ଼ିଲେ କ୍ଷାରୀୟ ଆଣ୍ଟାସିଡ୍ ଔଷଧ ତାହାକୁ ପ୍ରଶମିତ କରେ।',
    xpReward: 25,
    questPromptEn: 'What are the two main products of any Acid + Base neutralization reaction?',
    questPromptOr: 'ଅମ୍ଳ ଓ କ୍ଷାରର ପ୍ରଶମନ ପ୍ରତିକ୍ରିୟାରୁ କେଉଁ ଦୁଇଟି ମୁଖ୍ୟ ପଦାର୍ଥ ସୃଷ୍ଟି ହୁଏ?',
    questOptions: [
      { id: 'a', en: 'Salt and Water', or: 'ଲବଣ ଓ ଜଳ' },
      { id: 'b', en: 'Hydrogen and Oxygen gas', or: 'ଉଦଜାନ ଓ ଅମ୍ଳଜାନ ଗ୍ୟାସ୍' },
      { id: 'c', en: 'Glucose and Carbon Dioxide', or: 'ଗ୍ଲୁକୋଜ୍ ଓ ଅଙ୍ଗାରକାମ୍ଳ' },
    ],
    correctOptionId: 'a',
    questExplanationEn: 'Acid + Base always yields Salt + Water (e.g., NaCl + H₂O).',
    questExplanationOr: 'ଅମ୍ଳ + କ୍ଷାର → ଲବଣ + ଜଳ (ଯଥା NaCl + H₂O)।',
  },
  {
    id: 'expr-mirror-formula',
    chatChannelId: 'expr-mirror-formula',
    category: 'Physics',
    formula: '1/f = 1/v + 1/u',
    nameEn: 'Spherical Mirror Formula',
    nameOr: 'ଗୋଲାକାର ଦର୍ପଣ ସୂତ୍ର',
    conceptEn: 'Relates focal length (f), image distance (v), and object distance (u) measured from the mirror pole.',
    conceptOr: 'ଦର୍ପଣର ଫୋକସ୍ ଦୂରତା (f), ପ୍ରତିବିମ୍ବ ଦୂରତା (v) ଓ ବସ୍ତୁ ଦୂରତା (u) ମଧ୍ୟରେ ସମ୍ପର୍କ ଦର୍ଶାଏ।',
    variablesEn: 'f: Focal length · v: Image distance · u: Object distance (Sign convention applies)',
    variablesOr: 'f: ଫୋକସ୍ ଦୂରତା · v: ପ୍ରତିବିମ୍ବ ଦୂରତା · u: ବସ୍ତୁ ଦୂରତା',
    realLifeEn: 'Solar cookers place the cooking pot at the focus (f) of a concave mirror to concentrate sunlight.',
    realLifeOr: 'ସୌର ଚୁଲିରେ ଅବତଳ ଦର୍ପଣର ଫୋକସ୍ ବିନ୍ଦୁରେ ହାଣ୍ଡି ରଖି ଖାଦ୍ୟ ରନ୍ଧାଯାଏ।',
    xpReward: 25,
    questPromptEn: 'If a concave mirror has Radius of Curvature R = 30 cm, what is its focal length f (= R/2)?',
    questPromptOr: 'ଯଦି ଏକ ଅବତଳ ଦର୍ପଣର ବକ୍ରତା ବ୍ୟାସାର୍ଦ୍ଧ R = 30 cm ହୁଏ, ତେବେ ଫୋକସ୍ ଦୂରତା f କେତେ?',
    questOptions: [
      { id: 'a', en: '60 cm', or: '60 cm' },
      { id: 'b', en: '15 cm', or: '15 cm' },
      { id: 'c', en: '10 cm', or: '10 cm' },
    ],
    correctOptionId: 'b',
    questExplanationEn: 'Focal length is half the radius of curvature: f = R / 2 = 30 / 2 = 15 cm.',
    questExplanationOr: 'ଫୋକସ୍ ଦୂରତା ବକ୍ରତା ବ୍ୟାସାର୍ଦ୍ଧର ଅଧା: f = 30 / 2 = 15 cm।',
  },
  {
    id: 'expr-electric-power',
    chatChannelId: 'expr-electric-power',
    category: 'Physics',
    formula: 'P = V × I',
    nameEn: 'Electrical Power',
    nameOr: 'ବିଦ୍ୟୁତ୍ ଶକ୍ତି (Power)',
    conceptEn: 'Rate at which electrical energy is consumed or converted into light, heat, or motion.',
    conceptOr: 'ଏକକ ସମୟରେ ବ୍ୟୟିତ ବିଦ୍ୟୁତ୍ ଶକ୍ତିକୁ ବିଦ୍ୟୁତ୍ କ୍ଷମତା ବା ପାୱାର୍ (ୱାଟ୍) କୁହାଯାଏ।',
    variablesEn: 'P: Power (Watts W) · V: Voltage (V) · I: Current (A)',
    variablesOr: 'P: କ୍ଷମତା (ୱାଟ୍ W) · V: ଭୋଲ୍ଟେଜ୍ (V) · I: ବିଦ୍ୟୁତ୍ ସ୍ରୋତ (A)',
    realLifeEn: 'Switching off two 60 W fans in an empty classroom saves 120 W every hour!',
    realLifeOr: 'ଖାଲି ଶ୍ରେଣୀଗୃହରେ ୨ଟି 60 W ପଙ୍ଖା ବନ୍ଦ କଲେ ପ୍ରତି ଘଣ୍ଟାରେ 120 W ବିଜୁଳି ବଞ୍ଚେ।',
    xpReward: 25,
    questPromptEn: 'An LED classroom lamp runs at 220 V and draws 0.1 A current. What is its power rating?',
    questPromptOr: 'ଏକ LED ବଲ୍ବ 220 V ରେ 0.1 A ବିଦ୍ୟୁତ୍ ସ୍ରୋତ ନେଲେ ତାହାର କ୍ଷମତା କେତେ ୱାଟ୍?',
    questOptions: [
      { id: 'a', en: '22 W', or: '22 W' },
      { id: 'b', en: '2200 W', or: '2200 W' },
      { id: 'c', en: '2.2 W', or: '2.2 W' },
    ],
    correctOptionId: 'a',
    questExplanationEn: 'P = V × I = 220 V × 0.1 A = 22 Watts (W).',
    questExplanationOr: 'P = V × I = 220 × 0.1 = 22 ୱାଟ୍ (W)।',
  },
  {
    id: 'expr-speed',
    chatChannelId: 'expr-speed',
    category: 'Physics',
    formula: 'v = d / t',
    nameEn: 'Average Speed Formula',
    nameOr: 'ହାରାହାରି ବେଗ ସୂତ୍ର',
    conceptEn: 'Speed measures total distance travelled divided by total time taken.',
    conceptOr: 'ମୋଟ ଅତିକ୍ରାନ୍ତ ଦୂରତାକୁ ମୋଟ ସମୟ ଦ୍ୱାରା ଭାଗ କଲେ ହାରାହାରି ବେଗ ମିଳେ।',
    variablesEn: 'v: Speed (m/s or km/h) · d: Distance · t: Time',
    variablesOr: 'v: ବେଗ · d: ଦୂରତା · t: ସମୟ',
    realLifeEn: 'Calculating how fast a school bus covers 15 km from village square to high school.',
    realLifeOr: 'ଗାଁ ଛକରୁ ବିଦ୍ୟାଳୟ ପର୍ଯ୍ୟନ୍ତ ସ୍କୁଲ୍ ବସ୍‌ର ବେଗ ମାପିବାରେ ଏହା ବ୍ୟବହୃତ ହୁଏ।',
    xpReward: 25,
    questPromptEn: 'A student cycles 6 km to school in 0.5 hours (30 min). What is the average speed?',
    questPromptOr: 'ଜଣେ ଛାତ୍ର 0.5 ଘଣ୍ଟା (୩୦ ମିନିଟ୍) ରେ 6 km ସାଇକେଲ୍ ଚଳାଇଲେ ବେଗ କେତେ?',
    questOptions: [
      { id: 'a', en: '3 km/h', or: '3 km/h' },
      { id: 'b', en: '12 km/h', or: '12 km/h' },
      { id: 'c', en: '6.5 km/h', or: '6.5 km/h' },
    ],
    correctOptionId: 'b',
    questExplanationEn: 'v = d / t = 6 km / 0.5 h = 12 km/h.',
    questExplanationOr: 'v = d / t = 6 / 0.5 = 12 km/h।',
  },
  {
    id: 'expr-respiration',
    chatChannelId: 'expr-respiration',
    category: 'Biology',
    formula: 'C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + Energy (ATP)',
    nameEn: 'Aerobic Cellular Respiration',
    nameOr: 'ବାୟୁଜୀବୀ କୋଷୀୟ ଶ୍ୱସନ',
    conceptEn: 'Cells break down glucose with oxygen inside mitochondria to release usable ATP energy.',
    conceptOr: 'ମାଇଟୋକଣ୍ଡ୍ରିଆ ମଧ୍ୟରେ ଅମ୍ଳଜାନ ଉପସ୍ଥିତିରେ ଗ୍ଲୁକୋଜ୍ ଭାଙ୍ଗି ATP ଶକ୍ତି ଉତ୍ପନ୍ନ ହୁଏ।',
    variablesEn: 'C₆H₁₂O₆: Glucose · O₂: Oxygen · ATP: Energy currency of the cell',
    variablesOr: 'C₆H₁₂O₆: ଗ୍ଲୁକୋଜ୍ · O₂: ଅମ୍ଳଜାନ · ATP: କୋଷର ଶକ୍ତି ମୁଦ୍ରା',
    realLifeEn: 'During sports relay races, your breathing rate rises to supply extra O₂ for ATP release.',
    realLifeOr: 'ଦୌଡ଼ ପ୍ରତିଯୋଗିତା ବେଳେ ଅଧିକ ATP ଶକ୍ତି ପାଇଁ ଆମର ଶ୍ୱାସକ୍ରିୟା ବଢ଼ିଯାଏ।',
    xpReward: 25,
    questPromptEn: 'Which cell organelle is called the "Powerhouse of the Cell" where aerobic respiration produces ATP?',
    questPromptOr: 'କେଉଁ କୋଷ ଅଙ୍ଗିକାକୁ "କୋଷର ଶକ୍ତି କେନ୍ଦ୍ର" କୁହାଯାଏ ଯେଉଁଠାରେ ATP ଉତ୍ପନ୍ନ ହୁଏ?',
    questOptions: [
      { id: 'a', en: 'Mitochondria (ମାଇଟୋକଣ୍ଡ୍ରିଆ)', or: 'ମାଇଟୋକଣ୍ଡ୍ରିଆ (Mitochondria)' },
      { id: 'b', en: 'Cell Wall', or: 'କୋଷ ପ୍ରାଚୀର' },
      { id: 'c', en: 'Vacuole', or: 'ରସଧାନୀ (Vacuole)' },
    ],
    correctOptionId: 'a',
    questExplanationEn: 'Mitochondria oxidize glucose in the presence of oxygen to generate abundant ATP energy.',
    questExplanationOr: 'ମାଇଟୋକଣ୍ଡ୍ରିଆ ଅମ୍ଳଜାନ ଉପସ୍ଥିତିରେ ଗ୍ଲୁକୋଜ୍ ଜାରଣ କରି ATP ଶକ୍ତି ଉତ୍ପନ୍ନ କରେ।',
  },
];

export const DIGITAL_BADGES: DigitalBadgeDef[] = [
  {
    id: 'badge-chlorophyll',
    titleEn: 'Chlorophyll Champion',
    titleOr: 'କ୍ଲୋରୋଫିଲ୍ ଚାମ୍ପିଅନ୍',
    criteriaEn: 'Complete Science Quest Level 1',
    criteriaOr: 'ବିଜ୍ଞାନ ଅଭିଯାନ ସ୍ତର ୧ ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ',
    accentColor: 'text-emerald-800',
    ringBg: 'bg-emerald-100 border-emerald-300',
    iconKey: 'leaf',
  },
  {
    id: 'badge-circuit',
    titleEn: 'Circuit Master',
    titleOr: 'ସର୍କିଟ୍ ମାଷ୍ଟର୍',
    criteriaEn: 'Complete Science Quest Level 2',
    criteriaOr: 'ବିଜ୍ଞାନ ଅଭିଯାନ ସ୍ତର ୨ ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ',
    accentColor: 'text-amber-800',
    ringBg: 'bg-amber-100 border-amber-300',
    iconKey: 'zap',
  },
  {
    id: 'badge-alchemist',
    titleEn: 'pH Alchemist',
    titleOr: 'pH ଆଲକେମିଷ୍ଟ୍',
    criteriaEn: 'Complete Science Quest Level 3',
    criteriaOr: 'ବିଜ୍ଞାନ ଅଭିଯାନ ସ୍ତର ୩ ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ',
    accentColor: 'text-violet-800',
    ringBg: 'bg-violet-100 border-violet-300',
    iconKey: 'flask',
  },
  {
    id: 'badge-optics',
    titleEn: 'Optics Voyager',
    titleOr: 'ଅପ୍ଟିକ୍ସ ଭଏଜର୍',
    criteriaEn: 'Complete Science Quest Level 4',
    criteriaOr: 'ବିଜ୍ଞାନ ଅଭିଯାନ ସ୍ତର ୪ ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ',
    accentColor: 'text-sky-800',
    ringBg: 'bg-sky-100 border-sky-300',
    iconKey: 'sun',
  },
  {
    id: 'badge-expressions',
    titleEn: 'Expression Architect',
    titleOr: 'ବିଜ୍ଞାନ ସୂତ୍ର ବିଶାରଦ',
    criteriaEn: 'Master 4+ Science Expressions',
    criteriaOr: '୪ଟି ବା ଅଧିକ ବିଜ୍ଞାନ ସୂତ୍ର ସମାଧାନ କରନ୍ତୁ',
    accentColor: 'text-indigo-800',
    ringBg: 'bg-indigo-100 border-indigo-300',
    iconKey: 'sigma',
  },
  {
    id: 'badge-mentor',
    titleEn: 'Collaborative Mentor',
    titleOr: 'ସହଯୋଗୀ ବନ୍ଧୁ',
    criteriaEn: 'Share a helpful explanation in Quest Chat',
    criteriaOr: 'କୁଏଷ୍ଟ୍ ଚାଟ୍‌ରେ ସନ୍ଦେହ ସମାଧାନରେ ସାହାଯ୍ୟ କରନ୍ତୁ',
    accentColor: 'text-rose-800',
    ringBg: 'bg-rose-100 border-rose-300',
    iconKey: 'heart',
  },
];

export const ALL_CHAT_CHANNELS: ChatChannelMeta[] = [
  ...QUEST_LEVELS.flatMap((lvl) =>
    lvl.stages.map((st) => ({
      id: st.chatChannelId,
      group: 'quest' as const,
      badgeLabel: `L${lvl.levelNumber} · Q${st.stageIndex + 1}`,
      titleEn: st.topicEn,
      titleOr: st.topicOr,
      contextEn: st.promptEn,
      contextOr: st.promptOr,
    }))
  ),
  ...SCIENCE_EXPRESSIONS.map((expr) => ({
    id: expr.chatChannelId,
    group: 'expression' as const,
    badgeLabel: expr.category,
    titleEn: expr.nameEn,
    titleOr: expr.nameOr,
    contextEn: expr.questPromptEn,
    contextOr: expr.questPromptOr,
    formula: expr.formula,
  })),
];
