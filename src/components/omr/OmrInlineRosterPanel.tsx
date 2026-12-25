import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  Save,
  Trash2,
  Users,
  ArrowUpDown,
} from 'lucide-react';
import type { Language, OmrClassSection, OmrRosterStudent } from '../../types';
import { sortRosterStudents } from '../../utils/schoolTenantFirestore';

interface OmrInlineRosterPanelProps {
  lang: Language;
  activeClass: OmrClassSection;
  onSaveClassStudents: (classId: string, nextStudents: OmrRosterStudent[]) => void;
  onOpenMasterSetup?: () => void;
}

interface EditableStudentRow {
  id: string;
  rollNumber: string;
  name: string;
  uid?: string;
  userId?: string;
  schoolId?: string;
  guardianName?: string;
  parentContact?: string;
  admissionNo?: string;
}

function toEditableRows(students: OmrRosterStudent[]): EditableStudentRow[] {
  return sortRosterStudents(students).map((s) => ({
    id: s.id,
    rollNumber: String(s.rollNumber ?? ''),
    name: String(s.name ?? ''),
    uid: s.uid,
    userId: s.userId,
    schoolId: s.schoolId,
    guardianName: s.guardianName,
    parentContact: s.parentContact,
    admissionNo: s.admissionNo,
  }));
}

export const OmrInlineRosterPanel: React.FC<OmrInlineRosterPanelProps> = ({
  lang,
  activeClass,
  onSaveClassStudents,
  onOpenMasterSetup,
}) => {
  const isOr = lang === 'or';
  const [rows, setRows] = useState<EditableStudentRow[]>(() =>
    toEditableRows(activeClass.students)
  );
  const [isDirty, setIsDirty] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [newRoll, setNewRoll] = useState('');
  const [newName, setNewName] = useState('');

  // Keep editable rows strictly synced when teacher switches class or cloud updates arrive (when clean)
  useEffect(() => {
    setRows(toEditableRows(activeClass.students));
    setIsDirty(false);
    setSavedNotice(null);
    const maxRoll = activeClass.students.reduce((max, s) => {
      const n = parseInt(String(s.rollNumber || '').replace(/\D/g, ''), 10);
      return Number.isFinite(n) && n > max ? n : max;
    }, 0);
    setNewRoll(String(maxRoll + 1));
    setNewName('');
  }, [activeClass.id, activeClass.updatedAt, activeClass.students]);

  const classLabel = activeClass.section
    ? `${activeClass.className} - ${activeClass.section}`
    : activeClass.className;

  const handleFieldChange = (
    studentId: string,
    field: 'rollNumber' | 'name',
    value: string
  ) => {
    setRows((prev) =>
      prev.map((row) => (row.id === studentId ? { ...row, [field]: value } : row))
    );
    setIsDirty(true);
    setSavedNotice(null);
  };

  const handleSortByRoll = () => {
    setRows((prev) =>
      sortRosterStudents(
        prev.map((r) => ({
          ...r,
          rollNumber: r.rollNumber.trim(),
          name: r.name,
        }))
      )
    );
  };

  const handleAddStudent = () => {
    const cleanName = newName.trim();
    if (!cleanName) return;
    const cleanRoll = newRoll.trim() || String(rows.length + 1);
    const created: EditableStudentRow = {
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      rollNumber: cleanRoll,
      name: cleanName,
      schoolId: activeClass.schoolId,
    };
    const nextRows = sortRosterStudents([...rows, created]);
    setRows(nextRows);
    setNewName('');
    const maxRoll = nextRows.reduce((max, s) => {
      const n = parseInt(String(s.rollNumber || '').replace(/\D/g, ''), 10);
      return Number.isFinite(n) && n > max ? n : max;
    }, 0);
    setNewRoll(String(maxRoll + 1));
    setIsDirty(true);
    setSavedNotice(null);
  };

  const handleRemoveStudent = (studentId: string) => {
    setRows((prev) => prev.filter((r) => r.id !== studentId));
    setIsDirty(true);
    setSavedNotice(null);
  };

  const handleSave = () => {
    const cleaned: OmrRosterStudent[] = sortRosterStudents(
      rows
        .map((r) => ({
          id: r.id,
          rollNumber: r.rollNumber.trim(),
          name: r.name.trim(),
          uid: r.uid,
          userId: r.userId,
          schoolId: r.schoolId ?? activeClass.schoolId,
          guardianName: r.guardianName,
          parentContact: r.parentContact,
          admissionNo: r.admissionNo,
        }))
        .filter((s) => s.name.length > 0)
    );

    onSaveClassStudents(activeClass.id, cleaned);
    setRows(toEditableRows(cleaned));
    setIsDirty(false);
    setSavedNotice(
      isOr
        ? `${cleaned.length} ଜଣ ଛାତ୍ରଙ୍କ ତାଲିକା ସେଭ୍ ହୋଇ ସବୁ ମଡ୍ୟୁଲ୍‌ରେ ଅପଡେଟ୍ ହେଲା।`
        : `Saved ${cleaned.length} students — updated across School Setup and all modules.`
    );
  };

  return (
    <div className="mx-4 sm:mx-6 mb-4 rounded-xl border-2 border-indigo-200 bg-indigo-50/40 overflow-hidden">
      <div className="px-3.5 py-2.5 bg-indigo-900 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Users className="w-4 h-4 text-indigo-200 shrink-0" />
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-extrabold truncate">
              {isOr
                ? `ଶ୍ରେଣୀ ତାଲିକା (${classLabel}) — ${rows.length} ଜଣ ଛାତ୍ର`
                : `Linked Class Roster (${classLabel}) — ${rows.length} Students`}
            </h4>
            <p className="text-[11px] text-indigo-200 truncate">
              {isOr
                ? 'ରୋଲ୍ ନମ୍ବର କ୍ରମରେ ସଜ୍ଜିତ (1, 2, 3...) — ନାମ ଓ ରୋଲ୍ ନମ୍ବର ଏଠାରେ ସମ୍ପାଦନ କରି ସେଭ୍ କରନ୍ତୁ।'
                : 'Sorted strictly by roll number (1, 2, 3...) — edit names or roll numbers and save back to Master Roster.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleSortByRoll}
            className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
          >
            <ArrowUpDown className="w-3 h-3 shrink-0" />
            <span>{isOr ? 'କ୍ରମ ସଜାନ୍ତୁ' : 'Sort Roll'}</span>
          </button>
          {onOpenMasterSetup && (
            <button
              type="button"
              onClick={onOpenMasterSetup}
              className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
            >
              <span>{isOr ? 'ମାଷ୍ଟର ରୋଷ୍ଟର୍' : 'School Setup'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold cursor-pointer transition ${
              isDirty
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-xs'
                : 'bg-white/15 text-indigo-200 cursor-not-allowed opacity-70'
            }`}
          >
            <Save className="w-3.5 h-3.5 shrink-0" />
            <span>{isOr ? 'ତାଲିକା ସେଭ୍ କରନ୍ତୁ' : 'Save Roster'}</span>
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="px-3.5 py-2 bg-emerald-50 border-b border-emerald-200 flex items-center gap-2 text-xs font-bold text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="p-3 space-y-2.5">
        {rows.length === 0 ? (
          <p className="text-xs text-slate-600 bg-white rounded-lg border border-dashed border-slate-300 px-3 py-3 text-center">
            {isOr
              ? 'ଏହି ଶ୍ରେଣୀରେ କୌଣସି ଛାତ୍ର ନାହାନ୍ତି। ତଳେ ରୋଲ୍ ନମ୍ବର ଓ ନାମ ଲେଖି ଯୋଗ କରନ୍ତୁ।'
              : 'No students in this class yet. Add students below or import them in School Setup.'}
          </p>
        ) : (
          <div className="max-h-[260px] overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
            <div className="grid grid-cols-12 gap-2 px-2.5 py-1.5 bg-slate-100 text-[11px] font-bold text-slate-600 sticky top-0 z-10">
              <div className="col-span-3 sm:col-span-2">{isOr ? 'ରୋଲ୍ ନଂ' : 'Roll No.'}</div>
              <div className="col-span-7 sm:col-span-9">{isOr ? 'ଛାତ୍ରଙ୍କ ନାମ' : 'Student Name'}</div>
              <div className="col-span-2 sm:col-span-1 text-right">{isOr ? 'ହଟାନ୍ତୁ' : 'Del'}</div>
            </div>
            {rows.map((row) => (
              <div
                key={row.id}
                className="grid grid-cols-12 items-center gap-2 px-2.5 py-1.5 hover:bg-slate-50"
              >
                <div className="col-span-3 sm:col-span-2">
                  <input
                    type="text"
                    value={row.rollNumber}
                    aria-label={`Roll number for ${row.name || 'student'}`}
                    onChange={(e) =>
                      handleFieldChange(row.id, 'rollNumber', e.target.value)
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-mono tabular-nums font-bold text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div className="col-span-7 sm:col-span-9">
                  <input
                    type="text"
                    value={row.name}
                    aria-label={`Student name for roll ${row.rollNumber}`}
                    onChange={(e) =>
                      handleFieldChange(row.id, 'name', e.target.value)
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1 text-right">
                  <button
                    type="button"
                    aria-label={`Remove ${row.name || 'student'}`}
                    onClick={() => handleRemoveStudent(row.id)}
                    className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Quick Add Student row */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1">
          <input
            type="text"
            value={newRoll}
            onChange={(e) => setNewRoll(e.target.value)}
            placeholder={isOr ? 'ରୋଲ୍' : 'Roll'}
            aria-label={isOr ? 'ନୂଆ ଛାତ୍ର ରୋଲ୍ ନମ୍ବର' : 'New student roll number'}
            className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono font-bold text-slate-900 focus:border-indigo-600 focus:outline-none"
          />
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddStudent();
              }
            }}
            placeholder={
              isOr ? 'ନୂଆ ଛାତ୍ରଙ୍କ ନାମ ଲେଖନ୍ତୁ...' : 'Add student name...'
            }
            aria-label={isOr ? 'ନୂଆ ଛାତ୍ରଙ୍କ ନାମ' : 'New student name'}
            className="flex-1 min-w-[160px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-indigo-600 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddStudent}
            disabled={!newName.trim()}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-500 text-white px-3 py-1.5 text-xs font-bold cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isOr ? 'ଯୋଗ କରନ୍ତୁ' : 'Add'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
