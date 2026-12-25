import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Language, OmrClassSection, OmrRosterStudent } from '../../types';
import { parseRosterSpreadsheetFile } from '../../utils/omrRosterStore';
import {
  deleteMasterClass,
  getClassEcosystemStats,
  loadMasterRosters,
  removeMasterStudent,
  saveMasterRosters,
  subscribeEcosystemSync,
  upsertMasterClass,
  upsertMasterStudent,
} from '../../utils/schoolMasterSync';

interface MasterClassRegistryModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
}

const DEFAULT_CLASS_PRESETS = [
  'Balvatika',
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
];

export function MasterClassRegistryModal({
  open,
  onClose,
  lang,
}: MasterClassRegistryModalProps) {
  const isOr = lang === 'or';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [rosters, setRosters] = useState<OmrClassSection[]>(() => loadMasterRosters());
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add class form
  const [newClassName, setNewClassName] = useState('Class 10');
  const [newSection, setNewSection] = useState('A');
  const [newAcademicYear, setNewAcademicYear] = useState('2026-27');

  // Add/Edit student form
  const [rollInput, setRollInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [guardianInput, setGuardianInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [admissionInput, setAdmissionInput] = useState('');
  const [editingStudentId, setEditingStudentId] = useState<string | undefined>(undefined);

  const refreshRosters = useCallback(() => {
    const next = loadMasterRosters();
    setRosters(next);
    setSelectedClassId((prev) =>
      next.some((c) => c.id === prev) ? prev : next[0]?.id ?? ''
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    refreshRosters();
    return subscribeEcosystemSync(
      ['roster', 'attendance', 'omr', 'subjective'],
      () => refreshRosters()
    );
  }, [open, refreshRosters]);

  const activeClass = useMemo(
    () => rosters.find((c) => c.id === selectedClassId) ?? null,
    [rosters, selectedClassId]
  );

  const activeStats = useMemo(
    () => (activeClass ? getClassEcosystemStats(activeClass) : null),
    [activeClass]
  );

  if (!open) return null;

  const flashNotice = (msg: string) => {
    setError(null);
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    const updated = upsertMasterClass({
      className: newClassName,
      section: newSection,
      academicYear: newAcademicYear,
    });
    setRosters(updated);
    const created = updated.find(
      (c) =>
        c.className.toLowerCase() === newClassName.trim().toLowerCase() &&
        (c.section || 'A').toLowerCase() === (newSection.trim() || 'A').toLowerCase()
    );
    if (created) setSelectedClassId(created.id);
    flashNotice(
      isOr
        ? `${newClassName} (${newSection || 'A'}) ସଫଳତାର ସହ ସିଙ୍କ୍ ହେଲା।`
        : `${newClassName} - Sec ${newSection || 'A'} saved and synced across all modules.`
    );
  };

  const handleDeleteClass = (cls: OmrClassSection) => {
    const updated = deleteMasterClass(cls.id);
    setRosters(updated);
    setSelectedClassId(updated[0]?.id ?? '');
    flashNotice(
      isOr
        ? `${cls.className} - ${cls.section} ହଟାଗଲା।`
        : `Removed ${cls.className} - Sec ${cls.section}.`
    );
  };

  const resetStudentForm = () => {
    setEditingStudentId(undefined);
    setRollInput('');
    setNameInput('');
    setGuardianInput('');
    setPhoneInput('');
    setAdmissionInput('');
  };

  const handleSaveStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !nameInput.trim()) return;
    const updated = upsertMasterStudent(activeClass.id, {
      id: editingStudentId,
      rollNumber: rollInput.trim() || String(activeClass.students.length + 1),
      name: nameInput.trim(),
      guardianName: guardianInput.trim() || undefined,
      parentContact: phoneInput.trim() || undefined,
      admissionNo: admissionInput.trim() || undefined,
    });
    setRosters(updated);
    resetStudentForm();
    flashNotice(
      isOr
        ? 'ଛାତ୍ର ତାଲିକା Attendance, OMR, Report Card ଓ Student Hub ରେ ସିଙ୍କ୍ ହେଲା।'
        : 'Student saved and synced immediately to Attendance, OMR, Report Card, and Smart Bell.'
    );
  };

  const handleEditStudent = (stu: OmrRosterStudent) => {
    setEditingStudentId(stu.id);
    setRollInput(stu.rollNumber);
    setNameInput(stu.name);
    setGuardianInput(stu.guardianName || '');
    setPhoneInput(stu.parentContact || '');
    setAdmissionInput(stu.admissionNo || '');
  };

  const handleRemoveStudent = (studentId: string) => {
    if (!activeClass) return;
    const updated = removeMasterStudent(activeClass.id, studentId);
    setRosters(updated);
    if (editingStudentId === studentId) resetStudentForm();
    flashNotice(
      isOr ? 'ଛାତ୍ରଙ୍କୁ ତାଲିକାରୁ ହଟାଗଲା।' : 'Student removed from master roster.'
    );
  };

  const handleImportSpreadsheet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeClass) return;
    setError(null);
    try {
      const { students } = await parseRosterSpreadsheetFile(file, activeClass.rollDigits);
      if (students.length === 0) {
        setError(
          isOr
            ? 'ଫାଇଲରେ କୌଣସି ଛାତ୍ର ନାମ ମିଳିଲା ନାହିଁ।'
            : 'No valid student rows found in that file.'
        );
        return;
      }
      const nextRosters = loadMasterRosters();
      const target = nextRosters.find((c) => c.id === activeClass.id);
      if (!target) return;
      const existingByRoll = new Map(
        target.students.map((s) => [s.rollNumber.trim().toLowerCase(), s])
      );
      for (const s of students) {
        const key = s.rollNumber.trim().toLowerCase();
        const prev = existingByRoll.get(key);
        if (prev) {
          prev.name = s.name;
          prev.guardianName = s.guardianName || prev.guardianName;
          prev.parentContact = s.parentContact || prev.parentContact;
          prev.admissionNo = s.admissionNo || prev.admissionNo;
        } else {
          target.students.push(s);
          existingByRoll.set(key, s);
        }
      }
      target.students.sort((a, b) =>
        a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true })
      );
      target.updatedAt = new Date().toISOString();
      setRosters(saveMasterRosters(nextRosters, 'master-roster-import'));
      flashNotice(
        isOr
          ? `${students.length} ଜଣ ଛାତ୍ର ଇମ୍ପୋର୍ଟ ହୋଇ ସମସ୍ତ ମଡ୍ୟୁଲ୍‌ରେ ସିଙ୍କ୍ ହେଲେ।`
          : `Imported & synced ${students.length} student(s) across the entire school ecosystem.`
      );
    } catch {
      setError(
        isOr
          ? 'ଫାଇଲ୍ ପଢ଼ିବାରେ ତ୍ରୁଟି। ଦୟାକରି Excel/CSV ଯାଞ୍ଚ କରନ୍ତୁ।'
          : 'Could not read spreadsheet file. Please upload a valid .xlsx or .csv roster.'
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isOr ? 'ମାଷ୍ଟର ଶ୍ରେଣୀ ଓ ଛାତ୍ର ତାଲିକା' : 'Master Classes & Student Roster'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5"
    >
      <div className="w-full max-w-5xl max-h-[92vh] rounded-3xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-emerald-800 text-white inline-flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-950 leading-tight">
                {isOr
                  ? 'ମାଷ୍ଟର ଶ୍ରେଣୀ ଓ ଛାତ୍ର ତାଲିକା (Central Roster)'
                  : 'Master Classes & Student Roster'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {isOr
                  ? 'ଏଠାରେ ଯେକୌଣସି ପରିବର୍ତ୍ତନ ସ୍ୱୟଂଚାଳିତ ଭାବେ Attendance, OMR, Report Card, MDM, Student Hub ଓ Smart Bell ରେ ସିଙ୍କ୍ ହୁଏ।'
                  : 'Single source of truth — every change syncs immediately across Attendance, OMR, Report Card, MDM, Student Hub, and Smart Bell.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}
            className="w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Notices */}
        {(notice || error) && (
          <div className="px-5 pt-3">
            {notice && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-950"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{notice}</span>
              </div>
            )}
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-900"
              >
                {error}
              </div>
            )}
          </div>
        )}

        {/* Main 2-column body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Left: Class Registry */}
          <div className="lg:col-span-4 p-4 sm:p-5 space-y-4 bg-slate-50/50">
            <form onSubmit={handleAddClass} className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
              <p className="text-xs font-bold text-slate-800">
                {isOr ? 'ନୂତନ ଶ୍ରେଣୀ ଯୋଡ଼ନ୍ତୁ' : 'Add Class & Section'}
              </p>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  className="col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
                >
                  {DEFAULT_CLASS_PRESETS.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newSection}
                  onChange={(e) => setNewSection(e.target.value.toUpperCase().slice(0, 4))}
                  placeholder="Sec"
                  aria-label="Section"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 text-center"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newAcademicYear}
                  onChange={(e) => setNewAcademicYear(e.target.value.slice(0, 12))}
                  placeholder="2026-27"
                  aria-label="Academic Year"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white px-3 py-2 text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ଯୋଡ଼ନ୍ତୁ' : 'Add'}</span>
                </button>
              </div>
            </form>

            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-600">
                {isOr
                  ? `ସକ୍ରିୟ ଶ୍ରେଣୀ (${rosters.length})`
                  : `Active Classes (${rosters.length})`}
              </p>
              {rosters.length === 0 ? (
                <p className="text-xs text-slate-500 rounded-xl border border-dashed border-slate-300 p-4 text-center">
                  {isOr
                    ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଶ୍ରେଣୀ ନାହିଁ। ଉପରେ ଯୋଡ଼ନ୍ତୁ।'
                    : 'No classes created yet. Add your first class above.'}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {rosters.map((cls) => {
                    const active = cls.id === selectedClassId;
                    return (
                      <div
                        key={cls.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                          active
                            ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedClassId(cls.id);
                            resetStudentForm();
                          }}
                          className="flex-1 text-left cursor-pointer min-w-0"
                        >
                          <p className="text-sm font-bold truncate">
                            {cls.className} - Sec {cls.section || 'A'}
                          </p>
                          <p className="text-[11px] text-slate-600 font-mono-tabular">
                            {cls.students.length} {isOr ? 'ଛାତ୍ର' : 'students'} · {cls.academicYear}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteClass(cls)}
                          aria-label={`Delete ${cls.className} ${cls.section}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Student Roster & Live Module Counts */}
          <div className="lg:col-span-8 p-4 sm:p-5 space-y-4">
            {!activeClass ? (
              <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center space-y-2 text-slate-500">
                <Users className="w-9 h-9 text-slate-300" />
                <p className="text-sm font-semibold">
                  {isOr
                    ? 'ଛାତ୍ର ତାଲିକା ପରିଚାଳନା କରିବାକୁ ବାମ ପାର୍ଶ୍ୱରୁ ଶ୍ରେଣୀ ବାଛନ୍ତୁ।'
                    : 'Select or create a class on the left to manage its unified student roster.'}
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-950">
                      {activeClass.className} - Sec {activeClass.section || 'A'}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {isOr ? 'ଶିକ୍ଷାବର୍ଷ:' : 'Academic Year:'} {activeClass.academicYear}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleImportSpreadsheet}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{isOr ? 'Excel/CSV ଇମ୍ପୋର୍ଟ' : 'Import Excel/CSV'}</span>
                    </button>
                  </div>
                </div>

                {activeStats && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                      <p className="text-[11px] font-semibold text-slate-500">
                        {isOr ? 'ମୋଟ ଛାତ୍ର' : 'Enrolled'}
                      </p>
                      <p className="text-lg font-extrabold font-mono-tabular text-slate-950">
                        {activeStats.enrolledCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                      <p className="text-[11px] font-semibold text-slate-500">
                        {isOr ? 'ଆଜି ଉପସ୍ଥିତ' : 'Present Today'}
                      </p>
                      <p className="text-lg font-extrabold font-mono-tabular text-emerald-800">
                        {activeStats.todayPresentCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                      <p className="text-[11px] font-semibold text-slate-500">
                        {isOr ? 'OMR ସ୍କାନ୍' : 'OMR Scans'}
                      </p>
                      <p className="text-lg font-extrabold font-mono-tabular text-indigo-800">
                        {activeStats.omrEvaluatedCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                      <p className="text-[11px] font-semibold text-slate-500">
                        {isOr ? 'ମୁଖ୍ୟ ମୂଲ୍ୟାଙ୍କନ' : 'Subjective Evals'}
                      </p>
                      <p className="text-lg font-extrabold font-mono-tabular text-amber-800">
                        {activeStats.subjectiveEvaluatedCount}
                      </p>
                    </div>
                  </div>
                )}

                {/* Add / Edit Student Form */}
                <form
                  onSubmit={handleSaveStudent}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <UserPlus className="w-3.5 h-3.5 text-emerald-700" />
                      <span>
                        {editingStudentId
                          ? isOr
                            ? 'ଛାତ୍ର ତଥ୍ୟ ସଂଶୋଧନ'
                            : 'Edit Student'
                          : isOr
                            ? 'ଛାତ୍ର ଯୋଡ଼ନ୍ତୁ'
                            : 'Add Student'}
                      </span>
                    </p>
                    {editingStudentId && (
                      <button
                        type="button"
                        onClick={resetStudentForm}
                        className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {isOr ? 'ବାତିଲ୍' : 'Cancel edit'}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={rollInput}
                      onChange={(e) => setRollInput(e.target.value)}
                      placeholder={isOr ? 'ରୋଲ୍' : 'Roll'}
                      className="sm:col-span-2 rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
                    />
                    <input
                      type="text"
                      required
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder={isOr ? 'ଛାତ୍ରର ନାମ *' : 'Student Name *'}
                      className="sm:col-span-4 rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
                    />
                    <input
                      type="text"
                      value={guardianInput}
                      onChange={(e) => setGuardianInput(e.target.value)}
                      placeholder={isOr ? 'ଅଭିଭାବକ' : 'Guardian Name'}
                      className="sm:col-span-3 rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
                    />
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder={isOr ? 'ଫୋନ୍' : 'Phone'}
                      className="sm:col-span-3 rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={admissionInput}
                      onChange={(e) => setAdmissionInput(e.target.value)}
                      placeholder={isOr ? 'ଆଡମିସନ୍ ନଂ (ଇଚ୍ଛାଧୀନ)' : 'Admission No (optional)'}
                      className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold cursor-pointer"
                    >
                      {editingStudentId
                        ? isOr
                          ? 'ଅପଡେଟ୍ ଓ ସିଙ୍କ୍'
                          : 'Update & Sync'
                        : isOr
                          ? 'ସେଭ୍ ଓ ସିଙ୍କ୍'
                          : 'Save & Sync'}
                    </button>
                  </div>
                </form>

                {/* Unified Roster Table */}
                <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
                  {activeClass.students.length === 0 ? (
                    <p className="p-6 text-center text-xs text-slate-500">
                      {isOr
                        ? 'ଏହି ଶ୍ରେଣୀରେ କୌଣସି ଛାତ୍ର ନାହାଁନ୍ତି। ଉପରେ ଯୋଡ଼ନ୍ତୁ କିମ୍ବା Excel ଇମ୍ପୋର୍ଟ କରନ୍ତୁ।'
                        : 'No students enrolled yet. Add students above or import an Excel/CSV sheet.'}
                    </p>
                  ) : (
                    <div className="overflow-x-auto max-h-72 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                          <tr>
                            <th className="py-2 px-3 font-bold w-16">{isOr ? 'ରୋଲ୍' : 'Roll'}</th>
                            <th className="py-2 px-3 font-bold">{isOr ? 'ଛାତ୍ର ନାମ' : 'Student Name'}</th>
                            <th className="py-2 px-3 font-bold">{isOr ? 'ଅଭିଭାବକ' : 'Guardian'}</th>
                            <th className="py-2 px-3 font-bold">{isOr ? 'ଫୋନ୍' : 'Phone'}</th>
                            <th className="py-2 px-3 font-bold text-right w-28">{isOr ? 'କାର୍ଯ୍ୟ' : 'Actions'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeClass.students.map((stu) => (
                            <tr key={stu.id} className="hover:bg-slate-50">
                              <td className="py-2 px-3 font-mono-tabular font-bold text-slate-700">
                                {stu.rollNumber}
                              </td>
                              <td className="py-2 px-3 font-semibold text-slate-900">
                                {stu.name}
                              </td>
                              <td className="py-2 px-3 text-slate-600">
                                {stu.guardianName || '—'}
                              </td>
                              <td className="py-2 px-3 font-mono-tabular text-slate-600">
                                {stu.parentContact || '—'}
                              </td>
                              <td className="py-2 px-3 text-right space-x-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleEditStudent(stu)}
                                  className="text-[11px] font-semibold text-emerald-800 hover:underline cursor-pointer"
                                >
                                  {isOr ? 'ସଂଶୋଧନ' : 'Edit'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveStudent(stu.id)}
                                  className="text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                                >
                                  {isOr ? 'ହଟାନ୍ତୁ' : 'Remove'}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
