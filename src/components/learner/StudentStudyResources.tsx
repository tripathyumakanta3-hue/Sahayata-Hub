import { useEffect, useMemo, useState } from 'react';
import {
  Layers,
  BookOpenCheck,
  Award,
  RotateCw,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  GraduationCap,
  CheckSquare,
  Square,
  Lightbulb,
} from 'lucide-react';
import type { Language } from '../../types';
import { ReadAloudButton } from '../ReadAloudButton';

interface StudentStudyResourcesProps {
  lang: Language;
  selectedClass: string;
  selectedSubject: string;
}

interface FlashcardItem {
  id: string;
  gradeGroup: '6-8' | '9-10' | '11-12' | 'all';
  subject: string;
  frontEn: string;
  frontOr: string;
  backEn: string;
  backOr: string;
  formula?: string;
}

interface ExamPrepGuide {
  id: string;
  gradeGroup: '6-8' | '9-10' | '11-12' | 'all';
  subject: string;
  titleEn: string;
  titleOr: string;
  boardTag: string;
  keyTopicsEn: string[];
  keyTopicsOr: string[];
  highYieldFormulaEn: string;
  highYieldFormulaOr: string;
  examTipEn: string;
  examTipOr: string;
}

interface ScholarshipItem {
  id: string;
  nameEn: string;
  nameOr: string;
  levelEn: string;
  levelOr: string;
  benefitEn: string;
  benefitOr: string;
  eligibilityEn: string;
  eligibilityOr: string;
  portal: string;
}

interface CareerStreamItem {
  id: string;
  streamEn: string;
  streamOr: string;
  afterEn: string;
  afterOr: string;
  rolesEn: string[];
  rolesOr: string[];
  examsEn: string;
  examsOr: string;
}

const STORAGE_KEY_MASTERED = 'sahayata_hub_student_flashcards_mastered_v1';
const STORAGE_KEY_CHECKLIST = 'sahayata_hub_student_examprep_checks_v1';

const FLASHCARDS: FlashcardItem[] = [
  {
    id: 'sci-photosynthesis',
    gradeGroup: 'all',
    subject: 'Science',
    frontEn: 'What is the balanced chemical equation for Photosynthesis?',
    frontOr: 'ଆଲୋକ ସଂଶ୍ଳେଷଣର ସନ୍ତୁଳିତ ରାସାୟନିକ ସମୀକରଣ କ’ଣ?',
    backEn:
      'Green plants convert CO₂ and water into glucose and oxygen in the presence of sunlight and chlorophyll. Excess glucose is stored as starch.',
    backOr:
      'ସବୁଜ ଉଦ୍ଭିଦ ସୂର୍ଯ୍ୟାଲୋକ ଓ ପତ୍ରହରିତ ଉପସ୍ଥିତିରେ ଅଙ୍ଗାରକାମ୍ଳ ଓ ଜଳରୁ ଗ୍ଲୁକୋଜ୍ ଏବଂ ଅମ୍ଳଜାନ ପ୍ରସ୍ତୁତ କରନ୍ତି। ଅତିରିକ୍ତ ଗ୍ଲୁକୋଜ୍ ଶ୍ୱେତସାର ରୂପେ ସଞ୍ଚିତ ରହେ।',
    formula: '6CO₂ + 12H₂O → C₆H₁₂O₆ + 6O₂ + 6H₂O',
  },
  {
    id: 'sci-ohms-law',
    gradeGroup: '9-10',
    subject: 'Science',
    frontEn: "State Ohm's Law and its SI unit of electrical resistance.",
    frontOr: 'ଓମ୍‌ଙ୍କ ନିୟମ ଓ ବିଦ୍ୟୁତ୍ ପ୍ରତିରୋଧର SI ଏକକ ଲେଖ।',
    backEn:
      'At constant temperature, the current (I) flowing through a conductor is directly proportional to the potential difference (V) across its ends. Resistance is measured in Ohms (Ω).',
    backOr:
      'ସ୍ଥିର ତାପମାତ୍ରାରେ ପରିବାହୀ ମଧ୍ୟରେ ପ୍ରବାହିତ ବିଦ୍ୟୁତ୍ ସ୍ରୋତ (I) ଏହାର ଦୁଇ ପ୍ରାନ୍ତର ବିଭବାନ୍ତର (V) ସହ ସମାନୁପାତୀ। ପ୍ରତିରୋଧର ଏକକ ଓମ୍ (Ω)।',
    formula: 'V = I × R   (1 Ω = 1 V / 1 A)',
  },
  {
    id: 'sci-mirror-formula',
    gradeGroup: '9-10',
    subject: 'Science',
    frontEn: 'Write the Mirror Formula and Magnification formula for spherical mirrors.',
    frontOr: 'ଗୋଲାକାର ଦର୍ପଣ ପାଇଁ ଦର୍ପଣ ସୂତ୍ର ଓ ପରିବର୍ଦ୍ଧନ (Magnification) ସୂତ୍ର ଲେଖ।',
    backEn:
      'Where f = focal length, v = image distance, u = object distance. Concave mirrors have negative focal length; convex mirrors have positive focal length.',
    backOr:
      'ଯେଉଁଠାରେ f = ଫୋକାଲ୍ ଦୂରତା, v = ପ୍ରତିବିମ୍ବ ଦୂରତା, u = ବସ୍ତୁ ଦୂରତା। ଅବତଳ ଦର୍ପଣର f ଋଣାତ୍ମକ ଓ ଉତ୍ତଳ ଦର୍ପଣର f ଧନାତ୍ମକ।',
    formula: '1/f = 1/v + 1/u   |   m = -v/u = h₂/h₁',
  },
  {
    id: 'sci-cell-powerhouse',
    gradeGroup: '6-8',
    subject: 'Science',
    frontEn: 'Why are Mitochondria called the powerhouse of the cell?',
    frontOr: 'ମାଇଟୋକଣ୍ଡ୍ରିଆକୁ କୋଷର ଶକ୍ତିକେନ୍ଦ୍ର କାହିଁକି କୁହାଯାଏ?',
    backEn:
      'Mitochondria release chemical energy during aerobic cellular respiration in the form of ATP (Adenosine Triphosphate) molecules needed for all life activities.',
    backOr:
      'ମାଇଟୋକଣ୍ଡ୍ରିଆ କୋଷୀୟ ଶ୍ୱସନ ମାଧ୍ୟମରେ ATP ରୂପରେ ଜୈବିକ ଶକ୍ତି ଉତ୍ପନ୍ନ କରେ, ଯାହା ଶରୀରର ସମସ୍ତ କାର୍ଯ୍ୟ ପାଇଁ ଆବଶ୍ୟକ।',
  },
  {
    id: 'sci-newtons-second',
    gradeGroup: '11-12',
    subject: 'Science',
    frontEn: "Express Newton's Second Law of Motion in terms of linear momentum.",
    frontOr: 'ରୈଖିକ ସଂବେଗ ଆଧାରରେ ନିଉଟନ୍‌ଙ୍କ ଦ୍ୱିତୀୟ ଗତି ନିୟମ ଲେଖ।',
    backEn:
      'The net external force acting on a body equals the rate of change of its linear momentum with time. For constant mass m, this reduces to F = m·a.',
    backOr:
      'କୌଣସି ବସ୍ତୁ ଉପରେ ପ୍ରୟୋଗ ହେଉଥିବା ବଳ ଏହାର ସଂବେଗ ପରିବର୍ତ୍ତନର ହାର ସହ ସମାନ। ସ୍ଥିର ବସ୍ତୁତ୍ୱ ପାଇଁ F = m·a।',
    formula: 'F = dp/dt = m · a',
  },
  {
    id: 'math-quadratic',
    gradeGroup: '9-10',
    subject: 'Mathematics',
    frontEn: 'What is the Quadratic Formula and Discriminant condition for real roots?',
    frontOr: 'ଦ୍ୱିଘାତ ସମୀକରଣ ସୂତ୍ର ଓ ବାସ୍ତବ ମୂଳ ପାଇଁ ବିଭେଦକ (D) ର ସର୍ତ୍ତ କ’ଣ?',
    backEn:
      'For ax² + bx + c = 0, Discriminant D = b² - 4ac. If D > 0: two distinct real roots; D = 0: two equal real roots; D < 0: no real roots.',
    backOr:
      'ax² + bx + c = 0 ପାଇଁ D = b² - 4ac। D > 0 ହେଲେ ଦୁଇଟି ଭିନ୍ନ ବାସ୍ତବ ମୂଳ, D = 0 ହେଲେ ଦୁଇଟି ସମାନ ମୂଳ ଓ D < 0 ହେଲେ ବାସ୍ତବ ମୂଳ ନାହିଁ।',
    formula: 'x = (-b ± √(b² - 4ac)) / 2a',
  },
  {
    id: 'math-pythagoras',
    gradeGroup: '6-8',
    subject: 'Mathematics',
    frontEn: 'State the Pythagoras Theorem and give two common Pythagorean triplets.',
    frontOr: 'ପିଥାଗୋରାସ୍ ଉପପାଦ୍ୟ ଓ ଦୁଇଟି ସାଧାରଣ ପିଥାଗୋରିଆନ୍ ତ୍ରୟୀ ଲେଖ।',
    backEn:
      'In a right-angled triangle, the square of the hypotenuse equals the sum of squares of the other two sides. Common triplets: (3, 4, 5) and (5, 12, 13).',
    backOr:
      'ସମକୋଣୀ ତ୍ରିଭୁଜରେ କର୍ଣ୍ଣର ବର୍ଗ ଅନ୍ୟ ଦୁଇ ବାହୁର ବର୍ଗର ସମଷ୍ଟି ସହ ସମାନ। ଉଦାହରଣ: (3, 4, 5) ଏବଂ (5, 12, 13)।',
    formula: 'h² = p² + b²',
  },
  {
    id: 'math-trig-identities',
    gradeGroup: '9-10',
    subject: 'Mathematics',
    frontEn: 'List the three fundamental Trigonometric Identities.',
    frontOr: 'ତିନୋଟି ମୌଳିକ ତ୍ରିକୋଣମିତି ଅଭେଦ (Identities) ଲେଖ।',
    backEn:
      'These three identities connect sine, cosine, tangent, secant, and cosecant for any acute angle θ and are essential for BSE Odisha & CBSE proofs.',
    backOr:
      'ଏହି ତିନୋଟି ସୂତ୍ର ସାଇନ୍, କୋସାଇନ୍, ଟ୍ୟାନ୍ ଓ ସେକ୍ ମଧ୍ୟରେ ସମ୍ପର୍କ ଦର୍ଶାଏ ଏବଂ ବୋର୍ଡ ପରୀକ୍ଷାର ପ୍ରମାଣ ପ୍ରଶ୍ନ ପାଇଁ ଅତ୍ୟନ୍ତ ଗୁରୁତ୍ୱପୂର୍ଣ୍ଣ।',
    formula: 'sin²θ + cos²θ = 1  |  1 + tan²θ = sec²θ  |  1 + cot²θ = cosec²θ',
  },
  {
    id: 'math-ap-sum',
    gradeGroup: '11-12',
    subject: 'Mathematics',
    frontEn: 'Write the nth term and sum of first n terms of an Arithmetic Progression (AP).',
    frontOr: 'ସମାନ୍ତର ପ୍ରଗତି (AP) ର n-ତମ ପଦ ଓ ପ୍ରଥମ n ପଦର ସମଷ୍ଟି ସୂତ୍ର ଲେଖ।',
    backEn:
      'Here a = first term, d = common difference, n = number of terms, and l = last term.',
    backOr:
      'ଏଠାରେ a = ପ୍ରଥମ ପଦ, d = ସାଧାରଣ ଅନ୍ତର, n = ପଦ ସଂଖ୍ୟା ଏବଂ l = ଶେଷ ପଦ।',
    formula: 'aₙ = a + (n-1)d   |   Sₙ = (n/2)[2a + (n-1)d]',
  },
  {
    id: 'sst-odisha-formation',
    gradeGroup: 'all',
    subject: 'Social Studies',
    frontEn: 'When was Odisha formed as the first linguistic state in India, and who led the movement?',
    frontOr: 'ଓଡ଼ିଶା କେବେ ପ୍ରଥମ ଭାଷାଭିତ୍ତିକ ରାଜ୍ୟ ଭାବେ ଗଠିତ ହେଲା ଓ ଏହାର ମୁଖ୍ୟ ନେତା କିଏ ଥିଲେ?',
    backEn:
      'Odisha became a separate province on 1 April 1936 (observed as Utkala Dibasa). Utkala Gourab Madhusudan Das, Gopabandhu Das, and Maharaja Krushna Chandra Gajapati led the Utkal Sammilani movement.',
    backOr:
      '୧ ଏପ୍ରିଲ୍ ୧୯୩୬ ରେ ଓଡ଼ିଶା ସ୍ୱତନ୍ତ୍ର ପ୍ରଦେଶ ହେଲା (ଉତ୍କଳ ଦିବସ)। ଉତ୍କଳ ଗୌରବ ମଧୁସୂଦନ ଦାସ, ଗୋପବନ୍ଧୁ ଦାସ ଓ ମହାରାଜା କୃଷ୍ଣଚନ୍ଦ୍ର ଗଜପତି ଉତ୍କଳ ସମ୍ମିଳନୀର ନେତୃତ୍ୱ ନେଇଥିଲେ।',
  },
  {
    id: 'sst-fundamental-rights',
    gradeGroup: 'all',
    subject: 'Social Studies',
    frontEn: 'How many Fundamental Rights are guaranteed by the Indian Constitution?',
    frontOr: 'ଭାରତୀୟ ସମ୍ବିଧାନରେ କେତୋଟି ମୌଳିକ ଅଧିକାର ଦିଆଯାଇଛି?',
    backEn:
      'Six Fundamental Rights (Articles 12–35): Right to Equality, Freedom, Against Exploitation, Freedom of Religion, Cultural & Educational Rights, and Constitutional Remedies (Article 32).',
    backOr:
      'ଛଅଟି ମୌଳିକ ଅଧିକାର (ଧାରା ୧୨-୩୫): ସମାନତା, ସ୍ୱାଧୀନତା, ଶୋଷଣ ବିରୋଧୀ, ଧର୍ମ ସ୍ୱାଧୀନତା, ସାଂସ୍କୃତିକ ଓ ଶିକ୍ଷା ଅଧିକାର ଏବଂ ସାମ୍ବିଧାନିକ ପ୍ରତିକାର (ଧାରା ୩୨)।',
  },
  {
    id: 'eng-active-passive',
    gradeGroup: 'all',
    subject: 'English',
    frontEn: 'How do you convert Simple Past Active Voice into Passive Voice?',
    frontOr: 'Simple Past Active Voice କୁ Passive Voice ରେ କିପରି ପରିବର୍ତ୍ତନ କରାଯାଏ?',
    backEn:
      'Structure: Object + was/were + Past Participle (V3) + by + Subject. Example: "Rani wrote a letter" → "A letter was written by Rani."',
    backOr:
      'ଗଠନ: Object + was/were + V3 + by + Subject। ଉଦାହରଣ: "Rani wrote a letter" → "A letter was written by Rani."',
    formula: 'Active: S + V2 + O  →  Passive: O + was/were + V3 + by S',
  },
  {
    id: 'odia-alankara',
    gradeGroup: 'all',
    subject: 'Odia Literature',
    frontEn: 'Who is known as Kabi Samrat and Utkalmani in Odia literature & history?',
    frontOr: 'ଓଡ଼ିଆ ସାହିତ୍ୟ ଓ ଇତିହାସରେ କବିସମ୍ରାଟ ଓ ଉତ୍କଳମଣି ଭାବେ କିଏ ପରିଚିତ?',
    backEn:
      'Kabi Samrat Upendra Bhanja (famous for Baidehisha Bilasa) and Utkalmani Pandit Gopabandhu Das (founder of Satyabadi Bana Vidyalaya and The Samaja).',
    backOr:
      'କବିସମ୍ରାଟ ଉପେନ୍ଦ୍ର ଭଞ୍ଜ (‘ବୈଦେହୀଶ ବିଳାସ’ ରଚୟିତା) ଏବଂ ଉତ୍କଳମଣି ପଣ୍ଡିତ ଗୋପବନ୍ଧୁ ଦାସ (ସତ୍ୟବାଦୀ ବନବିଦ୍ୟାଳୟ ଓ ‘ସମାଜ’ ପ୍ରତିଷ୍ଠାତା)।',
  },
  {
    id: 'gk-hirakud-chilika',
    gradeGroup: 'all',
    subject: 'General Knowledge',
    frontEn: 'Name the longest earthen dam in the world and Asia’s largest brackish water lagoon (both in Odisha).',
    frontOr: 'ବିଶ୍ୱର ଦୀର୍ଘତମ ମାଟି ବନ୍ଧ ଓ ଏସିଆର ବୃହତ୍ତମ ଲୁଣି ହ୍ରଦ (ଉଭୟ ଓଡ଼ିଶାରେ) ର ନାମ କ’ଣ?',
    backEn:
      'Hirakud Dam across the Mahanadi River (Sambalpur, 25.8 km total length) and Chilika Lake (spread across Puri, Khordha, and Ganjam districts).',
    backOr:
      'ମହାନଦୀ ଉପରେ ହୀରାକୁଦ ବନ୍ଧ (ସମ୍ବଲପୁର) ଏବଂ ଚିଲିକା ହ୍ରଦ (ପୁରୀ, ଖୋର୍ଦ୍ଧା ଓ ଗଞ୍ଜାମ ଜିଲ୍ଲାରେ ବିସ୍ତୃତ)।',
  },
];

const EXAM_PREP_GUIDES: ExamPrepGuide[] = [
  {
    id: 'guide-sci-board',
    gradeGroup: '9-10',
    subject: 'Science',
    titleEn: 'Board Exam Science High-Scoring Blueprint (BSE / NCERT)',
    titleOr: 'ବୋର୍ଡ ପରୀକ୍ଷା ବିଜ୍ଞାନ ଉଚ୍ଚ ନମ୍ବର ରଣନୀତି (BSE / NCERT)',
    boardTag: 'BSE Odisha · NCERT',
    keyTopicsEn: [
      'Chemical Reactions & Equations: Balance equations and memorize 5 reaction types.',
      'Light — Reflection & Refraction: Practice all 6 concave mirror & convex lens ray diagrams.',
      'Life Processes: Neat labeled diagrams of Nephron, Human Heart, and Stomata.',
      'Electricity & Magnetism: Series vs Parallel resistor numericals + Fleming’s Rules.',
    ],
    keyTopicsOr: [
      'ରାସାୟନିକ ପ୍ରତିକ୍ରିୟା: ସମୀକରଣ ସନ୍ତୁଳନ ଓ ୫ ପ୍ରକାର ପ୍ରତିକ୍ରିୟା ମନେରଖନ୍ତୁ।',
      'ଆଲୋକ — ପ୍ରତିଫଳନ ଓ ପ୍ରତିସରଣ: ଅବତଳ ଦର୍ପଣ ଓ ଉତ୍ତଳ ଲେନ୍ସର ସମସ୍ତ ରଶ୍ମି ଚିତ୍ର ଅଭ୍ୟାସ କରନ୍ତୁ।',
      'ଜୀବନ ପ୍ରକ୍ରିୟା: ନେଫ୍ରନ୍, ମାନବ ହୃତ୍‌ପିଣ୍ଡ ଓ ଷ୍ଟୋମାଟାର ସ୍ପଷ୍ଟ ଚିତ୍ର ଅଭ୍ୟାସ କରନ୍ତୁ।',
      'ବିଦ୍ୟୁତ୍ ଓ ଚୁମ୍ବକତ୍ୱ: ଶ୍ରେଣୀ ଓ ସମାନ୍ତରାଳ ପ୍ରତିରୋଧ ଗଣିତ ଓ ଫ୍ଲେମିଂ ନିୟମ।',
    ],
    highYieldFormulaEn: 'P = V·I = I²R = V²/R  |  H = I²Rt  |  1/f = 1/v - 1/u (Lens)',
    highYieldFormulaOr: 'P = V·I = I²R = V²/R  |  H = I²Rt  |  1/f = 1/v - 1/u (ଲେନ୍ସ)',
    examTipEn: 'Always draw pencil-labeled diagrams on the right side and underline SI units in every numerical.',
    examTipOr: 'ସବୁବେଳେ ପେନ୍‌ସିଲ୍‌ରେ ପରିଷ୍କାର ଚିତ୍ର ଆଙ୍କନ୍ତୁ ଏବଂ ଗଣିତ ଉତ୍ତରରେ SI ଏକକ ନିଶ୍ଚୟ ଲେଖନ୍ତୁ।',
  },
  {
    id: 'guide-math-board',
    gradeGroup: 'all',
    subject: 'Mathematics',
    titleEn: 'Mathematics Full-Marks Revision Checklist',
    titleOr: 'ଗଣିତ ଶତପ୍ରତିଶତ ନମ୍ବର ପୁନରାବୃତ୍ତି ତାଲିକା',
    boardTag: 'BSE Odisha · NCERT',
    keyTopicsEn: [
      'Linear & Quadratic Equations: Cross-multiplication, factorization, and discriminant checks.',
      'Geometry Theorems: Thales (BPT), Pythagoras, and Tangent-to-Circle proofs step by step.',
      'Mensuration: Surface area & volume formulas for Cylinder, Cone, Sphere, and Frustum.',
      'Statistics & Probability: Mean (Assumed Mean), Median, Mode, and deck/dice probability.',
    ],
    keyTopicsOr: [
      'ସରଳ ଓ ଦ୍ୱିଘାତ ସମୀକରଣ: ଗୁଣନୀୟକ, ବଜ୍ରଗୁଣନ ଓ ବିଭେଦକ ଯାଞ୍ଚ ଅଭ୍ୟାସ କରନ୍ତୁ।',
      'ଜ୍ୟାମିତି ଉପପାଦ୍ୟ: ଥାଲେସ୍, ପିଥାଗୋରାସ୍ ଓ ବୃତ୍ତ ସ୍ପର୍ଶକ ପ୍ରମାଣ କ୍ରମାନୁସାରେ ଲେଖନ୍ତୁ।',
      'ପରିମିତି: ସିଲିଣ୍ଡର, କୋନ୍ ଓ ଗୋଲକର ପୃଷ୍ଠତଳ କ୍ଷେତ୍ରଫଳ ଓ ଆୟତନ ସୂତ୍ର।',
      'ପରିସଂଖ୍ୟାନ ଓ ସମ୍ଭାବ୍ୟତା: ମଧ୍ୟମାନ, ମଧ୍ୟମା, ବହୁଳକ ଓ ଲୁଡୋ/ତାସ ସମ୍ଭାବ୍ୟତା।',
    ],
    highYieldFormulaEn: 'Vol(Cone) = (1/3)πr²h  |  Vol(Sphere) = (4/3)πr³  |  Mode = 3·Median - 2·Mean',
    highYieldFormulaOr: 'କୋନ୍ ଆୟତନ = (1/3)πr²h  |  ଗୋଲକ = (4/3)πr³  |  Mode = 3·Median - 2·Mean',
    examTipEn: 'Write "Given", "Formula", and "Step-by-step substitution" clearly — step marking awards up to 60% even if final arithmetic slips.',
    examTipOr: '‘ଦତ୍ତ’, ‘ସୂତ୍ର’ ଏବଂ ‘ସୋପାନ କ୍ରମେ ଗଣନା’ ଲେଖନ୍ତୁ — ଷ୍ଟେପ୍ ମାର୍କିଂରେ ଭଲ ନମ୍ବର ମିଳେ।',
  },
  {
    id: 'guide-sst-eng',
    gradeGroup: 'all',
    subject: 'Social Studies',
    titleEn: 'Social Studies, English & Odia Writing Mastery',
    titleOr: 'ସାମାଜିକ ବିଜ୍ଞାନ, ଇଂରାଜୀ ଓ ଓଡ଼ିଆ ଲେଖା କୌଶଳ',
    boardTag: 'Classes 6 – 12',
    keyTopicsEn: [
      'History Timelines: Group Freedom Movement events chronologically (1857 → 1905 → 1920 → 1930 → 1942 → 1947).',
      'Geography Map Work: Practice marking Odisha rivers (Mahanadi, Brahmani, Baitarani), ports, and soil zones.',
      'English Grammar: Master Tense tables, Active/Passive voice, Reported Speech, and formal application format.',
      'Odia Essay & Pratisabda: Structure essays into Introduction (ଉପକ୍ରମ), Main Points, and Conclusion (ଉପସଂହାର).',
    ],
    keyTopicsOr: [
      'ଇତିହାସ ସମୟରେଖା: ସ୍ୱାଧୀନତା ଆନ୍ଦୋଳନ (୧୮୫୭ → ୧୯୨୦ → ୧୯୩୦ → ୧୯୪୨ → ୧୯୪୭) କ୍ରମରେ ମନେରଖନ୍ତୁ।',
      'ଭୂଗୋଳ ମାନଚିତ୍ର: ଓଡ଼ିଶାର ନଦୀ (ମହାନଦୀ, ବ୍ରାହ୍ମଣୀ, ବୈତରଣୀ), ବନ୍ଦର ଓ ମୃତ୍ତିକା ଅଞ୍ଚଳ ଚିହ୍ନଟ।',
      'ଇଂରାଜୀ ବ୍ୟାକରଣ: Tense, Active/Passive, Direct-Indirect Speech ଓ ଦରଖାସ୍ତ ଲେଖା ଶୈଳୀ।',
      'ଓଡ଼ିଆ ପ୍ରବନ୍ଧ: ଉପକ୍ରମ, ବିଷୟବସ୍ତୁ ଓ ଉପସଂହାର ଢାଞ୍ଚାରେ ସୁନ୍ଦର ଭାବେ ଲେଖନ୍ତୁ।',
    ],
    highYieldFormulaEn: '3-Point Answer Rule: 1 Heading + 3 Crisp Bullet Points + 1 Real Example',
    highYieldFormulaOr: '୩-ସୂତ୍ରୀ ଉତ୍ତର ନିୟମ: ୧ ଶୀର୍ଷକ + ୩ ସଂକ୍ଷିପ୍ତ ପଏଣ୍ଟ + ୧ ବାସ୍ତବ ଉଦାହରଣ',
    examTipEn: 'Reserve the last 10 minutes to underline keywords, check question numbers, and verify map labels.',
    examTipOr: 'ଶେଷ ୧୦ ମିନିଟ୍ ମୁଖ୍ୟ ଶବ୍ଦ ତଳେ ଗାର ଟାଣିବା ଓ ପ୍ରଶ୍ନ ନମ୍ବର ମିଳାଇବା ପାଇଁ ରଖନ୍ତୁ।',
  },
];

const SCHOLARSHIPS: ScholarshipItem[] = [
  {
    id: 'pathani-samanta',
    nameEn: 'Pathani Samanta Mathematics Talent Scholarship (PMST)',
    nameOr: 'ପଠାଣି ସାମନ୍ତ ଗଣିତ ମେଧା ବୃତ୍ତି (PMST)',
    levelEn: 'Class 6 & Class 9 (Odisha)',
    levelOr: 'ଷଷ୍ଠ ଓ ନବମ ଶ୍ରେଣୀ (ଓଡ଼ିଶା)',
    benefitEn: '₹5,000 / year financial scholarship for meritorious Odia medium students.',
    benefitOr: 'ମେଧାବୀ ଓଡ଼ିଆ ମାଧ୍ୟମ ଛାତ୍ରଛାତ୍ରୀଙ୍କ ପାଇଁ ବାର୍ଷିକ ₹୫,୦୦୦ ବୃତ୍ତି।',
    eligibilityEn: 'Students studying in Odisha Govt / Govt-aided schools who qualify the BSE Odisha PMST test.',
    eligibilityOr: 'ଓଡ଼ିଶା ସରକାରୀ/ଅନୁଦାନପ୍ରାପ୍ତ ବିଦ୍ୟାଳୟର ଛାତ୍ରଛାତ୍ରୀ ଯେଉଁମାନେ BSE PMST ପରୀକ୍ଷାରେ ଉତ୍ତୀର୍ଣ୍ଣ ହୁଅନ୍ତି।',
    portal: 'scholarship.odisha.gov.in',
  },
  {
    id: 'nmms',
    nameEn: 'National Means-cum-Merit Scholarship (NMMS)',
    nameOr: 'ଜାତୀୟ ମେଧା ଓ ଅର୍ଥନୈତିକ ବୃତ୍ତି (NMMS)',
    levelEn: 'Class 8 Exam → Benefits in Classes 9 to 12',
    levelOr: 'ଅଷ୍ଟମ ଶ୍ରେଣୀ ପରୀକ୍ଷା → ନବମରୁ ଦ୍ୱାଦଶ ପର୍ଯ୍ୟନ୍ତ ବୃତ୍ତି',
    benefitEn: '₹12,000 / year (₹1,000/month) directly via DBT to student bank account.',
    benefitOr: 'ବାର୍ଷିକ ₹୧୨,୦୦୦ (ମାସିକ ₹୧,୦୦୦) ସିଧାସଳଖ ବ୍ୟାଙ୍କ ଆକାଉଣ୍ଟକୁ।',
    eligibilityEn: 'Min 55% in Class 7 (50% SC/ST), parental income below ₹3.5 Lakh/year, Govt/aided schools.',
    eligibilityOr: 'ସପ୍ତମରେ ୫୫% ନମ୍ବର (SC/ST ୫୦%), ପାରିବାରିକ ଆୟ ₹୩.୫ ଲକ୍ଷରୁ କମ୍।',
    portal: 'scholarships.gov.in (NSP) / SCERT Odisha',
  },
  {
    id: 'nrts',
    nameEn: 'National Rural Talent Scholarship (NRTS)',
    nameOr: 'ଜାତୀୟ ଗ୍ରାମୀଣ ମେଧା ବୃତ୍ତି (NRTS)',
    levelEn: 'Class 9 (BSE Odisha)',
    levelOr: 'ନବମ ଶ୍ରେଣୀ (BSE ଓଡ଼ିଶା)',
    benefitEn: 'Monthly stipend through Class 9 & Class 10 for rural merit rank holders.',
    benefitOr: 'ଗ୍ରାମାଞ୍ଚଳର ମେଧାବୀ ଛାତ୍ରଛାତ୍ରୀଙ୍କ ପାଇଁ ନବମ ଓ ଦଶମ ଶ୍ରେଣୀରେ ମାସିକ ବୃତ୍ତି।',
    eligibilityEn: 'Top-performing Class 9 students selected via BSE Odisha block-level merit exam.',
    eligibilityOr: 'BSE ଓଡ଼ିଶା ବ୍ଲକ୍ ସ୍ତରୀୟ ମେଧା ପରୀକ୍ଷାରେ କୃତକାର୍ଯ୍ୟ ନବମ ଶ୍ରେଣୀ ଛାତ୍ରଛାତ୍ରୀ।',
    portal: 'bseodisha.ac.in',
  },
  {
    id: 'post-matric-medhabruti',
    nameEn: 'Odisha State Post-Matric & e-Medhabruti Scholarship',
    nameOr: 'ଓଡ଼ିଶା ରାଜ୍ୟ ପୋଷ୍ଟ-ମାଟ୍ରିକ୍ ଓ ଇ-ମେଧାବୃତ୍ତି',
    levelEn: 'Class 11, 12, +3, Diploma & Technical Courses',
    levelOr: '+୨, +୩, ଡିପ୍ଲୋମା ଓ ବୈଷୟିକ ଶିକ୍ଷା',
    benefitEn: '₹5,000 – ₹15,000+ / year tuition & maintenance support.',
    benefitOr: 'ବାର୍ଷିକ ₹୫,୦୦୦ – ₹୧୫,୦୦୦+ ଶିକ୍ଷା ଓ ଭତ୍ତା ସହାୟତା।',
    eligibilityEn: 'Odisha domicile students meeting category (SC/ST/OBC/SEBC/EBC) or merit (60%+) criteria.',
    eligibilityOr: 'ଓଡ଼ିଶାର ସ୍ଥାୟୀ ବାସିନ୍ଦା ଛାତ୍ରଛାତ୍ରୀ (SC/ST/OBC/SEBC କିମ୍ବା ୬୦%+ ମେଧା)।',
    portal: 'scholarship.odisha.gov.in',
  },
];

const CAREER_STREAMS: CareerStreamItem[] = [
  {
    id: 'science-tech',
    streamEn: 'Science, Engineering & Medical',
    streamOr: 'ବିଜ୍ଞାନ, ଇଞ୍ଜିନିୟରିଂ ଓ ଚିକିତ୍ସା',
    afterEn: 'After Class 10 (+2 Science: PCM / PCB)',
    afterOr: 'ଦଶମ ପରେ (+୨ ବିଜ୍ଞାନ: PCM / PCB)',
    rolesEn: ['Doctor / Pharmacist / Nurse', 'Software & Civil Engineer', 'ISRO / DRDO Scientist', 'Data Analyst'],
    rolesOr: ['ଡାକ୍ତର / ଫାର୍ମାସିଷ୍ଟ / ନର୍ସ', 'ସଫ୍ଟୱେର୍ ଓ ସିଭିଲ୍ ଇଞ୍ଜିନିୟର', 'ISRO / DRDO ବୈଜ୍ଞାନିକ', 'ଡାଟା ଆନାଲିଷ୍ଟ'],
    examsEn: 'OJEE, JEE Main, NEET-UG, NISER (NEST), OUAT',
    examsOr: 'OJEE, JEE Main, NEET-UG, NISER (NEST), OUAT',
  },
  {
    id: 'diploma-iti',
    streamEn: 'ITI, Polytechnic Diploma & Skill Trades',
    streamOr: 'ITI, ପଲିଟେକ୍ନିକ୍ ଡିପ୍ଲୋମା ଓ ଦକ୍ଷତା ତାଲିମ',
    afterEn: 'Directly After Class 10 (Fast Job-Ready Path)',
    afterOr: 'ସିଧାସଳଖ ଦଶମ ପରେ (ଶୀଘ୍ର ନିଯୁକ୍ତି ପଥ)',
    rolesEn: ['Junior Engineer (JE)', 'Electrician / Solar Technician', 'Railway Loco Pilot / Technician', 'CNC Machinist'],
    rolesOr: ['ଜୁନିଅର ଇଞ୍ଜିନିୟର (JE)', 'ଇଲେକ୍ଟ୍ରିସିଆନ୍ / ସୋଲାର୍ ଟେକ୍ନିସିଆନ୍', 'ରେଳବାଇ ଲୋକୋ ପାଇଲଟ୍', 'CNC ମେସିନିଷ୍ଟ'],
    examsEn: 'SAMS Odisha ITI/Diploma, RRB ALP, OSSC JE',
    examsOr: 'SAMS ଓଡ଼ିଶା ITI/ଡିପ୍ଲୋମା, RRB ALP, OSSC JE',
  },
  {
    id: 'commerce-arts-govt',
    streamEn: 'Commerce, Teaching, Agriculture & Civil Services',
    streamOr: 'ବାଣିଜ୍ୟ, ଶିକ୍ଷକତା, କୃଷି ଓ ପ୍ରଶାସନିକ ସେବା',
    afterEn: 'After Class 10 / 12 (Arts, Commerce, Agri-Science)',
    afterOr: 'ଦଶମ / ଦ୍ୱାଦଶ ପରେ (କଳା, ବାଣିଜ୍ୟ, କୃଷି ବିଜ୍ଞାନ)',
    rolesEn: ['OAS / IAS Officer', 'Govt. School Teacher (CT/B.Ed)', 'Banking & Chartered Accountant', 'Agriculture Officer (OUAT)'],
    rolesOr: ['OAS / IAS ଅଧିକାରୀ', 'ସରକାରୀ ଶିକ୍ଷକ (CT/B.Ed)', 'ବ୍ୟାଙ୍କିଂ ଓ CA', 'କୃଷି ଅଧିକାରୀ (OUAT)'],
    examsEn: 'OPSC OAS, UPSC, OTET/OSSTET, IBPS/SBI PO, SSC CGL, OUAT',
    examsOr: 'OPSC OAS, UPSC, OTET/OSSTET, IBPS/SBI PO, SSC CGL, OUAT',
  },
];

function matchesGradeGroup(selectedClass: string, group: '6-8' | '9-10' | '11-12' | 'all'): boolean {
  if (group === 'all') return true;
  const num = Number(selectedClass.replace(/\D/g, ''));
  if (!Number.isFinite(num) || num === 0) return true;
  if (group === '6-8') return num >= 6 && num <= 8;
  if (group === '9-10') return num >= 9 && num <= 10;
  return num >= 11 && num <= 12;
}

export function StudentStudyResources({
  lang,
  selectedClass,
  selectedSubject,
}: StudentStudyResourcesProps) {
  const isOr = lang === 'or';
  const [section, setSection] = useState<'flashcards' | 'examprep' | 'career'>('flashcards');
  const [showAllSubjects, setShowAllSubjects] = useState(false);

  // Flashcards state
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [masteredIds, setMasteredIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_MASTERED);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // Exam prep topic checklist state
  const [checkedTopics, setCheckedTopics] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CHECKLIST);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_MASTERED, JSON.stringify(masteredIds));
    } catch {
      // ignore storage errors
    }
  }, [masteredIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CHECKLIST, JSON.stringify(checkedTopics));
    } catch {
      // ignore storage errors
    }
  }, [checkedTopics]);

  const filteredFlashcards = useMemo(() => {
    if (showAllSubjects) return FLASHCARDS;
    const exact = FLASHCARDS.filter(
      (c) =>
        c.subject.toLowerCase() === selectedSubject.toLowerCase() &&
        matchesGradeGroup(selectedClass, c.gradeGroup)
    );
    if (exact.length > 0) return exact;
    const bySubject = FLASHCARDS.filter(
      (c) => c.subject.toLowerCase() === selectedSubject.toLowerCase()
    );
    return bySubject.length > 0 ? bySubject : FLASHCARDS;
  }, [selectedClass, selectedSubject, showAllSubjects]);

  useEffect(() => {
    setCardIndex(0);
    setFlipped(false);
  }, [selectedClass, selectedSubject, showAllSubjects]);

  const activeCard = filteredFlashcards[cardIndex] ?? filteredFlashcards[0];

  const toggleMastered = (id: string) => {
    setMasteredIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleTopicCheck = (key: string) => {
    setCheckedTopics((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const filteredGuides = useMemo(() => {
    const exact = EXAM_PREP_GUIDES.filter(
      (g) => g.subject.toLowerCase() === selectedSubject.toLowerCase()
    );
    return exact.length > 0 ? [...exact, ...EXAM_PREP_GUIDES.filter((g) => !exact.includes(g))] : EXAM_PREP_GUIDES;
  }, [selectedSubject]);

  const masteredInDeckCount = filteredFlashcards.filter((c) => masteredIds.includes(c.id)).length;

  return (
    <div className="space-y-6">
      {/* Sub-navigation between Flashcards, Exam Prep Guides, and Career / Scholarships */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            {isOr ? 'ଫ୍ଲାସ୍‌କାର୍ଡ, ପରୀକ୍ଷା ପ୍ରସ୍ତୁତି ଓ ବୃତ୍ତି ମାର୍ଗଦର୍ଶିକା' : 'Flashcards, Exam Prep & Career Guide'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            {isOr
              ? `${selectedClass} · ${selectedSubject} ପାଇଁ ଅଫଲାଇନ୍ ଅଧ୍ୟୟନ ସାଧନ`
              : `100% offline-ready revision deck and guidance tuned for ${selectedClass} · ${selectedSubject}`}
          </p>
        </div>

        <div
          role="tablist"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200"
        >
          {(
            [
              { id: 'flashcards', en: 'Flashcards', or: 'ଫ୍ଲାସ୍‌କାର୍ଡ', icon: Layers },
              { id: 'examprep', en: 'Exam Prep Guides', or: 'ପରୀକ୍ଷା ପ୍ରସ୍ତୁତି', icon: BookOpenCheck },
              { id: 'career', en: 'Scholarships & Career', or: 'ବୃତ୍ତି ଓ କ୍ୟାରିୟର୍', icon: Award },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSection(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer min-h-[40px] transition-colors ${
                  active
                    ? 'bg-slate-950 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white hover:text-slate-950'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{isOr ? tab.or : tab.en}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: INTERACTIVE FLIP FLASHCARDS */}
      {section === 'flashcards' && activeCard && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-600">
              <span className="font-mono-tabular font-semibold text-slate-900">
                {isOr ? 'କାର୍ଡ' : 'Card'} {cardIndex + 1} / {filteredFlashcards.length}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-emerald-800 font-semibold">
                {masteredInDeckCount} {isOr ? 'ଆୟତ୍ତ ହୋଇଛି' : 'mastered'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowAllSubjects((v) => !v)}
              className="text-xs sm:text-sm font-semibold text-indigo-700 hover:text-indigo-900 underline underline-offset-2 cursor-pointer min-h-[36px] px-2"
            >
              {showAllSubjects
                ? isOr
                  ? `କେବଳ ${selectedSubject} ଦେଖାନ୍ତୁ`
                  : `Filter by ${selectedSubject} only`
                : isOr
                ? `ସବୁ ବିଷୟର କାର୍ଡ ଦେଖନ୍ତୁ (${FLASHCARDS.length})`
                : `Browse all subjects (${FLASHCARDS.length} cards)`}
            </button>
          </div>

          <div
            onClick={() => setFlipped((f) => !f)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setFlipped((f) => !f);
              }
            }}
            className={`rounded-2xl border p-6 sm:p-8 min-h-[260px] flex flex-col justify-between cursor-pointer transition-colors ${
              flipped
                ? 'border-emerald-300 bg-emerald-50/70'
                : 'border-slate-200 bg-white hover:border-indigo-300'
            }`}
          >
            <div className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-500">
              <span>
                {activeCard.subject} · {flipped ? (isOr ? 'ଉତ୍ତର ଓ ବ୍ୟାଖ୍ୟା' : 'Answer & Concept') : (isOr ? 'ପ୍ରଶ୍ନ (ଓଲଟାଇବା ପାଇଁ କ୍ଲିକ୍ କରନ୍ତୁ)' : 'Question (Tap card to flip)')}
              </span>
              <span className="inline-flex items-center gap-1 text-indigo-700">
                <RotateCw className="w-3.5 h-3.5" />
                <span>{isOr ? 'ଓଲଟାନ୍ତୁ' : 'Flip'}</span>
              </span>
            </div>

            <div className="py-6 space-y-4">
              {!flipped ? (
                <h3 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
                  {isOr ? activeCard.frontOr : activeCard.frontEn}
                </h3>
              ) : (
                <div className="space-y-3">
                  <p className="text-base sm:text-lg text-slate-900 leading-relaxed font-medium">
                    {isOr ? activeCard.backOr : activeCard.backEn}
                  </p>
                  {activeCard.formula && (
                    <div className="rounded-xl border border-emerald-200 bg-white px-4 py-3 font-mono-tabular text-sm sm:text-base font-bold text-emerald-950">
                      {activeCard.formula}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div
              className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200/80"
              onClick={(e) => e.stopPropagation()}
            >
              <ReadAloudButton
                text={
                  flipped
                    ? `${isOr ? activeCard.backOr : activeCard.backEn}`
                    : `${isOr ? activeCard.frontOr : activeCard.frontEn}`
                }
                lang={lang}
              />

              <button
                type="button"
                onClick={() => toggleMastered(activeCard.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold border cursor-pointer min-h-[40px] transition-colors ${
                  masteredIds.includes(activeCard.id)
                    ? 'border-emerald-700 bg-emerald-800 text-white'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {masteredIds.includes(activeCard.id)
                    ? isOr
                      ? 'ଆୟତ୍ତ ହୋଇଗଲା'
                      : 'Mastered'
                    : isOr
                    ? 'ଆୟତ୍ତ ଚିହ୍ନଟ କରନ୍ତୁ'
                    : 'Mark as Mastered'}
                </span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setFlipped(false);
                setCardIndex((i) => (i > 0 ? i - 1 : filteredFlashcards.length - 1));
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[44px]"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{isOr ? 'ପୂର୍ବ କାର୍ଡ' : 'Previous'}</span>
            </button>

            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer min-h-[44px]"
            >
              <RotateCw className="w-4 h-4" />
              <span>{flipped ? (isOr ? 'ପ୍ରଶ୍ନ ଦେଖନ୍ତୁ' : 'Show Question') : (isOr ? 'ଉତ୍ତର ଦେଖନ୍ତୁ' : 'Reveal Answer')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFlipped(false);
                setCardIndex((i) => (i + 1) % filteredFlashcards.length);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[44px]"
            >
              <span>{isOr ? 'ପରବର୍ତ୍ତୀ କାର୍ଡ' : 'Next'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* SECTION 2: EXAM PREP GUIDES */}
      {section === 'examprep' && (
        <div className="space-y-5">
          {filteredGuides.map((guide) => {
            const topics = isOr ? guide.keyTopicsOr : guide.keyTopicsEn;
            const doneCount = topics.filter((_, idx) => checkedTopics[`${guide.id}-${idx}`]).length;
            return (
              <div key={guide.id} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-indigo-700">
                      {guide.subject} · {guide.boardTag}
                    </p>
                    <h3 className="text-lg font-bold text-slate-900">
                      {isOr ? guide.titleOr : guide.titleEn}
                    </h3>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono-tabular font-semibold text-emerald-800">
                      {doneCount}/{topics.length} {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ' : 'revised'}
                    </span>
                    <ReadAloudButton
                      text={`${isOr ? guide.titleOr : guide.titleEn}. ${topics.join('. ')}. ${
                        isOr ? guide.examTipOr : guide.examTipEn
                      }`}
                      lang={lang}
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  {topics.map((topic, idx) => {
                    const key = `${guide.id}-${idx}`;
                    const checked = Boolean(checkedTopics[key]);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleTopicCheck(key)}
                        className={`w-full text-left flex items-start gap-3 p-3 rounded-xl border transition-colors cursor-pointer ${
                          checked
                            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                            : 'border-slate-200 bg-slate-50/60 text-slate-800 hover:bg-slate-100/70'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                        )}
                        <span className={`text-sm sm:text-base leading-snug ${checked ? 'line-through opacity-80' : ''}`}>
                          {topic}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-xs font-semibold text-slate-500 mb-1">
                      {isOr ? 'ଗୁରୁତ୍ୱପୂର୍ଣ୍ଣ ସୂତ୍ର (High-Yield Formula)' : 'High-Yield Formula Sheet'}
                    </p>
                    <p className="font-mono-tabular text-sm font-bold text-slate-900">
                      {isOr ? guide.highYieldFormulaOr : guide.highYieldFormulaEn}
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 flex items-start gap-2.5">
                    <Lightbulb className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-semibold text-amber-900 mb-0.5">
                        {isOr ? 'ପରୀକ୍ଷା ହଲ୍ ଟିପ୍ସ' : 'Exam-Day Tip'}
                      </p>
                      <p className="text-sm text-amber-950 leading-snug">
                        {isOr ? guide.examTipOr : guide.examTipEn}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SECTION 3: SCHOLARSHIPS & CAREER PATHWAYS */}
      {section === 'career' && (
        <div className="space-y-6">
          {/* Odisha & National Scholarships */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 px-1">
              <Award className="w-5 h-5 text-emerald-800 shrink-0" />
              <h3 className="text-lg font-bold text-slate-900">
                {isOr ? 'ଓଡ଼ିଶା ଓ ଜାତୀୟ ଛାତ୍ରବୃତ୍ତି (Scholarships)' : 'Odisha & National Student Scholarships'}
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {SCHOLARSHIPS.map((sc) => (
                <div key={sc.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-emerald-800">
                        {isOr ? sc.levelOr : sc.levelEn}
                      </p>
                      <h4 className="text-base font-bold text-slate-900 mt-0.5">
                        {isOr ? sc.nameOr : sc.nameEn}
                      </h4>
                    </div>
                    <ReadAloudButton
                      text={`${isOr ? sc.nameOr : sc.nameEn}. ${isOr ? sc.benefitOr : sc.benefitEn}. ${
                        isOr ? sc.eligibilityOr : sc.eligibilityEn
                      }`}
                      lang={lang}
                    />
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    {isOr ? sc.benefitOr : sc.benefitEn}
                  </p>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {isOr ? sc.eligibilityOr : sc.eligibilityEn}
                  </p>
                  <p className="text-xs font-mono-tabular text-slate-500 pt-2 border-t border-slate-100">
                    {isOr ? 'ଅଫିସିଆଲ୍ ପୋର୍ଟାଲ୍:' : 'Official Portal:'} {sc.portal}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Career Pathways */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 px-1">
              <Compass className="w-5 h-5 text-indigo-700 shrink-0" />
              <h3 className="text-lg font-bold text-slate-900">
                {isOr ? 'ଦଶମ ଓ ଦ୍ୱାଦଶ ପରେ କ୍ୟାରିୟର୍ ପଥ' : 'Career Streams After Class 10 & Class 12'}
              </h3>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {CAREER_STREAMS.map((st) => (
                <div key={st.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-indigo-700">
                      {isOr ? st.afterOr : st.afterEn}
                    </p>
                    <h4 className="text-base font-bold text-slate-900 mt-0.5 flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4 text-indigo-700 shrink-0" />
                      <span>{isOr ? st.streamOr : st.streamEn}</span>
                    </h4>
                  </div>

                  <ul className="space-y-1.5 text-sm text-slate-700">
                    {(isOr ? st.rolesOr : st.rolesEn).map((role, rIdx) => (
                      <li key={rIdx} className="flex items-center gap-2">
                        <span className="text-emerald-700 font-bold">·</span>
                        <span>{role}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="pt-2.5 border-t border-slate-100 text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">
                      {isOr ? 'ମୁଖ୍ୟ ପରୀକ୍ଷା: ' : 'Key Entrance Exams: '}
                    </span>
                    <span className="font-mono-tabular">{isOr ? st.examsOr : st.examsEn}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
