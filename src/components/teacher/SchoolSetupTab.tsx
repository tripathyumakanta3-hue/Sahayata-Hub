import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Cloud,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Language, OmrClassSection, OmrRosterStudent } from '../../types';
import { parseRosterSpreadsheetFile } from '../../utils/omrRosterStore';
import {
  AVAILABLE_SUB_SECTIONS,
  DEFAULT_ENABLED_SCHOOL_SECTIONS,
  SCHOOL_PROFILE_UPDATED_EVENT,
  SCHOOL_SECTIONS,
  buildClassesForSectionsAndSubSections,
  getClassEcosystemStats,
  inferSchoolSectionFromClassName,
  loadMasterSchoolProfile,
  normalizeClassId,
  normalizeSchoolSectionsMap,
  normalizeSubSections,
  saveMasterSchoolProfile,
  type MasterSchoolProfile,
  type SchoolSectionId,
} from '../../utils/schoolMasterSync';
import { useAuthRbac } from '../../context/AuthRbacContext';
import { useSharedClassRosters } from '../../contexts/SharedClassRosterContext';
import {
  isValidUdiseCode,
  saveSharedSchoolSectionsConfig,
  updateSharedSchoolProfile,
} from '../../utils/schoolTenantFirestore';

interface SchoolSetupTabProps {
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

const SYNC_MODULES = [
  { id: 'attendance', en: 'Online Attendance', or: 'ଅନଲାଇନ୍ ଉପସ୍ଥାନ' },
  { id: 'mdm', en: 'MDM', or: 'MDM' },
  { id: 'omr', en: 'OMR Scanning', or: 'OMR ସ୍କାନିଂ' },
  { id: 'subjective', en: 'Subjective Evaluation', or: 'ଲିଖିତ ମୂଲ୍ୟାଙ୍କନ' },
  { id: 'reportcard', en: 'Progress Card', or: 'ପ୍ରଗତି ପତ୍ର' },
];

export function SchoolSetupTab({ lang }: SchoolSetupTabProps) {
  const isOr = lang === 'or';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const profileDebounceRef = useRef<number | null>(null);

  const { schoolUdiseCode, schoolStaff } = useAuthRbac();
  const { rosters, updateRosters, cloudClassesLoaded } = useSharedClassRosters();

  const [schoolProfile, setSchoolProfile] = useState<MasterSchoolProfile>(() =>
    loadMasterSchoolProfile()
  );
  const [selectedClassId, setSelectedClassId] = useState<string>(
    () => rosters[0]?.id ?? ''
  );
  const [selectedSections, setSelectedSections] = useState<Record<SchoolSectionId, boolean>>(() => {
    const profile = loadMasterSchoolProfile();
    if (rosters.length > 0) {
      const derived = normalizeSchoolSectionsMap({});
      for (const cls of rosters) {
        derived[inferSchoolSectionFromClassName(cls.className)] = true;
      }
      return derived;
    }
    return profile.enabledSchoolSections
      ? normalizeSchoolSectionsMap(profile.enabledSchoolSections)
      : { ...DEFAULT_ENABLED_SCHOOL_SECTIONS };
  });
  const [selectedSubSections, setSelectedSubSections] = useState<string[]>(() =>
    normalizeSubSections(loadMasterSchoolProfile().subSections)
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState('');

  // Add / Edit class form
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [newClassName, setNewClassName] = useState('Class 10');
  const [newSection, setNewSection] = useState('A');
  const [newAcademicYear, setNewAcademicYear] = useState(
    () => loadMasterSchoolProfile().academicYear || '2026-27'
  );

  // Add / Edit student form
  const [rollInput, setRollInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [guardianInput, setGuardianInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [admissionInput, setAdmissionInput] = useState('');
  const [editingStudentId, setEditingStudentId] = useState<string | undefined>(undefined);

  const flashNotice = useCallback((msg: string) => {
    setError(null);
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Keep selectedClassId pointing at an existing class whenever rosters update in real time
  useEffect(() => {
    setSelectedClassId((prev) => {
      if (rosters.some((c) => c.id === prev)) return prev;
      return rosters[0]?.id ?? '';
    });
  }, [rosters]);

  // Listen for live remote school profile & section config updates from other teachers
  useEffect(() => {
    const onProfileEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<MasterSchoolProfile>).detail ?? loadMasterSchoolProfile();
      setSchoolProfile(detail);
      if (detail.enabledSchoolSections) {
        setSelectedSections(normalizeSchoolSectionsMap(detail.enabledSchoolSections));
      }
      if (detail.subSections) {
        setSelectedSubSections(normalizeSubSections(detail.subSections));
      }
    };
    window.addEventListener(SCHOOL_PROFILE_UPDATED_EVENT, onProfileEvent);
    return () => window.removeEventListener(SCHOOL_PROFILE_UPDATED_EVENT, onProfileEvent);
  }, []);

  useEffect(() => {
    return () => {
      if (profileDebounceRef.current) {
        window.clearTimeout(profileDebounceRef.current);
      }
    };
  }, []);

  const updateSchoolField = (
    field: keyof Omit<MasterSchoolProfile, 'updatedAt'>,
    value: string
  ) => {
    setSchoolProfile((prev) => {
      const next: MasterSchoolProfile = {
        ...prev,
        [field]: value,
        udiseCode: schoolUdiseCode || prev.udiseCode,
      };
      saveMasterSchoolProfile(
        {
          schoolName: next.schoolName,
          schoolNameOr: next.schoolNameOr,
          udiseCode: next.udiseCode,
          academicYear: next.academicYear,
        },
        'school-setup'
      );

      if (isValidUdiseCode(schoolUdiseCode)) {
        if (profileDebounceRef.current) {
          window.clearTimeout(profileDebounceRef.current);
        }
        profileDebounceRef.current = window.setTimeout(() => {
          void updateSharedSchoolProfile(schoolUdiseCode, {
            schoolName: next.schoolName,
            schoolNameOr: next.schoolNameOr || next.schoolName,
            udiseCode: schoolUdiseCode,
            academicYear: next.academicYear || '2026-27',
          });
        }, 900);
      }
      return next;
    });
    if (field === 'academicYear' && value.trim()) {
      setNewAcademicYear(value.trim());
    }
  };

  const activeClass = useMemo(
    () => rosters.find((c) => c.id === selectedClassId) ?? null,
    [rosters, selectedClassId]
  );

  const activeStats = useMemo(
    () => (activeClass ? getClassEcosystemStats(activeClass) : null),
    [activeClass]
  );

  const schoolTotals = useMemo(() => {
    const sections: Record<SchoolSectionId, number> = {
      balVatika: 0,
      primary: 0,
      upperPrimary: 0,
      secondary: 0,
      higherSecondary: 0,
    };
    let totalStudents = 0;
    let totalPresentToday = 0;
    for (const cls of rosters) {
      totalStudents += cls.students.length;
      const sec = inferSchoolSectionFromClassName(cls.className);
      sections[sec] += cls.students.length;
      totalPresentToday += getClassEcosystemStats(cls).todayPresentCount;
    }
    return {
      totalClasses: rosters.length,
      totalStudents,
      totalPresentToday,
      sections,
    };
  }, [rosters]);

  const filteredStudents = useMemo(() => {
    if (!activeClass) return [];
    const q = studentSearch.trim().toLowerCase();
    if (!q) return activeClass.students;
    return activeClass.students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.rollNumber.toLowerCase().includes(q) ||
        (s.guardianName || '').toLowerCase().includes(q) ||
        (s.parentContact || '').toLowerCase().includes(q)
    );
  }, [activeClass, studentSearch]);

  const resetClassForm = () => {
    setEditingClassId(null);
    setNewClassName('Class 10');
    setNewSection('A');
    setNewAcademicYear(schoolProfile.academicYear || '2026-27');
  };

  const toggleSectionSelection = (id: SchoolSectionId) => {
    setSelectedSections((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      if (!Object.values(next).some(Boolean)) return prev;
      return next;
    });
  };

  const toggleSubSectionSelection = (sub: string) => {
    setSelectedSubSections((prev) => {
      if (prev.includes(sub)) {
        return prev.length <= 1 ? prev : prev.filter((s) => s !== sub);
      }
      return [...prev, sub].sort();
    });
  };

  const handleApplySectionsAndClasses = () => {
    const activeCount = Object.values(selectedSections).filter(Boolean).length;
    if (!activeCount) return;

    const cleanSubs = normalizeSubSections(selectedSubSections);
    const year = schoolProfile.academicYear || '2026-27';
    const nextClasses = buildClassesForSectionsAndSubSections(
      selectedSections,
      cleanSubs,
      year,
      schoolUdiseCode || undefined,
      rosters
    );

    const updatedProfile = saveMasterSchoolProfile(
      {
        enabledSchoolSections: selectedSections,
        subSections: cleanSubs,
      },
      'school-setup-sections'
    );
    setSchoolProfile(updatedProfile);

    if (isValidUdiseCode(schoolUdiseCode)) {
      void saveSharedSchoolSectionsConfig(schoolUdiseCode, {
        enabledSchoolSections: selectedSections,
        subSections: cleanSubs,
        updatedAt: updatedProfile.updatedAt,
      });
    }

    updateRosters(nextClasses);
    flashNotice(
      isOr
        ? `${activeCount}ଟି ବିଭାଗ ଓ ${nextClasses.length}ଟି ଶ୍ରେଣୀ ସଫଳତାର ସହ MDM ଏବଂ ସମସ୍ତ ଶିକ୍ଷକଙ୍କ ପାଇଁ ସିଙ୍କ୍ ହେଲା।`
        : `Synced ${activeCount} section(s) and ${nextClasses.length} class/section(s) across School Setup, MDM, and all teachers.`
    );
  };

  const handleSaveClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    const cleanName = newClassName.trim();
    const cleanSec = newSection.trim() || 'A';
    const now = new Date().toISOString();
    const targetId = editingClassId || normalizeClassId(cleanName, cleanSec);

    const next = [...rosters];
    const idx = next.findIndex(
      (c) =>
        c.id === targetId ||
        (c.className.trim().toLowerCase() === cleanName.toLowerCase() &&
          (c.section.trim() || 'A').toLowerCase() === cleanSec.toLowerCase())
    );

    if (idx >= 0) {
      next[idx] = {
        ...next[idx],
        schoolId: schoolUdiseCode || next[idx].schoolId,
        className: cleanName,
        section: cleanSec,
        academicYear: newAcademicYear.trim() || schoolProfile.academicYear || '2026-27',
        updatedAt: now,
      };
    } else {
      next.push({
        id: targetId,
        schoolId: schoolUdiseCode || undefined,
        className: cleanName,
        section: cleanSec,
        academicYear: newAcademicYear.trim() || schoolProfile.academicYear || '2026-27',
        rollDigits: 3,
        students: [],
        createdAt: now,
        updatedAt: now,
      });
    }

    updateRosters(next);
    const savedId = idx >= 0 ? next[idx].id : targetId;
    setSelectedClassId(savedId);
    flashNotice(
      editingClassId
        ? isOr
          ? `${cleanName} - ${cleanSec} ଅପଡେଟ୍ ହୋଇ ସମସ୍ତ ମଡ୍ୟୁଲ୍‌ରେ ସିଙ୍କ୍ ହେଲା।`
          : `${cleanName} - Sec ${cleanSec} updated and synced across all modules.`
        : isOr
          ? `${cleanName} - ${cleanSec} ଯୋଡ଼ାଯାଇ ସମସ୍ତ ମଡ୍ୟୁଲ୍‌ରେ ସିଙ୍କ୍ ହେଲା।`
          : `${cleanName} - Sec ${cleanSec} added and synced across all modules.`
    );
    resetClassForm();
  };

  const handleEditClass = (cls: OmrClassSection) => {
    setEditingClassId(cls.id);
    setNewClassName(cls.className);
    setNewSection(cls.section || 'A');
    setNewAcademicYear(cls.academicYear || schoolProfile.academicYear || '2026-27');
  };

  const handleDeleteClass = (cls: OmrClassSection) => {
    const next = rosters.filter((c) => c.id !== cls.id);
    updateRosters(next);
    if (editingClassId === cls.id) resetClassForm();
    if (selectedClassId === cls.id) {
      setSelectedClassId(next[0]?.id ?? '');
    }
    flashNotice(
      isOr
        ? `${cls.className} - ${cls.section} ହଟାଗଲା ଓ ସମସ୍ତ ମଡ୍ୟୁଲ୍‌ରୁ ଅପଡେଟ୍ ହେଲା।`
        : `Deleted ${cls.className} - Sec ${cls.section}. Removed across all teachers & modules.`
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
    const now = new Date().toISOString();
    const cleanRoll = String(rollInput.trim() || activeClass.students.length + 1).trim();

    const next = rosters.map((cls) => {
      if (cls.id !== activeClass.id) return cls;
      const students = [...cls.students];
      const idx = students.findIndex(
        (s) =>
          (editingStudentId && s.id === editingStudentId) ||
          (!editingStudentId &&
            s.rollNumber.trim().toLowerCase() === cleanRoll.toLowerCase())
      );

      const record: OmrRosterStudent = {
        id:
          editingStudentId ||
          (idx >= 0 ? students[idx].id : `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
        schoolId: schoolUdiseCode || cls.schoolId,
        rollNumber: cleanRoll,
        name: nameInput.trim(),
        guardianName: guardianInput.trim() || undefined,
        parentContact: phoneInput.replace(/[^\d+]/g, '').slice(0, 16) || undefined,
        admissionNo: admissionInput.trim() || undefined,
      };

      if (idx >= 0) students[idx] = record;
      else students.push(record);

      return { ...cls, students, updatedAt: now };
    });

    updateRosters(next);
    flashNotice(
      editingStudentId
        ? isOr
          ? 'ଛାତ୍ର ତଥ୍ୟ ଅପଡେଟ୍ ହୋଇ ସମସ୍ତ ମଡ୍ୟୁଲ୍‌ରେ ସିଙ୍କ୍ ହେଲା।'
          : 'Student updated and synced across all modules.'
        : isOr
          ? 'ଛାତ୍ର ଯୋଡ଼ାଯାଇ ସମସ୍ତ ମଡ୍ୟୁଲ୍‌ରେ ସିଙ୍କ୍ ହେଲା।'
          : 'Student added and synced across all modules.'
    );
    resetStudentForm();
  };

  const handleEditStudent = (stu: OmrRosterStudent) => {
    setEditingStudentId(stu.id);
    setRollInput(stu.rollNumber);
    setNameInput(stu.name);
    setGuardianInput(stu.guardianName || '');
    setPhoneInput(stu.parentContact || '');
    setAdmissionInput(stu.admissionNo || stu.userId || '');
  };

  const handleRemoveStudent = (studentId: string) => {
    if (!activeClass) return;
    const now = new Date().toISOString();
    const next = rosters.map((cls) =>
      cls.id === activeClass.id
        ? { ...cls, students: cls.students.filter((s) => s.id !== studentId), updatedAt: now }
        : cls
    );
    updateRosters(next);
    if (editingStudentId === studentId) resetStudentForm();
    flashNotice(
      isOr
        ? 'ଛାତ୍ର ହଟାଗଲା ଓ ସମସ୍ତ ମଡ୍ୟୁଲ୍ ଅପଡେଟ୍ ହେଲା।'
        : 'Student removed and synced across all teachers & modules.'
    );
  };

  const handleImportSpreadsheet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeClass) return;
    try {
      const parsed = await parseRosterSpreadsheetFile(file, activeClass.rollDigits || 3);
      const imported = parsed.students;
      if (imported.length === 0) {
        setError('No valid student rows found in file. Ensure columns like Name and Roll No exist.');
        return;
      }
      const now = new Date().toISOString();
      const next = rosters.map((cls) => {
        if (cls.id !== activeClass.id) return cls;
        const merged = [...cls.students];
        for (const row of imported) {
          const cleanName = row.name.trim();
          if (!cleanName) continue;
          const cleanRoll = String(row.rollNumber || merged.length + 1).trim();
          const idx = merged.findIndex(
            (s) => s.rollNumber.trim().toLowerCase() === cleanRoll.toLowerCase()
          );
          const stu: OmrRosterStudent = {
            id: idx >= 0 ? merged[idx].id : `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            schoolId: schoolUdiseCode || cls.schoolId,
            rollNumber: cleanRoll,
            name: cleanName,
            guardianName: row.guardianName?.trim() || undefined,
            parentContact: row.parentContact?.replace(/[^\d+]/g, '').slice(0, 16) || undefined,
          };
          if (idx >= 0) merged[idx] = stu;
          else merged.push(stu);
        }
        return { ...cls, students: merged, updatedAt: now };
      });
      updateRosters(next);
      flashNotice(`Imported ${imported.length} student row(s) and synced live.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not parse spreadsheet file.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-11 h-11 rounded-2xl bg-teal-800 text-white inline-flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-950 dark:text-white leading-tight">
                {isOr ? 'ବିଦ୍ୟାଳୟ ସେଟଅପ୍' : 'School Setup'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                {isOr
                  ? 'ଏକକ ଉତ୍ସ — ଏଠାରେ ହୋଇଥିବା ପ୍ରତ୍ୟେକ ପରିବର୍ତ୍ତନ ତୁରନ୍ତ ସମସ୍ତ ଶିକ୍ଷକ ଓ ମଡ୍ୟୁଲ୍‌ରେ ସିଙ୍କ୍ ହୁଏ।'
                  : 'Single source of truth — every change syncs in real time across all teachers and school modules.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
              <Cloud className="w-3.5 h-3.5" />
              {cloudClassesLoaded ? 'Live Cloud Sync Active' : 'Offline Cache Ready'}
            </span>
            {schoolStaff.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 px-3 py-1 text-[11px] font-bold text-sky-800 dark:text-sky-300">
                <Users className="w-3.5 h-3.5" />
                {schoolStaff.length} {schoolStaff.length === 1 ? 'Teacher Linked' : 'Teachers Linked'}
              </span>
            )}
          </div>
        </div>

        {/* School Profile Form */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              {isOr ? 'ବିଦ୍ୟାଳୟର ନାମ (ଇଂରାଜୀ)' : 'School Name'}
            </label>
            <input
              type="text"
              value={schoolProfile.schoolName}
              onChange={(e) => updateSchoolField('schoolName', e.target.value)}
              placeholder="e.g. Govt. Nodal High School"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              {isOr ? '୧୧ ଅଙ୍କ UDISE କୋଡ୍' : '11-Digit UDISE Code'}
            </label>
            <input
              type="text"
              value={schoolUdiseCode || schoolProfile.udiseCode}
              readOnly
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/80 px-3 py-2 text-sm font-mono font-bold text-slate-800 dark:text-slate-200 tracking-wider cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              {isOr ? 'ଶିକ୍ଷାବର୍ଷ' : 'Academic Year'}
            </label>
            <input
              type="text"
              value={schoolProfile.academicYear}
              onChange={(e) => updateSchoolField('academicYear', e.target.value)}
              placeholder="2026-27"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-slate-500">
              {isOr ? 'ମୋଟ ଶ୍ରେଣୀ' : 'Total Classes'}
            </p>
            <p className="text-xl font-extrabold font-mono-tabular text-slate-950 dark:text-white">
              {schoolTotals.totalClasses}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-slate-500">
              {isOr ? 'ମୋଟ ଛାତ୍ର' : 'Total Students'}
            </p>
            <p className="text-xl font-extrabold font-mono-tabular text-teal-800 dark:text-teal-300">
              {schoolTotals.totalStudents}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-slate-500">
              {isOr ? 'ଆଜି ଉପସ୍ଥିତ' : 'Present Today'}
            </p>
            <p className="text-xl font-extrabold font-mono-tabular text-emerald-700 dark:text-emerald-300">
              {schoolTotals.totalPresentToday}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3.5 py-2.5">
            <p className="text-[11px] font-semibold text-slate-500">
              {isOr ? 'ସିଙ୍କ୍ ମଡ୍ୟୁଲ୍' : 'Synced Modules'}
            </p>
            <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-1 leading-snug">
              {SYNC_MODULES.map((m) => (isOr ? m.or : m.en)).join(' · ')}
            </p>
          </div>
        </div>

        {/* Linked Colleagues list (when multiple teachers belong to same UDISE Code) */}
        {schoolStaff.length > 0 && (
          <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-500 dark:text-slate-400">
              {isOr ? 'ସଂଯୁକ୍ତ ଶିକ୍ଷକ:' : 'Shared Workspace Staff:'}
            </span>
            {schoolStaff.slice(0, 12).map((m) => (
              <span
                key={m.uid}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                {m.displayName}
                {m.designation ? ` (${m.designation})` : ''}
              </span>
            ))}
          </div>
        )}
      </section>

      {notice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Split: Class & Section Management (Left) + Student Roster (Right) */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Class & Section Management */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4 bg-slate-50/60 dark:bg-slate-950/30">
          {/* Dynamic Section & Sub-Section Configuration (Single Source of Truth) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                {isOr ? 'ବିଦ୍ୟାଳୟ ବିଭାଗ ଓ ଉପ-ବିଭାଗ ସେଟଅପ୍' : 'Sections & Sub-Sections Setup'}
              </p>
              <span className="text-[10px] font-bold text-teal-800 dark:text-teal-300">
                {Object.values(selectedSections).filter(Boolean).length}/5
              </span>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {SCHOOL_SECTIONS.map((sec) => {
                const active = selectedSections[sec.id];
                const count = schoolTotals.sections[sec.id] || 0;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => toggleSectionSelection(sec.id)}
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-bold flex items-center justify-between transition cursor-pointer ${
                      active
                        ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/50 text-teal-950 dark:text-teal-200'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-500'
                    }`}
                  >
                    <span className="min-w-0 truncate">
                      {isOr ? sec.labelOr : sec.labelEn}
                    </span>
                    <span className="text-[10px] font-mono-tabular opacity-80 shrink-0 ml-2">
                      {active ? `${count} stu` : sec.classesLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 mr-1">
                {isOr ? 'ଉପ-ବିଭାଗ:' : 'Sub-Sections:'}
              </span>
              {AVAILABLE_SUB_SECTIONS.map((sub) => {
                const active = selectedSubSections.includes(sub);
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => toggleSubSectionSelection(sub)}
                    className={`w-7 h-7 rounded-lg border text-[11px] font-extrabold transition cursor-pointer ${
                      active
                        ? 'border-teal-800 bg-teal-800 text-white'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {sub}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleApplySectionsAndClasses}
              className="w-full rounded-xl bg-slate-900 dark:bg-teal-700 hover:bg-slate-800 dark:hover:bg-teal-800 text-white px-3 py-2.5 text-xs font-bold cursor-pointer transition"
            >
              {isOr ? 'ବିଭାଗ ଓ ଶ୍ରେଣୀ ସିଙ୍କ୍ କରନ୍ତୁ' : 'Generate & Sync Sections'}
            </button>
          </div>

          {/* Add / Edit Class Form */}
          <form
            onSubmit={handleSaveClass}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                {editingClassId
                  ? isOr
                    ? 'ଶ୍ରେଣୀ ସଂଶୋଧନ'
                    : 'Edit Class / Section'
                  : isOr
                    ? 'ନୂତନ ଶ୍ରେଣୀ ଯୋଡ଼ନ୍ତୁ'
                    : 'Add Class / Section'}
              </p>
              {editingClassId && (
                <button
                  type="button"
                  onClick={resetClassForm}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                aria-label="Select Class"
                className="col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-white"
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
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-white text-center"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newAcademicYear}
                onChange={(e) => setNewAcademicYear(e.target.value.slice(0, 12))}
                placeholder="2026-27"
                aria-label="Academic Year"
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-800 dark:text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-teal-800 hover:bg-teal-900 text-white px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{editingClassId ? 'Update' : 'Add'}</span>
              </button>
            </div>
          </form>

          {/* Active Classes List */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {isOr ? `ସକ୍ରିୟ ଶ୍ରେଣୀ (${rosters.length})` : `Active Classes (${rosters.length})`}
            </p>
            {rosters.length === 0 ? (
              <p className="text-xs text-slate-500 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center">
                {isOr
                  ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଶ୍ରେଣୀ ନାହିଁ। ଉପରେ ଯୋଡ଼ନ୍ତୁ।'
                  : 'No classes created yet. Generate classes or add one above.'}
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-0.5">
                {rosters.map((cls) => {
                  const active = cls.id === selectedClassId;
                  return (
                    <div
                      key={cls.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                        active
                          ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/50 text-teal-950 dark:text-teal-100'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedClassId(cls.id);
                          setStudentSearch('');
                          resetStudentForm();
                        }}
                        className="flex-1 text-left cursor-pointer min-w-0"
                      >
                        <p className="text-sm font-bold truncate">
                          {cls.className} - Sec {cls.section || 'A'}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono-tabular">
                          {cls.students.length} {isOr ? 'ଛାତ୍ର' : 'students'} · {cls.academicYear}
                        </p>
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditClass(cls)}
                          aria-label={`Edit ${cls.className} ${cls.section}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-teal-800 hover:bg-teal-100/70 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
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
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Active Class Student Roster */}
        <div className="lg:col-span-8 p-4 sm:p-5 space-y-4">
          {!activeClass ? (
            <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center space-y-2 text-slate-500">
              <Users className="w-10 h-10 text-slate-300" />
              <p className="text-sm font-semibold">
                {isOr
                  ? 'ଛାତ୍ର ତାଲିକା ପରିଚାଳନା କରିବାକୁ ବାମ ପାର୍ଶ୍ୱରୁ ଶ୍ରେଣୀ ବାଛନ୍ତୁ।'
                  : 'Select or add a class on the left to manage its live student roster.'}
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-950 dark:text-white">
                    {activeClass.className} - Sec {activeClass.section || 'A'}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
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
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isOr ? 'Excel/CSV ଇମ୍ପୋର୍ଟ' : 'Import Excel/CSV'}</span>
                  </button>
                </div>
              </div>

              {activeStats && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2">
                    <p className="text-[11px] font-semibold text-slate-500">Enrolled</p>
                    <p className="text-lg font-extrabold font-mono-tabular text-slate-950 dark:text-white">
                      {activeStats.enrolledCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2">
                    <p className="text-[11px] font-semibold text-slate-500">Present Today</p>
                    <p className="text-lg font-extrabold font-mono-tabular text-emerald-700 dark:text-emerald-300">
                      {activeStats.todayPresentCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2">
                    <p className="text-[11px] font-semibold text-slate-500">OMR Scans</p>
                    <p className="text-lg font-extrabold font-mono-tabular text-indigo-700 dark:text-indigo-300">
                      {activeStats.omrEvaluatedCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2">
                    <p className="text-[11px] font-semibold text-slate-500">Subjective Evals</p>
                    <p className="text-lg font-extrabold font-mono-tabular text-amber-700 dark:text-amber-300">
                      {activeStats.subjectiveEvaluatedCount}
                    </p>
                  </div>
                </div>
              )}

              {/* Add / Edit Student Form */}
              <form
                onSubmit={handleSaveStudent}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5 text-teal-700" />
                    <span>{editingStudentId ? 'Edit Student' : 'Add Student'}</span>
                  </p>
                  {editingStudentId && (
                    <button
                      type="button"
                      onClick={resetStudentForm}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancel edit
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={rollInput}
                    onChange={(e) => setRollInput(e.target.value)}
                    placeholder="Roll No"
                    className="sm:col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Student Name *"
                    className="sm:col-span-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="Contact Number"
                    className="sm:col-span-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={guardianInput}
                    onChange={(e) => setGuardianInput(e.target.value)}
                    placeholder="Guardian (optional)"
                    className="sm:col-span-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={admissionInput}
                    onChange={(e) => setAdmissionInput(e.target.value)}
                    placeholder="Admission No (optional)"
                    className="flex-1 min-w-[160px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-teal-800 hover:bg-teal-900 text-white px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    {editingStudentId ? 'Update Student' : 'Add Student'}
                  </button>
                </div>
              </form>

              {/* Search + Unified Roster Table */}
              <div className="space-y-2.5">
                {activeClass.students.length > 0 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Search by student name, roll number, or contact..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
                  {activeClass.students.length === 0 ? (
                    <p className="p-8 text-center text-xs text-slate-500">
                      No students enrolled in {activeClass.className} yet. Add students above or import an Excel/CSV sheet.
                    </p>
                  ) : filteredStudents.length === 0 ? (
                    <p className="p-6 text-center text-xs text-slate-500">
                      No matching students found.
                    </p>
                  ) : (
                    <div className="overflow-x-auto max-h-96 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 sticky top-0 border-b border-slate-200 dark:border-slate-800">
                          <tr>
                            <th className="py-2.5 px-3 font-bold w-16">Roll</th>
                            <th className="py-2.5 px-3 font-bold">Student Name</th>
                            <th className="py-2.5 px-3 font-bold">Contact</th>
                            <th className="py-2.5 px-3 font-bold">Guardian</th>
                            <th className="py-2.5 px-3 font-bold text-right w-28">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {filteredStudents.map((stu) => (
                            <tr key={stu.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <td className="py-2.5 px-3 font-mono-tabular font-bold text-slate-700 dark:text-slate-200">
                                {stu.rollNumber}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                                {stu.name}
                              </td>
                              <td className="py-2.5 px-3 font-mono-tabular text-slate-600 dark:text-slate-300">
                                {stu.parentContact || '—'}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                                {stu.guardianName || '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right space-x-2">
                                <button
                                  type="button"
                                  onClick={() => handleEditStudent(stu)}
                                  className="text-[11px] font-bold text-teal-800 dark:text-teal-300 hover:underline cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveStudent(stu.id)}
                                  className="text-[11px] font-bold text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                                >
                                  Remove
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
