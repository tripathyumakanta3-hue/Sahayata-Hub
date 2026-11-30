import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Express, NextFunction, Request, Response } from 'express';

export type LibraryClassName = 'Class 6' | 'Class 7' | 'Class 8' | 'Class 9' | 'Class 10';
export type LibrarySubjectName = 'Science' | 'Mathematics' | 'Social Studies' | 'English' | 'Odia';
export type LibraryResourceType = 'ppt' | 'notes' | 'flashcards' | 'quiz' | 'audio' | 'video';

export interface LibrarySlide {
  title: string;
  bullets: string[];
  note?: string;
}

export interface LibraryFlashcard {
  id: string;
  front: string;
  back: string;
  formula?: string;
}

export interface LibraryQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface DigitalLibraryResource {
  id: string;
  className: LibraryClassName;
  subject: LibrarySubjectName;
  chapterName: string;
  resourceType: LibraryResourceType;
  title: string;
  description: string;
  resourceUrl?: string;
  notesMarkdown?: string;
  slides?: LibrarySlide[];
  flashcards?: LibraryFlashcard[];
  quizQuestions?: LibraryQuizQuestion[];
  audioTranscript?: string;
  durationLabel?: string;
  isPublic: boolean;
  uploadedByUid: string;
  createdAt: string;
  updatedAt: string;
}

interface AdminCredentialStore {
  salt: string;
  hash: string;
  claimedAt: string;
}

const VALID_CLASSES: readonly LibraryClassName[] = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
];
const VALID_SUBJECTS: readonly LibrarySubjectName[] = [
  'Science',
  'Mathematics',
  'Social Studies',
  'English',
  'Odia',
];
const VALID_TYPES: readonly LibraryResourceType[] = [
  'ppt',
  'notes',
  'flashcards',
  'quiz',
  'audio',
  'video',
];

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LIBRARY_FILE = path.resolve(DATA_DIR, 'digital-library.json');
const ADMIN_CRED_FILE = path.resolve(DATA_DIR, 'library-admin.json');

// Session signing secret: env or in-memory random 32-byte key (never written to disk)
const TOKEN_SIGNING_SECRET =
  process.env.STUDY_LIBRARY_TOKEN_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

function getEnvPin(): string {
  return (process.env.STUDY_LIBRARY_ADMIN_PIN || '').trim();
}

function hashPinWithScrypt(pin: string, saltHex: string): string {
  const derived = crypto.scryptSync(pin, saltHex, 64);
  return derived.toString('hex');
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function signAdminToken(): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({ role: 'library_admin', exp: expiresAt, nonce: crypto.randomBytes(8).toString('hex') })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', TOKEN_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${signature}`, expiresAt };
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, providedSig] = parts;
  if (!payload || !providedSig) return false;

  const expectedSig = crypto
    .createHmac('sha256', TOKEN_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');

  if (!timingSafeCompareStrings(providedSig, expectedSig)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'library_admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

async function readAdminCredential(): Promise<AdminCredentialStore | null> {
  try {
    const raw = await fs.readFile(ADMIN_CRED_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AdminCredentialStore>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        claimedAt: typeof parsed.claimedAt === 'string' ? parsed.claimedAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function writeAdminCredential(store: AdminCredentialStore): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(ADMIN_CRED_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeId(raw?: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (cleaned.length >= 3) return cleaned;
  return `res_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

export const PRELOADED_SAMPLE_RESOURCES: DigitalLibraryResource[] = [
  // =========================================================================
  // SAMPLE CHAPTER 1: Class 9 Science — Matter in Our Surroundings
  // =========================================================================
  {
    id: 'c9_sci_matter_ppt',
    className: 'Class 9',
    subject: 'Science',
    chapterName: 'Matter in Our Surroundings',
    resourceType: 'ppt',
    title: 'Visual Slide Deck: States of Matter & Change of State',
    description: '6-slide classroom deck covering particle theory, solids/liquids/gases, latent heat, and evaporation.',
    durationLabel: '6 Slides',
    slides: [
      {
        title: '1. Physical Nature of Matter',
        bullets: [
          'Everything around us that occupies space and has mass is called matter.',
          'Matter is made of tiny particles with spaces between them.',
          'Particles of matter are continuously moving (kinetic energy increases with temperature).',
          'Particles attract each other; force of attraction is strongest in solids and weakest in gases.',
        ],
        note: 'Demonstrate diffusion by adding a drop of blue ink or potassium permanganate crystal into a glass of water.',
      },
      {
        title: '2. Three Classical States of Matter',
        bullets: [
          'Solids: Definite shape & volume, rigid, negligible compressibility (e.g., ice, iron, wood).',
          'Liquids: Definite volume but no fixed shape, flow freely (fluid), slightly compressible (e.g., water, milk).',
          'Gases: Neither fixed shape nor fixed volume, highly compressible (e.g., LPG, CNG, oxygen).',
        ],
        note: 'Compare compressibility using three syringes filled with chalk powder, water, and air.',
      },
      {
        title: '3. Effect of Temperature Change',
        bullets: [
          'Heating increases kinetic energy of particles, overcoming inter-particle attraction.',
          'Melting Point of ice = 273.15 K (0°C); Boiling Point of water = 373.15 K (100°C).',
          'Kelvin conversion formula: K = °C + 273.',
        ],
        note: 'Highlight why temperature stays constant during melting and boiling.',
      },
      {
        title: '4. Latent Heat & Sublimation',
        bullets: [
          'Latent Heat of Fusion: Heat required to convert 1 kg of solid into liquid at its melting point without raising temperature.',
          'Latent Heat of Vaporisation: Heat required to convert 1 kg of liquid into gas at its boiling point.',
          'Sublimation: Direct change from solid to gas without becoming liquid (e.g., camphor, naphthalene, dry ice).',
        ],
        note: 'Steam at 100°C causes more severe burns than boiling water at 100°C due to extra latent heat.',
      },
      {
        title: '5. Evaporation & Cooling Effect',
        bullets: [
          'Evaporation is a surface phenomenon occurring at any temperature below the boiling point.',
          'Factors increasing evaporation: larger surface area, higher temperature, lower humidity, higher wind speed.',
          'Cooling effect: Particles absorb heat energy from surroundings (e.g., earthen pot / matka cooling water, cotton clothes in summer).',
        ],
        note: 'Connect directly to Odisha summers: why earthen pots keep drinking water cool.',
      },
      {
        title: '6. Quick Board Exam Recap',
        bullets: [
          'SI unit of temperature: Kelvin (K); SI unit of pressure: Pascal (Pa).',
          'Dry Ice = Solid Carbon Dioxide (stored under high pressure).',
          'Evaporation vs Boiling: Evaporation is slow & surface-only; boiling is rapid & bulk phenomenon.',
        ],
        note: 'Ask students to convert 25°C and 300 K before closing the lesson.',
      },
    ],
    isPublic: true,
    uploadedByUid: 'seed_admin',
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: '2026-01-10T08:00:00.000Z',
  },
  {
    id: 'c9_sci_matter_notes',
    className: 'Class 9',
    subject: 'Science',
    chapterName: 'Matter in Our Surroundings',
    resourceType: 'notes',
    title: 'Complete Chapter Revision Notes & Formula Sheet',
    description: 'Structured BSE Odisha & NCERT summary covering definitions, Kelvin conversions, latent heat, and exam questions.',
    durationLabel: '5 min read',
    notesMarkdown: `# Matter in Our Surroundings (Class 9 Science)

## 1. Characteristics of Particles of Matter
- **Space between particles**: Sugar or salt dissolves evenly in water without raising the water level because its particles fit into spaces between water molecules.
- **Continuous motion (Diffusion)**: The intermixing of particles of two different types of matter on their own is called **diffusion**. Diffusion becomes faster on heating.
- **Force of attraction**: Strongest in solids (iron nail), intermediate in liquids (water), and weakest in gases (air).

## 2. Comparison of States of Matter
- **Solid**: Fixed shape, fixed volume, high density, cannot be compressed easily.
- **Liquid**: No fixed shape (takes container's shape), fixed volume, moderate density, flows easily.
- **Gas**: No fixed shape or volume, very low density, highly compressible (LPG cylinders & CNG tanks).

## 3. Temperature Conversion Formulas
- **Celsius to Kelvin**: \`T(K) = T(°C) + 273\`
- **Kelvin to Celsius**: \`T(°C) = T(K) - 273\`
- Example: \`27°C = 27 + 273 = 300 K\`

## 4. Latent Heat & State Changes
- **Melting (Fusion)**: Solid → Liquid at melting point (\`0°C / 273 K\` for ice).
- **Latent Heat**: "Hidden heat" absorbed during a change of state to overcome inter-particle forces without changing thermometer reading.
- **Sublimation**: Solid → Gas directly (e.g., Camphor / କର୍ପୂର, Ammonium chloride, Naphthalene balls).
- **Deposition**: Gas → Solid directly without passing through liquid state.

## 5. Evaporation & Daily-Life Applications
- **Why does an earthen pot (Matka) cool water in summer?** Tiny pores allow water to seep out and evaporate by absorbing latent heat from the remaining water inside.
- **Why wear cotton clothes in summer?** Cotton absorbs sweat well and exposes it to air for rapid evaporation, cooling the body.
- **Why does palm feel cold when acetone/perfume is applied?** Particles rapidly absorb heat from the palm and evaporate.`,
    isPublic: true,
    uploadedByUid: 'seed_admin',
    createdAt: '2026-01-10T08:05:00.000Z',
    updatedAt: '2026-01-10T08:05:00.000Z',
  },
  {
    id: 'c9_sci_matter_flashcards',
    className: 'Class 9',
    subject: 'Science',
    chapterName: 'Matter in Our Surroundings',
    resourceType: 'flashcards',
    title: 'Interactive Concept Flashcards (6 Cards)',
    description: 'Tap each card to flip between high-yield exam questions, formulas, and concise definitions.',
    durationLabel: '6 Cards',
    flashcards: [
      {
        id: 'm1',
        front: 'What is Diffusion, and how does temperature affect it?',
        back: 'Diffusion is the spontaneous intermixing of particles of two substances. Higher temperature increases kinetic energy, making diffusion much faster (e.g., smell of hot food travels far).',
      },
      {
        id: 'm2',
        front: 'How do you convert Celsius (°C) to Kelvin (K)?',
        back: 'Add 273 to the Celsius reading. For example, 25°C = 298 K and 100°C = 373 K.',
        formula: 'K = °C + 273',
      },
      {
        id: 'm3',
        front: 'Define Latent Heat of Fusion.',
        back: 'The amount of heat energy required to change 1 kg of a solid into liquid at atmospheric pressure at its melting point, with no rise in temperature.',
      },
      {
        id: 'm4',
        front: 'What is Sublimation? Give two examples.',
        back: 'Direct conversion of a solid into gas on heating (without becoming liquid). Examples: Camphor (କର୍ପୂର), Naphthalene balls, and Dry Ice (solid CO₂).',
      },
      {
        id: 'm5',
        front: 'Why is Solid CO₂ called Dry Ice?',
        back: 'Because under 1 atmosphere pressure, solid CO₂ converts directly into gaseous CO₂ without melting into a liquid state, leaving no wet residue.',
      },
      {
        id: 'm6',
        front: 'List the 4 factors that increase the rate of evaporation.',
        back: '1. Increase in surface area, 2. Increase in temperature, 3. Decrease in humidity, 4. Increase in wind speed.',
      },
    ],
    isPublic: true,
    uploadedByUid: 'seed_admin',
    createdAt: '2026-01-10T08:10:00.000Z',
    updatedAt: '2026-01-10T08:10:00.000Z',
  },
  {
    id: 'c9_sci_matter_quiz',
    className: 'Class 9',
    subject: 'Science',
    chapterName: 'Matter in Our Surroundings',
    resourceType: 'quiz',
    title: 'Chapter Self-Assessment Quiz (5 MCQs)',
    description: 'Practice exam-style multiple choice questions with instant score feedback and clear explanations.',
    durationLabel: '5 Questions',
    quizQuestions: [
      {
        question: 'Which temperature on the Kelvin scale is equal to 27°C?',
        options: ['246 K', '273 K', '300 K', '327 K'],
        correctIndex: 2,
        explanation: 'Using K = °C + 273, we get 27 + 273 = 300 K.',
      },
      {
        question: 'Which of the following substances undergoes sublimation directly from solid to gas?',
        options: ['Sodium chloride (Salt)', 'Camphor (Karpoor)', 'Ice', 'Sugar'],
        correctIndex: 1,
        explanation: 'Camphor sublimes directly from solid to vapor without passing through the liquid state.',
      },
      {
        question: 'Why does a desert cooler cool better on a hot, dry day?',
        options: [
          'Humidity is very high',
          'High temperature and low humidity increase the rate of evaporation',
          'Air pressure becomes zero',
          'Water freezes inside the cooler',
        ],
        correctIndex: 1,
        explanation: 'Higher temperature and lower humidity both speed up evaporation, producing stronger cooling.',
      },
      {
        question: 'Which causes more severe burns at 100°C: boiling water or steam?',
        options: [
          'Boiling water',
          'Both cause identical burns',
          'Steam, because it holds extra latent heat of vaporisation',
          'Neither causes burns at 100°C',
        ],
        correctIndex: 2,
        explanation: 'Steam particles at 100°C carry additional latent heat of vaporisation compared to liquid water at 100°C.',
      },
      {
        question: 'In which state of matter are inter-particle spaces the largest and forces of attraction the weakest?',
        options: ['Solid', 'Liquid', 'Gas', 'All states have equal spacing'],
        correctIndex: 2,
        explanation: 'Gas particles move freely with maximum inter-particle spacing and minimal attraction, making gases highly compressible.',
      },
    ],
    isPublic: true,
    uploadedByUid: 'seed_admin',
    createdAt: '2026-01-10T08:15:00.000Z',
    updatedAt: '2026-01-10T08:15:00.000Z',
  },
  {
    id: 'c9_sci_matter_audio',
    className: 'Class 9',
    subject: 'Science',
    chapterName: 'Matter in Our Surroundings',
    resourceType: 'audio',
    title: 'Audio Chapter Overview: Matter in Our Surroundings',
    description: 'Concise 2-minute spoken revision podcast with 1x, 1.25x, and 1.5x speed control and offline audio caching.',
    durationLabel: '2 min listen',
    audioTranscript:
      'Welcome to your quick revision of Class 9 Science Chapter 1, Matter in Our Surroundings. Remember three core ideas for your exams. First, matter is made of tiny particles that have space between them, move continuously, and attract each other. Heating gives particles more kinetic energy, which speeds up diffusion. Second, know your temperature conversion: Kelvin equals Celsius plus 273. Ice melts at 273 Kelvin and water boils at 373 Kelvin. During melting or boiling, temperature does not rise because the heat goes into latent heat to break particle attractions. Third, evaporation is a surface phenomenon that causes cooling. That is why an earthen pot keeps water cool in Odisha summers, and why wearing cotton clothes feels comfortable. Revise sublimation examples like camphor and dry ice, and you are ready to score full marks!',
    isPublic: true,
    uploadedByUid: 'seed_admin',
    createdAt: '2026-01-10T08:20:00.000Z',
    updatedAt: '2026-01-10T08:20:00.000Z',
  },
  {
    id: 'c9_sci_matter_video',
    className: 'Class 9',
    subject: 'Science',
    chapterName: 'Matter in Our Surroundings',
    resourceType: 'video',
    title: 'Concept Video: Particle Motion, Latent Heat & Evaporation',
    description: 'Animated classroom explanation of states of matter and phase transitions. Admin can replace with any YouTube, Google Drive, or MP4 link.',
    resourceUrl: 'https://www.youtube.com/watch?v=bwGim-eceS8',
    durationLabel: 'Video Lesson',
    isPublic: true,
    uploadedByUid: 'seed_admin',
    createdAt: '2026-01-10T08:25:00.000Z',
    updatedAt: '2026-01-10T08:25:00.000Z',
  },

  // =========================================================================
  // SAMPLE CHAPTER 2: Class 10 Science — Life Processes
  // =========================================================================
  {
    id: 'c10_sci_life_ppt',
    className: 'Class 10',
    subject: 'Science',
    chapterName: 'Life Processes',
    resourceType: 'ppt',
    title: 'Visual Slide Deck: Nutrition, Respiration, Transport & Excretion',
    description: '6-slide board-exam deck summarizing the four vital life processes in plants and humans.',
    durationLabel: '6 Slides',
    slides: [
      {
        title: '1. Autotrophic Nutrition & Photosynthesis',
        bullets: [
          'Green plants synthesize glucose using CO₂, water, sunlight, and chlorophyll.',
          'Balanced equation: 6CO₂ + 12H₂O → C₆H₁₂O₆ + 6O₂ + 6H₂O.',
          'Three steps: light absorption by chlorophyll, splitting of water (photolysis), reduction of CO₂ to carbohydrates.',
          'Stomata guarded by guard cells control gas exchange and transpiration.',
        ],
        note: 'Emphasize that desert plants take up CO₂ at night to minimize water loss.',
      },
      {
        title: '2. Human Digestive System',
        bullets: [
          'Mouth: Salivary amylase converts starch into simple maltose sugar.',
          'Stomach: HCl creates acidic medium & kills germs; Pepsin digests proteins; Mucus protects lining.',
          'Liver & Pancreas: Bile emulsifies fats; Trypsin digests proteins; Lipase breaks down emulsified fats.',
          'Small Intestine: Villi dramatically increase surface area for absorption into blood.',
        ],
        note: 'Draw attention to enzyme-substrate matching questions common in Class 10 boards.',
      },
      {
        title: '3. Aerobic vs Anaerobic Respiration',
        bullets: [
          'First step in cytoplasm (all cells): 6-carbon Glucose → 3-carbon Pyruvate.',
          'Aerobic (Mitochondria, with O₂): Produces CO₂ + H₂O + 38 ATP (high energy).',
          'Anaerobic in Yeast: Produces Ethanol + CO₂ + 2 ATP (fermentation).',
          'Lack of O₂ in Muscle Cells: Produces Lactic Acid + 2 ATP (causes muscle cramps).',
        ],
        note: 'Students must memorize the 3-pathway glucose breakdown flowchart.',
      },
      {
        title: '4. Human Heart & Double Circulation',
        bullets: [
          'Four chambers prevent mixing of oxygen-rich and oxygen-poor blood.',
          'Pulmonary circulation: Right Ventricle → Lungs → Left Atrium.',
          'Systemic circulation: Left Ventricle → Body Organs → Right Atrium.',
          'Arteries have thick elastic walls (high pressure); Veins have valves to prevent backflow.',
        ],
        note: 'Explain why left ventricle has the thickest muscular wall.',
      },
      {
        title: '5. Transport in Plants (Xylem & Phloem)',
        bullets: [
          'Xylem transports water and minerals upward from roots via root pressure & transpiration pull.',
          'Phloem translocates food (sucrose) in both directions using ATP energy.',
          'Transpiration also cools the plant and helps maintain upward water column.',
        ],
        note: 'Contrast passive transpiration pull (Xylem) with ATP-driven translocation (Phloem).',
      },
      {
        title: '6. Excretion & Nephron Function',
        bullets: [
          'Nephron is the structural and functional filtration unit of the kidney.',
          'Bowman’s capsule & Glomerulus filter urea, salts, glucose, and water from blood.',
          'Selective reabsorption in tubules reclaims useful glucose, amino acids, and needed water.',
          'Plants excrete wastes via transpiration, shedding leaves, resins, and gums.',
        ],
        note: 'Highlight the three steps of urine formation: Filtration, Reabsorption, Secretion.',
      },
    ],
    isPublic: true,
    uploadedByUid: 'seed_admin',
    createdAt: '2026-01-12T09:00:00.000Z',
    updatedAt: '2026-01-12T09:00:00.000Z',
  },
  {
    id: 'c10_sci_life_notes',
    className: 'Class 10',
    subject: 'Science',
    chapterName: 'Life Processes',
    resourceType: 'notes',
    title: 'Board-Exam Revision Notes: Life Processes',
    description: 'High-yield Class 10 notes covering Photosynthesis, Digestive Enzymes, ATP Pathways, Double Circulation, and Nephron.',
    durationLabel: '6 min read',
    notesMarkdown: `# Life Processes (Class 10 Science)

## 1. Nutrition
- **Autotrophic Nutrition (Photosynthesis)**:
  - Equation: \`6CO₂ + 12H₂O --(Sunlight / Chlorophyll)--> C₆H₁₂O₆ + 6O₂ + 6H₂O\`
  - Excess carbohydrates in plants are stored as **starch**; in humans, as **glycogen**.
- **Human Digestive Enzymes Quick Table**:
  - **Salivary Amylase (Mouth)**: Starch → Sugar
  - **Pepsin (Stomach, acidic pH)**: Proteins → Peptides
  - **Bile Juice (Liver, stored in Gall Bladder)**: Makes food alkaline & emulsifies large fat globules (contains no enzymes)
  - **Trypsin & Lipase (Pancreas)**: Digests proteins and emulsified fats in small intestine

## 2. Respiration
- **Glycolysis (Cytoplasm)**: Glucose (6C) → Pyruvate (3C) + small energy.
- **Presence of Oxygen (Mitochondria)**: Pyruvate → \`CO₂ + H₂O + 38 ATP\`.
- **Absence of Oxygen (Yeast)**: Pyruvate → \`Ethanol + CO₂ + 2 ATP\`.
- **Lack of Oxygen (Human Muscles)**: Pyruvate → \`Lactic Acid + 2 ATP\` (causes cramps during heavy exercise).
- **Alveoli** in lungs provide an enormous thin-walled surface area rich in capillaries for \`O₂\` / \`CO₂\` exchange.

## 3. Transportation
- **Double Circulation**: Blood passes through the human heart **twice** during one complete cycle to supply high oxygen needed by warm-blooded mammals.
- **Lymph**: Tissue fluid carrying digested fats from intestine and draining excess fluid back to blood.
- **Xylem vs Phloem**: Xylem carries water upward (unidirectional); Phloem translocates food both up and down (bidirectional, requires ATP).

## 4. Excretion
- **Kidneys** contain millions of filtration units called **Nephrons**.
- **Urine Formation Steps**: (1) Glomerular Filtration in Bowman's Capsule, (2) Selective Reabsorption of glucose, amino acids, salts & water in tubule, (3) Secretion into collecting duct.
- **Hemodialysis**: Artificial kidney procedure used when natural kidneys fail to remove nitrogenous waste (urea).`,
    isPublic: true,
    uploadedByUid: 'seed_admin',
    createdAt: '2026-01-12T09:05:00.000Z',
    updatedAt: '2026-01-12T09:05:00.000Z',
  },
  {
    id: 'c10_sci_life_flashcards',
    className: 'Class 10',
    subject: 'Science',
    chapterName: 'Life Processes',
    resourceType: 'flashcards',
    title: 'Board-Exam Flashcards (6 Cards)',
    description: 'Flip-card revision for key enzymes, respiration equations, heart circulation, and plant transport.',
    durationLabel: '6 Cards',
    flashcards: [
      {
        id: 'lp1',
        front: 'Write the balanced chemical equation for Photosynthesis.',
        back: 'Carbon dioxide and water react in sunlight and chlorophyll to produce glucose, oxygen, and water.',
        formula: '6CO₂ + 12H₂O → C₆H₁₂O₆ + 6O₂ + 6H₂O',
      },
      {
        id: 'lp2',
        front: 'What are the two main functions of Bile Juice in human digestion?',
        back: '1. Neutralizes acidic chyme from the stomach (makes it alkaline for pancreatic enzymes). 2. Emulsifies large fat globules into tiny droplets so lipase can digest them faster.',
      },
      {
        id: 'lp3',
        front: 'Why do athletes get muscle cramps during sudden vigorous exercise?',
        back: 'Due to lack of oxygen in muscle cells, pyruvate breaks down anaerobically into Lactic Acid, whose buildup causes sudden muscle cramps.',
      },
      {
        id: 'lp4',
        front: 'Why is Double Circulation necessary in humans and birds?',
        back: 'It completely separates oxygenated and deoxygenated blood, delivering high oxygen efficiency needed by warm-blooded animals to maintain constant body temperature.',
      },
      {
        id: 'lp5',
        front: 'Differentiate between Xylem and Phloem transport.',
        back: 'Xylem transports water & minerals upward (unidirectional) via transpiration pull. Phloem translocates food (sucrose) both upward and downward (bidirectional) using ATP energy.',
      },
      {
        id: 'lp6',
        front: 'Name the structural and functional unit of the kidney and its key parts.',
        back: 'Nephron — composed of Bowman’s capsule containing the Glomerulus capillary cluster, a coiled renal tubule for selective reabsorption, and a collecting duct.',
      },
    ],
    isPublic: true,
    uploadedByUid: 'seed_admin',
    createdAt: '2026-01-12T09:10:00.000Z',
    updatedAt: '2026-01-12T09:10:00.000Z',
  },
  {
    id: 'c10_sci_life_quiz',
    className: 'Class 10',
    subject: 'Science',
    chapterName: 'Life Processes',
    resourceType: 'quiz',
    title: 'Class 10 Board Practice Quiz (5 MCQs)',
    description: 'High-frequency BSE Odisha & NCERT Class 10 board questions with detailed answer explanations.',
    durationLabel: '5 Questions',
    quizQuestions: [
      {
        question: 'The breakdown of pyruvate to give carbon dioxide, water, and energy takes place in:',
        options: ['Cytoplasm', 'Mitochondria', 'Chloroplast', 'Nucleus'],
        correctIndex: 1,
        explanation: 'Aerobic breakdown of pyruvate into CO₂, H₂O, and 38 ATP occurs inside the mitochondria.',
      },
      {
        question: 'Which enzyme present in human saliva begins the digestion of starch?',
        options: ['Pepsin', 'Trypsin', 'Salivary Amylase', 'Lipase'],
        correctIndex: 2,
        explanation: 'Salivary amylase (ptyalin) converts complex starch into simple sugars right inside the mouth.',
      },
      {
        question: 'The xylem in plants is primarily responsible for:',
        options: [
          'Transport of water and dissolved minerals',
          'Transport of food (sucrose)',
          'Transport of amino acids',
          'Transport of oxygen',
        ],
        correctIndex: 0,
        explanation: 'Xylem vessels and tracheids carry water and minerals upward from roots to leaves.',
      },
      {
        question: 'Which blood vessels carry blood away from the heart under high pressure and have thick elastic walls?',
        options: ['Veins', 'Arteries', 'Capillaries', 'Lymph vessels'],
        correctIndex: 1,
        explanation: 'Arteries pump blood directly from the heart ventricles under high pressure, requiring thick elastic walls.',
      },
      {
        question: 'The kidneys in human beings are a part of the system for:',
        options: ['Nutrition', 'Respiration', 'Excretion', 'Transportation'],
        correctIndex: 2,
        explanation: 'Kidneys filter nitrogenous wastes like urea and uric acid from the blood as part of the excretory system.',
      },
    ],
    isPublic: true,
    uploadedByUid: 'seed_admin',
    createdAt: '2026-01-12T09:15:00.000Z',
    updatedAt: '2026-01-12T09:15:00.000Z',
  },
  {
    id: 'c10_sci_life_audio',
    className: 'Class 10',
    subject: 'Science',
    chapterName: 'Life Processes',
    resourceType: 'audio',
    title: 'Audio Chapter Overview: Life Processes',
    description: 'Spoken exam revision covering Nutrition, Respiration, Circulation, and Excretion with speed controls.',
    durationLabel: '2.5 min listen',
    audioTranscript:
      'Let us revise Class 10 Science Chapter Life Processes in two minutes. Living organisms stay alive through four core processes: nutrition, respiration, transportation, and excretion. In plants, photosynthesis converts carbon dioxide and water into glucose and oxygen using chlorophyll and sunlight. In humans, digestion starts in the mouth with salivary amylase, continues in the stomach with hydrochloric acid and pepsin, and finishes in the small intestine where bile emulsifies fats and villi absorb nutrients. For respiration, always remember the three fates of pyruvate: in mitochondria with oxygen it releases 38 ATP; in yeast without oxygen it makes ethanol; and in tired human muscles with low oxygen it forms lactic acid causing cramps. Next, the four-chambered human heart runs double circulation so oxygen-rich blood never mixes with oxygen-poor blood. In plants, xylem pulls water up while phloem moves food both ways using ATP. Finally, nephrons inside the kidneys filter urea and selectively reabsorb useful glucose and water. Review these four pathways and you are set for your board exam!',
    isPublic: true,
    uploadedByUid: 'seed_admin',
    createdAt: '2026-01-12T09:20:00.000Z',
    updatedAt: '2026-01-12T09:20:00.000Z',
  },
  {
    id: 'c10_sci_life_video',
    className: 'Class 10',
    subject: 'Science',
    chapterName: 'Life Processes',
    resourceType: 'video',
    title: 'Concept Video: Human Heart, Digestion & Nephron',
    description: 'Visual diagram walkthrough of Class 10 Life Processes. Admin can customize with school lecture links.',
    resourceUrl: 'https://www.youtube.com/watch?v=JA0Wb3gc4mE',
    durationLabel: 'Video Lesson',
    isPublic: true,
    uploadedByUid: 'seed_admin',
    createdAt: '2026-01-12T09:25:00.000Z',
    updatedAt: '2026-01-12T09:25:00.000Z',
  },
];

async function readLibraryResources(): Promise<DigitalLibraryResource[]> {
  try {
    const raw = await fs.readFile(LIBRARY_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as DigitalLibraryResource[];
    }
  } catch {
    // Seed initial pre-populated chapters on first access
  }
  await writeLibraryResources(PRELOADED_SAMPLE_RESOURCES);
  return [...PRELOADED_SAMPLE_RESOURCES];
}

async function writeLibraryResources(items: DigitalLibraryResource[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(LIBRARY_FILE, JSON.stringify(items, null, 2), 'utf8');
}

function validateAndSanitizePayload(
  body: unknown,
  existing?: DigitalLibraryResource
): { ok: true; resource: DigitalLibraryResource } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid resource payload.' };
  }
  const input = body as Record<string, unknown>;

  const className = input.className as LibraryClassName;
  const subject = input.subject as LibrarySubjectName;
  const resourceType = input.resourceType as LibraryResourceType;
  const chapterName = typeof input.chapterName === 'string' ? input.chapterName.trim().slice(0, 160) : '';
  const title = typeof input.title === 'string' ? input.title.trim().slice(0, 180) : '';
  const description = typeof input.description === 'string' ? input.description.trim().slice(0, 400) : '';
  const resourceUrl = typeof input.resourceUrl === 'string' ? input.resourceUrl.trim().slice(0, 1000) : '';
  const notesMarkdown = typeof input.notesMarkdown === 'string' ? input.notesMarkdown.slice(0, 40000) : '';
  const audioTranscript = typeof input.audioTranscript === 'string' ? input.audioTranscript.slice(0, 12000) : '';
  const durationLabel = typeof input.durationLabel === 'string' ? input.durationLabel.trim().slice(0, 40) : '';

  if (!VALID_CLASSES.includes(className)) {
    return { ok: false, error: 'Class must be between Class 6 and Class 10.' };
  }
  if (!VALID_SUBJECTS.includes(subject)) {
    return { ok: false, error: 'Invalid subject selected.' };
  }
  if (!VALID_TYPES.includes(resourceType)) {
    return { ok: false, error: 'Invalid resource format.' };
  }
  if (!chapterName) {
    return { ok: false, error: 'Chapter name is required.' };
  }
  if (!title) {
    return { ok: false, error: 'Resource title is required.' };
  }
  if (resourceUrl && !isSafeHttpUrl(resourceUrl)) {
    return { ok: false, error: 'Resource URL must start with https:// or http://.' };
  }

  let slides: LibrarySlide[] | undefined;
  if (Array.isArray(input.slides)) {
    slides = input.slides
      .slice(0, 30)
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map((s, idx) => ({
        title: typeof s.title === 'string' && s.title.trim() ? s.title.trim().slice(0, 140) : `Slide ${idx + 1}`,
        bullets: Array.isArray(s.bullets)
          ? s.bullets.slice(0, 8).map((b) => String(b).trim().slice(0, 260)).filter(Boolean)
          : [],
        ...(typeof s.note === 'string' && s.note.trim() ? { note: s.note.trim().slice(0, 400) } : {}),
      }));
  }

  let flashcards: LibraryFlashcard[] | undefined;
  if (Array.isArray(input.flashcards)) {
    flashcards = input.flashcards
      .slice(0, 60)
      .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
      .map((c, idx) => ({
        id: sanitizeId(typeof c.id === 'string' ? c.id : `fc_${idx + 1}`),
        front: typeof c.front === 'string' ? c.front.trim().slice(0, 300) : '',
        back: typeof c.back === 'string' ? c.back.trim().slice(0, 600) : '',
        ...(typeof c.formula === 'string' && c.formula.trim()
          ? { formula: c.formula.trim().slice(0, 140) }
          : {}),
      }))
      .filter((c) => c.front && c.back);
  }

  let quizQuestions: LibraryQuizQuestion[] | undefined;
  if (Array.isArray(input.quizQuestions)) {
    quizQuestions = input.quizQuestions
      .slice(0, 30)
      .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
      .map((q) => {
        const opts = Array.isArray(q.options)
          ? q.options.slice(0, 4).map((o) => String(o).trim().slice(0, 200)).filter(Boolean)
          : [];
        const rawIdx = Number(q.correctIndex);
        const correctIndex =
          Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < opts.length ? rawIdx : 0;
        return {
          question: typeof q.question === 'string' ? q.question.trim().slice(0, 320) : '',
          options: opts,
          correctIndex,
          explanation:
            typeof q.explanation === 'string' ? q.explanation.trim().slice(0, 400) : '',
        };
      })
      .filter((q) => q.question && q.options.length >= 2);
  }

  const now = new Date().toISOString();
  const resource: DigitalLibraryResource = {
    id: existing ? existing.id : sanitizeId(typeof input.id === 'string' ? input.id : undefined),
    className,
    subject,
    chapterName,
    resourceType,
    title,
    description,
    ...(resourceUrl ? { resourceUrl } : {}),
    ...(notesMarkdown ? { notesMarkdown } : {}),
    ...(slides && slides.length > 0 ? { slides } : {}),
    ...(flashcards && flashcards.length > 0 ? { flashcards } : {}),
    ...(quizQuestions && quizQuestions.length > 0 ? { quizQuestions } : {}),
    ...(audioTranscript ? { audioTranscript } : {}),
    ...(durationLabel ? { durationLabel } : {}),
    isPublic: true,
    uploadedByUid: existing ? existing.uploadedByUid : 'library_admin',
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now,
  };

  return { ok: true, resource };
}

function requireLibraryAdmin(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Admin authorization required. Unlock Admin Manage mode first.' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!verifyAdminToken(token)) {
    return res.status(401).json({ error: 'Admin session expired or invalid. Please unlock again.' });
  }
  return next();
}

export function registerDigitalLibraryRoutes(app: Express): void {
  // Public read-only fetch for all students
  app.get('/api/library/resources', async (_req, res) => {
    try {
      const items = await readLibraryResources();
      res.json({ resources: items.filter((item) => item.isPublic !== false) });
    } catch {
      res.status(500).json({ error: 'Failed to load Digital Library resources.' });
    }
  });

  // Check whether Admin PIN is configured (env var or first-run claimed hash)
  app.get('/api/library/admin/status', async (_req, res) => {
    const envPin = getEnvPin();
    if (envPin) {
      return res.json({ mode: 'pin_required', configuredViaEnv: true });
    }
    const stored = await readAdminCredential();
    if (stored) {
      return res.json({ mode: 'pin_required', configuredViaEnv: false });
    }
    return res.json({ mode: 'setup_required', configuredViaEnv: false });
  });

  // One-time atomic first-run Admin PIN claim (locked once env PIN or claimed hash exists)
  app.post('/api/library/admin/setup', async (req, res) => {
    try {
      const envPin = getEnvPin();
      if (envPin) {
        return res.status(409).json({
          error: 'Admin PIN is already configured in environment settings. Use Unlock instead.',
        });
      }
      const existingCred = await readAdminCredential();
      if (existingCred) {
        return res.status(409).json({
          error: 'Admin PIN has already been configured. Please sign in with your PIN.',
        });
      }

      const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
      if (pin.length < 4 || pin.length > 32) {
        return res.status(400).json({ error: 'Please choose an Admin PIN between 4 and 32 characters.' });
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPinWithScrypt(pin, salt);
      await writeAdminCredential({ salt, hash, claimedAt: new Date().toISOString() });

      const { token, expiresAt } = signAdminToken();
      return res.json({ token, expiresAt });
    } catch {
      return res.status(500).json({ error: 'Could not save Admin PIN.' });
    }
  });

  // Unlock Admin Manage session using env PIN (takes precedence) or claimed hash
  app.post('/api/library/admin/unlock', async (req, res) => {
    try {
      const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
      if (!pin) {
        return res.status(400).json({ error: 'Please enter the Admin PIN.' });
      }

      const envPin = getEnvPin();
      let valid = false;

      if (envPin) {
        valid = timingSafeCompareStrings(pin, envPin);
      } else {
        const stored = await readAdminCredential();
        if (!stored) {
          return res.status(409).json({ error: 'Admin PIN is not set up yet. Please claim a PIN first.' });
        }
        const computed = hashPinWithScrypt(pin, stored.salt);
        valid = timingSafeCompareStrings(computed, stored.hash);
      }

      if (!valid) {
        return res.status(403).json({ error: 'Incorrect Admin PIN.' });
      }

      const { token, expiresAt } = signAdminToken();
      return res.json({ token, expiresAt });
    } catch {
      return res.status(500).json({ error: 'Could not verify Admin PIN.' });
    }
  });

  // Admin-only Create
  app.post('/api/library/resources', requireLibraryAdmin, async (req, res) => {
    try {
      const validated = validateAndSanitizePayload(req.body);
      if (!validated.ok) {
        return res.status(400).json({ error: validated.error });
      }
      const items = await readLibraryResources();
      if (items.some((item) => item.id === validated.resource.id)) {
        validated.resource.id = sanitizeId();
      }
      const updated = [validated.resource, ...items];
      await writeLibraryResources(updated);
      return res.status(201).json({ resource: validated.resource });
    } catch {
      return res.status(500).json({ error: 'Failed to save resource.' });
    }
  });

  // Admin-only Update
  app.put('/api/library/resources/:id', requireLibraryAdmin, async (req, res) => {
    try {
      const targetId = String(req.params.id || '').trim();
      const items = await readLibraryResources();
      const index = items.findIndex((item) => item.id === targetId);
      if (index === -1) {
        return res.status(404).json({ error: 'Resource not found.' });
      }

      const validated = validateAndSanitizePayload(req.body, items[index]);
      if (!validated.ok) {
        return res.status(400).json({ error: validated.error });
      }

      items[index] = validated.resource;
      await writeLibraryResources(items);
      return res.json({ resource: validated.resource });
    } catch {
      return res.status(500).json({ error: 'Failed to update resource.' });
    }
  });

  // Admin-only Delete
  app.delete('/api/library/resources/:id', requireLibraryAdmin, async (req, res) => {
    try {
      const targetId = String(req.params.id || '').trim();
      const items = await readLibraryResources();
      const filtered = items.filter((item) => item.id !== targetId);
      if (filtered.length === items.length) {
        return res.status(404).json({ error: 'Resource not found.' });
      }
      await writeLibraryResources(filtered);
      return res.json({ deletedId: targetId });
    } catch {
      return res.status(500).json({ error: 'Failed to delete resource.' });
    }
  });
}
