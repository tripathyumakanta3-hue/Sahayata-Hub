import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  FolderPlus,
  Pencil,
  Plus,
  Printer,
  ScanLine,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { Language, OmrClassSection, OmrRosterStudent, RollDigitCount } from '../../types';
import {
  downloadSampleRosterTemplate,
  formatClassSectionLabel,
  formatRollDigits,
  parsePastedRosterText,
  parseRosterSpreadsheetFile,
} from '../../utils/omrRosterStore';

interface ClassRosterManagerProps {
  lang: Language;
  rosters: OmrClassSection[];
  selectedClassId: string;
  onSelectClassId: (id: string) => void;
  onUpdateRosters: (next: OmrClassSection[]) => void;
  onJumpToGenerator?: (classId: string) => void;
  onJumpToScanner?: (classId: string) => void;
}

const ROLL_DIGIT_OPTIONS: RollDigitCount[] = [2, 3, 4, 5];

export const ClassRosterManager: React.FC<ClassRosterManagerProps> = ({
  lang,
  rosters,
  selectedClassId,
  onSelectClassId,
  onUpdateRosters,
  onJumpToGenerator,
  onJumpToScanner,
}) => {
  const isOr = lang === 'or';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Create class form
  const [showCreateClass, setShowCreateClass] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newSection, setNewSection] = useState('A');
  const [newAcademicYear, setNewAcademicYear] = useState('2025-26');
  const [newRollDigits, setNewRollDigits] = useState<RollDigitCount>(3);

  // Edit active class metadata
  const [editingClassMeta, setEditingClassMeta] = useState(false);
  const [editClassName, setEditClassName] = useState('');
  const [editSection, setEditSection] = useState('');
  const [editAcademicYear, setEditAcademicYear] = useState('');

  // Roster student controls
  const [searchQuery, setSearchQuery] = useState('');
  const [addRoll, setAddRoll] = useState('');
  const [addName, setAddName] = useState('');
  const [addParentContact, setAddParentContact] = useState('');
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [editStudentRoll, setEditStudentRoll] = useState('');
  const [editStudentName, setEditStudentName] = useState('');
  const [editStudentParentContact, setEditStudentParentContact] = useState('');

  // Import & paste feedback
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [statusMessage, setStatusMessage] = useState<{
    tone: 'emerald' | 'amber' | 'rose';
    text: string;
  } | null>(null);

  const activeClass = useMemo(
    () => rosters.find((c) => c.id === selectedClassId) || rosters[0] || null,
    [rosters, selectedClassId]
  );

  const filteredStudents = useMemo(() => {
    if (!activeClass) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = [...activeClass.students].sort((a, b) =>
      a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true })
    );
    if (!q) return list;
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.rollNumber.toLowerCase().includes(q) ||
        (s.parentContact || '').toLowerCase().includes(q)
    );
  }, [activeClass, searchQuery]);

  const mutateActiveClass = (updater: (cls: OmrClassSection) => OmrClassSection) => {
    if (!activeClass) return;
    const now = new Date().toISOString();
    const next = rosters.map((c) =>
      c.id === activeClass.id ? { ...updater(c), updatedAt: now } : c
    );
    onUpdateRosters(next);
  };

  const handleCreateClass = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newClassName.trim();
    const cleanSec = newSection.trim().toUpperCase() || 'A';
    if (!cleanName) {
      setStatusMessage({
        tone: 'rose',
        text: isOr ? 'ଦୟାକରି ଶ୍ରେଣୀର ନାମ ଦିଅନ୍ତୁ।' : 'Please enter a Class name (e.g., Class 10).',
      });
      return;
    }

    const now = new Date().toISOString();
    const created: OmrClassSection = {
      id: `cls-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      className: cleanName,
      section: cleanSec,
      academicYear: newAcademicYear.trim() || '2025-26',
      rollDigits: newRollDigits,
      students: [],
      createdAt: now,
      updatedAt: now,
    };

    onUpdateRosters([...rosters, created]);
    onSelectClassId(created.id);
    setNewClassName('');
    setNewSection('A');
    setShowCreateClass(false);
    setStatusMessage({
      tone: 'emerald',
      text: isOr
        ? `${formatClassSectionLabel(created)} ସଫଳତାର ସହ ତିଆରି ହେଲା।`
        : `Created ${formatClassSectionLabel(created)}. You can now upload an Excel roster or add students.`,
    });
  };

  const handleDeleteClass = (cls: OmrClassSection) => {
    const remaining = rosters.filter((c) => c.id !== cls.id);
    onUpdateRosters(remaining);
    if (remaining.length > 0 && selectedClassId === cls.id) {
      onSelectClassId(remaining[0].id);
    }
    setStatusMessage({
      tone: 'amber',
      text: isOr
        ? `${formatClassSectionLabel(cls)} ବିଲୋପ କରାଗଲା।`
        : `Removed ${formatClassSectionLabel(cls)}.`,
    });
  };

  const startEditClassMeta = () => {
    if (!activeClass) return;
    setEditClassName(activeClass.className);
    setEditSection(activeClass.section);
    setEditAcademicYear(activeClass.academicYear || '');
    setEditingClassMeta(true);
  };

  const saveEditClassMeta = () => {
    if (!activeClass || !editClassName.trim()) return;
    mutateActiveClass((cls) => ({
      ...cls,
      className: editClassName.trim(),
      section: editSection.trim().toUpperCase() || cls.section,
      academicYear: editAcademicYear.trim() || cls.academicYear,
    }));
    setEditingClassMeta(false);
  };

  const handleChangeClassRollDigits = (digits: RollDigitCount) => {
    if (!activeClass) return;
    mutateActiveClass((cls) => ({
      ...cls,
      rollDigits: digits,
      students: cls.students.map((s) => ({
        ...s,
        rollNumber: formatRollDigits(s.rollNumber, digits),
      })),
    }));
    setStatusMessage({
      tone: 'emerald',
      text: isOr
        ? `ରୋଲ୍ ନମ୍ବର ${digits}-ଅଙ୍କକୁ ଅପଡେଟ୍ ହେଲା।`
        : `Updated roll format to ${digits} digits across ${activeClass.students.length} students.`,
    });
  };

  const handleAddStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass) return;
    const cleanName = addName.trim();
    const cleanRollRaw = addRoll.replace(/\D/g, '');
    if (!cleanName || !cleanRollRaw) {
      setStatusMessage({
        tone: 'rose',
        text: isOr
          ? 'ଉଭୟ ରୋଲ୍ ନମ୍ବର (ଅଙ୍କ) ଏବଂ ଛାତ୍ରଙ୍କ ନାମ ଦିଅନ୍ତୁ।'
          : 'Enter both a numeric Roll Number and Student Name.',
      });
      return;
    }

    const formattedRoll = formatRollDigits(cleanRollRaw, activeClass.rollDigits);
    const exists = activeClass.students.some((s) => s.rollNumber === formattedRoll);
    if (exists) {
      setStatusMessage({
        tone: 'amber',
        text: isOr
          ? `ରୋଲ୍ ନଂ ${formattedRoll} ପୂର୍ବରୁ ଅଛି।`
          : `Roll No. ${formattedRoll} already exists in ${formatClassSectionLabel(activeClass)}.`,
      });
      return;
    }

    const cleanContact = addParentContact.trim().slice(0, 24);
    const student: OmrRosterStudent = {
      id: `stu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      rollNumber: formattedRoll,
      name: cleanName,
      ...(cleanContact ? { parentContact: cleanContact } : {}),
    };

    mutateActiveClass((cls) => ({
      ...cls,
      students: [...cls.students, student],
    }));
    setAddRoll('');
    setAddName('');
    setAddParentContact('');
    setStatusMessage({
      tone: 'emerald',
      text: isOr
        ? `${cleanName} (ରୋଲ୍ ${formattedRoll}) ଯୋଗ ହେଲା।`
        : `Added ${cleanName} (Roll ${formattedRoll}) — synced across Track Student, OMR & Subjective.`,
    });
  };

  const handleSaveStudentEdit = () => {
    if (!activeClass || !editingStudentId) return;
    const cleanName = editStudentName.trim();
    const cleanRollRaw = editStudentRoll.replace(/\D/g, '');
    if (!cleanName || !cleanRollRaw) return;
    const formattedRoll = formatRollDigits(cleanRollRaw, activeClass.rollDigits);
    const cleanContact = editStudentParentContact.trim().slice(0, 24);

    mutateActiveClass((cls) => ({
      ...cls,
      students: cls.students.map((s) =>
        s.id === editingStudentId
          ? {
              ...s,
              rollNumber: formattedRoll,
              name: cleanName,
              parentContact: cleanContact || undefined,
            }
          : s
      ),
    }));
    setEditingStudentId(null);
  };

  const handleDeleteStudent = (studentId: string) => {
    mutateActiveClass((cls) => ({
      ...cls,
      students: cls.students.filter((s) => s.id !== studentId),
    }));
  };

  const applyImportedStudents = (incoming: OmrRosterStudent[], sourceLabel: string) => {
    if (!activeClass) return;
    if (incoming.length === 0) {
      setStatusMessage({
        tone: 'rose',
        text: isOr
          ? 'କୌଣସି ବୈଧ ଛାତ୍ର ତଥ୍ୟ ମିଳିଲା ନାହିଁ। Roll Number ଏବଂ Student Name ସ୍ତମ୍ଭ ଯାଞ୍ଚ କରନ୍ତୁ।'
          : 'No valid student rows found. Ensure columns contain Roll Number and Student Name.',
      });
      return;
    }

    mutateActiveClass((cls) => {
      if (importMode === 'replace') {
        return { ...cls, students: incoming };
      }
      const byRoll = new Map(cls.students.map((s) => [s.rollNumber, s]));
      for (const stu of incoming) {
        byRoll.set(stu.rollNumber, stu);
      }
      return { ...cls, students: Array.from(byRoll.values()) };
    });

    setStatusMessage({
      tone: 'emerald',
      text: isOr
        ? `${sourceLabel} ରୁ ${incoming.length} ଜଣ ଛାତ୍ର ସଫଳତାର ସହ ଆମଦାନୀ ହେଲା।`
        : `Imported ${incoming.length} students from ${sourceLabel} (${
            importMode === 'replace' ? 'replaced roster' : 'merged by Roll No.'
          }).`,
    });
  };

  const handleSpreadsheetUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeClass) return;
    try {
      const parsed = await parseRosterSpreadsheetFile(file, activeClass.rollDigits);
      applyImportedStudents(parsed.students, file.name);
    } catch {
      setStatusMessage({
        tone: 'rose',
        text: isOr
          ? 'ଫାଇଲ୍ ପଢ଼ିବାରେ ତ୍ରୁଟି ହେଲା। Excel (.xlsx) କିମ୍ବା CSV ଫାଇଲ୍ ବ୍ୟବହାର କରନ୍ତୁ।'
          : 'Could not read spreadsheet. Please upload a valid .xlsx, .xls, or .csv file.',
      });
    }
  };

  const handlePasteImport = () => {
    if (!activeClass) return;
    const parsed = parsePastedRosterText(pasteText, activeClass.rollDigits);
    applyImportedStudents(parsed, 'pasted text');
    if (parsed.length > 0) {
      setPasteText('');
      setShowPasteBox(false);
    }
  };

  return (
    <div className="space-y-4">
      {statusMessage && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            statusMessage.tone === 'emerald'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : statusMessage.tone === 'amber'
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="rounded-lg p-1 hover:bg-black/5"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left column: Saved Classes & Sections */}
        <section className="space-y-3 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {isOr ? 'ଶ୍ରେଣୀ ଏବଂ ବିଭାଗ' : 'Classes & Sections'}
                </h3>
                <p className="text-xs text-slate-500">
                  {isOr
                    ? `${rosters.length} ଟି ସଞ୍ଚିତ ତାଲିକା`
                    : `${rosters.length} saved class rosters`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateClass((prev) => !prev)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-slate-800 active:scale-[0.98]"
              >
                <FolderPlus className="h-4 w-4" />
                {isOr ? 'ନୂଆ ଶ୍ରେଣୀ' : 'New Class'}
              </button>
            </div>

            {showCreateClass && (
              <form
                onSubmit={handleCreateClass}
                className="mb-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3"
              >
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      {isOr ? 'ଶ୍ରେଣୀ' : 'Class Name'}
                    </label>
                    <input
                      type="text"
                      value={newClassName}
                      onChange={(e) => setNewClassName(e.target.value)}
                      placeholder="Class 10"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      {isOr ? 'ବିଭାଗ' : 'Section'}
                    </label>
                    <input
                      type="text"
                      value={newSection}
                      onChange={(e) => setNewSection(e.target.value)}
                      placeholder="A"
                      maxLength={8}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold uppercase text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      {isOr ? 'ଶିକ୍ଷାବର୍ଷ' : 'Academic Year'}
                    </label>
                    <input
                      type="text"
                      value={newAcademicYear}
                      onChange={(e) => setNewAcademicYear(e.target.value)}
                      placeholder="2025-26"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      {isOr ? 'ରୋଲ୍ ଅଙ୍କ' : 'Roll Digits'}
                    </label>
                    <select
                      value={newRollDigits}
                      onChange={(e) =>
                        setNewRollDigits(Number(e.target.value) as RollDigitCount)
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      {ROLL_DIGIT_OPTIONS.map((d) => (
                        <option key={d} value={d}>
                          {d} Digits ({'0'.repeat(d)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateClass(false)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                  >
                    {isOr ? 'ସେଭ୍ କରନ୍ତୁ' : 'Create Class'}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              {rosters.map((cls) => {
                const isSelected = activeClass?.id === cls.id;
                return (
                  <div
                    key={cls.id}
                    onClick={() => onSelectClassId(cls.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectClassId(cls.id);
                      }
                    }}
                    className={`group flex cursor-pointer items-center justify-between rounded-xl border p-3 transition ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/70 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {formatClassSectionLabel(cls)}
                      </p>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-600">
                        <span className="font-mono-tabular font-semibold">
                          {cls.students.length} {isOr ? 'ଛାତ୍ର' : 'students'}
                        </span>
                        <span className="text-slate-300">•</span>
                        <span className="font-mono-tabular font-semibold text-emerald-700">
                          {cls.rollDigits}-Digit Roll
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteClass(cls);
                      }}
                      title={isOr ? 'ଶ୍ରେଣୀ ବିଲୋପ କରନ୍ତୁ' : 'Delete Class'}
                      className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}

              {rosters.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                  {isOr
                    ? 'କୌଣସି ଶ୍ରେଣୀ ନାହିଁ। ଆରମ୍ଭ କରିବାକୁ "ନୂଆ ଶ୍ରେଣୀ" କ୍ଲିକ୍ କରନ୍ତୁ।'
                    : 'No classes yet. Click "New Class" to create your first class & section.'}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Right column: Active Class Student Roster & Import */}
        <section className="lg:col-span-8">
          {activeClass ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              {/* Active Class Header */}
              <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  {editingClassMeta ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={editClassName}
                        onChange={(e) => setEditClassName(e.target.value)}
                        className="w-36 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-bold text-slate-900"
                        placeholder="Class"
                      />
                      <input
                        type="text"
                        value={editSection}
                        onChange={(e) => setEditSection(e.target.value)}
                        className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-bold uppercase text-slate-900"
                        placeholder="Sec"
                      />
                      <input
                        type="text"
                        value={editAcademicYear}
                        onChange={(e) => setEditAcademicYear(e.target.value)}
                        className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-700"
                        placeholder="2025-26"
                      />
                      <button
                        type="button"
                        onClick={saveEditClassMeta}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Check className="h-3.5 w-3.5" /> Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingClassMeta(false)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-600"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-extrabold text-slate-900">
                        {formatClassSectionLabel(activeClass)}
                      </h3>
                      <button
                        type="button"
                        onClick={startEditClassMeta}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        title="Edit Class & Section"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Users className="h-3.5 w-3.5 text-emerald-700" />
                      <span className="font-mono-tabular">{activeClass.students.length}</span>{' '}
                      {isOr ? 'ଜଣ ପଞ୍ଜୀକୃତ ଛାତ୍ର' : 'enrolled students'}
                    </span>
                    {activeClass.academicYear && (
                      <span className="font-mono-tabular">AY {activeClass.academicYear}</span>
                    )}
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-500">
                        {isOr ? 'ରୋଲ୍ ଅଙ୍କ:' : 'Roll Grid:'}
                      </span>
                      {ROLL_DIGIT_OPTIONS.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => handleChangeClassRollDigits(d)}
                          className={`rounded-md px-2 py-0.5 font-mono-tabular text-xs font-bold transition ${
                            activeClass.rollDigits === d
                              ? 'bg-slate-900 text-white'
                              : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {d}D
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Quick Cross-Tab Workflows */}
                {(onJumpToGenerator || onJumpToScanner) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {onJumpToGenerator && (
                      <button
                        type="button"
                        onClick={() => onJumpToGenerator(activeClass.id)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 active:scale-[0.98]"
                      >
                        <Printer className="h-4 w-4" />
                        {isOr ? 'ପୂର୍ବ-ପୂରିତ OMR ପ୍ରିଣ୍ଟ' : 'Print Pre-filled OMRs'}
                      </button>
                    )}
                    {onJumpToScanner && (
                      <button
                        type="button"
                        onClick={() => onJumpToScanner(activeClass.id)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-50 active:scale-[0.98]"
                      >
                        <ScanLine className="h-4 w-4 text-emerald-700" />
                        {isOr ? 'ଏହି ଶ୍ରେଣୀ ସ୍କାନ୍' : 'Scan This Class'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Roster Import Action Bar */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleSpreadsheetUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {isOr ? 'Excel / CSV ଅପଲୋଡ୍' : 'Upload Excel / CSV'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPasteBox((v) => !v)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                    {isOr ? 'ତାଲିକା ପେଷ୍ଟ କରନ୍ତୁ' : 'Quick Paste Roster'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadSampleRosterTemplate(
                        activeClass.className,
                        activeClass.section,
                        activeClass.rollDigits
                      )
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {isOr ? 'ନମୁନା Excel' : 'Sample Excel'}
                  </button>
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="font-semibold text-slate-500">Import:</span>
                  <button
                    type="button"
                    onClick={() => setImportMode('merge')}
                    className={`rounded-md px-2.5 py-1 font-bold ${
                      importMode === 'merge'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    Merge
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('replace')}
                    className={`rounded-md px-2.5 py-1 font-bold ${
                      importMode === 'replace'
                        ? 'bg-rose-600 text-white'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    Replace
                  </button>
                </div>
              </div>

              {/* Paste Roster Drawer */}
              {showPasteBox && (
                <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                  <p className="mb-1.5 text-xs font-bold text-slate-800">
                    {isOr
                      ? 'ପ୍ରତି ଧାଡ଼ିରେ "Roll, Name, Parent Contact" ପେଷ୍ଟ କରନ୍ତୁ (ଉଦାହରଣ: 01, Ananya Mohanty, +91 94370 11001)'
                      : 'Paste one student per line as "Roll No., Student Name, Parent Contact" (or tab-separated from Excel):'}
                  </p>
                  <textarea
                    rows={4}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder={`01, Ananya Mohanty, +91 94370 11001\n02, Subham Panda, +91 94370 11002\n03, Lipsa Behera, +91 94370 11003`}
                    className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                  <div className="mt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPasteBox(false)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handlePasteImport}
                      className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      Import Pasted Rows
                    </button>
                  </div>
                </div>
              )}

              {/* Add Single Student + Search Row */}
              <div className="mt-4 space-y-2.5">
                <form onSubmit={handleAddStudent} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={addRoll}
                    onChange={(e) => setAddRoll(e.target.value.replace(/\D/g, '').slice(0, activeClass.rollDigits))}
                    placeholder={`Roll (${'0'.repeat(activeClass.rollDigits)})`}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono-tabular text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none sm:col-span-2"
                  />
                  <input
                    type="text"
                    value={addName}
                    onChange={(e) => setAddName(e.target.value)}
                    placeholder={isOr ? 'ଛାତ୍ରଙ୍କ ପୂର୍ଣ୍ଣ ନାମ' : 'Student Full Name'}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none sm:col-span-5"
                  />
                  <input
                    type="tel"
                    value={addParentContact}
                    onChange={(e) => setAddParentContact(e.target.value)}
                    placeholder={isOr ? 'ଅଭିଭାବକ ଫୋନ୍ (+91...)' : 'Parent Contact (+91...)'}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono-tabular text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none sm:col-span-3"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 sm:col-span-2"
                  >
                    <Plus className="h-4 w-4" />
                    {isOr ? 'ଯୋଗ' : 'Add'}
                  </button>
                </form>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={isOr ? 'ନାମ, ରୋଲ୍ କିମ୍ବା ଫୋନ୍ ଖୋଜନ୍ତୁ...' : 'Search by name, roll number, or parent contact...'}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Student Roster Table */}
              <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                <div className="max-h-[400px] overflow-y-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="sticky top-0 z-10 bg-slate-100 text-xs font-bold uppercase tracking-wide text-slate-600">
                      <tr>
                        <th className="w-24 px-3 py-2.5">{isOr ? 'ରୋଲ୍ ନଂ' : 'Roll No.'}</th>
                        <th className="px-3 py-2.5">{isOr ? 'ଛାତ୍ରଙ୍କ ନାମ' : 'Student Name'}</th>
                        <th className="w-44 px-3 py-2.5">{isOr ? 'ଅଭିଭାବକ ଫୋନ୍' : 'Parent Contact'}</th>
                        <th className="w-24 px-3 py-2.5 text-right">{isOr ? 'କାର୍ଯ୍ୟ' : 'Actions'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredStudents.map((stu) => {
                        const isEditing = editingStudentId === stu.id;
                        return (
                          <tr key={stu.id} className="hover:bg-slate-50/80">
                            <td className="px-3 py-2.5 font-mono-tabular font-bold text-slate-900">
                              {isEditing ? (
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={editStudentRoll}
                                  onChange={(e) =>
                                    setEditStudentRoll(
                                      e.target.value.replace(/\D/g, '').slice(0, activeClass.rollDigits)
                                    )
                                  }
                                  className="w-20 rounded-md border border-emerald-500 px-2 py-1 font-mono-tabular text-xs font-bold"
                                />
                              ) : (
                                formatRollDigits(stu.rollNumber, activeClass.rollDigits)
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-semibold text-slate-800">
                              {isEditing ? (
                                <input
                                  type="text"
                                  value={editStudentName}
                                  onChange={(e) => setEditStudentName(e.target.value)}
                                  className="w-full rounded-md border border-emerald-500 px-2 py-1 text-sm font-semibold"
                                />
                              ) : (
                                stu.name
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono-tabular text-xs text-slate-600">
                              {isEditing ? (
                                <input
                                  type="tel"
                                  value={editStudentParentContact}
                                  onChange={(e) => setEditStudentParentContact(e.target.value)}
                                  placeholder="+91 94370..."
                                  className="w-full rounded-md border border-emerald-500 px-2 py-1 font-mono-tabular text-xs font-medium text-slate-900"
                                />
                              ) : (
                                stu.parentContact || (
                                  <span className="text-slate-400">—</span>
                                )
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              {isEditing ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={handleSaveStudentEdit}
                                    className="rounded-md bg-emerald-700 p-1.5 text-white"
                                    title="Save"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingStudentId(null)}
                                    className="rounded-md border border-slate-300 p-1.5 text-slate-600"
                                    title="Cancel"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingStudentId(stu.id);
                                      setEditStudentRoll(stu.rollNumber);
                                      setEditStudentName(stu.name);
                                      setEditStudentParentContact(stu.parentContact || '');
                                    }}
                                    className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                    title="Edit student"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteStudent(stu.id)}
                                    className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                    title="Remove student"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredStudents.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-500">
                            {activeClass.students.length === 0
                              ? isOr
                                ? 'ଏହି ଶ୍ରେଣୀରେ କୌଣସି ଛାତ୍ର ନାହାନ୍ତି। Excel ଅପଲୋଡ୍ କରନ୍ତୁ କିମ୍ବା ଉପରେ ନାମ ଯୋଗ କରନ୍ତୁ।'
                                : 'No students in this roster yet. Upload an Excel/CSV sheet or add students above.'
                              : isOr
                              ? 'ଖୋଜିବା ଅନୁସାରେ କୌଣସି ଛାତ୍ର ମିଳିଲେ ନାହିଁ।'
                              : 'No students match your search query.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
              {isOr
                ? 'ବ୍ୟବସ୍ଥାପନା ଆରମ୍ଭ କରିବାକୁ ବାମ ପାର୍ଶ୍ୱରେ ଏକ ଶ୍ରେଣୀ ତିଆରି କରନ୍ତୁ।'
                : 'Create a class & section on the left to manage student rosters.'}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
