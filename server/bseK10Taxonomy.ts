/**
 * Curated BSE Odisha (Board of Secondary Education, Odisha) K-10 Taxonomy
 * Strict 3-tier hierarchy: Class (1–10) -> Subject -> Chapter / Topic
 *
 * Used to anchor every AI synthesis request to official BSE Odisha syllabus scope,
 * authentic Odia/English vocabulary, and Odisha classroom examples. Dynamically
 * merged with live chapters synced from Google Sheet CMS (googleSheetCms.ts).
 */

export interface BseChapterSpec {
  id: string;
  chapterNumber: number;
  chapter_number?: number;
  chapter_title?: string;
  titleEn: string;
  titleOr: string;
  topics: string[];
  vocabulary: Array<{ en: string; or: string }>;
  localExamples: string[];
  syllabusScope: string;
  source: 'syllabus' | 'indexed_pdf' | 'vault_pdf';
  indexedChunkCount?: number;
  pdfVaultId?: string;
  ingestionStatus?: 'READY' | 'PENDING' | 'INDEXING' | 'PARTIAL' | 'QUEUED_QUOTA_PAUSED' | 'ERROR';
  isPartial?: boolean;
  locked?: boolean;
  topicsIndexed?: boolean;
  pageRange?: string;
  language?: 'or' | 'hi' | 'en';
}

export interface BseSubjectSpec {
  id: string;
  nameEn: string;
  nameOr: string;
  textbookNameEn: string;
  textbookNameOr: string;
  chapters: BseChapterSpec[];
}

export interface BseClassSpec {
  id: string; // 'Class 1' .. 'Class 10'
  level: number; // 1..10
  labelEn: string;
  labelOr: string;
  stage: 'Primary (Classes 1–5)' | 'Upper Primary (Classes 6–8)' | 'Secondary (Classes 9–10)';
  stageOr: string;
  subjects: BseSubjectSpec[];
}

function ch(
  id: string,
  chapterNumber: number,
  titleEn: string,
  titleOr: string,
  topics: string[],
  vocabulary: Array<{ en: string; or: string }>,
  localExamples: string[],
  syllabusScope: string
): BseChapterSpec {
  return {
    id,
    chapterNumber,
    titleEn,
    titleOr,
    topics,
    vocabulary,
    localExamples,
    syllabusScope,
    source: 'syllabus',
  };
}

export const BSE_K10_CLASSES: BseClassSpec[] = [
  // =========================== CLASS 1 ===========================
  {
    id: 'Class 1',
    level: 1,
    labelEn: 'Class 1',
    labelOr: 'ପ୍ରଥମ ଶ୍ରେଣୀ',
    stage: 'Primary (Classes 1–5)',
    stageOr: 'ପ୍ରାଥମିକ (ଶ୍ରେଣୀ ୧–୫)',
    subjects: [
      {
        id: 'Odia',
        nameEn: 'Odia',
        nameOr: 'ଓଡ଼ିଆ',
        textbookNameEn: 'Hasa Khela (Part 1)',
        textbookNameOr: 'ହସ ଖେଳ (ଭାଗ ୧)',
        chapters: [
          ch(
            'c1-or-1',
            1,
            'Vowels & Everyday Sounds (Swara Barna)',
            'ସ୍ୱରବର୍ଣ୍ଣ ଓ ଚିହ୍ନା ଶବ୍ଦ',
            ['Recognizing ଅ–ଔ letters', 'Simple picture words', 'Clear pronunciation'],
            [
              { en: 'Vowel', or: 'ସ୍ୱରବର୍ଣ୍ଣ' },
              { en: 'Mango', or: 'ଆମ୍ବ' },
              { en: 'House', or: 'ଘର' },
              { en: 'Rain', or: 'ବର୍ଷା' },
            ],
            ['ଅଜା (grandfather) and ଆମ୍ବ (mango) from Odisha orchards', 'ଇଟା (brick) used to build village homes'],
            'Oral recognition, tracing, and phonetic pairing of Odia vowels with familiar home objects.'
          ),
          ch(
            'c1-or-2',
            2,
            'Consonants & Two-Letter Words (Byanjana Barna)',
            'ବ୍ୟଞ୍ଜନବର୍ଣ୍ଣ ଓ ଦୁଇ ଅକ୍ଷର ଶବ୍ଦ',
            ['କ–ହ letter shapes', 'Joining two letters without matra', 'Short rhymes'],
            [
              { en: 'Consonant', or: 'ବ୍ୟଞ୍ଜନବର୍ଣ୍ଣ' },
              { en: 'Lotus', or: 'କମଳ' },
              { en: 'Water', or: 'ଜଳ' },
              { en: 'Fruit', or: 'ଫଳ' },
            ],
            ['ଜଳ (water) from the village pond', 'କମଳ (lotus) seen in Odisha ponds during autumn'],
            'Reading simple un-inflected two-letter Odia words and reciting rhythmic lines aloud.'
          ),
        ],
      },
      {
        id: 'Mathematics',
        nameEn: 'Mathematics',
        nameOr: 'ଗଣିତ',
        textbookNameEn: 'Ganita Maja (Class 1)',
        textbookNameOr: 'ଗଣିତ ମଜା (ପ୍ରଥମ)',
        chapters: [
          ch(
            'c1-math-1',
            1,
            'Counting 1 to 20',
            '୧ ରୁ ୨୦ ପର୍ଯ୍ୟନ୍ତ ଗଣନା',
            ['Counting objects', 'Reading & writing numerals 1–20', 'Before, after, between'],
            [
              { en: 'Number', or: 'ସଂଖ୍ୟା' },
              { en: 'Count', or: 'ଗଣନା' },
              { en: 'More', or: 'ଅଧିକ' },
              { en: 'Less', or: 'କମ୍' },
            ],
            ['Counting tamarind seeds or pebbles in the classroom', 'Counting earthen diyas during Kartika Purnima'],
            'Concrete-to-symbol counting from 1 to 20 and comparing small groups as more or less.'
          ),
          ch(
            'c1-math-2',
            2,
            'Simple Addition & Subtraction (Up to 10)',
            'ସହଜ ଯୋଗ ଓ ବିୟୋଗ (୧୦ ଭିତରେ)',
            ['Combining two groups', 'Taking away objects', 'Using + and - signs'],
            [
              { en: 'Add', or: 'ଯୋଗ' },
              { en: 'Subtract', or: 'ବିୟୋଗ' },
              { en: 'Total', or: 'ମୋଟ' },
              { en: 'Remaining', or: 'ବାକି' },
            ],
            ['Sharing 3 ripe bananas with 2 friends', 'Taking away 2 marbles from 7 marbles during recess'],
            'Single-digit concrete addition and subtraction stories using classroom objects.'
          ),
        ],
      },
      {
        id: 'English',
        nameEn: 'English',
        nameOr: 'ଇଂରାଜୀ',
        textbookNameEn: 'My English Book (Part 1)',
        textbookNameOr: 'ମାଇଁ ଇଂଲିଶ ବୁକ୍ (ଭାଗ ୧)',
        chapters: [
          ch(
            'c1-en-1',
            1,
            'Alphabet Songs & Action Words',
            'ଇଂରାଜୀ ବର୍ଣ୍ଣମାଳା ଓ କ୍ରିୟା ଶବ୍ଦ',
            ['A–Z letter recognition', 'Greetings: Hello, Thank you', 'Action verbs: clap, jump, sit'],
            [
              { en: 'Greeting', or: 'ଅଭିବାଦନ' },
              { en: 'Clap', or: 'ତାଳି ମାରିବା' },
              { en: 'Jump', or: 'ଡେଇଁବା' },
              { en: 'Friend', or: 'ବନ୍ଧୁ' },
            ],
            ['Greeting the teacher during morning prayer assembly', 'Naming animals seen around village farms: cow, goat, hen'],
            'Listening, speaking, and joyful action-based vocabulary for early English learners.'
          ),
        ],
      },
    ],
  },

  // =========================== CLASS 2 ===========================
  {
    id: 'Class 2',
    level: 2,
    labelEn: 'Class 2',
    labelOr: 'ଦ୍ୱିତୀୟ ଶ୍ରେଣୀ',
    stage: 'Primary (Classes 1–5)',
    stageOr: 'ପ୍ରାଥମିକ (ଶ୍ରେଣୀ ୧–୫)',
    subjects: [
      {
        id: 'Odia',
        nameEn: 'Odia',
        nameOr: 'ଓଡ଼ିଆ',
        textbookNameEn: 'Hasa Khela (Part 2)',
        textbookNameOr: 'ହସ ଖେଳ (ଭାଗ ୨)',
        chapters: [
          ch(
            'c2-or-1',
            1,
            'Matras & Short Sentences',
            'ମାତ୍ରା ଯୋଗ ଓ ଛୋଟ ବାକ୍ୟ',
            ['Vowel signs (ା, ି, ୀ, ୁ, ୂ)', 'Simple 3–4 word sentences', 'Picture storytelling'],
            [
              { en: 'Sentence', or: 'ବାକ୍ୟ' },
              { en: 'Flower', or: 'ଫୁଲ' },
              { en: 'Sun', or: 'ସୂର୍ଯ୍ୟ' },
              { en: 'Bird', or: 'ପକ୍ଷୀ' },
            ],
            ['Morning scene at a village garden with hibiscus (ମନ୍ଦାର) flowers', 'Feeding sparrows near the veranda'],
            'Combining consonants with vowel matras and reading meaningful short Odia sentences.'
          ),
        ],
      },
      {
        id: 'Mathematics',
        nameEn: 'Mathematics',
        nameOr: 'ଗଣିତ',
        textbookNameEn: 'Ganita Maja (Class 2)',
        textbookNameOr: 'ଗଣିତ ମଜା (ଦ୍ୱିତୀୟ)',
        chapters: [
          ch(
            'c2-math-1',
            1,
            'Place Value: Tens & Ones',
            'ସ୍ଥାନୀୟ ମାନ: ଦଶକ ଓ ଏକକ',
            ['Numbers up to 100', 'Bundles of 10 sticks', 'Comparing 2-digit numbers'],
            [
              { en: 'Tens', or: 'ଦଶକ' },
              { en: 'Ones', or: 'ଏକକ' },
              { en: 'Place Value', or: 'ସ୍ଥାନୀୟ ମାନ' },
              { en: 'Bundle', or: 'ବିଡ଼ା' },
            ],
            ['Making bundles of 10 bamboo sticks', 'Counting ₹10 notes and ₹1 coins at the village haat'],
            'Understanding two-digit numbers as tens and ones using concrete grouping.'
          ),
          ch(
            'c2-math-2',
            2,
            'Basic Shapes & Patterns',
            'ସାଧାରଣ ଆକୃତି ଓ ନମୁନା',
            ['Circle, square, triangle, rectangle', 'Rolling vs sliding objects', 'Repeating patterns'],
            [
              { en: 'Circle', or: 'ବୃତ୍ତ' },
              { en: 'Triangle', or: 'ତ୍ରିଭୁଜ' },
              { en: 'Rectangle', or: 'ଆୟତକ୍ଷେତ୍ର' },
              { en: 'Pattern', or: 'ନମୁନା' },
            ],
            ['Circular chariot wheel of Puri Rath Yatra', 'Repeating geometric border patterns on Sambalpuri sarees'],
            'Identifying flat 2D shapes in daily surroundings and completing simple visual patterns.'
          ),
        ],
      },
      {
        id: 'English',
        nameEn: 'English',
        nameOr: 'ଇଂରାଜୀ',
        textbookNameEn: 'My English Book (Part 2)',
        textbookNameOr: 'ମାଇଁ ଇଂଲିଶ ବୁକ୍ (ଭାଗ ୨)',
        chapters: [
          ch(
            'c2-en-1',
            1,
            'My Family, School & Colours',
            'ମୋ ପରିବାର, ବିଦ୍ୟାଳୟ ଓ ରଙ୍ଗ',
            ['Naming family members', 'Classroom objects', 'Primary and natural colours'],
            [
              { en: 'Family', or: 'ପରିବାର' },
              { en: 'Classroom', or: 'ଶ୍ରେଣୀଗୃହ' },
              { en: 'Green', or: 'ସବୁଜ' },
              { en: 'Yellow', or: 'ହଳଦିଆ' },
            ],
            ['Green paddy fields during monsoon in Odisha', 'Yellow marigold garlands during festive days'],
            'Short spoken sentences using "This is..." / "That is..." and colour adjectives.'
          ),
        ],
      },
    ],
  },

  // =========================== CLASS 3 ===========================
  {
    id: 'Class 3',
    level: 3,
    labelEn: 'Class 3',
    labelOr: 'ତୃତୀୟ ଶ୍ରେଣୀ',
    stage: 'Primary (Classes 1–5)',
    stageOr: 'ପ୍ରାଥମିକ (ଶ୍ରେଣୀ ୧–୫)',
    subjects: [
      {
        id: 'EVS',
        nameEn: 'Environmental Studies',
        nameOr: 'ପରିବେଶ ବିଜ୍ଞାନ',
        textbookNameEn: 'Ama Paribesa (Class 3)',
        textbookNameOr: 'ଆମ ପରିବେଶ (ତୃତୀୟ)',
        chapters: [
          ch(
            'c3-evs-1',
            1,
            'Plants Around Us & Their Parts',
            'ଆମ ଚାରିପାଖର ଉଦ୍ଭିଦ ଓ ତାହାର ଅଂଶ',
            ['Trees, shrubs, herbs, climbers', 'Root, stem, leaf, flower, fruit', 'Uses of plants'],
            [
              { en: 'Root', or: 'ଚେର' },
              { en: 'Stem', or: 'କାଣ୍ଡ' },
              { en: 'Leaf', or: 'ପତ୍ର' },
              { en: 'Creeper', or: 'ଲତା' },
            ],
            ['Banyan (ବର), neem (ନିମ୍ବ), and tulsi (ତୁଳସୀ) plants in Odisha villages', 'Pumpkin climber on house roofs'],
            'Classifying local plants by stem type and describing the function of each plant part.'
          ),
          ch(
            'c3-evs-2',
            2,
            'Water: Sources & Conservation',
            'ଜଳ: ଉତ୍ସ ଓ ସଂରକ୍ଷଣ',
            ['Sources of water', 'Clean vs dirty water', 'Saving water at home and school'],
            [
              { en: 'River', or: 'ନଦୀ' },
              { en: 'Rainwater', or: 'ବର୍ଷା ଜଳ' },
              { en: 'Clean Water', or: 'ବିଶୁଦ୍ଧ ଜଳ' },
              { en: 'Conservation', or: 'ସଂରକ୍ଷଣ' },
            ],
            ['Mahanadi, Baitarani, and village tube wells', 'Closing school taps after MDM handwashing'],
            'Recognizing natural water sources, safe drinking habits, and daily water-saving steps.'
          ),
        ],
      },
      {
        id: 'Mathematics',
        nameEn: 'Mathematics',
        nameOr: 'ଗଣିତ',
        textbookNameEn: 'Ama Ganita (Class 3)',
        textbookNameOr: 'ଆମ ଗଣିତ (ତୃତୀୟ)',
        chapters: [
          ch(
            'c3-math-1',
            1,
            'Multiplication as Repeated Addition',
            'ବାରମ୍ବାର ଯୋଗ ରୂପରେ ଗୁଣନ',
            ['Equal groups', 'Multiplication tables 2 to 10', 'Simple word problems'],
            [
              { en: 'Multiply', or: 'ଗୁଣନ' },
              { en: 'Product', or: 'ଗୁଣଫଳ' },
              { en: 'Equal Groups', or: 'ସମାନ ଦଳ' },
              { en: 'Table', or: 'ପଣିକିଆ' },
            ],
            ['4 plates with 3 idlis/pithas on each plate', 'Arranging students in 5 rows of 6 during morning assembly'],
            'Connecting repeated addition to multiplication facts up to 10 × 10.'
          ),
        ],
      },
      {
        id: 'Odia',
        nameEn: 'Odia',
        nameOr: 'ଓଡ଼ିଆ',
        textbookNameEn: 'Ama Bhasha Ama Sahitya (Class 3)',
        textbookNameOr: 'ଆମ ଭାଷା ଆମ ସାହିତ୍ୟ (ତୃତୀୟ)',
        chapters: [
          ch(
            'c3-or-1',
            1,
            'Conjunct Letters (Juktakshara) & Folk Stories',
            'ଯୁକ୍ତାକ୍ଷର ଓ ଲୋକଗଳ୍ପ',
            ['Reading common conjuncts', 'Story comprehension', 'Moral lessons'],
            [
              { en: 'Conjunct', or: 'ଯୁକ୍ତାକ୍ଷର' },
              { en: 'Story', or: 'ଗଳ୍ପ' },
              { en: 'Moral', or: 'ନୀତିଶିକ୍ଷା' },
              { en: 'Honesty', or: 'ସଚ୍ଚୋଟତା' },
            ],
            ['Short moral tales told by grandparents in rural Odisha', 'Everyday conjunct words like ସ୍କୁଲ, ପକ୍ଷୀ, ରକ୍ତ'],
            'Fluency in reading conjunct Odia words and identifying the main lesson of short fables.'
          ),
        ],
      },
      {
        id: 'English',
        nameEn: 'English',
        nameOr: 'ଇଂରାଜୀ',
        textbookNameEn: 'English Reader (Class 3)',
        textbookNameOr: 'ଇଂରାଜୀ ପାଠ୍ୟପୁସ୍ତକ (ତୃତୀୟ)',
        chapters: [
          ch(
            'c3-en-1',
            1,
            'Seasons & Daily Routine',
            'ଋତୁଚକ୍ର ଓ ଦୈନିକ କାର୍ଯ୍ୟ',
            ['Summer, rainy, winter', 'Naming daily habits', 'Singular and plural nouns'],
            [
              { en: 'Season', or: 'ଋତୁ' },
              { en: 'Morning', or: 'ସକାଳ' },
              { en: 'Umbrella', or: 'ଛତା' },
              { en: 'Plural', or: 'ବହୁବଚନ' },
            ],
            ['Monsoon rains arriving over Cuttack and Sambalpur', 'Wearing woollen sweaters in Kandhamal winter'],
            'Describing everyday routines and seasonal changes using simple present sentences.'
          ),
        ],
      },
    ],
  },

  // =========================== CLASS 4 ===========================
  {
    id: 'Class 4',
    level: 4,
    labelEn: 'Class 4',
    labelOr: 'ଚତୁର୍ଥ ଶ୍ରେଣୀ',
    stage: 'Primary (Classes 1–5)',
    stageOr: 'ପ୍ରାଥମିକ (ଶ୍ରେଣୀ ୧–୫)',
    subjects: [
      {
        id: 'EVS',
        nameEn: 'Environmental Studies',
        nameOr: 'ପରିବେଶ ବିଜ୍ଞାନ',
        textbookNameEn: 'Ama Paribesa (Class 4)',
        textbookNameOr: 'ଆମ ପରିବେଶ (ଚତୁର୍ଥ)',
        chapters: [
          ch(
            'c4-evs-1',
            1,
            'Food, Nutrition & Cooking Fuels',
            'ଖାଦ୍ୟ, ପୋଷଣ ଓ ରନ୍ଧନ ଇନ୍ଧନ',
            ['Balanced diet components', 'Seasonal fruits & pulses', 'Clean cooking practices'],
            [
              { en: 'Nutrition', or: 'ପୋଷଣ' },
              { en: 'Balanced Diet', or: 'ସୁଷମ ଖାଦ୍ୟ' },
              { en: 'Pulses', or: 'ଡାଲି' },
              { en: 'Hygiene', or: 'ପରିଚ୍ଛନ୍ନତା' },
            ],
            ['Pakhala bhata, dalma, and green leafy sag in Odisha homes', 'Mid-Day Meal (PM POSHAN) egg, rice, and dal menu'],
            'Linking local food items to energy, growth, and disease prevention.'
          ),
          ch(
            'c4-evs-2',
            2,
            'Odisha Districts, Rivers & Festivals',
            'ଓଡ଼ିଶାର ଜିଲ୍ଲା, ନଦୀ ଓ ପର୍ବପର୍ବାଣୀ',
            ['Major rivers & dams', 'Local crafts & fairs', 'Respecting diverse festivals'],
            [
              { en: 'District', or: 'ଜିଲ୍ଲା' },
              { en: 'Festival', or: 'ପର୍ବପର୍ବାଣୀ' },
              { en: 'Handicraft', or: 'ହସ୍ତଶିଳ୍ପ' },
              { en: 'Dam', or: 'ବନ୍ଧ' },
            ],
            ['Nuakhai in Western Odisha, Raja in coastal Odisha, and Hirakud Dam', 'Pattachitra of Raghurajpur'],
            'Exploring geographical and cultural landmarks of Odisha with respect for heritage.'
          ),
        ],
      },
      {
        id: 'Mathematics',
        nameEn: 'Mathematics',
        nameOr: 'ଗଣିତ',
        textbookNameEn: 'Ama Ganita (Class 4)',
        textbookNameOr: 'ଆମ ଗଣିତ (ଚତୁର୍ଥ)',
        chapters: [
          ch(
            'c4-math-1',
            1,
            'Fractions: Half, Quarter & Three-Fourths',
            'ଭଗ୍ନାଂଶ: ଅଧା, ଚତୁର୍ଥାଂଶ ଓ ତିନି-ଚତୁର୍ଥାଂଶ',
            ['Equal parts of a whole', 'Numerator & denominator', 'Visual fraction comparison'],
            [
              { en: 'Fraction', or: 'ଭଗ୍ନାଂଶ' },
              { en: 'Half', or: 'ଅଧା (1/2)' },
              { en: 'Quarter', or: 'ଚତୁର୍ଥାଂଶ (1/4)' },
              { en: 'Denominator', or: 'ହର' },
            ],
            ['Dividing a circular Enduri pitha or roti into 4 equal pieces', 'Half-litre vs quarter-litre milk measure'],
            'Concrete visual understanding of unit and simple proper fractions.'
          ),
          ch(
            'c4-math-2',
            2,
            'Measurement: Length, Weight & Time',
            'ମାପ: ଦୈର୍ଘ୍ୟ, ଓଜନ ଓ ସମୟ',
            ['Metre & centimetre', 'Kilogram & gram', 'Reading analog clock (hour & minute)'],
            [
              { en: 'Length', or: 'ଦୈର୍ଘ୍ୟ' },
              { en: 'Weight', or: 'ଓଜନ' },
              { en: 'Clock', or: 'ଘଡ଼ି' },
              { en: 'Kilogram', or: 'କିଲୋଗ୍ରାମ୍' },
            ],
            ['Measuring rice and dal in kg/g for school Mid-Day Meal', 'Reading school bell timings on the wall clock'],
            'Choosing standard metric units and converting simple everyday measurements.'
          ),
        ],
      },
      {
        id: 'Odia',
        nameEn: 'Odia',
        nameOr: 'ଓଡ଼ିଆ',
        textbookNameEn: 'Sahitya Kalika (Class 4)',
        textbookNameOr: 'ସାହିତ୍ୟ କଳିକା (ଚତୁର୍ଥ)',
        chapters: [
          ch(
            'c4-or-1',
            1,
            'Nouns, Pronouns & Nature Poems',
            'ବିଶେଷ୍ୟ, ସର୍ବନାମ ଓ ପ୍ରକୃତି କବିତା',
            ['Identifying nouns and pronouns', 'Reciting poems with rhythm', 'Synonyms & antonyms'],
            [
              { en: 'Noun', or: 'ବିଶେଷ୍ୟ' },
              { en: 'Pronoun', or: 'ସର୍ବନାମ' },
              { en: 'Synonym', or: 'ସମାର୍ଥବୋଧକ ଶବ୍ଦ' },
              { en: 'Antonym', or: 'ବିପରୀତାର୍ଥବୋଧକ ଶବ୍ଦ' },
            ],
            ['Describing Chilika Lake birds and morning sunrises in short paragraphs', 'Using proper names of Odisha towns and rivers'],
            'Basic parts of speech applied through nature poetry and short compositions.'
          ),
        ],
      },
      {
        id: 'English',
        nameEn: 'English',
        nameOr: 'ଇଂରାଜୀ',
        textbookNameEn: 'My English Book (Class 4)',
        textbookNameOr: 'ମାଇଁ ଇଂଲିଶ ବୁକ୍ (ଚତୁର୍ଥ)',
        chapters: [
          ch(
            'c4-en-1',
            1,
            'Prepositions & Short Stories',
            'ସମ୍ବନ୍ଧସୂଚକ ଅବ୍ୟୟ (Prepositions) ଓ ଗଳ୍ପ',
            ['in, on, under, near, behind', 'Reading comprehension', 'Question words: Who, Where, When'],
            [
              { en: 'Preposition', or: 'ସମ୍ବନ୍ଧସୂଚକ ଅବ୍ୟୟ' },
              { en: 'Behind', or: 'ପଛରେ' },
              { en: 'Under', or: 'ତଳେ' },
              { en: 'Comprehension', or: 'ବୋଧଗମ୍ୟତା' },
            ],
            ['Locating books on the desk and bags under the bench', 'Describing a tree near the school playground'],
            'Using spatial prepositions and WH-questions accurately in short dialogues.'
          ),
        ],
      },
    ],
  },

  // =========================== CLASS 5 ===========================
  {
    id: 'Class 5',
    level: 5,
    labelEn: 'Class 5',
    labelOr: 'ପଞ୍ଚମ ଶ୍ରେଣୀ',
    stage: 'Primary (Classes 1–5)',
    stageOr: 'ପ୍ରାଥମିକ (ଶ୍ରେଣୀ ୧–୫)',
    subjects: [
      {
        id: 'EVS',
        nameEn: 'Environmental Studies',
        nameOr: 'ପରିବେଶ ବିଜ୍ଞାନ',
        textbookNameEn: 'Ama Paribesa (Class 5)',
        textbookNameOr: 'ଆମ ପରିବେଶ (ପଞ୍ଚମ)',
        chapters: [
          ch(
            'c5-evs-1',
            1,
            'Air, Atmosphere & Weather Changes',
            'ବାୟୁ, ବାୟୁମଣ୍ଡଳ ଓ ପାଣିପାଗ ପରିବର୍ତ୍ତନ',
            ['Properties of air', 'Uses of wind', 'Preventing air pollution', 'Cyclone safety in Odisha'],
            [
              { en: 'Atmosphere', or: 'ବାୟୁମଣ୍ଡଳ' },
              { en: 'Pollution', or: 'ପ୍ରଦୂଷଣ' },
              { en: 'Cyclone', or: 'ବାତ୍ୟା' },
              { en: 'Oxygen', or: 'ଅମ୍ଳଜାନ' },
            ],
            ['Coastal Odisha cyclone preparedness shelters & early alerts', 'Planting trees along village roads for cleaner air'],
            'Observing air properties, human impact on air quality, and local weather safety.'
          ),
          ch(
            'c5-evs-2',
            2,
            'Forests, Wildlife & Tribal Heritage of Odisha',
            'ଓଡ଼ିଶାର ଜଙ୍ଗଲ, ବନ୍ୟପ୍ରାଣୀ ଓ ଆଦିବାସୀ ସଂସ୍କୃତି',
            ['Food chain basics', 'Sanctuaries & conservation', 'Dependence on forests'],
            [
              { en: 'Forest', or: 'ଜଙ୍ଗଲ' },
              { en: 'Sanctuary', or: 'ଅଭୟାରଣ୍ୟ' },
              { en: 'Food Chain', or: 'ଖାଦ୍ୟ ଶୃଙ୍ଖଳ' },
              { en: 'Conservation', or: 'ସଂରକ୍ଷଣ' },
            ],
            ['Similipal National Park tigers & elephants, Bhitarkanika mangroves', 'Sal leaves and honey collected sustainably by forest communities'],
            'Understanding interdependence of plants, animals, and communities protecting forests.'
          ),
        ],
      },
      {
        id: 'Mathematics',
        nameEn: 'Mathematics',
        nameOr: 'ଗଣିତ',
        textbookNameEn: 'Ama Ganita (Class 5)',
        textbookNameOr: 'ଆମ ଗଣିତ (ପଞ୍ଚମ)',
        chapters: [
          ch(
            'c5-math-1',
            1,
            'Factors, Multiples, HCF & LCM',
            'ଗୁଣନୀୟକ, ଗୁଣିତକ, ଗ.ସା.ଗୁ. ଓ ଲ.ସା.ଗୁ.',
            ['Prime and composite numbers', 'Finding factors & multiples', 'Simple HCF & LCM applications'],
            [
              { en: 'Factor', or: 'ଗୁଣନୀୟକ' },
              { en: 'Multiple', or: 'ଗୁଣିତକ' },
              { en: 'HCF', or: 'ଗ.ସା.ଗୁ.' },
              { en: 'LCM', or: 'ଲ.ସା.ଗୁ.' },
            ],
            ['Two school bells ringing every 12 and 18 minutes ringing together (LCM)', 'Packing equal packets of notebooks for students (HCF)'],
            'Solving real-life grouping and timing problems using factors, multiples, HCF, and LCM.'
          ),
          ch(
            'c5-math-2',
            2,
            'Perimeter, Area & Simple Decimals',
            'ପରିସୀମା, କ୍ଷେତ୍ରଫଳ ଓ ଦଶମିକ ସଂଖ୍ୟା',
            ['Perimeter of square/rectangle', 'Counting unit squares for area', 'Tenths and hundredths'],
            [
              { en: 'Perimeter', or: 'ପରିସୀମା' },
              { en: 'Area', or: 'କ୍ଷେତ୍ରଫଳ' },
              { en: 'Decimal', or: 'ଦଶମିକ' },
              { en: 'Unit Square', or: 'ଏକକ ବର୍ଗ' },
            ],
            ['Finding fencing length around the school kitchen garden', 'Reading petrol/vegetable bills in rupees and paise (e.g., ₹24.50)'],
            'Distinguishing boundary (perimeter) from surface (area) and applying decimals to money.'
          ),
        ],
      },
      {
        id: 'Odia',
        nameEn: 'Odia',
        nameOr: 'ଓଡ଼ିଆ',
        textbookNameEn: 'Sahitya Kalika (Class 5)',
        textbookNameOr: 'ସାହିତ୍ୟ କଳିକା (ପଞ୍ଚମ)',
        chapters: [
          ch(
            'c5-or-1',
            1,
            'Tenses, Letter Writing & Odisha Heroes',
            'କାଳ, ପତ୍ର ଲିଖନ ଓ ଓଡ଼ିଶାର ବରପୁତ୍ର',
            ['Present, past, future tense', 'Leave application format', 'Biographical reading'],
            [
              { en: 'Tense', or: 'କାଳ' },
              { en: 'Application', or: 'ଦରଖାସ୍ତ' },
              { en: 'Patriotism', or: 'ଦେଶପ୍ରେମ' },
              { en: 'Biography', or: 'ଜୀବନୀ' },
            ],
            ['Writing a formal leave application to the Headmaster', 'Stories of Gopabandhu Das and Madhusudan Das'],
            'Applying verb tenses in structured Odia paragraphs and formal school applications.'
          ),
        ],
      },
      {
        id: 'English',
        nameEn: 'English',
        nameOr: 'ଇଂରାଜୀ',
        textbookNameEn: 'My English Book (Class 5)',
        textbookNameOr: 'ମାଇଁ ଇଂଲିଶ ବୁକ୍ (ପଞ୍ଚମ)',
        chapters: [
          ch(
            'c5-en-1',
            1,
            'Adjectives, Pronouns & Paragraph Writing',
            'ବିଶେଷଣ, ସର୍ବନାମ ଓ ଅନୁଚ୍ଛେଦ ଲିଖନ',
            ['Describing words', 'Comparing two things (-er / -est)', '5-sentence guided paragraph'],
            [
              { en: 'Adjective', or: 'ବିଶେଷଣ' },
              { en: 'Paragraph', or: 'ଅନୁଚ୍ଛେଦ' },
              { en: 'Comparison', or: 'ତୁଳନା' },
              { en: 'Describe', or: 'ବର୍ଣ୍ଣନା କରିବା' },
            ],
            ['Describing "My School Library" or "A Visit to Konark Sun Temple"'],
            'Building descriptive vocabulary and writing cohesive 5–6 sentence paragraphs.'
          ),
        ],
      },
    ],
  },

  // =========================== CLASS 6 ===========================
  {
    id: 'Class 6',
    level: 6,
    labelEn: 'Class 6',
    labelOr: 'ଷଷ୍ଠ ଶ୍ରେଣୀ',
    stage: 'Upper Primary (Classes 6–8)',
    stageOr: 'ଉଚ୍ଚ ପ୍ରାଥମିକ (ଶ୍ରେଣୀ ୬–୮)',
    subjects: [
      {
        id: 'Science',
        nameEn: 'Science',
        nameOr: 'ବିଜ୍ଞାନ',
        textbookNameEn: 'Bijnana (Class 6)',
        textbookNameOr: 'ବିଜ୍ଞାନ (ଷଷ୍ଠ)',
        chapters: [
          ch(
            'c6-sci-1',
            1,
            'Sources & Components of Food',
            'ଖାଦ୍ୟର ଉତ୍ସ ଓ ଉପାଦାନ',
            ['Plant & animal food sources', 'Carbohydrates, proteins, fats, vitamins, minerals', 'Deficiency diseases'],
            [
              { en: 'Carbohydrate', or: 'ଶର୍କରା' },
              { en: 'Protein', or: 'ପୁଷ୍ଟିସାର' },
              { en: 'Vitamin', or: 'ଭିଟାମିନ୍' },
              { en: 'Deficiency Disease', or: 'ଅଭାବଜନିତ ରୋଗ' },
            ],
            ['Testing starch in boiled rice with iodine solution', 'Iron-rich green leafy vegetables preventing anaemia'],
            'Identifying nutrients in everyday Odisha diets and relating deficiencies to symptoms.'
          ),
          ch(
            'c6-sci-2',
            2,
            'Light, Shadows & Reflections',
            'ଆଲୋକ, ଛାୟା ଓ ପ୍ରତିଫଳନ',
            ['Luminous vs non-luminous objects', 'Transparent, translucent, opaque', 'Pinhole camera & shadow formation'],
            [
              { en: 'Opaque', or: 'ଅସ୍ୱଚ୍ଛ' },
              { en: 'Shadow', or: 'ଛାୟା' },
              { en: 'Reflection', or: 'ପ୍ରତିଫଳନ' },
              { en: 'Rectilinear Propagation', or: 'ସରଳରୈଖିକ ଗତି' },
            ],
            ['Observing shadows shortening at noon on the school playground', 'Simple cardboard pinhole camera viewing trees'],
            'Explaining straight-line travel of light, shadow sizes, and plane mirror reflection.'
          ),
          ch(
            'c6-sci-3',
            3,
            'Electricity & Simple Circuits',
            'ବିଦ୍ୟୁତ୍ ଓ ସରଳ ପରିପଥ',
            ['Dry cell terminals', 'Closed vs open circuit', 'Conductors & insulators', 'Electrical safety'],
            [
              { en: 'Circuit', or: 'ପରିପଥ' },
              { en: 'Conductor', or: 'ସୁପରିବାହୀ' },
              { en: 'Insulator', or: 'କୁପରିବାହୀ' },
              { en: 'Switch', or: 'ସୁଇଚ୍' },
            ],
            ['Copper wire vs plastic coating inside a torchlight', 'Never touching switches with wet hands'],
            'Building a simple torch bulb circuit and testing common classroom materials.'
          ),
        ],
      },
      {
        id: 'Mathematics',
        nameEn: 'Mathematics',
        nameOr: 'ଗଣିତ',
        textbookNameEn: 'Ganita (Class 6)',
        textbookNameOr: 'ଗଣିତ (ଷଷ୍ଠ)',
        chapters: [
          ch(
            'c6-math-1',
            1,
            'Integers & Number Line',
            'ପୂର୍ଣ୍ଣ ସଂଖ୍ୟା ଓ ସଂଖ୍ୟାରେଖା',
            ['Positive, negative, and zero', 'Ordering integers', 'Addition & subtraction on number line'],
            [
              { en: 'Integer', or: 'ପୂର୍ଣ୍ଣ ସଂଖ୍ୟା' },
              { en: 'Number Line', or: 'ସଂଖ୍ୟାରେଖା' },
              { en: 'Additive Inverse', or: 'ଯୋଗାତ୍ମକ ବିଲୋମ' },
              { en: 'Negative', or: 'ଋଣାତ୍ମକ' },
            ],
            ['Profit (+₹) and loss (-₹) in a shopkeeper ledger', 'Elevation above and depth below sea level at Puri coast'],
            'Representing opposite real-life quantities as integers and performing basic operations.'
          ),
          ch(
            'c6-math-2',
            2,
            'Ratio & Proportion',
            'ଅନୁପାତ ଓ ସମାନୁପାତ',
            ['Simplifying ratios', 'Equivalent ratios', 'Unitary method word problems'],
            [
              { en: 'Ratio', or: 'ଅନୁପାତ' },
              { en: 'Proportion', or: 'ସମାନୁପାତ' },
              { en: 'Unitary Method', or: 'ଏକକ ପ୍ରଣାଳୀ' },
              { en: 'Equivalent', or: 'ସମତୁଲ୍ୟ' },
            ],
            ['Ratio of boys to girls in Class 6', 'Calculating cost of 12 notebooks from cost of 5 notebooks'],
            'Comparing like quantities by ratio and solving proportional problems via unitary method.'
          ),
        ],
      },
      {
        id: 'Social Science',
        nameEn: 'Social Science',
        nameOr: 'ସାମାଜିକ ବିଜ୍ଞାନ',
        textbookNameEn: 'Itihasa O Bhugola (Class 6)',
        textbookNameOr: 'ଇତିହାସ ଓ ଭୂଗୋଳ (ଷଷ୍ଠ)',
        chapters: [
          ch(
            'c6-ss-1',
            1,
            'The Earth in the Solar System',
            'ସୌରଜଗତରେ ପୃଥିବୀ',
            ['Sun, 8 planets, moon', 'Asteroids & meteors', 'Why Earth supports life'],
            [
              { en: 'Solar System', or: 'ସୌରଜଗତ' },
              { en: 'Planet', or: 'ଗ୍ରହ' },
              { en: 'Orbit', or: 'କକ୍ଷପଥ' },
              { en: 'Satellite', or: 'ଉପଗ୍ରହ' },
            ],
            ['Pathani Samanta Planetarium, Bhubaneswar sky observations', 'Phases of the moon seen on Purnima and Amavasya'],
            'Understanding Earth’s position, celestial bodies, and unique conditions for life.'
          ),
          ch(
            'c6-ss-2',
            2,
            'Kalinga & Emperor Ashoka',
            'କଳିଙ୍ଗ ଯୁଦ୍ଧ ଓ ସମ୍ରାଟ ଅଶୋକ',
            ['Ancient Kalinga prosperity', 'Kalinga War (261 BCE)', 'Ashoka’s transformation to Dhamma'],
            [
              { en: 'Inscription', or: 'ଶିଳାଲେଖ' },
              { en: 'Dhamma', or: 'ଧର୍ମ (ଧମ୍ମ)' },
              { en: 'Ahimsa', or: 'ଅହିଂସା' },
              { en: 'Empire', or: 'ସାମ୍ରାଜ୍ୟ' },
            ],
            ['Dhauli Shanti Stupa & rock edicts near Bhubaneswar and Jaugada (Ganjam)'],
            'Examining historical sources of the Kalinga War and Ashoka’s policy of non-violence.'
          ),
        ],
      },
      {
        id: 'Odia',
        nameEn: 'Odia',
        nameOr: 'ଓଡ଼ିଆ',
        textbookNameEn: 'Sahitya Sourabha (Class 6)',
        textbookNameOr: 'ସାହିତ୍ୟ ସୌରଭ (ଷଷ୍ଠ)',
        chapters: [
          ch(
            'c6-or-1',
            1,
            'Odia Word Formation & Parts of Speech',
            'ଶବ୍ଦ ଗଠନ ଓ ପଦ ବିଚାର',
            ['Five types of Pada', 'Prefixes & suffixes', 'Paragraph comprehension'],
            [
              { en: 'Verb', or: 'କ୍ରିୟାପଦ' },
              { en: 'Adverb/Indeclinable', or: 'ଅବ୍ୟୟ' },
              { en: 'Prefix', or: 'ଉପସର୍ଗ' },
              { en: 'Suffix', or: 'ପ୍ରତ୍ୟୟ' },
            ],
            ['Identifying verbs and adjectives in excerpts of Odia prose'],
            'Classifying words in context and forming derived Odia words accurately.'
          ),
        ],
      },
      {
        id: 'English',
        nameEn: 'English',
        nameOr: 'ଇଂରାଜୀ',
        textbookNameEn: 'English Reader (Class 6)',
        textbookNameOr: 'ଇଂରାଜୀ (ଷଷ୍ଠ)',
        chapters: [
          ch(
            'c6-en-1',
            1,
            'Simple Present & Past Tenses',
            'ସାଧାରଣ ବର୍ତ୍ତମାନ ଓ ଅତୀତ କାଳ',
            ['Verb forms V1/V2', 'Positive, negative, question forms', 'Short narrative writing'],
            [
              { en: 'Habitual Action', or: 'ଅଭ୍ୟାସଗତ କାର୍ଯ୍ୟ' },
              { en: 'Past Tense', or: 'ଅତୀତ କାଳ' },
              { en: 'Regular Verb', or: 'ନିୟମିତ କ୍ରିୟା' },
              { en: 'Irregular Verb', or: 'ଅନିୟମିତ କ୍ରିୟା' },
            ],
            ['Narrating yesterday’s school picnic or morning assembly in 6 sentences'],
            'Using correct tense markers in everyday narration and question framing.'
          ),
        ],
      },
    ],
  },

  // =========================== CLASS 7 ===========================
  {
    id: 'Class 7',
    level: 7,
    labelEn: 'Class 7',
    labelOr: 'ସପ୍ତମ ଶ୍ରେଣୀ',
    stage: 'Upper Primary (Classes 6–8)',
    stageOr: 'ଉଚ୍ଚ ପ୍ରାଥମିକ (ଶ୍ରେଣୀ ୬–୮)',
    subjects: [
      {
        id: 'Science',
        nameEn: 'Science',
        nameOr: 'ବିଜ୍ଞାନ',
        textbookNameEn: 'Bijnana (Class 7)',
        textbookNameOr: 'ବିଜ୍ଞାନ (ସପ୍ତମ)',
        chapters: [
          ch(
            'c7-sci-1',
            1,
            'Nutrition in Plants & Photosynthesis',
            'ଉଦ୍ଭିଦରେ ପୋଷଣ ଓ ଆଲୋକ ସଂଶ୍ଳେଷଣ',
            ['Autotrophic & heterotrophic nutrition', 'Photosynthesis raw materials & equation', 'Symbiosis & insectivorous plants'],
            [
              { en: 'Photosynthesis', or: 'ଆଲୋକ ସଂଶ୍ଳେଷଣ' },
              { en: 'Chlorophyll', or: 'ହରିତକଣା' },
              { en: 'Stomata', or: 'ପତ୍ରରନ୍ଧ୍ର' },
              { en: 'Autotroph', or: 'ସ୍ୱଭୋଜୀ' },
            ],
            ['Why green paddy leaves make food in sunlight', 'Nitrogen-fixing Rhizobium in moong and arhar root nodules'],
            'Explaining how green plants synthesize food and the role of stomata, sunlight, and chlorophyll.'
          ),
          ch(
            'c7-sci-2',
            2,
            'Acids, Bases & Salts',
            'ଅମ୍ଳ, କ୍ଷାର ଓ ଲବଣ',
            ['Natural indicators (litmus, turmeric, china rose)', 'Neutralization reactions', 'Everyday uses'],
            [
              { en: 'Acid', or: 'ଅମ୍ଳ' },
              { en: 'Base', or: 'କ୍ଷାର' },
              { en: 'Indicator', or: 'ସୂଚକ' },
              { en: 'Neutralization', or: 'ପ୍ରଶମନୀକରଣ' },
            ],
            ['Turmeric stain turning red when washed with soap', 'Applying baking soda or calamine on ant stings', 'Lemon juice (citric acid) and curd (lactic acid)'],
            'Testing household substances with natural indicators and explaining neutralization.'
          ),
          ch(
            'c7-sci-3',
            3,
            'Heat & Temperature Transfer',
            'ତାପ ଓ ତାପମାତ୍ରା ସଞ୍ଚରଣ',
            ['Clinical vs laboratory thermometer', 'Conduction, convection, radiation', 'Sea breeze & land breeze'],
            [
              { en: 'Conduction', or: 'ପରିବହନ' },
              { en: 'Convection', or: 'ପରିଚାଳନ' },
              { en: 'Radiation', or: 'ବିକିରଣ' },
              { en: 'Sea Breeze', or: 'ସମୁଦ୍ର ସମୀରଣ' },
            ],
            ['Cool sea breeze felt in Puri and Gopalpur during summer afternoons', 'Steel spoon heating up in hot dalma'],
            'Distinguishing heat transfer modes and connecting them to Odisha coastal breezes.'
          ),
        ],
      },
      {
        id: 'Mathematics',
        nameEn: 'Mathematics',
        nameOr: 'ଗଣିତ',
        textbookNameEn: 'Ganita (Class 7)',
        textbookNameOr: 'ଗଣିତ (ସପ୍ତମ)',
        chapters: [
          ch(
            'c7-math-1',
            1,
            'Simple Linear Equations',
            'ସରଳ ସମୀକରଣ',
            ['Forming equations from word statements', 'Transposition method', 'Verifying the solution'],
            [
              { en: 'Variable', or: 'ଚଳରାଶି' },
              { en: 'Equation', or: 'ସମୀକରଣ' },
              { en: 'Solution', or: 'ସମାଧାନ' },
              { en: 'Transposition', or: 'ପକ୍ଷାନ୍ତର' },
            ],
            ['Finding the unknown age of a student or cost of a book from total bill clues'],
            'Translating verbal problems into one-variable linear equations and solving cleanly.'
          ),
          ch(
            'c7-math-2',
            2,
            'Lines, Angles & Triangle Properties',
            'ରେଖା, କୋଣ ଓ ତ୍ରିଭୁଜର ଧର୍ମ',
            ['Complementary & supplementary angles', 'Angle sum property (180°)', 'Exterior angle property'],
            [
              { en: 'Complementary', or: 'ଅନୁପୂରକ' },
              { en: 'Supplementary', or: 'ପରିପୂରକ' },
              { en: 'Exterior Angle', or: 'ବହିଃସ୍ଥ କୋଣ' },
              { en: 'Transversal', or: 'ଛେଦକ' },
            ],
            ['Roof trusses and parallel railway tracks observed near school'],
            'Computing unknown angles using parallel-line rules and triangle sum theorem.'
          ),
        ],
      },
      {
        id: 'Social Science',
        nameEn: 'Social Science',
        nameOr: 'ସାମାଜିକ ବିଜ୍ଞାନ',
        textbookNameEn: 'Itihasa O Bhugola (Class 7)',
        textbookNameOr: 'ଇତିହାସ ଓ ଭୂଗୋଳ (ସପ୍ତମ)',
        chapters: [
          ch(
            'c7-ss-1',
            1,
            'Interior of the Earth & Rocks',
            'ପୃଥିବୀର ଅଭ୍ୟନ୍ତର ଓ ଶିଳା',
            ['Crust, mantle, core', 'Igneous, sedimentary, metamorphic rocks', 'Rock cycle'],
            [
              { en: 'Crust', or: 'ଭୂତ୍ୱକ୍' },
              { en: 'Igneous Rock', or: 'ଆଗ୍ନେୟ ଶିଳା' },
              { en: 'Sedimentary Rock', or: 'ଅବକ୍ଷିପ୍ତ ଶିଳା' },
              { en: 'Mineral', or: 'ଖଣିଜ' },
            ],
            ['Khondalite and sandstone stones used in Konark and Lingaraj temples', 'Iron ore deposits in Keonjhar and Sundargarh'],
            'Describing Earth’s layered structure and connecting rock types to Odisha monuments and minerals.'
          ),
        ],
      },
      {
        id: 'Odia',
        nameEn: 'Odia',
        nameOr: 'ଓଡ଼ିଆ',
        textbookNameEn: 'Sahitya Sourabha (Class 7)',
        textbookNameOr: 'ସାହିତ୍ୟ ସୌରଭ (ସପ୍ତମ)',
        chapters: [
          ch(
            'c7-or-1',
            1,
            'Sandhi & Idioms (Rudhi)',
            'ସନ୍ଧି ଓ ରୂଢ଼ି ପ୍ରୟୋଗ',
            ['Swara Sandhi rules', 'Common Odia idioms in sentences', 'Prose summary'],
            [
              { en: 'Sandhi', or: 'ସନ୍ଧି' },
              { en: 'Idiom', or: 'ରୂଢ଼ି' },
              { en: 'Summary', or: 'ସାରାଂଶ' },
              { en: 'Expression', or: 'ପ୍ରକାଶଭଙ୍ଗୀ' },
            ],
            ['Everyday Odia expressions such as ଅନ୍ଧର ଲଉଡ଼ି and ଆଖିରେ ଧୂଳି ଦେବା'],
            'Joining and splitting Odia sandhi words and applying idioms naturally in writing.'
          ),
        ],
      },
      {
        id: 'English',
        nameEn: 'English',
        nameOr: 'ଇଂରାଜୀ',
        textbookNameEn: 'English Reader (Class 7)',
        textbookNameOr: 'ଇଂରାଜୀ (ସପ୍ତମ)',
        chapters: [
          ch(
            'c7-en-1',
            1,
            'Active & Passive Voice (Basics)',
            'କର୍ତ୍ତୃବାଚ୍ୟ ଓ କର୍ମବାଚ୍ୟ (ମୌଳିକ)',
            ['Subject-verb-object shift', 'Simple present/past passive', 'Notice writing intro'],
            [
              { en: 'Active Voice', or: 'କର୍ତ୍ତୃବାଚ୍ୟ' },
              { en: 'Passive Voice', or: 'କର୍ମବାଚ୍ୟ' },
              { en: 'Object', or: 'କର୍ମ' },
              { en: 'Past Participle', or: 'ତୃତୀୟ ରୂପ (V3)' },
            ],
            ['School announcements like "The bell is rung at 10:00 AM" or "Trees were planted by students"'],
            'Converting straightforward active sentences to passive voice in present and past tense.'
          ),
        ],
      },
    ],
  },

  // =========================== CLASS 8 ===========================
  {
    id: 'Class 8',
    level: 8,
    labelEn: 'Class 8',
    labelOr: 'ଅଷ୍ଟମ ଶ୍ରେଣୀ',
    stage: 'Upper Primary (Classes 6–8)',
    stageOr: 'ଉଚ୍ଚ ପ୍ରାଥମିକ (ଶ୍ରେଣୀ ୬–୮)',
    subjects: [
      {
        id: 'Science',
        nameEn: 'Science',
        nameOr: 'ବିଜ୍ଞାନ',
        textbookNameEn: 'Bijnana (Class 8)',
        textbookNameOr: 'ବିଜ୍ଞାନ (ଅଷ୍ଟମ)',
        chapters: [
          ch(
            'c8-sci-1',
            1,
            'Force, Friction & Pressure',
            'ବଳ, ଘର୍ଷଣ ଓ ଚାପ',
            ['Contact & non-contact forces', 'Fluid & atmospheric pressure', 'Reducing vs increasing friction'],
            [
              { en: 'Force', or: 'ବଳ' },
              { en: 'Friction', or: 'ଘର୍ଷଣ' },
              { en: 'Pressure', or: 'ଚାପ (P = F/A)' },
              { en: 'Atmospheric Pressure', or: 'ବାୟୁମଣ୍ଡଳୀୟ ଚାପ' },
            ],
            ['Wide straps on school bags reducing shoulder pressure', 'Grooves on bicycle tyres gripping wet Odisha monsoon roads'],
            'Relating force per unit area to everyday tools and analyzing beneficial vs harmful friction.'
          ),
          ch(
            'c8-sci-2',
            2,
            'Microorganisms: Friend and Foe',
            'ଅଣୁଜୀବ: ବନ୍ଧୁ ଓ ଶତ୍ରୁ',
            ['Bacteria, fungi, protozoa, algae, viruses', 'Fermentation & vaccines', 'Food preservation'],
            [
              { en: 'Microorganism', or: 'ଅଣୁଜୀବ' },
              { en: 'Fermentation', or: 'କିଣ୍ୱନ' },
              { en: 'Antibiotic', or: 'ପ୍ରତିଜୈବିକ' },
              { en: 'Pasteurization', or: 'ପାଶ୍ଚରାଇଜେସନ୍' },
            ],
            ['Lactobacillus turning milk to curd (ଦହି)', 'Yeast making fluffy idli/chakuli batter', 'Pickling mangoes with salt and oil'],
            'Classifying microbes, useful industrial/home roles, disease vectors, and preservation methods.'
          ),
          ch(
            'c8-sci-3',
            3,
            'Cell: Structure and Functions',
            'କୋଷ: ଗଠନ ଓ କାର୍ଯ୍ୟ',
            ['Plant vs animal cell', 'Cell wall, membrane, cytoplasm, nucleus', 'Unicellular vs multicellular'],
            [
              { en: 'Cell', or: 'କୋଷ' },
              { en: 'Nucleus', or: 'ନ୍ୟଷ୍ଟି' },
              { en: 'Cell Wall', or: 'କୋଷ ପ୍ରାଚୀର' },
              { en: 'Chloroplast', or: 'ହରିତଲବକ' },
            ],
            ['Observing onion peel cells under school microscope', 'Comparing rigid plant stems to flexible animal tissue'],
            'Comparing basic cell organelles and differences between plant and animal cells.'
          ),
        ],
      },
      {
        id: 'Mathematics',
        nameEn: 'Mathematics',
        nameOr: 'ଗଣିତ',
        textbookNameEn: 'Ganita (Class 8)',
        textbookNameOr: 'ଗଣିତ (ଅଷ୍ଟମ)',
        chapters: [
          ch(
            'c8-math-1',
            1,
            'Algebraic Identities & Factorization',
            'ବୀଜଗାଣିତିକ ଅଭେଦ ଓ ଉତ୍ପାଦକୀକରଣ',
            ['(a+b)², (a-b)², a²-b² identities', 'Factorizing by common factors & grouping', 'Middle-term splitting'],
            [
              { en: 'Identity', or: 'ଅଭେଦ' },
              { en: 'Factorization', or: 'ଉତ୍ପାଦକୀକରଣ' },
              { en: 'Coefficient', or: 'ସହଗ' },
              { en: 'Term', or: 'ପଦ' },
            ],
            ['Quick mental calculation of 103² = (100+3)² or 99×101 = 100² - 1²'],
            'Applying standard algebraic identities to expand and factorize polynomials swiftly.'
          ),
          ch(
            'c8-math-2',
            2,
            'Comparing Quantities: Percentage & Interest',
            'ପରିମାଣ ତୁଳନା: ଶତକଡ଼ା ଓ ସୁଧ',
            ['Percentage increase/decrease', 'Profit, loss, discount', 'Simple vs compound interest'],
            [
              { en: 'Percentage', or: 'ଶତକଡ଼ା' },
              { en: 'Discount', or: 'ରିହାତି' },
              { en: 'Simple Interest', or: 'ସରଳ ସୁଧ' },
              { en: 'Compound Interest', or: 'ଚକ୍ରବୃଦ୍ଧି ସୁଧ' },
            ],
            ['Festival discounts at local handloom shops', 'Savings interest earned in rural Odisha post office or bank'],
            'Calculating real-world discounts, profit/loss percent, and annual compounding.'
          ),
        ],
      },
      {
        id: 'Social Science',
        nameEn: 'Social Science',
        nameOr: 'ସାମାଜିକ ବିଜ୍ଞାନ',
        textbookNameEn: 'Itihasa O Bhugola (Class 8)',
        textbookNameOr: 'ଇତିହାସ ଓ ଭୂଗୋଳ (ଅଷ୍ଟମ)',
        chapters: [
          ch(
            'c8-ss-1',
            1,
            'Indian Constitution & Fundamental Rights',
            'ଭାରତୀୟ ସମ୍ବିଧାନ ଓ ମୌଳିକ ଅଧିକାର',
            ['Key features of the Constitution', 'Six Fundamental Rights', 'Fundamental Duties'],
            [
              { en: 'Constitution', or: 'ସମ୍ବିଧାନ' },
              { en: 'Secularism', or: 'ଧର୍ମନିରପେକ୍ଷତା' },
              { en: 'Fundamental Rights', or: 'ମୌଳିକ ଅଧିକାର' },
              { en: 'Equality', or: 'ସମାନତା' },
            ],
            ['Right to Education (free schooling for ages 6–14) in government schools of Odisha'],
            'Understanding constitutional values, rights of citizens, and democratic safeguards.'
          ),
          ch(
            'c8-ss-2',
            2,
            'Paika Rebellion (1817) & Freedom Struggle in Odisha',
            'ପାଇକ ବିଦ୍ରୋହ (୧୮୧୭) ଓ ଓଡ଼ିଶାର ସ୍ୱାଧୀନତା ସଂଗ୍ରାମ',
            ['Causes of Paika uprising', 'Buxi Jagabandhu’s leadership', 'Spread across Khurda'],
            [
              { en: 'Rebellion', or: 'ବିଦ୍ରୋହ' },
              { en: 'Revenue', or: 'ରାଜସ୍ୱ' },
              { en: 'Salt Tax', or: 'ଲବଣ କର' },
              { en: 'Martyr', or: 'ସହିଦ' },
            ],
            ['Khurda fort heritage and Barunei hills memorial to Buxi Jagabandhu'],
            'Evaluating causes, events, and legacy of the 1817 Paika Rebellion in Odisha history.'
          ),
        ],
      },
      {
        id: 'Odia',
        nameEn: 'Odia',
        nameOr: 'ଓଡ଼ିଆ',
        textbookNameEn: 'Sahitya Sourabha (Class 8)',
        textbookNameOr: 'ସାହିତ୍ୟ ସୌରଭ (ଅଷ୍ଟମ)',
        chapters: [
          ch(
            'c8-or-1',
            1,
            'Samasa Basics & Essay Structure',
            'ସମାସ (ମୌଳିକ) ଓ ପ୍ରବନ୍ଧ ରଚନା',
            ['Compound word formation', 'Tatpurusha & Dwandwa basics', 'Introduction-body-conclusion'],
            [
              { en: 'Samasa', or: 'ସମାସ' },
              { en: 'Compound Word', or: 'ସମସ୍ତ ପଦ' },
              { en: 'Essay', or: 'ପ୍ରବନ୍ଧ' },
              { en: 'Proverb', or: 'ଲୋକବାଣୀ' },
            ],
            ['Breaking down familiar words like ମାତାପିତା, ବିଦ୍ୟାଳୟ, ରାଜପୁତ୍ର'],
            'Analyzing compound words and composing structured essays on Odisha environment and culture.'
          ),
        ],
      },
      {
        id: 'English',
        nameEn: 'English',
        nameOr: 'ଇଂରାଜୀ',
        textbookNameEn: 'English Reader (Class 8)',
        textbookNameOr: 'ଇଂରାଜୀ (ଅଷ୍ଟମ)',
        chapters: [
          ch(
            'c8-en-1',
            1,
            'Direct & Indirect Speech (Reported Speech)',
            'ପ୍ରତ୍ୟକ୍ଷ ଓ ପରୋକ୍ଷ ଉକ୍ତି',
            ['Reporting statements', 'Tense backshift rules', 'Pronoun and time word changes'],
            [
              { en: 'Direct Speech', or: 'ପ୍ରତ୍ୟକ୍ଷ ଉକ୍ତି' },
              { en: 'Indirect Speech', or: 'ପରୋକ୍ଷ ଉକ୍ତି' },
              { en: 'Reporting Verb', or: 'ପ୍ରତିବେଦନ କ୍ରିୟା' },
              { en: 'Quotation', or: 'ଉଦ୍ଧୃତି' },
            ],
            ['Reporting a teacher’s instruction: The teacher said, "Submit homework tomorrow."'],
            'Transforming spoken quotes into reported statements and questions accurately.'
          ),
        ],
      },
    ],
  },

  // =========================== CLASS 9 ===========================
  {
    id: 'Class 9',
    level: 9,
    labelEn: 'Class 9',
    labelOr: 'ନବମ ଶ୍ରେଣୀ',
    stage: 'Secondary (Classes 9–10)',
    stageOr: 'ମାଧ୍ୟମିକ (ଶ୍ରେଣୀ ୯–୧୦)',
    subjects: [
      {
        id: 'Physical Science',
        nameEn: 'Physical Science',
        nameOr: 'ଭୌତିକ ବିଜ୍ଞାନ',
        textbookNameEn: 'Bhautika Bijnana (Class 9)',
        textbookNameOr: 'ଭୌତିକ ବିଜ୍ଞାନ (ନବମ)',
        chapters: [
          ch(
            'c9-phy-1',
            1,
            'Motion & Equations of Motion',
            'ଗତି ଓ ଗତିର ସମୀକରଣ',
            ['Distance vs displacement', 'Speed, velocity, acceleration', 'v = u+at, s = ut+½at², v²-u² = 2as'],
            [
              { en: 'Displacement', or: 'ବିସ୍ଥାପନ' },
              { en: 'Velocity', or: 'ବେଗ' },
              { en: 'Acceleration', or: 'ତ୍ୱରଣ' },
              { en: 'Uniform Motion', or: 'ସମଗତି' },
            ],
            ['Distance–time calculation of a train between Bhubaneswar and Sambalpur'],
            'BSE Odisha numericals and graphs for uniform/non-uniform linear motion.'
          ),
          ch(
            'c9-phy-2',
            2,
            'Force & Newton’s Laws of Motion',
            'ବଳ ଓ ନ୍ୟୁଟନ୍‌ଙ୍କ ଗତି ନିୟମ',
            ['Inertia & 1st law', 'Momentum & F = ma (2nd law)', 'Action–reaction (3rd law)'],
            [
              { en: 'Inertia', or: 'ଜଡ଼ତା' },
              { en: 'Momentum', or: 'ସଂବେଗ' },
              { en: 'Action', or: 'କ୍ରିୟା' },
              { en: 'Reaction', or: 'ପ୍ରତିକ୍ରିୟା' },
            ],
            ['Stepping forward from a boat on the Mahanadi bank pushes the boat backward', 'Catching a cricket ball by pulling hands back'],
            'Conceptual derivations and numericals on F = ma and conservation of momentum.'
          ),
          ch(
            'c9-phy-3',
            3,
            'Atoms, Molecules & Mole Concept',
            'ପରମାଣୁ, ଅଣୁ ଓ ମୋଲ୍ ଧାରଣା',
            ['Laws of chemical combination', 'Atomic/molecular mass', 'Mole and Avogadro number (6.022 × 10²³)'],
            [
              { en: 'Atom', or: 'ପରମାଣୁ' },
              { en: 'Molecule', or: 'ଅଣୁ' },
              { en: 'Mole', or: 'ମୋଲ୍' },
              { en: 'Valency', or: 'ସଂଯୋଜକତା' },
            ],
            ['Calculating moles in 36 g of water (H₂O) or 22 g of CO₂'],
            'Writing ionic chemical formulas using valency and solving mole-mass conversions.'
          ),
        ],
      },
      {
        id: 'Life Science',
        nameEn: 'Life Science',
        nameOr: 'ଜୀବ ବିଜ୍ଞାନ',
        textbookNameEn: 'Jiba Bijnana (Class 9)',
        textbookNameOr: 'ଜୀବ ବିଜ୍ଞାନ (ନବମ)',
        chapters: [
          ch(
            'c9-bio-1',
            1,
            'Tissues: Plant & Animal Tissues',
            'ଟିସୁ (କଳା): ଉଦ୍ଭିଦ ଓ ପ୍ରାଣୀ ଟିସୁ',
            ['Meristematic & permanent tissues', 'Xylem & phloem transport', 'Epithelial, muscular, nervous tissues'],
            [
              { en: 'Tissue', or: 'ଟିସୁ / କଳା' },
              { en: 'Xylem', or: 'ଜାଇଲେମ୍' },
              { en: 'Phloem', or: 'ଫ୍ଲୋଏମ୍' },
              { en: 'Neuron', or: 'ସ୍ନାୟୁକୋଷ' },
            ],
            ['Strong fibres of coconut husk (sclerenchyma) used in Odisha coir craft'],
            'Relating structural specialization of plant and animal tissues to their physiological roles.'
          ),
          ch(
            'c9-bio-2',
            2,
            'Diversity in Living Organisms & Biodiversity',
            'ଜୀବଜଗତରେ ବିବିଧତା ଓ ଜୈବ ବିବିଧତା',
            ['Five-kingdom classification', 'Binomial nomenclature', 'Vertebrate classes'],
            [
              { en: 'Biodiversity', or: 'ଜୈବ ବିବିଧତା' },
              { en: 'Taxonomy', or: 'ବର୍ଗୀକରଣ ବିଜ୍ଞାନ' },
              { en: 'Vertebrate', or: 'ମେରୁଦଣ୍ଡୀ ପ୍ରାଣୀ' },
              { en: 'Binomial Name', or: 'ଦ୍ୱିପଦ ନାମକରଣ' },
            ],
            ['Olive Ridley turtles nesting at Gahirmatha and Irrawaddy dolphins of Chilika'],
            'Classifying organisms systematically and appreciating Odisha’s rich biodiversity.'
          ),
        ],
      },
      {
        id: 'Mathematics',
        nameEn: 'Mathematics',
        nameOr: 'ଗଣିତ',
        textbookNameEn: 'Bijaganita O Jyamiti (Class 9)',
        textbookNameOr: 'ବୀଜଗଣିତ ଓ ଜ୍ୟାମିତି (ନବମ)',
        chapters: [
          ch(
            'c9-math-1',
            1,
            'Polynomials & Remainder Theorem',
            'ବହୁପଦୀ ରାଶି ଓ ଭାଗଶେଷ ଉପପାଦ୍ୟ',
            ['Degree & zeroes of a polynomial', 'Remainder & Factor theorems', 'Cubic identities'],
            [
              { en: 'Polynomial', or: 'ବହୁପଦୀ ରାଶି' },
              { en: 'Zero of Polynomial', or: 'ଶୂନ୍ୟ' },
              { en: 'Remainder Theorem', or: 'ଭାଗଶେଷ ଉପପାଦ୍ୟ' },
              { en: 'Degree', or: 'ଘାତ' },
            ],
            ['Checking if (x - 2) is a factor of x³ - 3x² + 4 by substituting x = 2'],
            'Evaluating zeroes, factorizing polynomials, and applying the Remainder and Factor theorems.'
          ),
          ch(
            'c9-math-2',
            2,
            'Triangles & Congruence Criteria',
            'ତ୍ରିଭୁଜ ଓ ସର୍ବସମତା ନିୟମ',
            ['SSS, SAS, ASA, AAS, RHS criteria', 'Isosceles triangle theorem', 'Inequalities in triangles'],
            [
              { en: 'Congruent', or: 'ସର୍ବସମ' },
              { en: 'Hypotenuse', or: 'କର୍ଣ୍ଣ' },
              { en: 'Isosceles', or: 'ସମଦ୍ୱିବାହୁ' },
              { en: 'Corresponding', or: 'ଅନୁରୂପ' },
            ],
            ['Matching triangular steel roof supports in school veranda construction'],
            'Proving BSE Odisha geometric riders rigorously using congruence postulates.'
          ),
        ],
      },
      {
        id: 'History & Political Science',
        nameEn: 'History & Political Science',
        nameOr: 'ଇତିହାସ ଓ ରାଜନୀତି ବିଜ୍ଞାନ',
        textbookNameEn: 'Itihasa O Rajniti Bijnana (Class 9)',
        textbookNameOr: 'ଇତିହାସ ଓ ରାଜନୀତି ବିଜ୍ଞାନ (ନବମ)',
        chapters: [
          ch(
            'c9-hist-1',
            1,
            'French Revolution & Democratic Ideals',
            'ଫରାସୀ ବିପ୍ଳବ ଓ ଗଣତାନ୍ତ୍ରିକ ଆଦର୍ଶ',
            ['Three Estates & causes', 'Bastille (1789)', 'Liberty, Equality, Fraternity'],
            [
              { en: 'Revolution', or: 'ବିପ୍ଳବ' },
              { en: 'Liberty', or: 'ସ୍ୱାଧୀନତା' },
              { en: 'Fraternity', or: 'ଭ୍ରାତୃତ୍ୱ' },
              { en: 'Republic', or: 'ପ୍ରଜାତନ୍ତ୍ର' },
            ],
            ['Comparing French revolutionary rights to the Preamble of the Indian Constitution'],
            'Analyzing how the French Revolution shaped modern constitutional democracy.'
          ),
        ],
      },
      {
        id: 'Geography & Economics',
        nameEn: 'Geography & Economics',
        nameOr: 'ଭୂଗୋଳ ଓ ଅର୍ଥନୀତି',
        textbookNameEn: 'Bhugola O Arthaniti (Class 9)',
        textbookNameOr: 'ଭୂଗୋଳ ଓ ଅର୍ଥନୀତି (ନବମ)',
        chapters: [
          ch(
            'c9-geo-1',
            1,
            'Physiographic Divisions & Rivers of India',
            'ଭାରତର ଭୌଗୋଳିକ ବିଭାଗ ଓ ନଦୀ ପ୍ରଣାଳୀ',
            ['Himalayas, Plains, Plateau, Coasts', 'Himalayan vs Peninsular rivers', 'Drainage importance'],
            [
              { en: 'Plateau', or: 'ମାଳଭୂମି' },
              { en: 'Delta', or: 'ତ୍ରିକୋଣଭୂମି' },
              { en: 'Tributary', or: 'ଉପନଦୀ' },
              { en: 'Drainage Basin', or: 'ଜଳ ନିଷ୍କାସନ ଅବବାହିକା' },
            ],
            ['East-flowing Mahanadi forming fertile delta in Cuttack, Kendrapara, and Jagatsinghpur'],
            'Map identification and comparison of Indian landforms and river systems.'
          ),
        ],
      },
      {
        id: 'Odia',
        nameEn: 'Odia',
        nameOr: 'ଓଡ଼ିଆ',
        textbookNameEn: 'Sahitya Dhara (Class 9)',
        textbookNameOr: 'ସାହିତ୍ୟ ଧାରା (ନବମ)',
        chapters: [
          ch(
            'c9-or-1',
            1,
            'Karaka, Vibhakti & Classical Odia Prose',
            'କାରକ, ବିଭକ୍ତି ଓ ଓଡ଼ିଆ ଗଦ୍ୟ',
            ['Six Karakas and seven Vibhaktis', 'Critical appreciation of prose', 'Formal letter writing'],
            [
              { en: 'Karaka', or: 'କାରକ' },
              { en: 'Vibhakti', or: 'ବିଭକ୍ତି' },
              { en: 'Subject Case', or: 'କର୍ତ୍ତୃ କାରକ' },
              { en: 'Instrumental Case', or: 'କରଣ କାରକ' },
            ],
            ['Analyzing case endings in classic Fakir Mohan Senapati prose passages'],
            'Applying Karaka–Vibhakti grammar precisely and interpreting Odia literary passages.'
          ),
        ],
      },
      {
        id: 'English',
        nameEn: 'English',
        nameOr: 'ଇଂରାଜୀ',
        textbookNameEn: 'Skills of Communicative English (Class 9)',
        textbookNameOr: 'ଇଂରାଜୀ (ନବମ)',
        chapters: [
          ch(
            'c9-en-1',
            1,
            'Modals, Clauses & Formal Letter Writing',
            'ମଡାଲ୍‌ସ, ବାକ୍ୟାଂଶ ଓ ଆନୁଷ୍ଠାନିକ ପତ୍ର ଲିଖନ',
            ['can, could, should, must, may', 'Noun & relative clauses', 'Letter to Headmaster / Editor'],
            [
              { en: 'Modal Verb', or: 'ମଡାଲ୍ କ୍ରିୟା' },
              { en: 'Relative Clause', or: 'ସମ୍ବନ୍ଧସୂଚକ ବାକ୍ୟାଂଶ' },
              { en: 'Salutation', or: 'ସମ୍ବୋଧନ' },
              { en: 'Obligation', or: 'ବାଧ୍ୟବାଧକତା' },
            ],
            ['Writing a letter to the local Electricity Board requesting reliable study-hour power supply'],
            'Mastering modal nuances, clause joining, and structured formal letters for exams.'
          ),
        ],
      },
    ],
  },

  // =========================== CLASS 10 ===========================
  {
    id: 'Class 10',
    level: 10,
    labelEn: 'Class 10',
    labelOr: 'ଦଶମ ଶ୍ରେଣୀ',
    stage: 'Secondary (Classes 9–10)',
    stageOr: 'ମାଧ୍ୟମିକ (ଶ୍ରେଣୀ ୯–୧୦)',
    subjects: [
      {
        id: 'Physical Science',
        nameEn: 'Physical Science',
        nameOr: 'ଭୌତିକ ବିଜ୍ଞାନ',
        textbookNameEn: 'Bhautika Bijnana (Class 10 - BSE Odisha)',
        textbookNameOr: 'ଭୌତିକ ବିଜ୍ଞାନ (ଦଶମ)',
        chapters: [
          ch(
            'c10-phy-1',
            1,
            'Chemical Reactions & Equations',
            'ରାସାୟନିକ ପ୍ରତିକ୍ରିୟା ଓ ରାସାୟନିକ ସମୀକରଣ',
            ['Balancing equations', 'Combination, decomposition, displacement, double displacement', 'Oxidation, reduction, corrosion, rancidity'],
            [
              { en: 'Displacement Reaction', or: 'ବିସ୍ଥାପନ ପ୍ରତିକ୍ରିୟା' },
              { en: 'Oxidation', or: 'ଜାରଣ' },
              { en: 'Reduction', or: 'ବିଜାରଣ' },
              { en: 'Corrosion', or: 'ସଂକ୍ଷାରଣ' },
            ],
            ['Iron nails turning brownish in copper sulphate (CuSO₄) solution', 'Rusting of iron gates in humid coastal Odisha', 'Rancidity of fried murukku/mixture if left unsealed'],
            'BSE Odisha HSC core chemistry: balancing redox equations and classifying reaction types with daily observations.'
          ),
          ch(
            'c10-phy-2',
            2,
            'Acids, Bases & Salts (pH & Industrial Salts)',
            'ଅମ୍ଳ, କ୍ଷାର ଓ ଲବଣ (pH ଓ ଶିଳ୍ପ ଲବଣ)',
            ['pH scale (0–14) and daily importance', 'Bleaching powder, baking soda, washing soda, POP'],
            [
              { en: 'pH Scale', or: 'pH ସ୍କେଲ୍' },
              { en: 'Baking Soda', or: 'ଖାଇବା ସୋଡ଼ା (NaHCO₃)' },
              { en: 'Bleaching Powder', or: 'ବ୍ଲିଚିଂ ପାଉଡର୍ (CaOCl₂)' },
              { en: 'Plaster of Paris', or: 'ପ୍ଲାଷ୍ଟର ଅଫ୍ ପ୍ୟାରିସ୍' },
            ],
            ['Checking soil pH in Odisha paddy fields and neutralizing acidic soil with quicklime', 'Chlorinating village wells with bleaching powder'],
            'Understanding chemical formulas, preparation reactions, and real-world uses of five key salts.'
          ),
          ch(
            'c10-phy-3',
            3,
            'Light: Reflection & Refraction',
            'ଆଲୋକ: ପ୍ରତିଫଳନ ଓ ପ୍ରତିସରଣ',
            ['Spherical mirrors & mirror formula', 'Refraction, Snell’s law, refractive index', 'Concave/convex lenses & power (Dioptre)'],
            [
              { en: 'Focal Length', or: 'ଫୋକସ୍ ଦୈର୍ଘ୍ୟ' },
              { en: 'Refractive Index', or: 'ପ୍ରତିସରଣ ଅଙ୍କ' },
              { en: 'Magnification', or: 'ବିବର୍ଦ୍ଧନ' },
              { en: 'Dioptre', or: 'ଡାୟୋପ୍ଟର୍' },
            ],
            ['Convex mirrors used on hair-pin bends near Koraput ghats and vehicle side mirrors', 'Pencil appearing bent in a clear tumbler of water'],
            'Ray diagrams, Cartesian sign convention, mirror/lens numericals, and power of lenses.'
          ),
          ch(
            'c10-phy-4',
            4,
            'Electricity & Ohm’s Law',
            'ବିଦ୍ୟୁତ୍ ଓ ଓମ୍‌ଙ୍କ ନିୟମ',
            ['Electric current, potential difference, Ohm’s law (V = IR)', 'Series & parallel resistors', 'Joule’s heating & electric power (kWh)'],
            [
              { en: 'Resistance', or: 'ପ୍ରତିରୋଧ (Ohm)' },
              { en: 'Potential Difference', or: 'ବିଭବାନ୍ତର (Volt)' },
              { en: 'Series Combination', or: 'ପଙ୍‌କ୍ତି ସଂଯୋଗ' },
              { en: 'Kilowatt-hour', or: 'କିଲୋୱାଟ୍-ଘଣ୍ଟା (Unit)' },
            ],
            ['Calculating monthly electricity bill in units (kWh) for classroom fans and LED bulbs', 'Why household wiring uses parallel circuits'],
            'HSC high-weightage circuits: equivalent resistance, V–I graphs, power, and energy billing.'
          ),
        ],
      },
      {
        id: 'Life Science',
        nameEn: 'Life Science',
        nameOr: 'ଜୀବ ବିଜ୍ଞାନ',
        textbookNameEn: 'Jiba Bijnana (Class 10 - BSE Odisha)',
        textbookNameOr: 'ଜୀବ ବିଜ୍ଞାନ (ଦଶମ)',
        chapters: [
          ch(
            'c10-bio-1',
            1,
            'Nutrition & Respiration',
            'ପୋଷଣ ଓ ଶ୍ୱସନ',
            ['Human digestive system & enzymes', 'Aerobic vs anaerobic respiration', 'ATP energy currency & stomata'],
            [
              { en: 'Enzyme', or: 'ଏନଜାଇମ୍ (କିଣ୍ୱକ)' },
              { en: 'Respiration', or: 'ଶ୍ୱସନ' },
              { en: 'Aerobic', or: 'ବାୟବୀୟ' },
              { en: 'Alveoli', or: 'କୋଟରିକା' },
            ],
            ['Muscle cramps after intense school kho-kho/kabaddi match (lactic acid formation)', 'Salivary amylase turning chewed boiled rice slightly sweet'],
            'BSE Odisha syllabus covering autotrophic/heterotrophic nutrition, digestion pathways, and cellular respiration.'
          ),
          ch(
            'c10-bio-2',
            2,
            'Transportation & Excretion',
            'ପରିବହନ ଓ ରେଚନ',
            ['Human heart & double circulation', 'Xylem/phloem translocation', 'Nephron structure & urine formation'],
            [
              { en: 'Circulation', or: 'ରକ୍ତ ସଞ୍ଚାଳନ' },
              { en: 'Nephron', or: 'ନେଫ୍ରନ୍ (ବୃକ୍କୀୟ ନଳିକା)' },
              { en: 'Transpiration', or: 'ଉତ୍ସେଦନ' },
              { en: 'Hemoglobin', or: 'ହିମୋଗ୍ଲୋବିନ୍' },
            ],
            ['Why tall coconut trees in coastal Odisha pull water to the crown via transpirational pull'],
            'Explaining cardiac cycle, blood vessels, plant transport, and filtration in the nephron.'
          ),
          ch(
            'c10-bio-3',
            3,
            'Heredity & Our Environment',
            'ବଂଶାନୁକ୍ରମ ଓ ଆମ ପରିବେଶ',
            ['Mendel’s monohybrid & dihybrid laws', 'Sex determination', '10% energy flow law & ozone layer'],
            [
              { en: 'Gene', or: 'ଜିନ୍' },
              { en: 'Dominant Trait', or: 'ପ୍ରଭାବୀ ଲକ୍ଷଣ' },
              { en: 'Trophic Level', or: 'ପୋଷଣ ସ୍ତର' },
              { en: 'Biodegradable', or: 'ଜୈବ-ବିଘଟନଶୀଳ' },
            ],
            ['Segregating dry plastic waste from organic MDM vegetable peels in school compost pits', 'Odisha wetland food chain: algae → fish → stork'],
            'Connecting Mendelian genetics ratios with ecosystem energy pyramids and waste management.'
          ),
        ],
      },
      {
        id: 'Mathematics',
        nameEn: 'Mathematics',
        nameOr: 'ଗଣିତ',
        textbookNameEn: 'Bijaganita O Jyamiti (Class 10 - BSE Odisha)',
        textbookNameOr: 'ବୀଜଗଣିତ ଓ ଜ୍ୟାମିତି (ଦଶମ)',
        chapters: [
          ch(
            'c10-math-1',
            1,
            'Quadratic Equations',
            'ଦ୍ୱିଘାତ ସମୀକରଣ',
            ['Standard form ax² + bx + c = 0', 'Factorization & quadratic formula', 'Discriminant (b² - 4ac) & nature of roots'],
            [
              { en: 'Discriminant', or: 'ପ୍ରଭେଦକ (D)' },
              { en: 'Root', or: 'ବୀଜ / ମୂଳ' },
              { en: 'Quadratic Formula', or: 'ଦ୍ୱିଘାତ ସୂତ୍ର' },
              { en: 'Real Roots', or: 'ବାସ୍ତବ ବୀଜ' },
            ],
            ['Finding length & breadth of a rectangular paddy plot given perimeter and area'],
            'Solving quadratic equations, determining root nature, and modeling area/speed problems.'
          ),
          ch(
            'c10-math-2',
            2,
            'Arithmetic Progressions (AP)',
            'ସମାନ୍ତର ପ୍ରଗତି (AP)',
            ['First term (a) & common difference (d)', 'nth term: aₙ = a + (n-1)d', 'Sum of n terms: Sₙ = n/2[2a + (n-1)d]'],
            [
              { en: 'Common Difference', or: 'ସାଧାରଣ ଅନ୍ତର (d)' },
              { en: 'nth Term', or: 'n-ତମ ପଦ' },
              { en: 'Series Sum', or: 'ସମଷ୍ଟି (Sₙ)' },
              { en: 'Progression', or: 'ପ୍ରଗତି' },
            ],
            ['Monthly savings growing by ₹50 each month in a student piggy bank', 'Rows of bamboo poles stacked for pandal building'],
            'BSE Odisha HSC AP formulas and real-world sum/term numericals.'
          ),
          ch(
            'c10-math-3',
            3,
            'Trigonometry & Heights and Distances',
            'ତ୍ରିକୋଣମିତି ଓ ଉଚ୍ଚତା-ଦୂରତା',
            ['sin, cos, tan ratios (0°–90°)', 'sin²θ + cos²θ = 1 identities', 'Angle of elevation & depression'],
            [
              { en: 'Elevation', or: 'ଉନ୍ନତି କୋଣ' },
              { en: 'Depression', or: 'ଅବନତି କୋଣ' },
              { en: 'Perpendicular', or: 'ଲମ୍ବ' },
              { en: 'Base', or: 'ଭୂମି' },
            ],
            ['Estimating height of the school flagpole or Konark temple spire from shadow length and elevation angle'],
            'Standard trigonometric values, proving identities, and solving line-of-sight applications.'
          ),
        ],
      },
      {
        id: 'History & Political Science',
        nameEn: 'History & Political Science',
        nameOr: 'ଇତିହାସ ଓ ରାଜନୀତି ବିଜ୍ଞାନ',
        textbookNameEn: 'Itihasa O Rajniti Bijnana (Class 10)',
        textbookNameOr: 'ଇତିହାସ ଓ ରାଜନୀତି ବିଜ୍ଞାନ (ଦଶମ)',
        chapters: [
          ch(
            'c10-hist-1',
            1,
            'Indian National Movement & Separate Odisha Province',
            'ଭାରତୀୟ ଜାତୀୟ ଆନ୍ଦୋଳନ ଓ ସ୍ୱତନ୍ତ୍ର ଓଡ଼ିଶା ପ୍ରଦେଶ ଗଠନ',
            ['Non-Cooperation, Civil Disobedience (Salt Satyagraha at Inchudi)', 'Utkala Sammilani & formation of Odisha (1 April 1936)'],
            [
              { en: 'Satyagraha', or: 'ସତ୍ୟାଗ୍ରହ' },
              { en: 'Utkala Sammilani', or: 'ଉତ୍କଳ ସମ୍ମିଳନୀ' },
              { en: 'Provincial Autonomy', or: 'ପ୍ରାଦେଶିକ ସ୍ୱାୟତ୍ତଶାସନ' },
              { en: 'Non-Cooperation', or: 'ଅସହଯୋଗ ଆନ୍ଦୋଳନ' },
            ],
            ['Inchudi Salt Satyagraha in Balasore led by Acharya Harihar and Rama Devi', 'Madhusudan Das and Utkal Divas (1 April 1936)'],
            'Key HSC timeline connecting Gandhian movements with Odisha’s linguistic unification.'
          ),
          ch(
            'c10-hist-2',
            2,
            'Democracy, Elections & Local Self-Government',
            'ଗଣତନ୍ତ୍ର, ନିର୍ବାଚନ ଓ ସ୍ଥାନୀୟ ସ୍ୱାୟତ୍ତଶାସନ',
            ['Election Commission of India', 'Gram Panchayat, Panchayat Samiti, Zilla Parishad', 'Citizen participation'],
            [
              { en: 'Electorate', or: 'ଭୋଟଦାତା' },
              { en: 'Gram Sabha', or: 'ଗ୍ରାମ ସଭା' },
              { en: 'Ballot', or: 'ମତପତ୍ର' },
              { en: 'Accountability', or: 'ଉତ୍ତରଦାୟିତ୍ୱ' },
            ],
            ['Role of the village Gram Panchayat in repairing school approach roads and handpumps'],
            'Understanding India’s election framework and 3-tier Panchayati Raj in Odisha.'
          ),
        ],
      },
      {
        id: 'Geography & Economics',
        nameEn: 'Geography & Economics',
        nameOr: 'ଭୂଗୋଳ ଓ ଅର୍ଥନୀତି',
        textbookNameEn: 'Bhugola O Arthaniti (Class 10)',
        textbookNameOr: 'ଭୂଗୋଳ ଓ ଅର୍ଥନୀତି (ଦଶମ)',
        chapters: [
          ch(
            'c10-geo-1',
            1,
            'Resources, Soils & Agriculture in Odisha/India',
            'ସମ୍ବଳ, ମୃତ୍ତିକା ଓ କୃଷି',
            ['Renewable vs non-renewable resources', 'Alluvial, black, red, laterite soils', 'Kharif & Rabi crops'],
            [
              { en: 'Alluvial Soil', or: 'ପଟୁ ମୃତ୍ତିକା' },
              { en: 'Kharif Crop', or: 'ଖରିଫ୍ ଫସଲ' },
              { en: 'Sustainable', or: 'ଧାରଣୀୟ' },
              { en: 'Conservation', or: 'ସଂରକ୍ଷଣ' },
            ],
            ['Paddy cultivation in Hirakud-irrigated Sambalpur/Bargarh plains and cotton in western districts'],
            'Resource planning, soil erosion prevention, and major cropping patterns of India and Odisha.'
          ),
        ],
      },
      {
        id: 'Odia',
        nameEn: 'Odia',
        nameOr: 'ଓଡ଼ିଆ',
        textbookNameEn: 'Sahitya Sindhu (Class 10 - BSE Odisha)',
        textbookNameOr: 'ସାହିତ୍ୟ ସିନ୍ଧୁ (ଦଶମ)',
        chapters: [
          ch(
            'c10-or-1',
            1,
            'Samasa, Alankara & HSC Essay Mastery',
            'ସମାସ, ଅଳଙ୍କାର ଓ ଦଶମ ପ୍ରବନ୍ଧ ରଚନା',
            ['All 6 major Samasa types', 'Upama, Rupaka, Anuprasa', 'Board-exam essay & unseen comprehension'],
            [
              { en: 'Samasa', or: 'ସମାସ' },
              { en: 'Simile (Upama)', or: 'ଉପମା ଅଳଙ୍କାର' },
              { en: 'Metaphor (Rupaka)', or: 'ରୂପକ ଅଳଙ୍କାର' },
              { en: 'Vyakarana', or: 'ବ୍ୟାକରଣ' },
            ],
            ['Classic Odia poetry figures of speech by Gangadhar Meher and Radhanath Ray'],
            'High-scoring BSE Odisha Class 10 grammar analysis and structured essay writing.'
          ),
        ],
      },
      {
        id: 'English',
        nameEn: 'English',
        nameOr: 'ଇଂରାଜୀ',
        textbookNameEn: 'Skills of Communicative English (Class 10)',
        textbookNameOr: 'ଇଂରାଜୀ (ଦଶମ)',
        chapters: [
          ch(
            'c10-en-1',
            1,
            'Tenses, Active–Passive Voice & Direct–Indirect Speech',
            'କାଳ, ବାଚ୍ୟ ପରିବର୍ତ୍ତନ ଓ ଉକ୍ତି ପରିବର୍ତ୍ତନ',
            ['Full tense sequence', 'Passive transformations for board exams', 'Reported speech for statements, commands, questions'],
            [
              { en: 'Tense Aspect', or: 'କାଳ ରୂପ' },
              { en: 'Passive Voice', or: 'କର୍ମବାଚ୍ୟ' },
              { en: 'Imperative', or: 'ଆଦେଶସୂଚକ' },
              { en: 'Transformation', or: 'ରୂପାନ୍ତରଣ' },
            ],
            ['Error correction and grammar transformation sets modelled on BSE Odisha HSC papers'],
            'Core Class 10 English grammar mastery and concise exam writing formats.'
          ),
        ],
      },
    ],
  },
];

export function findClassSpec(classId: string): BseClassSpec | undefined {
  return BSE_K10_CLASSES.find((c) => c.id.toLowerCase() === classId.trim().toLowerCase());
}

export function findSubjectSpec(classId: string, subjectId: string): BseSubjectSpec | undefined {
  const cls = findClassSpec(classId);
  if (!cls) return undefined;
  return cls.subjects.find(
    (s) =>
      s.id.toLowerCase() === subjectId.trim().toLowerCase() ||
      s.nameEn.toLowerCase() === subjectId.trim().toLowerCase()
  );
}

export function findChapterSpec(
  classId: string,
  subjectId: string,
  chapterId: string
): BseChapterSpec | undefined {
  const subj = findSubjectSpec(classId, subjectId);
  if (!subj) return undefined;
  return subj.chapters.find((ch) => ch.id === chapterId);
}
