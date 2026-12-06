export type RojgarTradeCategory =
  | 'plumber'
  | 'electrician'
  | 'carpenter'
  | 'agricultural'
  | 'construction'
  | 'mechanic_painter';

export interface RojgarWorkerListing {
  id: string;
  name: string;
  nameOr: string;
  trade: RojgarTradeCategory;
  tradeTitleEn: string;
  tradeTitleOr: string;
  district: string;
  areaEn: string;
  areaOr: string;
  phone: string;
  dailyRateInr: number;
  visitRateInr?: number;
  experienceYears: number;
  teamSize: number;
  rating: number;
  completedJobs: number;
  availableToday: boolean;
  verified: boolean;
  skillsEn: string[];
  skillsOr: string[];
  bioEn: string;
  bioOr: string;
}

export interface SimulatedWorkerBooking {
  id: string;
  bookingCode: string;
  workerId: string;
  workerName: string;
  tradeTitle: string;
  district: string;
  phone: string;
  workDate: string;
  days: number;
  estimatedTotalInr: number;
  customerName: string;
  locationNote: string;
  workNotes: string;
  status: 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
}

export const ROJGAR_TRADE_CATEGORIES: Array<{
  id: 'all' | RojgarTradeCategory;
  labelEn: string;
  labelOr: string;
}> = [
  { id: 'all', labelEn: 'All Trades', labelOr: 'ସମସ୍ତ କାରିଗର' },
  { id: 'plumber', labelEn: 'Plumbers', labelOr: 'ପ୍ଲମ୍ବର' },
  { id: 'electrician', labelEn: 'Electricians', labelOr: 'ଇଲେକ୍ଟ୍ରିସିଆନ୍' },
  { id: 'carpenter', labelEn: 'Carpenters', labelOr: 'ବଢ଼େଇ' },
  { id: 'agricultural', labelEn: 'Agricultural Workers', labelOr: 'କୃଷି ଶ୍ରମିକ' },
  { id: 'construction', labelEn: 'Construction & Masons', labelOr: 'ନିର୍ମାଣ ଓ ମିସ୍ତ୍ରୀ' },
  { id: 'mechanic_painter', labelEn: 'Mechanics & Painters', labelOr: 'ମେକାନିକ୍ ଓ ପେଣ୍ଟର' },
];

export const ROJGAR_SEBA_DISTRICTS: string[] = [
  'All Odisha',
  'Subarnapur',
  'Sambalpur',
  'Bargarh',
  'Balangir',
  'Cuttack',
  'Khordha',
  'Puri',
  'Ganjam',
  'Sundargarh',
  'Mayurbhanj',
];

export const SEED_ROJGAR_WORKERS: RojgarWorkerListing[] = [
  {
    id: 'rs-elec-1',
    name: 'Prakash Meher',
    nameOr: 'ପ୍ରକାଶ ମେହେର',
    trade: 'electrician',
    tradeTitleEn: 'Licensed House Electrician & Solar Tech',
    tradeTitleOr: 'ଲାଇସେନ୍ସପ୍ରାପ୍ତ ଘରୋଇ ଇଲେକ୍ଟ୍ରିସିଆନ୍',
    district: 'Subarnapur',
    areaEn: 'Sonepur Town & Binika Block',
    areaOr: 'ସୋନପୁର ଟାଉନ୍ ଓ ବିନିକା ବ୍ଲକ୍',
    phone: '+91 94372 41890',
    dailyRateInr: 750,
    visitRateInr: 250,
    experienceYears: 9,
    teamSize: 2,
    rating: 4.9,
    completedJobs: 148,
    availableToday: true,
    verified: true,
    skillsEn: ['House Wiring', 'Inverter & Battery', 'MCB Board', 'Submersible Starter'],
    skillsOr: ['ଘରୋଇ ୱାୟାରିଂ', 'ଇନଭର୍ଟର', 'MCB ବୋର୍ଡ', 'ମୋଟର ଷ୍ଟାର୍ଟର'],
    bioEn: 'ITI certified electrician serving Sonepur, Tarbha, and Binika with same-day fault repair.',
    bioOr: 'ସୋନପୁର, ତରଭା ଓ ବିନିକା ଅଞ୍ଚଳରେ ତୁରନ୍ତ ବିଦ୍ୟୁତ୍ ମରାମତି ଓ ନୂଆ ୱାୟାରିଂ ସେବା।',
  },
  {
    id: 'rs-plumb-1',
    name: 'Dillip Kumar Sahoo',
    nameOr: 'ଦିଲ୍ଲୀପ କୁମାର ସାହୁ',
    trade: 'plumber',
    tradeTitleEn: 'Senior Plumber & Motor Pipe Fitter',
    tradeTitleOr: 'ବରିଷ୍ଠ ପ୍ଲମ୍ବର ଓ ପାଇପ୍ ଫିଟର',
    district: 'Sambalpur',
    areaEn: 'Burla, Hirakud & Ainthapali',
    areaOr: 'ବୁର୍ଲା, ହୀରାକୁଦ ଓ ଅଇଁଠାପାଲି',
    phone: '+91 98614 32910',
    dailyRateInr: 700,
    visitRateInr: 220,
    experienceYears: 11,
    teamSize: 2,
    rating: 4.8,
    completedJobs: 215,
    availableToday: true,
    verified: true,
    skillsEn: ['CPVC/UPVC Fitting', 'Overhead Tank', 'Leak Repair', 'Bathroom Sanitary'],
    skillsOr: ['CPVC/UPVC ଫିଟିଂ', 'ଟ୍ୟାଙ୍କ୍ ସ୍ଥାପନ', 'ଲିକ୍ ମରାମତି', 'ବାଥରୁମ୍ ଫିଟିଂ'],
    bioEn: 'Jal Jeevan Mission trained plumber for residential pipelines, borewell motors, and water tanks.',
    bioOr: 'ଜଳ ଜୀବନ ମିଶନ ପ୍ରଶିକ୍ଷିତ ପ୍ଲମ୍ବର — ଘରୋଇ ପାଇପ୍, ବୋରୱେଲ୍ ମୋଟର ଓ ଟ୍ୟାଙ୍କ୍ କାମ।',
  },
  {
    id: 'rs-carp-1',
    name: 'Narayan Maharana',
    nameOr: 'ନାରାୟଣ ମହାରଣା',
    trade: 'carpenter',
    tradeTitleEn: 'Master Carpenter & Furniture Craftsman',
    tradeTitleOr: 'ମୁଖ୍ୟ ବଢ଼େଇ ଓ ଫର୍ଣ୍ଣିଚର୍ କାରିଗର',
    district: 'Subarnapur',
    areaEn: 'Sonepur & Dunguripali',
    areaOr: 'ସୋନପୁର ଓ ଡୁଙ୍ଗୁରିପାଲି',
    phone: '+91 99375 61204',
    dailyRateInr: 800,
    visitRateInr: 300,
    experienceYears: 15,
    teamSize: 3,
    rating: 4.9,
    completedJobs: 184,
    availableToday: true,
    verified: true,
    skillsEn: ['Sal Wood Doors', 'Cupboards & Beds', 'Modular Kitchen', 'Lock & Hinge Repair'],
    skillsOr: ['ଶାଳ କାଠ କବାଟ', 'ଆଲମାରୀ ଓ ଖଟ', 'ରୋଷେଇ କ୍ୟାବିନେଟ୍', 'ତାଲା ମରାମତି'],
    bioEn: 'Traditional & modern woodcraft for doors, windows, beds, and rapid household woodwork repair.',
    bioOr: 'କବାଟ, ଝରକା, ଖଟ, ଆଲମାରୀ ନିର୍ମାଣ ଓ ଘରୋଇ କାଠ ମରାମତିରେ ୧୫ ବର୍ଷର ଅଭିଜ୍ଞତା।',
  },
  {
    id: 'rs-agri-1',
    name: 'Sita Majhi & Women Crew',
    nameOr: 'ସୀତା ମାଝୀ ଓ ମହିଳା କୃଷି ଦଳ',
    trade: 'agricultural',
    tradeTitleEn: 'Agricultural Labor Team (4–6 Workers)',
    tradeTitleOr: 'କୃଷି ଶ୍ରମିକ ଦଳ (୪–୬ ଜଣ)',
    district: 'Sambalpur',
    areaEn: 'Hirakud, Burla & Dhankauda',
    areaOr: 'ହୀରାକୁଦ, ବୁର୍ଲା ଓ ଧନକଉଡ଼ା',
    phone: '+91 98612 45310',
    dailyRateInr: 450,
    experienceYears: 8,
    teamSize: 5,
    rating: 5.0,
    completedJobs: 96,
    availableToday: true,
    verified: true,
    skillsEn: ['Paddy Transplanting', 'Harvesting & Bundling', 'Weeding', 'Vegetable Picking'],
    skillsOr: ['ଧାନ ରୁଆ', 'ଧାନ କଟା ଓ ବିଡ଼ା', 'ଘାସ ବଛା', 'ପନିପରିବା ତୋଳା'],
    bioEn: 'Disciplined 5-member rural women agricultural crew available for timely morning shifts.',
    bioOr: 'ସମୟାନୁବର୍ତ୍ତୀ ୫ ଜଣିଆ ମହିଳା କୃଷି ଶ୍ରମିକ ଦଳ — ଧାନ ରୁଆ, ଅମଳ ଓ ପରିବା କାମ।',
  },
  {
    id: 'rs-agri-2',
    name: 'Bikash Naik',
    nameOr: 'ବିକାଶ ନାଏକ',
    trade: 'agricultural',
    tradeTitleEn: 'Farm Helper & Sprayer Operator',
    tradeTitleOr: 'କୃଷି ସହାୟକ ଓ ସ୍ପ୍ରେୟର୍ ଅପରେଟର୍',
    district: 'Bargarh',
    areaEn: 'Attabira & Bargarh Sadar',
    areaOr: 'ଅତାବିରା ଓ ବରଗଡ଼ ସଦର',
    phone: '+91 82491 66702',
    dailyRateInr: 480,
    experienceYears: 6,
    teamSize: 2,
    rating: 4.7,
    completedJobs: 74,
    availableToday: true,
    verified: true,
    skillsEn: ['Battery Spraying', 'Grain Bagging', 'Bund Maintenance', 'Irrigation Canal Work'],
    skillsOr: ['ଔଷଧ ସିଞ୍ଚନ', 'ଧାନ ବସ୍ତା ବନ୍ଧା', 'ହିଡ଼ ମରାମତି', 'ଜଳସେଚନ କାମ'],
    bioEn: 'Owns battery knapsack sprayer; experienced in paddy/vegetable field maintenance and grain loading.',
    bioOr: 'ନିଜସ୍ୱ ବ୍ୟାଟେରୀ ସ୍ପ୍ରେୟର୍ ସହ ଧାନ ଓ ପରିବା କ୍ଷେତ ରକ୍ଷଣାବେକ୍ଷଣ ଏବଂ ବସ୍ତା ଲୋଡିଂ।',
  },
  {
    id: 'rs-const-1',
    name: 'Ranjan Behera & Mason Team',
    nameOr: 'ରଞ୍ଜନ ବେହେରା ଓ ରାଜମିସ୍ତ୍ରୀ ଦଳ',
    trade: 'construction',
    tradeTitleEn: 'Head Mason (Rajmistri) & Helpers',
    tradeTitleOr: 'ମୁଖ୍ୟ ରାଜମିସ୍ତ୍ରୀ ଓ ଯୋଗାଳିଆ ଦଳ',
    district: 'Subarnapur',
    areaEn: 'Sonepur, Ullunda & Birmaharajpur',
    areaOr: 'ସୋନପୁର, ଉଲୁଣ୍ଡା ଓ ବୀରମହାରାଜପୁର',
    phone: '+91 93378 21455',
    dailyRateInr: 850,
    experienceYears: 14,
    teamSize: 4,
    rating: 4.8,
    completedJobs: 112,
    availableToday: true,
    verified: true,
    skillsEn: ['Brick Masonry', 'Plastering & Flooring', 'Tile Fixing', 'PMAY House Work'],
    skillsOr: ['ଇଟା ଯୋଡ଼େଇ', 'ପ୍ଲାଷ୍ଟର୍ ଓ ଫ୍ଲୋରିଂ', 'ଟାଇଲ୍ ବସା', 'ଆବାସ ଗୃହ ନିର୍ମାଣ'],
    bioEn: 'Complete mason + helper squad for PMAY houses, boundary walls, roof waterproofing, and tiling.',
    bioOr: 'ଆବାସ ଗୃହ, ପାଚେରି, ପ୍ଲାଷ୍ଟର୍, ଟାଇଲ୍ ଓ ଛାତ ଜଳନିରୋଧକ କାମ ପାଇଁ ସମ୍ପୂର୍ଣ୍ଣ ମିସ୍ତ୍ରୀ ଦଳ।',
  },
  {
    id: 'rs-const-2',
    name: 'Subash Jena',
    nameOr: 'ସୁବାସ ଜେନା',
    trade: 'construction',
    tradeTitleEn: 'Daily-Wage Construction & Shuttering Worker',
    tradeTitleOr: 'ନିର୍ମାଣ ଓ ସେଣ୍ଟ୍ରିଂ ଶ୍ରମିକ',
    district: 'Cuttack',
    areaEn: 'Cuttack Sadar & Choudwar',
    areaOr: 'କଟକ ସଦର ଓ ଚୌଦ୍ୱାର',
    phone: '+91 70084 51923',
    dailyRateInr: 550,
    experienceYears: 7,
    teamSize: 3,
    rating: 4.6,
    completedJobs: 88,
    availableToday: true,
    verified: true,
    skillsEn: ['Bar Bending', 'Concrete Mixing', 'Roof Shuttering', 'Material Loading'],
    skillsOr: ['ରଡ୍ ବନ୍ଧା', 'କଂକ୍ରିଟ୍ ମିଶ୍ରଣ', 'ଛାତ ସେଣ୍ଟ୍ରିଂ', 'ମାଲ୍ ବୋଝେଇ'],
    bioEn: 'Reliable daily-wage construction workers for residential slabs, excavation, and concrete jobs.',
    bioOr: 'ଘର ଢଳେଇ, ରଡ୍ ବନ୍ଧା ଓ ନିର୍ମାଣ ସହାୟତା ପାଇଁ ବିଶ୍ୱସ୍ତ ଦୈନିକ ଶ୍ରମିକ ଦଳ।',
  },
  {
    id: 'rs-elec-2',
    name: 'Tapaswini Rout',
    nameOr: 'ତପସ୍ୱିନୀ ରାଉତ',
    trade: 'electrician',
    tradeTitleEn: 'Appliance & Solar Electrician (OSDA Certified)',
    tradeTitleOr: 'ଉପକରଣ ଓ ସୌର ଇଲେକ୍ଟ୍ରିସିଆନ୍ (OSDA)',
    district: 'Khordha',
    areaEn: 'Bhubaneswar, Jatni & Khordha Town',
    areaOr: 'ଭୁବନେଶ୍ୱର, ଜଟଣୀ ଓ ଖୋର୍ଦ୍ଧା ଟାଉନ୍',
    phone: '+91 90401 77621',
    dailyRateInr: 780,
    visitRateInr: 250,
    experienceYears: 5,
    teamSize: 1,
    rating: 4.9,
    completedJobs: 129,
    availableToday: true,
    verified: true,
    skillsEn: ['AC/Cooler Servicing', 'Solar Panel Check', 'Geyser & Mixer', 'Smart Switches'],
    skillsOr: ['କୁଲର୍/AC ସର୍ଭିସିଂ', 'ସୌର ପ୍ୟାନେଲ୍ ଯାଞ୍ଚ', 'ଗିଜର୍ ଓ ମିକ୍ସର୍', 'ସ୍ମାର୍ଟ ସୁଇଚ୍'],
    bioEn: 'OSDA-trained technician offering transparent rates for home electrical appliances and solar maintenance.',
    bioOr: 'OSDA ପ୍ରଶିକ୍ଷିତ ଟେକ୍ନିସିଆନ୍ — ଘରୋଇ ଉପକରଣ ଓ ସୌର ପ୍ୟାନେଲ୍ ରକ୍ଷଣାବେକ୍ଷଣ।',
  },
  {
    id: 'rs-plumb-2',
    name: 'Kalia Panda',
    nameOr: 'କାଳିଆ ପଣ୍ଡା',
    trade: 'plumber',
    tradeTitleEn: 'Borewell & Sanitary Plumber',
    tradeTitleOr: 'ବୋରୱେଲ୍ ଓ ସାନିଟାରୀ ପ୍ଲମ୍ବର',
    district: 'Puri',
    areaEn: 'Puri Sadar, Pipili & Nimapada',
    areaOr: 'ପୁରୀ ସଦର, ପିପିଲି ଓ ନିମାପଡ଼ା',
    phone: '+91 97762 19034',
    dailyRateInr: 680,
    visitRateInr: 200,
    experienceYears: 10,
    teamSize: 1,
    rating: 4.8,
    completedJobs: 163,
    availableToday: true,
    verified: true,
    skillsEn: ['Handpump Repair', 'Water Tank Line', 'Drain Blockage', 'Tap Replacement'],
    skillsOr: ['ନଳକୂପ ମରାମତି', 'ପାଣି ଟ୍ୟାଙ୍କ୍ ଲାଇନ୍', 'ଡ୍ରେନ୍ ସଫା', 'ଟ୍ୟାପ୍ ବଦଳ'],
    bioEn: 'Fast doorstep service for blocked drains, handpump washers, and household plumbing leaks.',
    bioOr: 'ଡ୍ରେନ୍ ଅବରୋଧ, ନଳକୂପ ମରାମତି ଓ ଘରୋଇ ପାଣି ଲିକ୍ ପାଇଁ ଦ୍ରୁତ ସେବା।',
  },
  {
    id: 'rs-carp-2',
    name: 'Santosh Biswal',
    nameOr: 'ସନ୍ତୋଷ ବିଶ୍ୱାଳ',
    trade: 'carpenter',
    tradeTitleEn: 'Plywood, Window Mesh & Door Repair',
    tradeTitleOr: 'ପ୍ଲାଇଉଡ୍, ମଶାରି ଜାଲି ଓ କବାଟ ମରାମତି',
    district: 'Balangir',
    areaEn: 'Balangir Town & Titlagarh',
    areaOr: 'ବଲାଙ୍ଗୀର ଟାଉନ୍ ଓ ଟିଟିଲାଗଡ଼',
    phone: '+91 88951 40217',
    dailyRateInr: 720,
    visitRateInr: 250,
    experienceYears: 12,
    teamSize: 2,
    rating: 4.7,
    completedJobs: 141,
    availableToday: false,
    verified: true,
    skillsEn: ['Mosquito Net Frames', 'Plywood Shelves', 'Door Alignment', 'Wood Polish'],
    skillsOr: ['ମଶାରି ଜାଲି ଫ୍ରେମ୍', 'ପ୍ଲାଇଉଡ୍ ସେଲ୍ଫ', 'କବାଟ ସେଟିଂ', 'କାଠ ପଲିସ୍'],
    bioEn: 'Specializes in mosquito mesh windows, wall-mounted shelves, and affordable plywood interiors.',
    bioOr: 'ମଶାରି ଜାଲି ଝରକା, ୱାଲ୍ ସେଲ୍ଫ ଓ ପ୍ଲାଇଉଡ୍ କାମ ପାଇଁ ବିଶ୍ୱସ୍ତ ବଢ଼େଇ।',
  },
  {
    id: 'rs-mech-1',
    name: 'Biswajit Patra',
    nameOr: 'ବିଶ୍ୱଜିତ୍ ପାତ୍ର',
    trade: 'mechanic_painter',
    tradeTitleEn: 'Two-Wheeler, Pump & Tractor Mechanic',
    tradeTitleOr: 'ବାଇକ୍, ପାଣି ପମ୍ପ ଓ ଟ୍ରାକ୍ଟର ମେକାନିକ୍',
    district: 'Sambalpur',
    areaEn: 'Sambalpur, Burla & Rengali',
    areaOr: 'ସମ୍ବଲପୁର, ବୁର୍ଲା ଓ ରେଙ୍ଗାଲି',
    phone: '+91 94385 67109',
    dailyRateInr: 750,
    visitRateInr: 250,
    experienceYears: 9,
    teamSize: 2,
    rating: 4.8,
    completedJobs: 190,
    availableToday: true,
    verified: true,
    skillsEn: ['Diesel Pump Repair', 'Bike Breakdown', 'Power Tiller Service', 'Welding'],
    skillsOr: ['ଡିଜେଲ୍ ପମ୍ପ ମରାମତି', 'ବାଇକ୍ ମରାମତି', 'ପାୱାର୍ ଟିଲର୍ ସର୍ଭିସ୍', 'ୱେଲ୍ଡିଂ'],
    bioEn: 'On-site breakdown mechanic for motorcycles, diesel irrigation pumps, and agricultural tillers.',
    bioOr: 'ବାଇକ୍, ଡିଜେଲ୍ ଜଳସେଚନ ପମ୍ପ ଓ ପାୱାର୍ ଟିଲର୍ ପାଇଁ ଘର ପାଖରେ ମରାମତି ସେବା।',
  },
  {
    id: 'rs-mech-2',
    name: 'Gopal Chandra Das',
    nameOr: 'ଗୋପାଳ ଚନ୍ଦ୍ର ଦାସ',
    trade: 'mechanic_painter',
    tradeTitleEn: 'House Painter, Putty & Waterproofing',
    tradeTitleOr: 'ଘର ପେଣ୍ଟର, ପୁଟ୍ଟି ଓ ଜଳନିରୋଧକ କାରିଗର',
    district: 'Ganjam',
    areaEn: 'Berhampur & Chhatrapur',
    areaOr: 'ବ୍ରହ୍ମପୁର ଓ ଛତ୍ରପୁର',
    phone: '+91 96582 30914',
    dailyRateInr: 680,
    experienceYears: 10,
    teamSize: 3,
    rating: 4.8,
    completedJobs: 132,
    availableToday: true,
    verified: true,
    skillsEn: ['Wall Putty', 'Exterior Weather Coat', 'Roof Damp-Proof', 'Grill Enamel'],
    skillsOr: ['ୱାଲ୍ ପୁଟ୍ଟି', 'ବାହାର ରଙ୍ଗ', 'ଛାତ ଡ୍ୟାମ୍ପ-ପ୍ରୁଫ୍', 'ଗ୍ରିଲ୍ ରଙ୍ଗ'],
    bioEn: 'Clean interior/exterior painting crew with fair daily rates or per-sq-ft packages.',
    bioOr: 'ଘର ଭିତର ଓ ବାହାର ରଙ୍ଗ, ପୁଟ୍ଟି ଏବଂ ଛାତ ଡ୍ୟାମ୍ପ-ପ୍ରୁଫ୍ କାମ।',
  },
];
