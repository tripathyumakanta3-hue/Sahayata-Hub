import React, { useMemo, useRef, useState } from 'react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx-js-style';
import { getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
  Printer,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import firebaseConfig from '../../../firebase-applet-config.json';
import { auth, db } from '../../firebase';
import type { Language } from '../../types';
import { DEFAULT_SCHOOL_ID, useAuthRbac } from '../../context/AuthRbacContext';
import {
  loadMasterRosters,
  normalizeClassId,
  upsertMasterClass,
  upsertMasterStudent,
} from '../../utils/schoolMasterSync';
import { saveSchoolClassToFirestore } from '../../utils/evaluationSyncService';
import {
  generateSimpleDefaultPassword,
  generateSimpleStudentUserId,
  getFirebaseAuthErrorLabel,
  mapUserIdToFirebaseEmail,
  normalizeClassLabel,
  normalizeSectionLabel,
  sanitizeSchoolCode,
  sanitizeSimpleUserId,
  type DefaultPasswordMode,
} from '../../utils/userIdAuth';

interface BulkStudentRow {
  rowKey: string;
  fullName: string;
  rollNo: string;
  className: string;
  section: string;
  userId: string;
  password: string;
}

interface ValidatedStudentRow extends BulkStudentRow {
  mappedEmail: string;
  errors: string[];
  isValid: boolean;
}

interface ImportResultRow {
  fullName: string;
  rollNo: string;
  className: string;
  section: string;
  userId: string;
  password: string;
  firebaseEmail: string;
  status: 'Succeeded' | 'Failed';
  detail: string;
}

const TEMPLATE_HEADERS = [
  'Full Name',
  'Roll No',
  'Class',
  'Section',
  'User ID',
  'Password',
] as const;

const SAMPLE_ROWS = [
  ['Rahul Das', '1', 'Class 9', 'A', '9a01', '123456'],
  ['Smita Sahoo', '2', 'Class 9', 'A', '', ''],
  ['Bikash Patra', '3', 'Class 9', 'B', 'bikash9b', 'school123'],
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function getSecondaryAuth() {
  const existing = getApps().find((a) => a.name === 'Secondary');
  const secondaryApp = existing ?? initializeApp(firebaseConfig, 'Secondary');
  return getAuth(secondaryApp);
}

function pickColumn(record: Record<string, unknown>, candidates: string[]): string {
  const normalizedKeys = new Map<string, unknown>();
  for (const [key, val] of Object.entries(record)) {
    const clean = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (clean) normalizedKeys.set(clean, val);
  }
  for (const candidate of candidates) {
    const cleanCand = candidate.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normalizedKeys.has(cleanCand)) {
      const val = normalizedKeys.get(cleanCand);
      if (val !== undefined && val !== null) return String(val).trim();
    }
  }
  return '';
}

function normalizeParsedRecords(
  rawRecords: Array<Record<string, unknown>>,
  passwordMode: DefaultPasswordMode
): BulkStudentRow[] {
  const rows: BulkStudentRow[] = [];
  rawRecords.forEach((rec, idx) => {
    const fullName = pickColumn(rec, ['fullname', 'full name', 'name', 'studentname', 'student name']);
    const rollNo = pickColumn(rec, ['rollno', 'roll no', 'rollnumber', 'roll number', 'roll']);
    const rawClass = pickColumn(rec, ['class', 'classname', 'grade', 'std', 'standard']);
    const rawSection = pickColumn(rec, ['section', 'sec']);
    const rawUserId = pickColumn(rec, ['userid', 'user id', 'usercode', 'user code', 'loginid', 'username', 'email', 'id']);
    const rawPassword = pickColumn(rec, ['password', 'pass', 'pwd', 'pin']);

    // Skip completely empty rows
    if (!fullName && !rollNo && !rawClass && !rawSection && !rawUserId && !rawPassword) {
      return;
    }

    const className = normalizeClassLabel(rawClass);
    const section = normalizeSectionLabel(rawSection);
    const cleanRoll = rollNo || String(idx + 1);
    const autoUserId =
      rawUserId.trim()
        ? sanitizeSimpleUserId(rawUserId)
        : className && section
          ? generateSimpleStudentUserId(className, section, cleanRoll, idx + 1)
          : '';
    const finalPassword =
      rawPassword.trim() !== ''
        ? rawPassword.trim()
        : generateSimpleDefaultPassword(fullName, passwordMode);

    rows.push({
      rowKey: `row-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      fullName,
      rollNo: cleanRoll,
      className,
      section,
      userId: autoUserId,
      password: finalPassword,
    });
  });
  return rows;
}

function validateRows(rows: BulkStudentRow[], schoolId: string): ValidatedStudentRow[] {
  const userIdCounts = new Map<string, number>();
  for (const r of rows) {
    const key = r.userId.trim().toLowerCase();
    if (key) {
      userIdCounts.set(key, (userIdCounts.get(key) ?? 0) + 1);
    }
  }

  return rows.map((row) => {
    const errors: string[] = [];
    const cleanName = row.fullName.trim();
    const cleanClass = row.className.trim();
    const cleanSection = row.section.trim();
    const cleanRoll = row.rollNo.trim();
    const cleanId = row.userId.trim().toLowerCase();

    if (!cleanName) errors.push('Missing Full Name');
    else if (cleanName.length > 120) errors.push('Full Name max 120 chars');

    if (!cleanClass) errors.push('Missing Class');
    else if (cleanClass.length > 32) errors.push('Class max 32 chars');

    if (!cleanSection) errors.push('Missing Section');
    else if (cleanSection.length > 16) errors.push('Section max 16 chars');

    if (cleanRoll.length > 20) errors.push('Roll No max 20 chars');

    if (!cleanId) {
      errors.push('Missing User ID');
    } else if (cleanId.length > 64) {
      errors.push('User ID max 64 chars');
    } else if ((userIdCounts.get(cleanId) ?? 0) > 1) {
      errors.push('Duplicate User ID in file');
    }

    if (row.password.length < 6) {
      errors.push('Password must be ≥ 6 chars');
    }

    const mappedEmail = mapUserIdToFirebaseEmail(cleanId, schoolId);
    if (cleanId && (!mappedEmail.includes('@') || mappedEmail.length > 180)) {
      errors.push('Invalid User ID format');
    }

    return {
      ...row,
      mappedEmail,
      errors,
      isValid: errors.length === 0,
    };
  });
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface BulkStudentImportTabProps {
  lang: Language;
  onFeedback: (msg: string) => void;
  onImportComplete?: () => void;
}

export function BulkStudentImportTab({
  lang,
  onFeedback,
  onImportComplete,
}: BulkStudentImportTabProps) {
  const isOr = lang === 'or';
  const { apiFetch, schoolId, session } = useAuthRbac();
  const adminSchoolId = (schoolId || session?.schoolId || DEFAULT_SCHOOL_ID).trim();
  const adminSchoolCode = sanitizeSchoolCode(adminSchoolId);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [passwordMode, setPasswordMode] = useState<DefaultPasswordMode>('123456');
  const [rows, setRows] = useState<BulkStudentRow[]>([]);
  const [sourceFileName, setSourceFileName] = useState<string>('');
  const [parseError, setParseError] = useState<string | null>(null);

  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number; currentName: string }>({
    current: 0,
    total: 0,
    currentName: '',
  });
  const [results, setResults] = useState<ImportResultRow[] | null>(null);

  const validatedRows = useMemo(
    () => validateRows(rows, adminSchoolId),
    [rows, adminSchoolId]
  );
  const validRows = useMemo(
    () => validatedRows.filter((r) => r.isValid),
    [validatedRows]
  );
  const errorRowCount = validatedRows.length - validRows.length;

  const succeededCount = useMemo(
    () => (results ? results.filter((r) => r.status === 'Succeeded').length : 0),
    [results]
  );
  const failedCount = useMemo(
    () => (results ? results.filter((r) => r.status === 'Failed').length : 0),
    [results]
  );

  const handleDownloadTemplateCsv = () => {
    const csv = Papa.unparse({
      fields: [...TEMPLATE_HEADERS],
      data: SAMPLE_ROWS,
    });
    triggerDownload(
      new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' }),
      'student_bulk_import_template.csv'
    );
  };

  const handleDownloadTemplateXlsx = () => {
    const aoa = [[...TEMPLATE_HEADERS], ...SAMPLE_ROWS];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 22 },
      { wch: 10 },
      { wch: 12 },
      { wch: 10 },
      { wch: 16 },
      { wch: 14 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    XLSX.writeFile(wb, 'student_bulk_import_template.xlsx');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setParseError(null);
    setResults(null);
    setSourceFileName(file.name);

    try {
      const lower = file.name.toLowerCase();
      let parsedRecords: Array<Record<string, unknown>> = [];

      if (lower.endsWith('.csv') || file.type === 'text/csv') {
        const text = await file.text();
        const csvRes = Papa.parse<Record<string, unknown>>(text, {
          header: true,
          skipEmptyLines: 'greedy',
        });
        if (csvRes.errors.length > 0 && csvRes.data.length === 0) {
          throw new Error(csvRes.errors[0].message || 'Could not parse CSV file.');
        }
        parsedRecords = csvRes.data;
      } else if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: 'array' });
        const firstSheet = workbook.SheetNames[0];
        if (!firstSheet) {
          throw new Error('The uploaded Excel file has no sheets.');
        }
        const sheet = workbook.Sheets[firstSheet];
        parsedRecords = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: '',
        });
      } else {
        throw new Error('Unsupported file format. Please upload a .csv or .xlsx file.');
      }

      const normalized = normalizeParsedRecords(parsedRecords, passwordMode);
      if (normalized.length === 0) {
        throw new Error(
          'No student rows found. Use headers: Full Name, Roll No, Class, Section, User ID, Password.'
        );
      }
      setRows(normalized);
      onFeedback(
        isOr
          ? `${normalized.length} ଟି ଛାତ୍ରଛାତ୍ରୀ ଧାଡ଼ି ଲୋଡ୍ ହେଲା।`
          : `Loaded ${normalized.length} student row(s) for preview and validation.`
      );
    } catch (err) {
      setRows([]);
      setParseError(err instanceof Error ? err.message : 'Could not read uploaded file.');
    }
  };

  const updateRowField = (
    rowKey: string,
    field: keyof Omit<BulkStudentRow, 'rowKey'>,
    value: string
  ) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        const nextVal = field === 'userId' ? sanitizeSimpleUserId(value) : value;
        return { ...row, [field]: nextVal };
      })
    );
  };

  const removeRow = (rowKey: string) => {
    setRows((prev) => prev.filter((r) => r.rowKey !== rowKey));
  };

  const addEmptyRow = () => {
    const nextIdx = rows.length + 1;
    setRows((prev) => [
      ...prev,
      {
        rowKey: `manual-${Date.now()}-${nextIdx}`,
        fullName: '',
        rollNo: String(nextIdx),
        className: 'Class 9',
        section: 'A',
        userId: generateSimpleStudentUserId('Class 9', 'A', String(nextIdx), nextIdx),
        password: generateSimpleDefaultPassword('', passwordMode),
      },
    ]);
  };

  const handleAutoFillBlanks = () => {
    setRows((prev) =>
      prev.map((r, idx) => {
        const normClass = normalizeClassLabel(r.className);
        const normSec = normalizeSectionLabel(r.section);
        const nextUserId =
          r.userId.trim() ||
          (normClass && normSec
            ? generateSimpleStudentUserId(normClass, normSec, r.rollNo, idx + 1)
            : '');
        const nextPassword =
          r.password.trim().length >= 6
            ? r.password.trim()
            : generateSimpleDefaultPassword(r.fullName, passwordMode);
        return {
          ...r,
          className: normClass || r.className,
          section: normSec || r.section,
          userId: nextUserId,
          password: nextPassword,
        };
      })
    );
  };

  const handleImportValidStudents = async () => {
    if (importing || validRows.length === 0) return;

    setImporting(true);
    setParseError(null);
    setResults(null);
    const total = validRows.length;
    setProgress({ current: 0, total, currentName: '' });

    const secondaryAuth = getSecondaryAuth();
    const outcomeRows: ImportResultRow[] = [];
    const succeededForServer: Array<Record<string, string>> = [];

    for (let i = 0; i < validRows.length; i += 1) {
      const row = validRows[i];
      setProgress({ current: i + 1, total, currentName: row.fullName });

      const cleanName = row.fullName.trim();
      const cleanRoll = row.rollNo.trim() || String(i + 1);
      const cleanClass = normalizeClassLabel(row.className) || row.className.trim();
      const cleanSection = normalizeSectionLabel(row.section) || row.section.trim() || 'A';
      const simpleUserId = sanitizeSimpleUserId(row.userId);
      const mappedEmail = mapUserIdToFirebaseEmail(simpleUserId, adminSchoolId);
      const cleanPassword = row.password;

      let createdUid = '';
      try {
        // 1. Create Firebase Auth account on the SECONDARY app so admin stays signed in!
        const cred = await createUserWithEmailAndPassword(
          secondaryAuth,
          mappedEmail,
          cleanPassword
        );
        createdUid = cred.user.uid;

        try {
          await updateProfile(cred.user, { displayName: cleanName });
        } catch {
          // non-blocking displayName sync
        }

        // Immediately sign out secondary instance right after creating this account
        await signOut(secondaryAuth).catch(() => {});

        // 2. Write Firestore users/{uid} profile using PRIMARY admin db session
        if (auth.currentUser) {
          await setDoc(doc(db, 'users', createdUid), {
            uid: createdUid,
            userId: simpleUserId,
            email: mappedEmail,
            displayName: cleanName,
            fullName: cleanName,
            role: 'student',
            schoolId: adminSchoolId,
            status: 'active',
            rollNo: cleanRoll,
            class: cleanClass,
            grade: cleanClass,
            section: cleanSection,
            preferredLanguage: lang,
            emailVerified: false,
            createdBy: auth.currentUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // 3. Ensure Class + Section exist in Master Data and add student to roster
        //    (propagates immediately to Attendance, OMR Scanning/Printing, and Subject Evaluation)
        const targetClassId = normalizeClassId(cleanClass, cleanSection);
        const existingRosters = loadMasterRosters();
        const foundClass = existingRosters.find(
          (c) =>
            c.id === targetClassId ||
            (c.className.trim().toLowerCase() === cleanClass.toLowerCase() &&
              (c.section.trim() || 'A').toLowerCase() === cleanSection.toLowerCase())
        );
        let resolvedClassId = foundClass?.id || targetClassId;
        if (!foundClass) {
          const updatedClasses = upsertMasterClass({
            id: targetClassId,
            schoolId: adminSchoolId,
            className: cleanClass,
            section: cleanSection,
          });
          const createdCls = updatedClasses.find(
            (c) =>
              c.className.trim().toLowerCase() === cleanClass.toLowerCase() &&
              (c.section.trim() || 'A').toLowerCase() === cleanSection.toLowerCase()
          );
          if (createdCls) resolvedClassId = createdCls.id;
        }
        const afterStudentRosters = upsertMasterStudent(resolvedClassId, {
          id: createdUid || undefined,
          uid: createdUid || undefined,
          userId: simpleUserId,
          schoolId: adminSchoolId,
          rollNumber: cleanRoll,
          name: cleanName,
          admissionNo: simpleUserId,
        });
        const syncedClassObj = afterStudentRosters.find((c) => c.id === resolvedClassId);
        if (syncedClassObj && auth.currentUser) {
          void saveSchoolClassToFirestore(adminSchoolId, syncedClassObj).catch(() => {
            // Non-blocking: local Master Roster & users/{uid} already saved
          });
        }

        succeededForServer.push({
          role: 'student',
          displayName: cleanName,
          email: mappedEmail,
          userCode: simpleUserId.toUpperCase(),
          grade: cleanClass,
          section: cleanSection,
        });

        outcomeRows.push({
          fullName: cleanName,
          rollNo: cleanRoll,
          className: cleanClass,
          section: cleanSection,
          userId: simpleUserId,
          password: cleanPassword,
          firebaseEmail: mappedEmail,
          status: 'Succeeded',
          detail: auth.currentUser
            ? 'Created Auth + Firestore + Master Roster'
            : 'Created Auth + Master Roster (Sign in with Firebase to sync Firestore profile)',
        });
      } catch (err) {
        // Always ensure secondary auth is signed out even if an error occurred
        await signOut(secondaryAuth).catch(() => {});
        outcomeRows.push({
          fullName: cleanName,
          rollNo: cleanRoll,
          className: cleanClass,
          section: cleanSection,
          userId: simpleUserId,
          password: cleanPassword,
          firebaseEmail: mappedEmail,
          status: 'Failed',
          detail: getFirebaseAuthErrorLabel(err),
        });
      }

      // 250ms delay between rows to avoid Firebase Auth rate limits
      if (i < validRows.length - 1) {
        await sleep(250);
      }
    }

    // Best-effort sync to server School Directory for succeeded rows
    if (succeededForServer.length > 0) {
      try {
        await apiFetch('/api/admin/users/bulk-import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rows: succeededForServer.slice(0, 300) }),
        });
      } catch {
        // Non-fatal: Auth, Firestore, and Master Roster are already updated
      }
    }

    setResults(outcomeRows);
    setImporting(false);

    const okCount = outcomeRows.filter((r) => r.status === 'Succeeded').length;
    const failCount = outcomeRows.length - okCount;
    onFeedback(
      isOr
        ? `ଇମ୍ପୋର୍ଟ ସମ୍ପୂର୍ଣ୍ଣ: ${okCount} ସଫଳ, ${failCount} ବିଫଳ।`
        : `Bulk student import complete: ${okCount} succeeded, ${failCount} failed.`
    );
    onImportComplete?.();
  };

  const handleDownloadCredentialsCsv = () => {
    if (!results || results.length === 0) return;
    const csv = Papa.unparse({
      fields: [
        'Full Name',
        'Class',
        'Section',
        'Roll No',
        'User ID',
        'Password',
        'Status / Error',
      ],
      data: results.map((r) => [
        r.fullName,
        r.className,
        r.section,
        r.rollNo,
        r.userId,
        r.password,
        r.status === 'Succeeded' ? 'Succeeded' : `Failed: ${r.detail}`,
      ]),
    });
    triggerDownload(
      new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' }),
      `student_credentials_${adminSchoolCode}_${new Date().toISOString().slice(0, 10)}.csv`
    );
  };

  const progressPct =
    progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 0;

  return (
    <div className="space-y-5">
      {/* Header + Template Downloads + Upload */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
              <h3 className="text-base font-bold text-slate-950">
                {isOr
                  ? 'ଏକାସାଙ୍ଗରେ ଛାତ୍ରଛାତ୍ରୀ ଅପଲୋଡ୍ (CSV / Excel)'
                  : 'Bulk Import Students (CSV / Excel)'}
              </h3>
            </div>
            <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
              {isOr
                ? `ସହଜ ୟୁଜର୍ ID (ଯଥା: 9a01) ଓ ପାସୱାର୍ଡ ସହ Firebase ଆକାଉଣ୍ଟ, Firestore ପ୍ରୋଫାଇଲ୍ ଓ Master Data ରୋଷ୍ଟର୍ ଏକାଥରକେ ତିଆରି କରନ୍ତୁ। ବିଦ୍ୟାଳୟ ଡୋମେନ୍: @${adminSchoolCode}.school`
                : `Create Firebase Auth accounts, Firestore profiles, and Master Data roster entries in one click without logging out. Simple User IDs automatically map to @${adminSchoolCode}.school while students log in using just their short User ID.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadTemplateCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 cursor-pointer min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>{isOr ? 'ନମୁନା CSV' : 'Download Sample Template (.csv)'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadTemplateXlsx}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 cursor-pointer min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5 text-[#0F2C59]" />
              <span>{isOr ? 'ନମୁନା Excel' : 'Sample (.xlsx)'}</span>
            </button>
          </div>
        </div>

        {/* Default Password Format + Upload Drop Area */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-700">
              {isOr ? 'ଖାଲି ପାସୱାର୍ଡ ପାଇଁ ଡିଫଲ୍ଟ:' : 'Default password if blank:'}
            </span>
            <button
              type="button"
              onClick={() => setPasswordMode('123456')}
              className={`rounded-lg border px-2.5 py-1.5 font-mono font-semibold cursor-pointer ${
                passwordMode === '123456'
                  ? 'border-[#0F2C59] bg-[#0F2C59] text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              123456
            </button>
            <button
              type="button"
              onClick={() => setPasswordMode('name123')}
              className={`rounded-lg border px-2.5 py-1.5 font-mono font-semibold cursor-pointer ${
                passwordMode === 'name123'
                  ? 'border-[#0F2C59] bg-[#0F2C59] text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {'{firstName}123'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white px-4 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer min-h-[42px]"
            >
              <Upload className="w-4 h-4" />
              <span>
                {isOr ? 'CSV / Excel ଅପଲୋଡ୍ କରନ୍ତୁ' : 'Upload CSV / Excel File'}
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={addEmptyRow}
              disabled={importing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800 cursor-pointer min-h-[42px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isOr ? 'ଧାଡ଼ି ଯୋଡ଼ନ୍ତୁ' : 'Add Row'}</span>
            </button>
          </div>
        </div>

        <p className="text-[11px] text-slate-500">
          {isOr
            ? 'କଲମ୍: Full Name, Roll No, Class, Section, User ID, Password (User ID ଖାଲି ରହିଲେ 9a01 ପରି ସ୍ୱୟଂ ତିଆରି ହେବ)'
            : 'Expected columns: Full Name, Roll No, Class, Section, User ID, Password. Blank User IDs auto-generate as {class}{section}{rollNo} (e.g., 9a01).'}
        </p>

        {!auth.currentUser && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-800" />
            <span>
              {isOr
                ? 'Firestore ପ୍ରୋଫାଇଲ୍ ସେଭ୍ କରିବା ପାଇଁ ଆପଣଙ୍କ ପ୍ରଶାସକ Firebase ଆକାଉଣ୍ଟରେ ସାଇନ୍ ଇନ୍ ଥିବା ଆବଶ୍ୟକ।'
                : 'Note: Sign in with your Firebase Admin account so Firestore users/{uid} profiles are saved alongside Auth accounts and Master Data rosters.'}
            </span>
          </div>
        )}

        {parseError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800"
          >
            {parseError}
          </div>
        )}
      </section>

      {/* Editable Preview & Validation Table */}
      {rows.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
            <div className="space-y-0.5">
              <h4 className="text-sm font-bold text-slate-950">
                {isOr ? 'ପ୍ରିଭ୍ୟୁ ଓ ଯାଞ୍ଚ ତାଲିକା' : 'Preview & Validation Table'}
                {sourceFileName ? (
                  <span className="ml-2 font-normal text-xs text-slate-500">({sourceFileName})</span>
                ) : null}
              </h4>
              <p className="text-xs font-semibold font-mono-tabular">
                <span className="text-emerald-800">
                  {validRows.length} {isOr ? 'ବୈଧ' : 'valid'}
                </span>
                <span className="text-slate-400 mx-1.5">·</span>
                <span className={errorRowCount > 0 ? 'text-rose-700' : 'text-slate-500'}>
                  {errorRowCount} {isOr ? 'ତ୍ରୁଟି' : errorRowCount === 1 ? 'error' : 'errors'}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleAutoFillBlanks}
                disabled={importing}
                className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 cursor-pointer disabled:opacity-50 min-h-[40px]"
              >
                {isOr ? 'ଖାଲି ID/ପାସୱାର୍ଡ ପୂରଣ' : 'Auto-fill Blanks'}
              </button>
              <button
                type="button"
                onClick={() => void handleImportValidStudents()}
                disabled={importing || validRows.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F2C59] hover:bg-[#0B2246] disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 text-xs sm:text-sm font-bold cursor-pointer min-h-[40px]"
              >
                {importing && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {importing
                    ? isOr
                      ? `ଇମ୍ପୋର୍ଟ ହେଉଛି ${progress.current} / ${progress.total}...`
                      : `Importing ${progress.current} / ${progress.total}...`
                    : isOr
                      ? `${validRows.length} ବୈଧ ଛାତ୍ର ଇମ୍ପୋର୍ଟ କରନ୍ତୁ`
                      : `Import Valid Students (${validRows.length})`}
                </span>
              </button>
            </div>
          </div>

          {importing && (
            <div className="px-5 py-3 bg-sky-50 border-b border-sky-200 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-sky-950">
                <span>
                  Importing {progress.current} / {progress.total}
                  {progress.currentName ? ` — ${progress.currentName}` : ''}...
                </span>
                <span className="font-mono-tabular">{progressPct}%</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-sky-200 overflow-hidden">
                <div
                  className="h-full bg-[#0F2C59] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wide text-[10px]">
                  <th className="px-3 py-2.5 w-8">#</th>
                  <th className="px-2 py-2.5 min-w-[155px]">Full Name *</th>
                  <th className="px-2 py-2.5 w-20">Roll No</th>
                  <th className="px-2 py-2.5 w-28">Class *</th>
                  <th className="px-2 py-2.5 w-20">Section *</th>
                  <th className="px-2 py-2.5 min-w-[125px]">User ID *</th>
                  <th className="px-2 py-2.5 min-w-[115px]">Password (≥6) *</th>
                  <th className="px-2 py-2.5 min-w-[175px]">Status</th>
                  <th className="px-2 py-2.5 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {validatedRows.map((row, idx) => (
                  <tr
                    key={row.rowKey}
                    className={row.isValid ? 'bg-white' : 'bg-rose-50/70'}
                  >
                    <td className="px-3 py-2 font-mono-tabular text-slate-500">{idx + 1}</td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={row.fullName}
                        disabled={importing}
                        onChange={(e) => updateRowField(row.rowKey, 'fullName', e.target.value)}
                        placeholder="Required"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-950 font-odia"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={row.rollNo}
                        disabled={importing}
                        onChange={(e) => updateRowField(row.rowKey, 'rollNo', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono text-slate-950"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={row.className}
                        disabled={importing}
                        onChange={(e) => updateRowField(row.rowKey, 'className', e.target.value)}
                        placeholder="Class 9"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-950"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={row.section}
                        disabled={importing}
                        onChange={(e) => updateRowField(row.rowKey, 'section', e.target.value)}
                        placeholder="A"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs uppercase text-slate-950"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={row.userId}
                        disabled={importing}
                        onChange={(e) => updateRowField(row.rowKey, 'userId', e.target.value)}
                        placeholder="9a01"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono text-slate-950"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={row.password}
                        disabled={importing}
                        onChange={(e) => updateRowField(row.rowKey, 'password', e.target.value)}
                        placeholder="123456"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono text-slate-950"
                      />
                    </td>
                    <td className="px-2 py-2">
                      {row.isValid ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate max-w-[160px]" title={row.mappedEmail}>
                            Ready
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-start gap-1 text-[11px] font-semibold text-rose-700 leading-tight">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{row.errors.join(' · ')}</span>
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        disabled={importing}
                        onClick={() => removeRow(row.rowKey)}
                        aria-label="Remove row"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Result Summary & Printable Credentials Sheet */}
      {results && results.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-emerald-50/50">
            <div className="space-y-0.5">
              <h4 className="text-sm font-bold text-slate-950">
                {isOr ? 'ଇମ୍ପୋର୍ଟ ଫଳାଫଳ ସାରାଂଶ' : 'Import Result Summary'}
              </h4>
              <p className="text-xs font-semibold font-mono-tabular">
                <span className="text-emerald-800">
                  {succeededCount} {isOr ? 'ସଫଳ' : 'Succeeded'}
                </span>
                <span className="text-slate-400 mx-1.5">·</span>
                <span className={failedCount > 0 ? 'text-rose-700' : 'text-slate-500'}>
                  {failedCount} {isOr ? 'ବିଫଳ' : 'Failed'}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={handleDownloadCredentialsCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[38px]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {isOr
                    ? 'କ୍ରେଡେନସିଆଲ୍ ରିପୋର୍ଟ ଡାଉନଲୋଡ୍ (CSV)'
                    : 'Download Credentials Report (CSV)'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 cursor-pointer min-h-[38px]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{isOr ? 'ପ୍ରିଣ୍ଟ କରନ୍ତୁ' : 'Print Sheet'}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wide text-[10px]">
                  <th className="px-4 py-2.5">Full Name</th>
                  <th className="px-3 py-2.5">Class</th>
                  <th className="px-3 py-2.5">Section</th>
                  <th className="px-3 py-2.5">User ID</th>
                  <th className="px-3 py-2.5">Password</th>
                  <th className="px-4 py-2.5">Status / Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {results.map((res, idx) => (
                  <tr
                    key={`${res.userId}-${idx}`}
                    className={res.status === 'Succeeded' ? 'bg-white' : 'bg-rose-50/60'}
                  >
                    <td className="px-4 py-2.5 font-semibold text-slate-950 font-odia">
                      {res.fullName}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{res.className}</td>
                    <td className="px-3 py-2.5 text-slate-700">{res.section}</td>
                    <td className="px-3 py-2.5 font-mono font-bold text-[#0F2C59]">
                      {res.userId}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-900">{res.password}</td>
                    <td className="px-4 py-2.5">
                      {res.status === 'Succeeded' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Succeeded</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-start gap-1 font-semibold text-rose-700">
                          <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{res.detail}</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
