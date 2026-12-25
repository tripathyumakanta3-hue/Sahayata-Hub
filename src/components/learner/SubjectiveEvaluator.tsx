import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderOpen,
  History,
  ImagePlus,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import type { Language } from '../../types';
import { loadExternalScript } from '../../utils/cdnScriptLoader';
import { useFirebaseAuth } from '../../contexts/FirebaseAuthContext';
import { useSharedClassRosters } from '../../contexts/SharedClassRosterContext';
import { dispatchOpenMasterRosterTab } from '../../utils/schoolMasterSync';
import {
  formatClassSectionLabel,
  formatRollDigits,
} from '../../utils/omrRosterStore';
import {
  normalizeRollKey,
  subscribeEcosystemSync,
} from '../../utils/schoolMasterSync';
import {
  getStudentTodayAttendanceStatusMap,
  saveUnifiedEvaluationResult,
  sortStudentsByRollAndName,
} from '../../utils/evaluationSyncService';
import {
  computeCbseQualitativeFeedback,
  loadSavedSchoolName,
  loadSavedSubjectiveEvaluations,
  recalculateEvaluationTotals,
  saveSchoolName,
  saveSubjectiveEvaluations,
  type GradingStrictness,
  type SubjectiveEvaluationRecord,
} from '../../utils/subjectiveExports';
import { preprocessHandwritingImage } from '../../utils/handwritingPreprocess';
import { SubjectiveBatchPdfReport } from './SubjectiveBatchPdfReport';
import {
  clearActiveSubjectiveKeyDraft,
  deleteSavedSubjectiveAnswerKeyById,
  hydrateAnswerKeyFiles,
  loadActiveSubjectiveKeyDraftSync,
  loadSavedSubjectiveAnswerKeysSync,
  saveActiveSubjectiveKeyDraft,
  saveSubjectiveAnswerKeysList,
  type PersistedKeyAttachment,
  type PersistedSubjectiveAnswerKey,
} from '../../utils/subjectiveAnswerKeyStore';
import {
  deleteSubjectiveEvalFromFirestore,
  saveSubjectiveEvalToFirestore,
  subscribeTeacherSubjectiveEvaluations,
  updateSubjectiveEvalMarksInFirestore,
} from '../../utils/subjectiveFirestoreService';

interface SubjectiveEvaluatorProps {
  lang: Language;
}

type AttachedFileItem = PersistedKeyAttachment & {
  preprocessNote?: string;
};

const FILE_ACCEPT_DOCS_AND_IMAGES =
  'image/*,.heic,.heif,image/heic,image/heif,application/pdf';
const FILE_ACCEPT_IMAGES_ONLY = 'image/*,.heic,.heif,image/heic,image/heif';

function isHeicOrHeifFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  const name = file.name.toLowerCase();
  return (
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    mime === 'image/heic-sequence' ||
    mime === 'image/heif-sequence' ||
    name.endsWith('.heic') ||
    name.endsWith('.heif')
  );
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file data.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) reject(new Error('Empty file data.'));
      else resolve(result);
    };
    reader.readAsDataURL(blob);
  });
}

function compressDataUrlForHandwriting(dataUrl: string, maxWidth = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Could not decode image for compression.'));
    img.onload = () => {
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.86));
    };
    img.src = dataUrl;
  });
}

async function readAndCompressAttachment(
  file: File,
  enhanceHandwriting = false
): Promise<AttachedFileItem> {
  const lowerName = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
  const isHeic = isHeicOrHeifFile(file);
  const isImg =
    file.type.startsWith('image/') ||
    isHeic ||
    /\.(jpe?g|png|webp|gif|bmp)$/i.test(lowerName);

  if (!isPdf && !isImg) {
    throw new Error('Please upload JPG, PNG, WebP, HEIC/HEIF, or PDF files only.');
  }

  const fileId = `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  if (isPdf) {
    const rawUrl = await blobToDataUrl(file);
    return {
      id: fileId,
      name: file.name,
      dataUrl: rawUrl,
      isPdf: true,
    };
  }

  let workingBlob: Blob = file;
  let displayName = file.name;
  let convertedFromHeic = false;

  if (isHeic) {
    try {
      const win = window as unknown as {
        heic2any?: (opts: { blob: Blob; toType: string; quality: number }) => Promise<Blob | Blob[]>;
      };
      if (!win.heic2any) {
        await loadExternalScript('https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js');
      }
      if (win.heic2any) {
        const converted = await win.heic2any({
          blob: file,
          toType: 'image/jpeg',
          quality: 0.9,
        });
        workingBlob = Array.isArray(converted) ? converted[0] : converted;
        displayName = file.name.replace(/\.(heic|heif)$/i, '.jpg');
        convertedFromHeic = true;
      }
    } catch {
      workingBlob = file;
    }
  }

  const rawUrl = await blobToDataUrl(workingBlob);
  try {
    if (enhanceHandwriting) {
      const enhanced = await preprocessHandwritingImage(rawUrl, {
        maxWidth: 1440,
        enableEnhance: true,
      });
      const tags: string[] = [];
      if (enhanced.cropped) tags.push('Cropped');
      if (Math.abs(enhanced.deskewDegrees) >= 0.5) {
        tags.push(`Deskewed ${enhanced.deskewDegrees > 0 ? '+' : ''}${enhanced.deskewDegrees}°`);
      }
      if (enhanced.contrastEnhanced) tags.push('Contrast+');
      tags.push(`${enhanced.sizeKb}KB`);
      return {
        id: fileId,
        name: displayName,
        dataUrl: enhanced.dataUrl,
        isPdf: false,
        convertedFromHeic: convertedFromHeic || isHeic,
        preprocessNote: tags.join(' · '),
      };
    }

    const compressedUrl = await compressDataUrlForHandwriting(rawUrl, 1440);
    return {
      id: fileId,
      name: displayName,
      dataUrl: compressedUrl,
      isPdf: false,
      convertedFromHeic: convertedFromHeic || isHeic,
    };
  } catch {
    if (isHeic) {
      const normalizedHeicUrl = rawUrl.replace(
        /^data:[^;]*;base64,/,
        'data:image/heic;base64,'
      );
      return {
        id: fileId,
        name: file.name,
        dataUrl: normalizedHeicUrl,
        isPdf: false,
        convertedFromHeic: false,
      };
    }
    throw new Error(`Could not decode image: ${file.name}`);
  }
}

export function SubjectiveEvaluator({ lang }: SubjectiveEvaluatorProps) {
  const isOr = lang === 'or';
  const { user, authReady, profileReady } = useFirebaseAuth();
  const {
    schoolId,
    rosters,
    activeClassId,
    setActiveClassId,
    totalStudentsCount,
  } = useSharedClassRosters();

  const initialDraft = useMemo(() => loadActiveSubjectiveKeyDraftSync(), []);

  // Shared Roster Drawer toggle
  const [showRosterDrawer, setShowRosterDrawer] = useState(false);

  // Step 1: Persistent Exam & Answer Key state (backed by localStorage + IndexedDB)
  const [schoolName, setSchoolName] = useState(() => loadSavedSchoolName());
  const [examTitle, setExamTitle] = useState(
    () => initialDraft?.examTitle || 'Unit Test 1 — Subjective Paper'
  );
  const [subject, setSubject] = useState(() => initialDraft?.subject || 'Science');
  const [strictness, setStrictness] = useState<GradingStrictness>(
    () => initialDraft?.strictness || 'balanced'
  );
  const [answerKeyText, setAnswerKeyText] = useState(() => initialDraft?.answerKeyText || '');
  const [answerKeyFiles, setAnswerKeyFiles] = useState<AttachedFileItem[]>(() =>
    (initialDraft?.files || []).filter((f) => !f.dataUrl.startsWith('idb://'))
  );
  const [keyDraftHydrated, setKeyDraftHydrated] = useState(false);
  const [savedAnswerKeys, setSavedAnswerKeys] = useState<PersistedSubjectiveAnswerKey[]>(() =>
    loadSavedSubjectiveAnswerKeysSync()
  );
  const [keyNotice, setKeyNotice] = useState<string | null>(null);

  // Step 2: Student Answer Sheet state (strictly linked to Shared Class & Student Roster)
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [studentSheetFiles, setStudentSheetFiles] = useState<AttachedFileItem[]>([]);
  const [fastEnhanceEnabled, setFastEnhanceEnabled] = useState(true);

  // Evaluation & Saved Batch state (synced with Firestore when signed in)
  const [evaluating, setEvaluating] = useState(false);
  const [convertingTarget, setConvertingTarget] = useState<'key' | 'student' | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [purgeBanner, setPurgeBanner] = useState<string | null>(null);
  const [savedEvaluations, setSavedEvaluations] = useState<SubjectiveEvaluationRecord[]>(() =>
    loadSavedSubjectiveEvaluations()
  );
  const [selectedEvalIds, setSelectedEvalIds] = useState<Set<string>>(() => {
    const existing = loadSavedSubjectiveEvaluations();
    return new Set(existing.map((r) => r.id));
  });
  const [registerClassFilter, setRegisterClassFilter] = useState<string>('ALL');
  const [activeArchiveKey, setActiveArchiveKey] = useState<string | null>(null);
  const [confirmDeleteArchiveKey, setConfirmDeleteArchiveKey] = useState<string | null>(null);

  const keyFileInputRef = useRef<HTMLInputElement | null>(null);
  const studentFileInputRef = useRef<HTMLInputElement | null>(null);
  const studentCameraInputRef = useRef<HTMLInputElement | null>(null);

  const [expandedRosterRowId, setExpandedRosterRowId] = useState<string | null>(null);
  const [attendanceTick, setAttendanceTick] = useState(0);

  useEffect(() => {
    return subscribeEcosystemSync(['attendance'], () => setAttendanceTick((v) => v + 1));
  }, []);

  const activeClass = useMemo(
    () => rosters.find((c) => c.id === activeClassId) ?? rosters[0] ?? null,
    [rosters, activeClassId]
  );

  const resolvedClassName = activeClass
    ? formatClassSectionLabel(activeClass)
    : initialDraft?.className || 'Class 10';

  const sortedClassStudents = useMemo(() => {
    if (!activeClass) return [];
    return sortStudentsByRollAndName(activeClass.students);
  }, [activeClass]);

  const todayAttendanceMap = useMemo(() => {
    if (!activeClass) return new Map<string, 'Present' | 'Absent' | 'Late' | 'Excused'>();
    return getStudentTodayAttendanceStatusMap(
      activeClass.id,
      activeClass.className,
      activeClass.section
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeClass, attendanceTick]);

  const syncedSubjectiveRows = useMemo(() => {
    const classEvals = savedEvaluations.filter((rec) => {
      if (activeClass && rec.classSectionId && rec.classSectionId === activeClass.id) return true;
      if (
        rec.className &&
        rec.className.trim().toLowerCase() === resolvedClassName.trim().toLowerCase()
      ) {
        return true;
      }
      return false;
    });

    const examSubjectEvals = classEvals.filter((rec) => {
      const sameTitle =
        !examTitle.trim() ||
        rec.examTitle.trim().toLowerCase() === examTitle.trim().toLowerCase();
      const sameSubj =
        !subject.trim() ||
        rec.subject.trim().toLowerCase() === subject.trim().toLowerCase();
      return sameTitle && sameSubj;
    });

    const pool = examSubjectEvals.length > 0 ? examSubjectEvals : classEvals;

    return sortedClassStudents.map((stu) => {
      const rollKey = normalizeRollKey(stu.rollNumber);
      const matched =
        pool.find((rec) => {
          if (rec.studentId && (rec.studentId === stu.id || rec.studentId === stu.uid)) {
            return true;
          }
          if (rollKey && normalizeRollKey(rec.rollNo) === rollKey) return true;
          return false;
        }) ?? null;

      const attStatus =
        todayAttendanceMap.get(`id:${stu.id}`) ??
        (stu.uid ? todayAttendanceMap.get(`id:${stu.uid}`) : undefined) ??
        (rollKey ? todayAttendanceMap.get(`roll:${rollKey}`) : undefined);

      return {
        student: stu,
        record: matched,
        syncStatus: matched ? ('Evaluated' as const) : attStatus === 'Absent' ? ('Absent' as const) : ('Pending' as const),
      };
    });
  }, [
    activeClass,
    examTitle,
    resolvedClassName,
    savedEvaluations,
    sortedClassStudents,
    subject,
    todayAttendanceMap,
  ]);

  // Hydrate any large Answer Key files stored in IndexedDB on mount
  useEffect(() => {
    let cancelled = false;
    const draft = loadActiveSubjectiveKeyDraftSync();
    if (!draft) {
      setKeyDraftHydrated(true);
      return;
    }
    void hydrateAnswerKeyFiles(draft).then((hydrated) => {
      if (cancelled) return;
      if (hydrated.files.length > 0) {
        setAnswerKeyFiles(hydrated.files);
      }
      setKeyDraftHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Automatically persist active Answer Key + attachments to localStorage whenever changed
  useEffect(() => {
    if (!keyDraftHydrated) return;
    const hasContent =
      answerKeyText.trim().length > 0 ||
      answerKeyFiles.length > 0 ||
      examTitle.trim().length > 0;
    if (!hasContent) return;

    const timer = window.setTimeout(() => {
      void saveActiveSubjectiveKeyDraft({
        id: 'active-draft',
        examTitle,
        classSectionId: activeClass?.id || '',
        className: resolvedClassName,
        subject,
        strictness,
        answerKeyText,
        files: answerKeyFiles,
        updatedAt: new Date().toISOString(),
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    keyDraftHydrated,
    examTitle,
    activeClass?.id,
    resolvedClassName,
    subject,
    strictness,
    answerKeyText,
    answerKeyFiles,
  ]);

  // Subscribe to cloud-synced Subjective evaluations when signed in
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setSavedEvaluations(loadSavedSubjectiveEvaluations());
      return;
    }
    if (!profileReady) return;

    const unsub = subscribeTeacherSubjectiveEvaluations(
      user.uid,
      (cloudRecords) => {
        setSavedEvaluations(cloudRecords);
        saveSubjectiveEvaluations(cloudRecords);
        setSelectedEvalIds((prev) =>
          prev.size === 0 && cloudRecords.length > 0
            ? new Set(cloudRecords.map((r) => r.id))
            : prev
        );
      },
      (err) => {
        setEvalError(err.message);
      }
    );
    return () => unsub();
  }, [authReady, profileReady, user]);

  // Persist school name locally for A4 PDF headers
  useEffect(() => {
    saveSchoolName(schoolName);
  }, [schoolName]);

  // Persist evaluations locally whenever changed (offline mirror)
  useEffect(() => {
    saveSubjectiveEvaluations(savedEvaluations);
  }, [savedEvaluations]);

  // Ensure selectedEvalIds never references deleted records
  useEffect(() => {
    const validIds = new Set(savedEvaluations.map((r) => r.id));
    setSelectedEvalIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [savedEvaluations]);

  // Build Exam History / Archive sessions grouped by Exam Title + Class + Subject
  const buildArchiveKey = (title: string, cls: string, subj: string) =>
    `${title.trim().toLowerCase()}||${cls.trim().toLowerCase()}||${subj.trim().toLowerCase()}`;

  const subjectiveArchives = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        examTitle: string;
        className: string;
        subject: string;
        latestDate: string;
        paperCount: number;
        avgPct: number;
        pctSum: number;
        records: SubjectiveEvaluationRecord[];
      }
    >();

    for (const r of savedEvaluations) {
      const title = (r.examTitle || 'Untitled Subjective Exam').trim();
      const cls = (r.className || 'Class 10').trim();
      const subj = (r.subject || 'General').trim();
      const key = buildArchiveKey(title, cls, subj);
      const dateStr = (r.evaluatedAt || '').slice(0, 10) || '—';

      const existing = map.get(key);
      if (existing) {
        existing.records.push(r);
        existing.paperCount += 1;
        existing.pctSum += Number.isFinite(r.percentage) ? r.percentage : 0;
        if (dateStr > existing.latestDate) existing.latestDate = dateStr;
      } else {
        map.set(key, {
          key,
          examTitle: title,
          className: cls,
          subject: subj,
          latestDate: dateStr,
          paperCount: 1,
          avgPct: 0,
          pctSum: Number.isFinite(r.percentage) ? r.percentage : 0,
          records: [r],
        });
      }
    }

    return Array.from(map.values())
      .map((item) => ({
        ...item,
        avgPct: item.paperCount > 0 ? Math.round(item.pctSum / item.paperCount) : 0,
      }))
      .sort((a, b) => b.latestDate.localeCompare(a.latestDate));
  }, [savedEvaluations]);

  const activeArchive = useMemo(
    () =>
      activeArchiveKey
        ? subjectiveArchives.find((a) => a.key === activeArchiveKey) ?? null
        : null,
    [subjectiveArchives, activeArchiveKey]
  );

  // Unique class options present in evaluated papers for batch filtering
  const registerClassOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of savedEvaluations) {
      if (r.className && r.className.trim()) set.add(r.className.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [savedEvaluations]);

  const filteredEvaluations = useMemo(() => {
    const source = activeArchive ? activeArchive.records : savedEvaluations;
    return registerClassFilter === 'ALL'
      ? source
      : source.filter((r) => r.className === registerClassFilter);
  }, [activeArchive, savedEvaluations, registerClassFilter]);

  const allVisibleSelected =
    filteredEvaluations.length > 0 &&
    filteredEvaluations.every((r) => selectedEvalIds.has(r.id));

  const toggleSelectEval = (id: string) => {
    setSelectedEvalIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedEvalIds((prev) => {
        const next = new Set(prev);
        for (const r of filteredEvaluations) next.delete(r.id);
        return next;
      });
    } else {
      setSelectedEvalIds((prev) => {
        const next = new Set(prev);
        for (const r of filteredEvaluations) next.add(r.id);
        return next;
      });
    }
  };


  const handleSelectRosterStudent = (studentId: string) => {
    setSelectedStudentId(studentId);
    if (!studentId || !activeClass) {
      setStudentName('');
      setRollNo('');
      return;
    }
    const stu = activeClass.students.find((s) => s.id === studentId);
    if (stu) {
      setStudentName(stu.name);
      setRollNo(formatRollDigits(stu.rollNumber, activeClass.rollDigits));
      setEvalError(null);
    } else {
      setStudentName('');
      setRollNo('');
    }
  };

  const handleSaveCurrentAnswerKeyToLibrary = async () => {
    if (!answerKeyText.trim() && answerKeyFiles.length === 0) {
      setEvalError(
        isOr
          ? 'ସେଭ୍ କରିବା ପୂର୍ବରୁ ଉତ୍ତର ସୂଚୀ ଲେଖନ୍ତୁ କିମ୍ବା ଫାଇଲ୍ ଅପଲୋଡ୍ କରନ୍ତୁ।'
          : 'Add Answer Key text or upload a key file before saving.'
      );
      return;
    }

    const entry: PersistedSubjectiveAnswerKey = {
      id: `key-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      examTitle: examTitle.trim() || 'Saved Answer Key',
      classSectionId: activeClass?.id || '',
      className: resolvedClassName,
      subject: subject.trim() || 'General',
      strictness,
      answerKeyText,
      files: answerKeyFiles,
      updatedAt: new Date().toISOString(),
    };

    const nextList = [entry, ...savedAnswerKeys.filter((k) => k.id !== entry.id)];
    setSavedAnswerKeys(nextList);
    await saveSubjectiveAnswerKeysList(nextList);
    setKeyNotice(
      isOr
        ? `"${entry.examTitle}" ଉତ୍ତର ସୂଚୀ ଲୋକାଲ୍ ଷ୍ଟୋରେଜ୍‌ରେ ସେଭ୍ ହେଲା।`
        : `Saved "${entry.examTitle}" to local storage for reuse.`
    );
  };

  const handleLoadSavedAnswerKey = async (saved: PersistedSubjectiveAnswerKey) => {
    const hydrated = await hydrateAnswerKeyFiles(saved);
    setExamTitle(hydrated.examTitle);
    if (hydrated.classSectionId && rosters.some((r) => r.id === hydrated.classSectionId)) {
      setActiveClassId(hydrated.classSectionId);
    }
    setSubject(hydrated.subject);
    setStrictness(hydrated.strictness);
    setAnswerKeyText(hydrated.answerKeyText);
    setAnswerKeyFiles(hydrated.files);
    setEvalError(null);
    setKeyNotice(
      isOr
        ? `"${hydrated.examTitle}" ଉତ୍ତର ସୂଚୀ ଲୋଡ୍ ହେଲା।`
        : `Loaded Answer Key "${hydrated.examTitle}".`
    );
  };

  const handleDeleteSavedAnswerKey = async (keyId: string, title: string) => {
    const nextList = await deleteSavedSubjectiveAnswerKeyById(keyId, savedAnswerKeys);
    setSavedAnswerKeys(nextList);
    setKeyNotice(
      isOr
        ? `"${title}" ଉତ୍ତର ସୂଚୀ ଡିଲିଟ୍ କରାଗଲା।`
        : `Deleted saved Answer Key "${title}".`
    );
  };

  const handleDeleteActiveAnswerKey = async () => {
    const prevFiles = answerKeyFiles;
    setAnswerKeyText('');
    setAnswerKeyFiles([]);
    await clearActiveSubjectiveKeyDraft(prevFiles);
    setKeyNotice(
      isOr
        ? 'ଅପଲୋଡ୍ ହୋଇଥିବା ଉତ୍ତର ସୂଚୀ ଓ ଫାଇଲ୍ ଲୋକାଲ୍ ଷ୍ଟୋରେଜ୍‌ରୁ ସଫଳତାର ସହ ଡିଲିଟ୍ ହେଲା।'
        : 'Deleted active Answer Key and uploaded key files from local storage.'
    );
  };

  const handleUploadAttachments = async (
    files: FileList | null,
    target: 'key' | 'student'
  ) => {
    if (!files || files.length === 0) return;
    setEvalError(null);
    const maxAllowed = target === 'key' ? 4 : 6;
    const current = target === 'key' ? answerKeyFiles : studentSheetFiles;
    const slots = Math.max(0, maxAllowed - current.length);
    if (slots === 0) {
      setEvalError(
        isOr
          ? `ସର୍ବାଧିକ ${maxAllowed}ଟି ଫାଇଲ୍ ଅପଲୋଡ୍ କରିପାରିବେ।`
          : `Maximum ${maxAllowed} files allowed in this section.`
      );
      return;
    }

    setConvertingTarget(target);
    const added: AttachedFileItem[] = [];
    try {
      for (const file of Array.from(files).slice(0, slots)) {
        try {
          const processed = await readAndCompressAttachment(
            file,
            target === 'student' && fastEnhanceEnabled
          );
          added.push(processed);
        } catch (err) {
          setEvalError(err instanceof Error ? err.message : 'Could not attach file.');
        }
      }

      if (added.length > 0) {
        if (target === 'key') {
          setAnswerKeyFiles((prev) => [...prev, ...added].slice(0, maxAllowed));
          setKeyNotice(
            isOr
              ? 'ଉତ୍ତର ସୂଚୀ ଫାଇଲ୍ ଲୋକାଲ୍ ଷ୍ଟୋରେଜ୍‌ରେ ସ୍ୱୟଂଚାଳିତ ଭାବେ ସେଭ୍ ହେଲା।'
              : 'Uploaded Answer Key file auto-saved to local storage.'
          );
        } else {
          setStudentSheetFiles((prev) => [...prev, ...added].slice(0, maxAllowed));
        }
      }
    } finally {
      setConvertingTarget(null);
      if (keyFileInputRef.current) keyFileInputRef.current.value = '';
      if (studentFileInputRef.current) studentFileInputRef.current.value = '';
      if (studentCameraInputRef.current) studentCameraInputRef.current.value = '';
    }
  };


  const handleEvaluatePaper = async (e: React.FormEvent) => {
    e.preventDefault();

    const linkedStudent = activeClass?.students.find((s) => s.id === selectedStudentId) ?? null;
    if (!activeClass || !linkedStudent) {
      setEvalError(
        isOr
          ? 'ଦୟାକରି ପ୍ରଥମେ ଶ୍ରେଣୀ ତାଲିକାରୁ ଜଣେ ଛାତ୍ର/ଛାତ୍ରୀଙ୍କୁ ବାଛନ୍ତୁ (ନାମ ଓ ରୋଲ୍ ସ୍ୱୟଂଚାଳିତ ଭାବେ ଆସିବ)।'
          : 'Please select a student from the active class roster first. Name and Roll No. auto-populate directly from the roster.'
      );
      return;
    }

    if (studentSheetFiles.length === 0) {
      setEvalError(
        isOr
          ? 'ଦୟାକରି ଉତ୍ତର ଖାତାର ଫଟୋ / HEIC / PDF ଅପଲୋଡ୍ କରନ୍ତୁ କିମ୍ବା କ୍ୟାମେରାରେ ସ୍କାନ୍ କରନ୍ତୁ।'
          : 'Please upload pages (Image / HEIC / PDF) or scan a page via camera before evaluating.'
      );
      return;
    }

    const lockedStudentName = linkedStudent.name;
    const lockedRollNo = formatRollDigits(linkedStudent.rollNumber, activeClass.rollDigits);
    const lockedClassId = activeClass.id;
    const lockedClassName = formatClassSectionLabel(activeClass);

    setEvaluating(true);
    setEvalError(null);
    setPurgeBanner(null);

    try {
      const hadUploadedCopyFiles = studentSheetFiles.length > 0;
      const resp = await fetch('/api/teacher/evaluate-subjective', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolName,
          examTitle,
          subject,
          className: lockedClassName,
          studentName: lockedStudentName,
          rollNo: lockedRollNo,
          strictness,
          answerKeyText,
          answerKeyFiles: answerKeyFiles.map((f) => ({ dataUrl: f.dataUrl, name: f.name })),
          studentAnswerText: '',
          studentSheetFiles: studentSheetFiles.map((f) => ({ dataUrl: f.dataUrl, name: f.name })),
          lang,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not evaluate subjective answer sheet.');
      }

      const rawRecord = data as SubjectiveEvaluationRecord;
      const cbseFeedback = computeCbseQualitativeFeedback(rawRecord.percentage);

      const record: SubjectiveEvaluationRecord = {
        ...rawRecord,
        classSectionId: lockedClassId,
        className: lockedClassName,
        studentId: linkedStudent.id,
        studentName: lockedStudentName,
        rollNo: lockedRollNo,
        feedbackTier: cbseFeedback.tier,
        qualitativeFeedback: cbseFeedback.remark,
      };

      // Sync marks immediately to Firestore when signed in (triggers Cloud Function cleanup too)
      if (user && profileReady) {
        await saveSubjectiveEvalToFirestore(user.uid, record);
      }

      // Bi-directional result sync directly under student UID/Roll No + schoolId
      void saveUnifiedEvaluationResult({
        id: `subj_${record.id}`,
        schoolId,
        studentUid: linkedStudent.uid || linkedStudent.id,
        userId: linkedStudent.userId || linkedStudent.admissionNo,
        rollNo: lockedRollNo,
        studentName: lockedStudentName,
        class: activeClass.className,
        section: activeClass.section || 'A',
        classSectionId: lockedClassId,
        subject: record.subject || subject || 'General',
        examId: buildArchiveKey(
          record.examTitle || examTitle || 'Subjective Exam',
          lockedClassName,
          record.subject || subject || 'General'
        ),
        examTitle: record.examTitle || examTitle || 'Subjective Exam',
        type: 'SUBJECTIVE',
        marksObtained: record.totalMarksAwarded,
        maxMarks: record.totalMaxMarks,
        timestamp: record.evaluatedAt || new Date().toISOString(),
      }).catch(() => undefined);

      // Immediately confirm server-side zero-retention cleanup of student answer copy after marks sync
      let purgedAt = record.answerCopyPurgedAt || new Date().toISOString();
      if (record.cleanupJobId) {
        try {
          const cleanupResp = await fetch('/api/teacher/cleanup-student-copy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cleanupJobId: record.cleanupJobId }),
          });
          if (cleanupResp.ok) {
            const receipt = (await cleanupResp.json()) as { purgedAt?: string };
            if (receipt.purgedAt) purgedAt = receipt.purgedAt;
          }
        } catch {
          // Server already purged in finally block; ignore transient network errors on receipt call
        }
      }

      const finalizedRecord: SubjectiveEvaluationRecord = {
        ...record,
        schoolName: schoolName.trim() || record.schoolName,
        answerCopyPurgedAt: purgedAt,
      };

      setSavedEvaluations((prev) => [
        finalizedRecord,
        ...prev.filter((item) => item.id !== finalizedRecord.id),
      ]);
      setSelectedEvalIds((prev) => {
        const next = new Set(prev);
        next.add(finalizedRecord.id);
        return next;
      });
      setActiveArchiveKey(
        buildArchiveKey(
          finalizedRecord.examTitle || examTitle || 'Untitled Subjective Exam',
          finalizedRecord.className || resolvedClassName,
          finalizedRecord.subject || subject || 'General'
        )
      );

      // Clear temporary student sheet copies from browser memory immediately after marks are synced
      setStudentSheetFiles([]);
      setSelectedStudentId('');
      setStudentName('');
      setRollNo('');

      setPurgeBanner(
        isOr
          ? hadUploadedCopyFiles
            ? 'ମାର୍କ ସେଭ୍ ହେବା ମାତ୍ରେ ଛାତ୍ରଙ୍କ ଉତ୍ତର ଖାତା ଫାଇଲ୍ ସର୍ଭରରୁ ସ୍ୱୟଂଚାଳିତ ଭାବେ ଡିଲିଟ୍ ହୋଇଯାଇଛି (ଉତ୍ତର ସୂଚୀ ସୁରକ୍ଷିତ ଅଛି)।'
            : 'ମାର୍କ ସଫଳତାର ସହ ସିଙ୍କ୍ ହେଲା ଓ ଅସ୍ଥାୟୀ ଛାତ୍ର ଉତ୍ତର ତଥ୍ୟ ସର୍ଭରରୁ ସଫା ହୋଇଯାଇଛି।'
          : hadUploadedCopyFiles
          ? 'Marks extracted & synced — student answer sheet copy was automatically deleted from the server (your Answer Key stays saved locally).'
          : 'Marks extracted & synced — temporary student submission cleared from server immediately.'
      );
    } catch (err) {
      setEvalError(
        err instanceof Error ? err.message : 'Subjective paper evaluation failed. Please retry.'
      );
    } finally {
      setEvaluating(false);
    }
  };

  // Allow teacher to manually fine-tune any AI-assigned question mark with instant recalculation + cloud sync
  const handleManualMarkAdjust = (recordId: string, questionIndex: number, rawValue: string) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;

    let updatedForCloud: SubjectiveEvaluationRecord | null = null;
    setSavedEvaluations((prev) =>
      prev.map((rec) => {
        if (rec.id !== recordId) return rec;
        const nextQuestions = rec.questions.map((q, idx) => {
          if (idx !== questionIndex) return q;
          const clamped = Math.max(0, Math.min(q.maxMarks, Math.round(parsed * 2) / 2));
          const nextStatus =
            clamped >= q.maxMarks
              ? 'Full Marks'
              : clamped <= 0
              ? 'Needs Improvement'
              : 'Partial Marks';
          return { ...q, marksAwarded: clamped, status: nextStatus };
        });
        updatedForCloud = recalculateEvaluationTotals({ ...rec, questions: nextQuestions });
        return updatedForCloud;
      })
    );

    if (user && profileReady && updatedForCloud) {
      void updateSubjectiveEvalMarksInFirestore(user.uid, updatedForCloud).catch(() => {
        // Offline cache will reconcile automatically
      });
    }

    if (updatedForCloud) {
      const rec: SubjectiveEvaluationRecord = updatedForCloud;
      const clsMatch =
        rosters.find((c) => c.id === rec.classSectionId) ?? activeClass;
      const stuMatch = clsMatch?.students.find(
        (s) =>
          s.id === rec.studentId ||
          s.uid === rec.studentId ||
          (rec.rollNo && normalizeRollKey(s.rollNumber) === normalizeRollKey(rec.rollNo))
      );
      void saveUnifiedEvaluationResult({
        id: `subj_${rec.id}`,
        schoolId,
        studentUid: stuMatch?.uid || rec.studentId || rec.rollNo || rec.id,
        userId: stuMatch?.userId || stuMatch?.admissionNo,
        rollNo: rec.rollNo,
        studentName: rec.studentName,
        class: clsMatch?.className || rec.className || 'Class',
        section: clsMatch?.section || 'A',
        classSectionId: rec.classSectionId || clsMatch?.id || '',
        subject: rec.subject || subject || 'General',
        examId: buildArchiveKey(
          rec.examTitle || examTitle || 'Subjective Exam',
          rec.className || resolvedClassName,
          rec.subject || subject || 'General'
        ),
        examTitle: rec.examTitle || examTitle || 'Subjective Exam',
        type: 'SUBJECTIVE',
        marksObtained: rec.totalMarksAwarded,
        maxMarks: rec.totalMaxMarks,
        timestamp: new Date().toISOString(),
      }).catch(() => undefined);
    }
  };

  const handleDeleteEvaluationRecord = (rec: SubjectiveEvaluationRecord) => {
    setSavedEvaluations((prev) => prev.filter((item) => item.id !== rec.id));
    if (user && profileReady) {
      void deleteSubjectiveEvalFromFirestore(user.uid, rec.id).catch(() => {
        // Ignore transient offline delete errors
      });
    }
  };

  const handleOpenArchive = (archive: (typeof subjectiveArchives)[number]) => {
    setActiveArchiveKey(archive.key);
    setExamTitle(archive.examTitle);
    setSubject(archive.subject);
    setRegisterClassFilter('ALL');
    const matchedClass = rosters.find(
      (c) => formatClassSectionLabel(c).toLowerCase() === archive.className.toLowerCase()
    );
    if (matchedClass) {
      setActiveClassId(matchedClass.id);
    }
    setSelectedEvalIds(new Set(archive.records.map((r) => r.id)));
  };

  const handleDeleteArchive = (archive: (typeof subjectiveArchives)[number]) => {
    const deleteIds = new Set(archive.records.map((r) => r.id));
    setSavedEvaluations((prev) => prev.filter((item) => !deleteIds.has(item.id)));
    if (activeArchiveKey === archive.key) {
      setActiveArchiveKey(null);
    }
    setConfirmDeleteArchiveKey(null);
    if (user && profileReady) {
      for (const rec of archive.records) {
        void deleteSubjectiveEvalFromFirestore(user.uid, rec.id).catch(() => {
          // Ignore transient offline delete errors
        });
      }
    }
  };

  const handleNewSubjectiveSession = () => {
    const today = new Date().toISOString().slice(0, 10);
    setActiveArchiveKey(null);
    setConfirmDeleteArchiveKey(null);
    setExamTitle(isOr ? `ନୂଆ ପରୀକ୍ଷା (${today})` : `Subjective Exam (${today})`);
    setSelectedStudentId('');
    setStudentName('');
    setRollNo('');
    setStudentSheetFiles([]);
    setEvalError(null);
    setRegisterClassFilter('ALL');
  };

  const handleClearStudentForNext = () => {
    setSelectedStudentId('');
    setStudentName('');
    setRollNo('');
    setStudentSheetFiles([]);
    setEvalError(null);
  };

  const hasActiveKeyContent = answerKeyText.trim().length > 0 || answerKeyFiles.length > 0;

  return (
    <div className="space-y-6">
      {/* HEADER BAR */}
      <section className="rounded-2xl border-2 border-slate-900 bg-white p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
              {isOr ? 'ବିଷୟଭିତ୍ତିକ ମୂଲ୍ୟାଙ୍କନ' : 'Subjective Evaluation'}
            </h2>
            <p className="text-xs sm:text-sm font-medium text-slate-600 mt-0.5">
              {isOr ? 'AI ଖାତା ମୂଲ୍ୟାଙ୍କନ ଓ ପରୀକ୍ଷା ଇତିହାସ' : 'AI paper grading & saved exam archive'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleNewSubjectiveSession}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 active:scale-[0.98] text-white px-3.5 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[44px] shadow-xs"
            >
              <Plus className="w-4 h-4 shrink-0" strokeWidth={2.5} />
              <span>{isOr ? '+ ନୂଆ ମୂଲ୍ୟାଙ୍କନ' : '+ New Subjective Evaluation'}</span>
            </button>

            <button
              type="button"
              onClick={() => dispatchOpenMasterRosterTab()}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-300 bg-white text-slate-800 hover:bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] transition"
            >
              <Users className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {isOr
                  ? `ମାଷ୍ଟର ରୋଷ୍ଟର୍ (${rosters.length} · ${totalStudentsCount})`
                  : `Master Roster (${rosters.length} · ${totalStudentsCount})`}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* SAVED SUBJECTIVE EVALUATIONS / EXAM HISTORY ARCHIVE */}
      <section className="rounded-2xl border-2 border-slate-900 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-indigo-700 text-white inline-flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-950 truncate">
                {isOr
                  ? 'ସେଭ୍ ବିଷୟଭିତ୍ତିକ ପରୀକ୍ଷା ଇତିହାସ'
                  : 'Saved Subjective Evaluations / Exam History'}
              </h3>
              <p className="text-xs font-mono tabular-nums text-slate-600">
                {subjectiveArchives.length}{' '}
                {subjectiveArchives.length === 1 ? 'exam archive' : 'exam archives'} ·{' '}
                {savedEvaluations.length} {savedEvaluations.length === 1 ? 'paper' : 'papers'}
              </p>
            </div>
          </div>

          {activeArchive && (
            <button
              type="button"
              onClick={() => {
                setActiveArchiveKey(null);
                setSelectedEvalIds(new Set(savedEvaluations.map((r) => r.id)));
              }}
              className="rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer min-h-[40px]"
            >
              {isOr ? 'ସବୁ ପରୀକ୍ଷା ଦେଖନ୍ତୁ' : 'Show All Exams'}
            </button>
          )}
        </div>

        {subjectiveArchives.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <Calendar className="w-7 h-7 text-slate-300 mx-auto mb-1.5" />
            <p className="text-sm font-bold text-slate-800">
              {isOr ? 'କୌଣସି ସେଭ୍ ମୂଲ୍ୟାଙ୍କନ ନାହିଁ' : 'No saved evaluations yet'}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {isOr ? 'ପ୍ରଥମ ଖାତା ମୂଲ୍ୟାଙ୍କନ କଲେ ଏଠାରେ ସେଭ୍ ହେବ।' : 'Graded sessions archive automatically here.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {subjectiveArchives.map((archive) => {
              const isSelected = activeArchiveKey === archive.key;
              return (
                <article
                  key={archive.key}
                  onClick={() => handleOpenArchive(archive)}
                  className={`rounded-2xl border-2 p-4 transition cursor-pointer flex flex-col justify-between gap-3 shadow-xs hover:shadow-sm ${
                    isSelected
                      ? 'border-indigo-700 bg-indigo-50/45'
                      : 'border-slate-200 bg-white hover:border-indigo-300'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm sm:text-base font-extrabold text-slate-950 break-words leading-snug">
                        {archive.examTitle}
                      </h4>
                      {isSelected && (
                        <CheckCircle2 className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                      <span className="font-mono tabular-nums">{archive.latestDate}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-bold text-slate-900">{archive.className}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-semibold text-slate-800">{archive.subject}</span>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-mono tabular-nums pt-0.5">
                      <span className="font-extrabold text-indigo-900">
                        {archive.paperCount} {archive.paperCount === 1 ? 'paper' : 'papers'}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-bold text-emerald-800">Avg {archive.avgPct}%</span>
                    </div>
                  </div>

                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenArchive(archive)}
                      className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
                    >
                      {isOr ? 'ଫଳାଫଳ ଦେଖନ୍ତୁ' : 'View Results'}
                    </button>

                    {confirmDeleteArchiveKey === archive.key ? (
                      <div className="flex items-center gap-1.5 rounded-xl border-2 border-rose-300 bg-rose-50 px-2.5 py-1.5 min-h-[40px]">
                        <button
                          type="button"
                          onClick={() => handleDeleteArchive(archive)}
                          className="text-xs font-extrabold text-rose-700 hover:underline cursor-pointer px-1"
                        >
                          {isOr ? 'ଡିଲିଟ୍ ନିଶ୍ଚିତ' : 'Confirm'}
                        </button>
                        <span className="text-rose-300">|</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteArchiveKey(null)}
                          className="text-xs font-bold text-slate-700 hover:underline cursor-pointer px-1"
                        >
                          {isOr ? 'ନା' : 'Cancel'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteArchiveKey(archive.key)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 px-2.5 py-2 text-xs font-bold cursor-pointer min-h-[40px]"
                        aria-label={`Delete ${archive.examTitle}`}
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{isOr ? 'ଡିଲିଟ୍' : 'Delete Exam'}</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Master Roster is now a dedicated primary navigation tab */}

      {/* AUTO-DELETE CONFIRMATION BANNER */}
      {purgeBanner && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-950">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{purgeBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setPurgeBanner(null)}
            aria-label="Dismiss notification"
            className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* INPUT FORM: STEP 1 (PERSISTENT ANSWER KEY) + STEP 2 (STUDENT ANSWER SHEET) */}
      <form
        onSubmit={(e) => void handleEvaluatePaper(e)}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* LEFT (6 cols): STEP 1 — EXAM CONTEXT & PERSISTENT MODEL ANSWER KEY */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3.5">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-950">
                {isOr
                  ? '୧. ପରୀକ୍ଷା ଓ ଆଦର୍ଶ ଉତ୍ତର ସୂଚୀ (Local Saved)'
                  : '1. Exam Context & Official Answer Key'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOr
                  ? 'ଲୋକାଲ୍ ଷ୍ଟୋରେଜ୍‌ରେ ସ୍ୱୟଂଚାଳିତ ଭାବେ ସେଭ୍ ହୁଏ — ଆପଣ ଚାହିଁଲେ ମାନୁଆଲ୍ ଡିଲିଟ୍ କରିପାରିବେ'
                  : 'Auto-persists in browser local storage across sessions until manually deleted'}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleSaveCurrentAnswerKeyToLibrary()}
                disabled={!hasActiveKeyContent}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-45 cursor-pointer"
                title={isOr ? 'ଲାଇବ୍ରେରୀରେ ସେଭ୍ କରନ୍ତୁ' : 'Save key snapshot to local library'}
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{isOr ? 'ସେଭ୍' : 'Save Key'}</span>
              </button>

              {hasActiveKeyContent && (
                <button
                  type="button"
                  onClick={() => void handleDeleteActiveAnswerKey()}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                  title={isOr ? 'ଅପଲୋଡ୍ ଉତ୍ତର ସୂଚୀ ଡିଲିଟ୍ କରନ୍ତୁ' : 'Delete uploaded Answer Key from local storage'}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isOr ? 'Key ଡିଲିଟ୍' : 'Delete Key'}</span>
                </button>
              )}
            </div>
          </div>

          {keyNotice && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-medium text-indigo-900">
              <span>{keyNotice}</span>
              <button
                type="button"
                onClick={() => setKeyNotice(null)}
                className="text-indigo-700 hover:text-indigo-950 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Saved Local Answer Keys Library Bar */}
          {savedAnswerKeys.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <FolderOpen className="w-3.5 h-3.5 text-indigo-700" />
                  {isOr
                    ? `ସଞ୍ଚିତ ଉତ୍ତର ସୂଚୀ (${savedAnswerKeys.length})`
                    : `Saved Answer Keys in Local Storage (${savedAnswerKeys.length})`}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {savedAnswerKeys.map((saved) => (
                  <div
                    key={saved.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white pl-2.5 pr-1.5 py-1 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => void handleLoadSavedAnswerKey(saved)}
                      className="font-semibold text-slate-800 hover:text-indigo-700 max-w-[180px] truncate cursor-pointer text-left"
                      title={`${saved.examTitle} (${saved.subject} · ${saved.className})`}
                    >
                      {saved.examTitle}
                      {saved.files.length > 0 ? ` (${saved.files.length}f)` : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSavedAnswerKey(saved.id, saved.examTitle)}
                      aria-label={`Delete saved Answer Key ${saved.examTitle}`}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ବିଦ୍ୟାଳୟ ନାମ (A4 ରିପୋର୍ଟ ପାଇଁ)' : 'School Name (for A4 PDF Report)'}
                </label>
                <input
                  type="text"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  placeholder="School Sahayak"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[42px]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {isOr ? 'ପରୀକ୍ଷା ନାମ' : 'Exam Title'}
                </label>
                <input
                  type="text"
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  placeholder="e.g., Class 10 Science Unit Test 2"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[42px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isOr ? 'ଶ୍ରେଣୀ (ସମାନ ତାଲିକା)' : 'Shared Class'}
              </label>
              <select
                value={activeClass?.id || ''}
                onChange={(e) => {
                  setActiveClassId(e.target.value);
                  setSelectedStudentId('');
                  setStudentName('');
                  setRollNo('');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950 min-h-[42px]"
              >
                {rosters.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {formatClassSectionLabel(cls)} ({cls.students.length})
                  </option>
                ))}
                {rosters.length === 0 && (
                  <option value="">{isOr ? 'ଶ୍ରେଣୀ ଯୋଗ କରନ୍ତୁ' : 'Add a class first'}</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isOr ? 'ବିଷୟ' : 'Subject'}
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Science / History / Math"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[42px]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isOr ? 'ମୂଲ୍ୟାଙ୍କନ ମାନଦଣ୍ଡ' : 'Grading Strictness'}
              </label>
              <select
                value={strictness}
                onChange={(e) => setStrictness(e.target.value as GradingStrictness)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950 min-h-[42px]"
              >
                <option value="balanced">{isOr ? 'ସନ୍ତୁଳିତ (Board)' : 'Balanced (Board)'}</option>
                <option value="strict">{isOr ? 'କଠୋର (Strict)' : 'Strict Examiner'}</option>
                <option value="lenient">{isOr ? 'ସହଯୋଗୀ (Formative)' : 'Supportive'}</option>
              </select>
            </div>
          </div>

          {/* Answer Key Upload */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                {isOr
                  ? 'ଉତ୍ତର ସୂଚୀ ଓ ମାର୍କ ବିଭାଜନ (Text / JPG / HEIC / PDF)'
                  : 'Answer Key & Marking Scheme (Text, JPG/PNG/HEIC, or PDF)'}
              </label>
              <input
                ref={keyFileInputRef}
                type="file"
                accept={FILE_ACCEPT_DOCS_AND_IMAGES}
                multiple
                onChange={(e) => void handleUploadAttachments(e.target.files, 'key')}
                className="hidden"
              />
              <button
                type="button"
                disabled={convertingTarget === 'key'}
                onClick={() => keyFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                {convertingTarget === 'key' ? (
                  <Loader2 className="w-3.5 h-3.5 text-indigo-700 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-indigo-700" />
                )}
                <span>
                  {convertingTarget === 'key'
                    ? isOr
                      ? 'ପ୍ରକ୍ରିୟାକରଣ...'
                      : 'Converting...'
                    : isOr
                    ? 'Key ଫଟୋ/HEIC/PDF'
                    : 'Upload Key File'}
                </span>
              </button>
            </div>

            {answerKeyFiles.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {answerKeyFiles.map((file) => (
                  <div
                    key={file.id}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800"
                  >
                    <FileText className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                    <span className="max-w-[160px] truncate font-medium">{file.name}</span>
                    {file.convertedFromHeic && (
                      <span className="text-[10px] font-bold text-indigo-700">HEIC→JPG</span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setAnswerKeyFiles((prev) => prev.filter((item) => item.id !== file.id))
                      }
                      aria-label={`Remove ${file.name}`}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              rows={8}
              value={answerKeyText}
              onChange={(e) => setAnswerKeyText(e.target.value)}
              placeholder={
                isOr
                  ? 'ଐଚ୍ଛିକ — ପ୍ରଶ୍ନ ଓ ଉତ୍ତର ସୂଚୀ ଲେଖନ୍ତୁ (ଖାଲି ଛାଡ଼ିଲେ AI ସ୍ୱୟଂଚାଳିତ ଭାବେ BSE ଓଡ଼ିଶା / CBSE ସୋପାନ-ମାର୍କିଂ ନିୟମ ବ୍ୟବହାର କରିବ)...'
                  : 'Optional — paste Question Paper / Answer Key & marking scheme (if left empty, AI grades strictly using standard BSE Odisha / CBSE step-marking rubrics)...'
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-xs sm:text-sm text-slate-950 font-mono-tabular leading-relaxed resize-y"
            />
          </div>
        </section>

        {/* RIGHT (6 cols): STEP 2 — STUDENT ANSWER SHEET & EVALUATE */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3.5">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-950">
                {isOr ? '୨. ଛାତ୍ରଙ୍କ ଉତ୍ତର ଖାତା ଅପଲୋଡ୍ କରନ୍ତୁ' : '2. Student Answer Sheet Submission'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOr
                  ? 'ମାର୍କ ବାହାରିବା ଓ ସିଙ୍କ୍ ହେବା ମାତ୍ରେ ଅପଲୋଡ୍ ଛାତ୍ର ଖାତା ସର୍ଭରରୁ ସ୍ୱୟଂଚାଳିତ ଭାବେ ଡିଲିଟ୍ ହୋଇଯାଏ'
                  : 'Uploaded student copies are deleted automatically from the server right after marks sync'}
              </p>
            </div>
            {(selectedStudentId || studentSheetFiles.length > 0) && (
              <button
                type="button"
                onClick={handleClearStudentForNext}
                className="text-xs font-semibold text-slate-600 hover:text-slate-950 whitespace-nowrap cursor-pointer min-h-[36px] px-2"
              >
                {isOr ? 'ପରବର୍ତ୍ତୀ ଛାତ୍ର' : 'Clear for Next'}
              </button>
            )}
          </div>

          {/* Mandatory Zero-Manual Class Roster Linking */}
          <div className="rounded-xl border-2 border-emerald-700/25 bg-emerald-50/45 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs sm:text-sm font-bold text-emerald-950 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  {isOr
                    ? `${resolvedClassName} ତାଲିକାରୁ ଛାତ୍ର ବାଛନ୍ତୁ (ବାଧ୍ୟତାମୂଳକ)`
                    : `Select Student from ${resolvedClassName} Roster (Required)`}
                </span>
              </label>
              <button
                type="button"
                onClick={() => dispatchOpenMasterRosterTab()}
                className="text-xs font-bold text-emerald-800 hover:underline cursor-pointer min-h-[36px] px-1"
              >
                {isOr ? '+ ମାଷ୍ଟର ରୋଷ୍ଟର୍' : '+ Manage Roster'}
              </button>
            </div>

            {sortedClassStudents.length > 0 ? (
              <select
                value={selectedStudentId}
                onChange={(e) => handleSelectRosterStudent(e.target.value)}
                required
                aria-label={isOr ? 'ଛାତ୍ର ବାଛନ୍ତୁ' : 'Select student from class roster'}
                className="w-full rounded-xl border-2 border-emerald-700/30 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-950 min-h-[48px]"
              >
                <option value="">
                  {isOr
                    ? '— ତାଲିକାରୁ ଛାତ୍ର/ଛାତ୍ରୀଙ୍କୁ ବାଛନ୍ତୁ —'
                    : '— Select a student from roster —'}
                </option>
                {sortedClassStudents.map((stu) => (
                  <option key={stu.id} value={stu.id}>
                    {activeClass ? formatRollDigits(stu.rollNumber, activeClass.rollDigits) : stu.rollNumber} —{' '}
                    {stu.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs sm:text-sm font-medium text-amber-950">
                  {isOr
                    ? 'ଏହି ଶ୍ରେଣୀରେ କୌଣସି ଛାତ୍ର ନାହାନ୍ତି। ମୂଲ୍ୟାଙ୍କନ ପୂର୍ବରୁ ଛାତ୍ର ତାଲିକା ଯୋଗ କରନ୍ତୁ।'
                    : 'No students in this class roster yet. Add students to enable zero-duplicate linking.'}
                </p>
                <button
                  type="button"
                  onClick={() => dispatchOpenMasterRosterTab()}
                  className="inline-flex items-center justify-center rounded-xl bg-amber-900 text-white px-3.5 py-2 text-xs font-semibold hover:bg-amber-950 shrink-0 cursor-pointer min-h-[44px]"
                >
                  {isOr ? 'ମାଷ୍ଟର ରୋଷ୍ଟର୍ ଖୋଲନ୍ତୁ' : 'Open Master Roster'}
                </button>
              </div>
            )}

            {/* Read-only Auto-Populated Name & Roll (Zero Manual Typing) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-100/80 px-3.5 py-2.5">
                <p className="text-[11px] font-semibold text-slate-500">
                  {isOr ? 'ଛାତ୍ର/ଛାତ୍ରୀଙ୍କ ନାମ (ଅଟୋ-ଲିଙ୍କ୍)' : 'Student Name (Auto-Linked)'}
                </p>
                <p className="text-sm font-bold text-slate-950 mt-0.5 min-h-[20px]">
                  {studentName || (isOr ? 'ତାଲିକାରୁ ବାଛନ୍ତୁ' : 'Select from roster above')}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-100/80 px-3.5 py-2.5">
                <p className="text-[11px] font-semibold text-slate-500">
                  {isOr ? 'ରୋଲ୍ ନମ୍ବର (ଅଟୋ-ଲିଙ୍କ୍)' : 'Roll No. (Auto-Linked)'}
                </p>
                <p className="text-sm font-mono-tabular font-bold text-slate-950 mt-0.5 min-h-[20px]">
                  {rollNo || '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Dual-Mode Mobile Answer Sheet Capture (No Free-Text Input Box) */}
          <div className="space-y-3">
            <input
              ref={studentFileInputRef}
              type="file"
              accept={FILE_ACCEPT_DOCS_AND_IMAGES}
              multiple
              onChange={(e) => void handleUploadAttachments(e.target.files, 'student')}
              className="hidden"
            />
            <input
              ref={studentCameraInputRef}
              type="file"
              accept={FILE_ACCEPT_IMAGES_ONLY}
              capture="environment"
              onChange={(e) => void handleUploadAttachments(e.target.files, 'student')}
              className="hidden"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/40 px-3 py-2.5 text-xs">
              <label className="inline-flex items-center gap-2 font-semibold text-indigo-950 cursor-pointer min-h-[32px]">
                <input
                  type="checkbox"
                  checked={fastEnhanceEnabled}
                  onChange={(e) => setFastEnhanceEnabled(e.target.checked)}
                  className="w-4 h-4 rounded border-indigo-300 text-indigo-700"
                />
                <Wand2 className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                <span>
                  {isOr
                    ? 'ଦ୍ରୁତ ହସ୍ତଲିଖିତ ସ୍କାନ୍ ଉନ୍ନତିକରଣ'
                    : 'Auto-Enhance Handwriting Scan'}
                </span>
              </label>
              <span className="text-[11px] font-medium text-indigo-800">
                {isOr ? 'ଓଡ଼ିଆ / ହିନ୍ଦୀ / ଇଂରାଜୀ ଅଟୋ-ଚିହ୍ନଟ' : 'Odia / Hindi / English'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={convertingTarget === 'student'}
                onClick={() => studentFileInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-slate-900 bg-white px-4 py-3.5 text-sm font-bold text-slate-950 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-60 cursor-pointer min-h-[52px]"
              >
                {convertingTarget === 'student' ? (
                  <Loader2 className="w-5 h-5 text-emerald-800 animate-spin shrink-0" />
                ) : (
                  <ImagePlus className="w-5 h-5 text-emerald-800 shrink-0" />
                )}
                <span>
                  {convertingTarget === 'student'
                    ? isOr
                      ? 'ପ୍ରକ୍ରିୟାକରଣ...'
                      : 'Processing pages...'
                    : studentSheetFiles.length > 0
                    ? isOr
                      ? `Upload Pages / HEIC / PDF (${studentSheetFiles.length}/6)`
                      : `Upload Pages / HEIC / PDF (${studentSheetFiles.length}/6)`
                    : 'Upload Pages / HEIC / PDF'}
                </span>
              </button>

              <button
                type="button"
                disabled={convertingTarget === 'student'}
                onClick={() => studentCameraInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-emerald-800 bg-emerald-800 px-4 py-3.5 text-sm font-bold text-white hover:bg-emerald-900 active:bg-emerald-950 disabled:opacity-60 cursor-pointer min-h-[52px]"
              >
                <Camera className="w-5 h-5 shrink-0" />
                <span>Scan Page via Camera</span>
              </button>
            </div>

            {studentSheetFiles.length === 0 && (
              <p className="text-xs text-slate-500 text-center py-1">
                {isOr
                  ? 'ମୂଲ୍ୟାଙ୍କନ ପାଇଁ ସର୍ବାଧିକ ୬ଟି ପୃଷ୍ଠା (JPG / PNG / HEIC / PDF) ଅପଲୋଡ୍ କିମ୍ବା କ୍ୟାମେରାରେ ସ୍କାନ୍ କରନ୍ତୁ।'
                  : 'Attach up to 6 pages via Upload or Camera Scan to evaluate.'}
              </p>
            )}

            {studentSheetFiles.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {studentSheetFiles.map((file, idx) => (
                  <div
                    key={file.id}
                    className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50 flex flex-col"
                  >
                    <div className="aspect-[4/3] w-full flex flex-col items-center justify-center bg-slate-100 overflow-hidden">
                      {file.isPdf || file.dataUrl.startsWith('data:image/heic') ? (
                        <div className="text-center space-y-1 p-2">
                          <FileText className="w-5 h-5 text-indigo-700 mx-auto" />
                          <p className="text-[10px] font-semibold text-slate-700 line-clamp-2 break-all">
                            {file.name}
                          </p>
                        </div>
                      ) : (
                        <img
                          src={file.dataUrl}
                          alt={`Student sheet page ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    {(file.preprocessNote || file.convertedFromHeic) && (
                      <div className="px-2 py-1 bg-white border-t border-slate-200 text-[10px] font-mono-tabular font-semibold text-emerald-900">
                        {file.preprocessNote || 'HEIC→JPG'}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setStudentSheetFiles((prev) => prev.filter((item) => item.id !== file.id))
                      }
                      aria-label={`Remove page ${idx + 1}`}
                      className="absolute top-1.5 right-1.5 w-8 h-8 rounded-full bg-slate-900/85 text-white flex items-center justify-center hover:bg-red-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {evalError && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-red-900"
            >
              {evalError}
            </div>
          )}

          <button
            type="submit"
            disabled={evaluating || convertingTarget !== null}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 text-white px-5 py-3.5 text-sm font-semibold hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer min-h-[48px]"
          >
            {evaluating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>
                  {isOr
                    ? 'AI ଉତ୍ତର ଖାତା ମୂଲ୍ୟାଙ୍କନ କରୁଛି...'
                    : 'AI is grading answers against Answer Key...'}
                </span>
              </>
            ) : (
              <>
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                <span>
                  {isOr ? 'AI ଦ୍ୱାରା ଉତ୍ତର ଖାତା ମୂଲ୍ୟାଙ୍କନ କରନ୍ତୁ' : 'Evaluate Answer Sheet with AI'}
                </span>
              </>
            )}
          </button>
        </section>
      </form>

      {/* SYNCED MASTER CLASS ROSTER — CLICKABLE STUDENT EVALUATION LIST */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 sm:px-6 py-3.5">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {isOr
                  ? `${resolvedClassName} — ଛାତ୍ରଛାତ୍ରୀ ତାଲିକା ଓ ମୂଲ୍ୟାଙ୍କନ ସ୍ଥିତି`
                  : `${resolvedClassName} — Synced Class Roster Evaluation List`}
              </span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
              {syncedSubjectiveRows.filter((r) => r.syncStatus === 'Evaluated').length} /{' '}
              {syncedSubjectiveRows.length}{' '}
              {isOr ? 'ମୂଲ୍ୟାଙ୍କିତ · ରୋଲ୍ ନଂ କ୍ରମରେ' : 'Evaluated · Sorted by Roll No'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => dispatchOpenMasterRosterTab()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" />
            <span>{isOr ? 'ମାଷ୍ଟର ରୋଷ୍ଟର୍' : 'Open Master Roster'}</span>
          </button>
        </div>

        {syncedSubjectiveRows.length === 0 ? (
          <div className="px-6 py-8 text-center text-sm text-slate-500">
            {isOr
              ? 'ଏହି ଶ୍ରେଣୀରେ କୌଣସି ଛାତ୍ର ନାହାନ୍ତି। Master Roster ରେ ଛାତ୍ର ଯୋଗ କରନ୍ତୁ।'
              : 'No students in Master Class Roster for this class yet.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {syncedSubjectiveRows.map(({ student: stu, record: rec, syncStatus }) => {
              const formattedRoll = activeClass
                ? formatRollDigits(stu.rollNumber, activeClass.rollDigits)
                : stu.rollNumber;
              const userIdLabel = stu.userId || stu.admissionNo || '';
              const isExpanded = expandedRosterRowId === stu.id;

              const selectForUpload = () => {
                handleSelectRosterStudent(stu.id);
                setTimeout(() => {
                  studentFileInputRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center',
                  });
                }, 60);
              };

              const handleRowClick = () => {
                if (rec) {
                  setExpandedRosterRowId(isExpanded ? null : stu.id);
                } else {
                  selectForUpload();
                }
              };

              const badgeCls =
                syncStatus === 'Evaluated'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : syncStatus === 'Absent'
                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200';

              return (
                <div key={stu.id} className="w-full">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={handleRowClick}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleRowClick();
                      }
                    }}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-3.5 cursor-pointer transition-colors ${
                      isExpanded ? 'bg-emerald-50/40' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="inline-flex h-9 min-w-[44px] items-center justify-center rounded-lg bg-slate-100 px-2 font-mono tabular-nums text-xs font-extrabold text-slate-900 shrink-0">
                        {formattedRoll}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {stu.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono">
                          {userIdLabel && <span>ID: {userIdLabel}</span>}
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-sans font-bold ${badgeCls}`}
                          >
                            {syncStatus}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex flex-wrap items-center justify-between sm:justify-end gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {rec ? (
                        <span className="font-mono tabular-nums text-sm font-extrabold text-slate-900 mr-1">
                          {rec.totalMarksAwarded} / {rec.totalMaxMarks}{' '}
                          <span className="text-xs font-semibold text-emerald-700">
                            ({rec.percentage}% · {rec.grade})
                          </span>
                        </span>
                      ) : (
                        <span className="text-xs font-mono text-slate-400 mr-1">—</span>
                      )}

                      <button
                        type="button"
                        onClick={selectForUpload}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 cursor-pointer min-h-[34px]"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{rec ? (isOr ? 'ପୁଣି ଅପଲୋଡ୍' : 'Re-evaluate') : isOr ? 'ସ୍କାନ୍ / ଅପଲୋଡ୍' : 'Scan / Upload'}</span>
                      </button>

                      {rec && (
                        <button
                          type="button"
                          onClick={() => setExpandedRosterRowId(isExpanded ? null : stu.id)}
                          className="rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer min-h-[34px]"
                        >
                          {isExpanded ? (isOr ? 'ବନ୍ଦ' : 'Hide') : isOr ? 'ଫଳାଫଳ' : 'View Result'}
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && rec && (
                    <div className="border-t border-slate-200 bg-slate-50/80 px-4 sm:px-6 py-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                        <span className="font-semibold">
                          {rec.examTitle} · {rec.subject}
                        </span>
                        <span className="font-mono text-slate-500">
                          {rec.evaluatedAt?.slice(0, 10) || ''}
                        </span>
                      </div>
                      {rec.overallSummary && (
                        <p className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-800">
                          {rec.overallSummary}
                        </p>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {rec.questions.map((q, qIdx) => (
                          <div
                            key={`${rec.id}-q-${qIdx}`}
                            className="flex flex-col gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900">
                                {q.questionNo || `Q${qIdx + 1}`}
                              </span>
                              <div className="flex items-center gap-1 font-mono tabular-nums">
                                <input
                                  type="number"
                                  step={0.5}
                                  min={0}
                                  max={q.maxMarks}
                                  value={q.marksAwarded}
                                  onChange={(e) =>
                                    handleManualMarkAdjust(rec.id, qIdx, e.target.value)
                                  }
                                  className="w-16 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-right font-bold text-slate-900"
                                />
                                <span className="text-slate-500">/ {q.maxMarks}</span>
                              </div>
                            </div>
                            {q.detailedFeedback && (
                              <p className="text-[11px] text-slate-600 leading-snug">
                                {q.detailedFeedback}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* UNIFIED POST-EVALUATION REPORT CONTAINER (Single-Pass Summary, Breakdown & Consolidated PDF/Excel Dock) */}
      {filteredEvaluations.length > 0 && (
        <SubjectiveBatchPdfReport
          lang={lang}
          records={filteredEvaluations}
          selectedIds={selectedEvalIds}
          onToggleSelect={toggleSelectEval}
          onToggleSelectAll={toggleSelectAllVisible}
          classFilter={registerClassFilter}
          onClassFilterChange={setRegisterClassFilter}
          classOptions={registerClassOptions}
          schoolName={schoolName}
          defaultClassName={activeArchive?.className || resolvedClassName}
          defaultSubject={activeArchive?.subject || subject}
          defaultExamTitle={activeArchive?.examTitle || examTitle}
          isCloudSynced={Boolean(user && profileReady)}
          onAdjustMark={handleManualMarkAdjust}
          onDeleteRecord={handleDeleteEvaluationRecord}
        />
      )}
    </div>
  );
}
