import * as XLSX from 'xlsx-js-style';
import type {
  OmrClassSection,
  OmrRosterStudent,
  RollDigitCount,
} from '../types';

const STORAGE_KEY_ROSTERS = 'sahayata_hub_omr_class_rosters_v1';

export function clampRollDigits(value: number | undefined | null): RollDigitCount {
  const n = Math.round(Number(value) || 3);
  if (n <= 2) return 2;
  if (n === 3) return 3;
  if (n === 4) return 4;
  return 5;
}

/**
 * Normalizes a roll number to exact digit length for bubbling & lookup.
 * Non-numeric characters are stripped for bubble encoding; digits are left-padded with '0'
 * (or truncated from the left if longer than rollDigits).
 */
export function formatRollDigits(rawRoll: string, rollDigits: RollDigitCount): string {
  const digitsOnly = (rawRoll || '').replace(/\D/g, '');
  if (!digitsOnly) return '0'.repeat(rollDigits);
  if (digitsOnly.length >= rollDigits) {
    return digitsOnly.slice(-rollDigits);
  }
  return digitsOnly.padStart(rollDigits, '0');
}

export function stripLeadingZeros(rawRoll: string): string {
  const digitsOnly = (rawRoll || '').replace(/\D/g, '');
  if (!digitsOnly) return '';
  return String(parseInt(digitsOnly, 10));
}

export function formatClassSectionLabel(cls: Pick<OmrClassSection, 'className' | 'section'>): string {
  const sec = cls.section.trim();
  return sec ? `${cls.className.trim()} - Sec ${sec}` : cls.className.trim();
}

export function buildDefaultClassRosters(): OmrClassSection[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'cls-10-a',
      className: 'Class 10',
      section: 'A',
      academicYear: '2026-27',
      rollDigits: 2,
      createdAt: now,
      updatedAt: now,
      students: [
        { id: 'st-10a-01', rollNumber: '01', name: 'Ananya Mohanty', guardianName: 'Prakash Mohanty', parentContact: '+91 94370 11001' },
        { id: 'st-10a-02', rollNumber: '02', name: 'Subham Panda', guardianName: 'Ramesh Panda', parentContact: '+91 94370 11002' },
        { id: 'st-10a-03', rollNumber: '03', name: 'Lipsa Behera', guardianName: 'Bijay Behera', parentContact: '+91 94370 11003' },
        { id: 'st-10a-04', rollNumber: '04', name: 'Rohan Nayak', guardianName: 'Suresh Nayak', parentContact: '+91 94370 11004' },
        { id: 'st-10a-05', rollNumber: '05', name: 'Swati Dash', guardianName: 'Kishore Dash', parentContact: '+91 94370 11005' },
        { id: 'st-10a-06', rollNumber: '06', name: 'Debasis Sahoo', guardianName: 'Manoj Sahoo', parentContact: '+91 94370 11006' },
        { id: 'st-10a-07', rollNumber: '07', name: 'Priyanka Tripathy', guardianName: 'Ashok Tripathy', parentContact: '+91 94370 11007' },
        { id: 'st-10a-08', rollNumber: '08', name: 'Biswajit Swain', guardianName: 'Dillip Swain', parentContact: '+91 94370 11008' },
        { id: 'st-10a-09', rollNumber: '09', name: 'Smruti Rout', guardianName: 'Harish Rout', parentContact: '+91 94370 11009' },
        { id: 'st-10a-10', rollNumber: '10', name: 'Aditya Jena', guardianName: 'Santosh Jena', parentContact: '+91 94370 11010' },
      ],
    },
    {
      id: 'cls-10-b',
      className: 'Class 10',
      section: 'B',
      academicYear: '2026-27',
      rollDigits: 3,
      createdAt: now,
      updatedAt: now,
      students: [
        { id: 'st-10b-101', rollNumber: '101', name: 'Sandeep Mishra', guardianName: 'Rajendra Mishra', parentContact: '+91 94371 22101' },
        { id: 'st-10b-102', rollNumber: '102', name: 'Ritika Parida', guardianName: 'Narendra Parida', parentContact: '+91 94371 22102' },
        { id: 'st-10b-103', rollNumber: '103', name: 'Chinmaya Patra', guardianName: 'Gopal Patra', parentContact: '+91 94371 22103' },
        { id: 'st-10b-104', rollNumber: '104', name: 'Monalisa Barik', guardianName: 'Sarat Barik', parentContact: '+91 94371 22104' },
        { id: 'st-10b-105', rollNumber: '105', name: 'Tapaswini Lenka', guardianName: 'Kailash Lenka', parentContact: '+91 94371 22105' },
        { id: 'st-10b-106', rollNumber: '106', name: 'Satyajit Kar', guardianName: 'Pradeep Kar', parentContact: '+91 94371 22106' },
      ],
    },
    {
      id: 'cls-9-a',
      className: 'Class 9',
      section: 'A',
      academicYear: '2026-27',
      rollDigits: 5,
      createdAt: now,
      updatedAt: now,
      students: [
        { id: 'st-9a-26001', rollNumber: '26001', name: 'Arpita Mahapatra', guardianName: 'Bikash Mahapatra', parentContact: '+91 94372 33001' },
        { id: 'st-9a-26002', rollNumber: '26002', name: 'Soumya Ranjan Das', guardianName: 'Bhabani Das', parentContact: '+91 94372 33002' },
        { id: 'st-9a-26003', rollNumber: '26003', name: 'Jyotirmayee Senapati', guardianName: 'Nabin Senapati', parentContact: '+91 94372 33003' },
        { id: 'st-9a-26004', rollNumber: '26004', name: 'Om Prakash Mallick', guardianName: 'Rabi Mallick', parentContact: '+91 94372 33004' },
        { id: 'st-9a-26005', rollNumber: '26005', name: 'Pritish Kumar Sahu', guardianName: 'Basanta Sahu', parentContact: '+91 94372 33005' },
      ],
    },
  ];
}

function sanitizeRosterList(raw: unknown): OmrClassSection[] {
  if (!Array.isArray(raw)) return [];
  const valid: OmrClassSection[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<OmrClassSection>;
    if (!obj.id || !obj.className) continue;
    const rollDigits = clampRollDigits(obj.rollDigits);
    const students: OmrRosterStudent[] = Array.isArray(obj.students)
      ? obj.students
          .filter(
            (s): s is OmrRosterStudent =>
              Boolean(s && typeof s === 'object' && typeof s.name === 'string' && s.name.trim())
          )
          .map((s, idx) => ({
            id: s.id || `st-${Date.now()}-${idx}`,
            rollNumber: String(s.rollNumber ?? idx + 1).trim(),
            name: s.name.trim(),
            guardianName: s.guardianName?.trim() || undefined,
            parentContact: s.parentContact?.trim() || undefined,
            admissionNo: s.admissionNo?.trim() || undefined,
          }))
      : [];
    valid.push({
      id: String(obj.id),
      className: String(obj.className).trim(),
      section: String(obj.section ?? 'A').trim(),
      academicYear: String(obj.academicYear ?? '2026-27').trim(),
      rollDigits,
      students,
      createdAt: obj.createdAt || new Date().toISOString(),
      updatedAt: obj.updatedAt || new Date().toISOString(),
    });
  }
  return valid;
}

export function loadLocalClassRosters(): OmrClassSection[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ROSTERS);
    if (raw) {
      const parsed = sanitizeRosterList(JSON.parse(raw));
      if (parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  const seeded = buildDefaultClassRosters();
  saveLocalClassRosters(seeded);
  return seeded;
}

export function saveLocalClassRosters(rosters: OmrClassSection[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_ROSTERS, JSON.stringify(rosters));
  } catch {
    // Ignore storage quota issues
  }
}

/**
 * Fetches persisted Class & Section rosters from the local Express JSON database,
 * seamlessly falling back to cached localStorage data when offline.
 */
export async function fetchPersistedClassRosters(): Promise<OmrClassSection[]> {
  const local = loadLocalClassRosters();
  try {
    const resp = await fetch('/api/omr/rosters');
    if (!resp.ok) return local;
    const data = (await resp.json()) as { rosters?: unknown };
    const sanitized = sanitizeRosterList(data.rosters);
    if (sanitized.length > 0) {
      saveLocalClassRosters(sanitized);
      return sanitized;
    }
    // Seed backend DB on first run
    await syncClassRostersToServer(local);
    return local;
  } catch {
    return local;
  }
}

export async function syncClassRostersToServer(rosters: OmrClassSection[]): Promise<void> {
  saveLocalClassRosters(rosters);
  try {
    await fetch('/api/omr/rosters', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rosters }),
    });
  } catch {
    // Offline-first: localStorage remains authoritative until server reconnects
  }
}

/**
 * Parses an uploaded Excel (.xlsx, .xls) or CSV (.csv) student roster file into clean student records.
 * Automatically detects common header names for Roll Number, Student Name, Guardian, and Admission No.
 */
export async function parseRosterSpreadsheetFile(
  file: File,
  rollDigits: RollDigitCount
): Promise<{ students: OmrRosterStudent[]; skippedRows: number }> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    return { students: [], skippedRows: 0 };
  }
  const ws = wb.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

  const students: OmrRosterStudent[] = [];
  let skippedRows = 0;

  const findField = (row: Record<string, unknown>, patterns: RegExp[]): string => {
    for (const [key, val] of Object.entries(row)) {
      const normKey = key.trim().toLowerCase();
      if (patterns.some((p) => p.test(normKey))) {
        const str = String(val ?? '').trim();
        if (str) return str;
      }
    }
    return '';
  };

  rows.forEach((row, idx) => {
    const rawRoll = findField(row, [
      /^roll/i,
      /roll[\s_-]*no/i,
      /roll[\s_-]*num/i,
      /^sl\.?$/i,
      /^s\.?no/i,
      /^id$/i,
    ]);
    const rawName = findField(row, [
      /student[\s_-]*name/i,
      /^name$/i,
      /full[\s_-]*name/i,
      /pupil/i,
      /candidate/i,
    ]);
    const parentContact = findField(row, [
      /parent[\s_-]*contact/i,
      /contact/i,
      /phone/i,
      /mobile/i,
      /whatsapp/i,
    ]);
    const guardianName = findField(row, [/father/i, /guardian/i, /parent[\s_-]*name/i, /mother/i]);
    const admissionNo = findField(row, [/admission/i, /adm[\s_-]*no/i, /reg[\s_-]*no/i]);

    // Fallback if sheet had unnamed columns: col 0 = roll, col 1 = name
    const values = Object.values(row).map((v) => String(v ?? '').trim());
    const resolvedName = rawName || (values.length >= 2 && !rawRoll ? values[1] : '');
    const resolvedRoll = rawRoll || (values.length >= 2 ? values[0] : String(idx + 1));

    if (!resolvedName) {
      skippedRows++;
      return;
    }

    const formattedRoll = formatRollDigits(resolvedRoll, rollDigits);
    students.push({
      id: `st-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      rollNumber: formattedRoll,
      name: resolvedName,
      guardianName: guardianName || undefined,
      parentContact: parentContact || undefined,
      admissionNo: admissionNo || undefined,
    });
  });

  // Sort ascending by numeric roll number
  students.sort((a, b) => {
    const na = parseInt(a.rollNumber.replace(/\D/g, ''), 10);
    const nb = parseInt(b.rollNumber.replace(/\D/g, ''), 10);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
    return a.rollNumber.localeCompare(b.rollNumber);
  });

  return { students, skippedRows };
}

/**
 * Parses pasted text lines ("01, Ananya Mohanty" or "101\tSubham Panda") into roster students.
 */
export function parsePastedRosterText(
  rawText: string,
  rollDigits: RollDigitCount
): OmrRosterStudent[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const students: OmrRosterStudent[] = [];
  lines.forEach((line, idx) => {
    // Skip header lines like "Roll, Name"
    if (idx === 0 && /roll/i.test(line) && /name/i.test(line)) return;
    const parts = line.split(/[\t,|]+/).map((p) => p.trim());
    if (parts.length >= 2) {
      const roll = formatRollDigits(parts[0], rollDigits);
      const name = parts[1];
      if (name) {
        const third = parts[2] || '';
        const fourth = parts[3] || '';
        const thirdLooksLikePhone = /^[+\d][\d\s-]{6,}$/.test(third);
        students.push({
          id: `st-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          rollNumber: roll,
          name,
          parentContact: thirdLooksLikePhone ? third : fourth || undefined,
          guardianName: thirdLooksLikePhone ? fourth || undefined : third || undefined,
        });
      }
    } else if (parts[0]) {
      // Single-column paste of student names -> auto-assign sequential roll numbers
      students.push({
        id: `st-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        rollNumber: formatRollDigits(String(idx + 1), rollDigits),
        name: parts[0],
      });
    }
  });
  return students;
}

/**
 * Downloads a clean sample Excel template so teachers can quickly upload class rosters.
 */
export function downloadSampleRosterTemplate(
  className = 'Class 10',
  section = 'A',
  rollDigits: RollDigitCount = 3
): void {
  const wb = XLSX.utils.book_new();
  const sampleRows = [
    {
      'Roll Number': formatRollDigits('1', rollDigits),
      'Student Name': 'Ananya Mohanty',
      'Parent Contact': '+91 94370 11001',
      'Guardian Name': 'Prakash Mohanty',
      'Admission No': 'ADM-2026-001',
    },
    {
      'Roll Number': formatRollDigits('2', rollDigits),
      'Student Name': 'Subham Panda',
      'Parent Contact': '+91 94370 11002',
      'Guardian Name': 'Ramesh Panda',
      'Admission No': 'ADM-2026-002',
    },
    {
      'Roll Number': formatRollDigits('3', rollDigits),
      'Student Name': 'Lipsa Behera',
      'Parent Contact': '+91 94370 11003',
      'Guardian Name': 'Bijay Behera',
      'Admission No': 'ADM-2026-003',
    },
    {
      'Roll Number': formatRollDigits('4', rollDigits),
      'Student Name': 'Rohan Nayak',
      'Parent Contact': '+91 94370 11004',
      'Guardian Name': 'Suresh Nayak',
      'Admission No': 'ADM-2026-004',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [{ wch: 15 }, { wch: 24 }, { wch: 18 }, { wch: 22 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Student_Roster');
  const slug = `${className}-${section}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  XLSX.writeFile(wb, `student-roster-template-${slug}.xlsx`);
}

export interface RosterLookupResult {
  matched: boolean;
  student: OmrRosterStudent | null;
  classSection: OmrClassSection | null;
  normalizedRoll: string;
}

function normalizeClassToken(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Automatically maps a detected Roll Number + Class/Section against saved class rosters.
 * Priority order:
 * 1) Class/Section explicitly detected from the OMR header (if matched)
 * 2) Active selected Class & Section in the scanner UI
 * 3) Global search across all saved Class/Section rosters (if preferredClassId is empty/auto)
 */
export function lookupStudentInRosters(params: {
  rosters: OmrClassSection[];
  rollNumber: string | null | undefined;
  preferredClassSectionId?: string | null;
  detectedClassSectionText?: string | null;
}): RosterLookupResult {
  const rawRoll = (params.rollNumber ?? '').trim();
  const numericRoll = stripLeadingZeros(rawRoll);
  if (!rawRoll || !numericRoll) {
    return { matched: false, student: null, classSection: null, normalizedRoll: rawRoll };
  }

  const candidateClasses: OmrClassSection[] = [];
  const seenIds = new Set<string>();
  const pushClass = (cls: OmrClassSection | undefined) => {
    if (cls && !seenIds.has(cls.id)) {
      seenIds.add(cls.id);
      candidateClasses.push(cls);
    }
  };

  // 1) Try matching detected Class/Section string from sheet header
  if (params.detectedClassSectionText?.trim()) {
    const token = normalizeClassToken(params.detectedClassSectionText);
    for (const cls of params.rosters) {
      const fullTok = normalizeClassToken(`${cls.className}${cls.section}`);
      const secTok = normalizeClassToken(`${cls.className}sec${cls.section}`);
      if (token.includes(fullTok) || token.includes(secTok) || fullTok.includes(token)) {
        pushClass(cls);
      }
    }
  }

  // 2) Active selected Class & Section
  if (params.preferredClassSectionId) {
    pushClass(params.rosters.find((c) => c.id === params.preferredClassSectionId));
  }

  // 3) Remaining saved classes as fallback when auto-mapping
  for (const cls of params.rosters) {
    pushClass(cls);
  }

  for (const cls of candidateClasses) {
    // First pass: exact string match (respects exact zero-padding)
    const exact = cls.students.find((s) => s.rollNumber.trim() === rawRoll);
    if (exact) {
      return {
        matched: true,
        student: exact,
        classSection: cls,
        normalizedRoll: formatRollDigits(exact.rollNumber, cls.rollDigits),
      };
    }

    // Second pass: numeric value match ("04" matches "4" or "004")
    const numericMatch = cls.students.find(
      (s) => stripLeadingZeros(s.rollNumber) === numericRoll
    );
    if (numericMatch) {
      return {
        matched: true,
        student: numericMatch,
        classSection: cls,
        normalizedRoll: formatRollDigits(numericMatch.rollNumber, cls.rollDigits),
      };
    }
  }

  return {
    matched: false,
    student: null,
    classSection: params.preferredClassSectionId
      ? params.rosters.find((c) => c.id === params.preferredClassSectionId) ?? null
      : null,
    normalizedRoll: rawRoll,
  };
}
