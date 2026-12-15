import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Camera,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Cloud,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  ImagePlus,
  Loader2,
  ShieldCheck,
  Sparkles,
  Square,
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
import { ClassRosterManager } from '../omr/ClassRosterManager';
import {
  formatClassSectionLabel,
  formatRollDigits,
  lookupStudentInRosters,
} from '../../utils/omrRosterStore';
import {
  buildMultilingualDemoBatch,
  computeFeedbackTier,
  exportBatchEvaluationsCsv,
  exportBatchEvaluationsExcel,
  exportSingleEvaluationCsv,
  exportSingleEvaluationExcel,
  inferDetectedScript,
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

const SAMPLE_ANSWER_KEY = `Q1 (3 Marks) - Photosynthesis:
Define photosynthesis and write its balanced chemical equation.
Key Points:
- Process by which green plants prepare glucose/food using sunlight, chlorophyll, carbon dioxide, and water (1.5 marks)
- Balanced equation: 6CO2 + 6H2O -> C6H12O6 + 6O2 in presence of sunlight & chlorophyll (1.5 marks)

Q2 (4 Marks) - Ohm's Law & Numerical:
State Ohm's law and calculate current when a 12V battery is connected across a 4 ohm resistor.
Key Points:
- At constant temperature, current (I) flowing through a conductor is directly proportional to potential difference (V) across its ends; V = I × R (2 marks)
- Formula I = V / R (1 mark)
- Calculation: I = 12 / 4 = 3 A with correct unit Ampere (1 mark)

Q3 (3 Marks) - Renewable vs Non-Renewable Energy:
State three differences between renewable and non-renewable sources of energy with examples.
Key Points:
- Replenishable naturally vs finite/exhaustible (1 mark)
- Eco-friendly / low pollution vs causes air pollution & greenhouse gases (1 mark)
- Examples: Solar/Wind/Hydro vs Coal/Petroleum/Natural Gas (1 mark)`;

const SAMPLE_STUDENT_SHEET = `Student Name: Ananya Mohanty | Roll No: 14 | Class 10 Science

Ans 1:
Photosynthesis is the process by which green plants make their own food using sunlight, water, and carbon dioxide in the presence of chlorophyll.
Equation: CO2 + H2O -> C6H12O6 + O2

Ans 2:
Ohm's Law states that voltage is directly proportional to current (V = IR).
Given V = 12V, R = 4 ohm.
I = V / R = 12 / 4 = 3.

Ans 3:
Renewable energy sources can be used again and again and do not finish, like solar energy and wind energy. Non-renewable sources like coal and petrol will finish one day and cause pollution.`;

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
    rosters,
    activeClassId,
    setActiveClassId,
    updateRosters,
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

  // Step 2: Student Answer Sheet state (linked to Shared Class & Student Roster)
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [studentAnswerText, setStudentAnswerText] = useState('');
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
  const [activeEvalId, setActiveEvalId] = useState<string | null>(() => {
    const existing = loadSavedSubjectiveEvaluations();
    return existing[0]?.id ?? null;
  });
  const [selectedEvalIds, setSelectedEvalIds] = useState<Set<string>>(() => {
    const existing = loadSavedSubjectiveEvaluations();
    return new Set(existing.map((r) => r.id));
  });
  const [registerClassFilter, setRegisterClassFilter] = useState<string>('ALL');

  const keyFileInputRef = useRef<HTMLInputElement | null>(null);
  const studentFileInputRef = useRef<HTMLInputElement | null>(null);
  const studentCameraInputRef = useRef<HTMLInputElement | null>(null);

  const activeClass = useMemo(
    () => rosters.find((c) => c.id === activeClassId) ?? rosters[0] ?? null,
    [rosters, activeClassId]
  );

  const resolvedClassName = activeClass
    ? formatClassSectionLabel(activeClass)
    : initialDraft?.className || 'Class 10';

  const sortedClassStudents = useMemo(() => {
    if (!activeClass) return [];
    return [...activeClass.students].sort((a, b) =>
      a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true })
    );
  }, [activeClass]);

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
        setActiveEvalId((curr) =>
          curr && cloudRecords.some((r) => r.id === curr) ? curr : cloudRecords[0]?.id ?? null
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

  const activeEvaluation = useMemo(
    () => savedEvaluations.find((item) => item.id === activeEvalId) ?? null,
    [savedEvaluations, activeEvalId]
  );

  // Unique class options present in evaluated papers for batch filtering
  const registerClassOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of savedEvaluations) {
      if (r.className && r.className.trim()) set.add(r.className.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [savedEvaluations]);

  // Merit-sorted list of evaluations filtered by selected class/section
  const meritSortedRegister = useMemo(() => {
    const filtered =
      registerClassFilter === 'ALL'
        ? savedEvaluations
        : savedEvaluations.filter((r) => r.className === registerClassFilter);

    return [...filtered].sort((a, b) => {
      if (b.totalMarksAwarded !== a.totalMarksAwarded) {
        return b.totalMarksAwarded - a.totalMarksAwarded;
      }
      if (b.percentage !== a.percentage) {
        return b.percentage - a.percentage;
      }
      return a.rollNo.localeCompare(b.rollNo, undefined, { numeric: true });
    });
  }, [savedEvaluations, registerClassFilter]);

  const selectedRecordsForPdf = useMemo(
    () => meritSortedRegister.filter((r) => selectedEvalIds.has(r.id)),
    [meritSortedRegister, selectedEvalIds]
  );

  const allVisibleSelected =
    meritSortedRegister.length > 0 &&
    meritSortedRegister.every((r) => selectedEvalIds.has(r.id));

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
        for (const r of meritSortedRegister) next.delete(r.id);
        return next;
      });
    } else {
      setSelectedEvalIds((prev) => {
        const next = new Set(prev);
        for (const r of meritSortedRegister) next.add(r.id);
        return next;
      });
    }
  };

  const handleLoadMultilingualDemoBatch = () => {
    const demoBatch = buildMultilingualDemoBatch(resolvedClassName, schoolName);
    setSavedEvaluations((prev) => {
      const demoIds = new Set(demoBatch.map((d) => d.id));
      return [...demoBatch, ...prev.filter((item) => !demoIds.has(item.id))];
    });
    setActiveEvalId(demoBatch[0].id);
    setRegisterClassFilter('ALL');
    setSelectedEvalIds((prev) => {
      const next = new Set(prev);
      for (const d of demoBatch) next.add(d.id);
      return next;
    });
    setPurgeBanner(
      isOr
        ? 'ଓଡ଼ିଆ, ହିନ୍ଦୀ ଓ ଇଂରାଜୀ ବହୁଭାଷୀ ନମୁନା ବ୍ୟାଚ୍ (୪ ଜଣ ଛାତ୍ର) ଲୋଡ୍ ହେଲା — ତଳେ ଥିବା A4 PDF ରିପୋର୍ଟ ଯାଞ୍ଚ କରନ୍ତୁ।'
        : 'Loaded 4-student multilingual demo batch (Odia, Hindi & English) — scroll down to preview and download the merit-sorted A4 PDF report.'
    );
  };

  const handleSelectRosterStudent = (studentId: string) => {
    setSelectedStudentId(studentId);
    if (!studentId || !activeClass) return;
    const stu = activeClass.students.find((s) => s.id === studentId);
    if (stu) {
      setStudentName(stu.name);
      setRollNo(formatRollDigits(stu.rollNumber, activeClass.rollDigits));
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

  const handleLoadSamplePaper = () => {
    const firstStu = sortedClassStudents[0];
    setExamTitle('Class 10 Science — Mid-Term Subjective');
    setSubject('Science');
    setStrictness('balanced');
    setAnswerKeyText(SAMPLE_ANSWER_KEY);
    setAnswerKeyFiles([]);
    if (firstStu && activeClass) {
      setSelectedStudentId(firstStu.id);
      setStudentName(firstStu.name);
      setRollNo(formatRollDigits(firstStu.rollNumber, activeClass.rollDigits));
    } else {
      setSelectedStudentId('');
      setStudentName('Ananya Mohanty');
      setRollNo('14');
    }
    setStudentAnswerText(SAMPLE_STUDENT_SHEET);
    setStudentSheetFiles([]);
    setEvalError(null);
  };

  const handleEvaluatePaper = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentAnswerText.trim() && studentSheetFiles.length === 0) {
      setEvalError(
        isOr
          ? 'ଦୟାକରି ଛାତ୍ରଙ୍କ ଉତ୍ତର ଖାତାର ଫଟୋ/PDF ଅପଲୋଡ୍ କରନ୍ତୁ କିମ୍ବା ଉତ୍ତର ପେଷ୍ଟ କରନ୍ତୁ।'
          : 'Please upload the Student Answer Sheet photo/PDF or paste their written answers.'
      );
      return;
    }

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
          className: resolvedClassName,
          studentName,
          rollNo,
          strictness,
          answerKeyText,
          answerKeyFiles: answerKeyFiles.map((f) => ({ dataUrl: f.dataUrl, name: f.name })),
          studentAnswerText,
          studentSheetFiles: studentSheetFiles.map((f) => ({ dataUrl: f.dataUrl, name: f.name })),
          lang,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not evaluate subjective answer sheet.');
      }

      const rawRecord = data as SubjectiveEvaluationRecord;

      // Auto-resolve student against Shared Class & Student Database if matched by roll number
      let finalStudentName = rawRecord.studentName;
      let finalRollNo = rawRecord.rollNo;
      let finalStudentId = selectedStudentId || undefined;
      let finalClassId = activeClass?.id || undefined;
      let finalClassName = resolvedClassName;

      if (!finalStudentId && finalRollNo && finalRollNo !== '-') {
        const lookup = lookupStudentInRosters({
          rosters,
          rollNumber: finalRollNo,
          preferredClassSectionId: activeClass?.id || null,
        });
        if (lookup.matched && lookup.student && lookup.classSection) {
          finalStudentId = lookup.student.id;
          finalClassId = lookup.classSection.id;
          finalClassName = formatClassSectionLabel(lookup.classSection);
          if (!studentName.trim()) {
            finalStudentName = lookup.student.name;
          }
          finalRollNo = lookup.normalizedRoll;
        }
      }

      const record: SubjectiveEvaluationRecord = {
        ...rawRecord,
        classSectionId: finalClassId,
        className: finalClassName,
        studentId: finalStudentId,
        studentName: finalStudentName,
        rollNo: finalRollNo,
      };

      // Sync marks immediately to Firestore when signed in (triggers Cloud Function cleanup too)
      if (user && profileReady) {
        await saveSubjectiveEvalToFirestore(user.uid, record);
      }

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
      setActiveEvalId(finalizedRecord.id);

      // Clear temporary student sheet copies from browser memory immediately after marks are synced
      setStudentSheetFiles([]);
      setStudentAnswerText('');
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
  const handleManualMarkAdjust = (questionIndex: number, rawValue: string) => {
    if (!activeEvaluation) return;
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;

    let updatedForCloud: SubjectiveEvaluationRecord | null = null;
    setSavedEvaluations((prev) =>
      prev.map((rec) => {
        if (rec.id !== activeEvaluation.id) return rec;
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
  };

  const handleDeleteEvaluationRecord = (rec: SubjectiveEvaluationRecord) => {
    setSavedEvaluations((prev) => prev.filter((item) => item.id !== rec.id));
    if (activeEvalId === rec.id) {
      const next = savedEvaluations.find((item) => item.id !== rec.id);
      setActiveEvalId(next?.id ?? null);
    }
    if (user && profileReady) {
      void deleteSubjectiveEvalFromFirestore(user.uid, rec.id).catch(() => {
        // Ignore transient offline delete errors
      });
    }
  };

  const handleClearStudentForNext = () => {
    setSelectedStudentId('');
    setStudentName('');
    setRollNo('');
    setStudentAnswerText('');
    setStudentSheetFiles([]);
    setEvalError(null);
  };

  const hasActiveKeyContent = answerKeyText.trim().length > 0 || answerKeyFiles.length > 0;

  return (
    <div className="space-y-6">
      {/* HEADER BAR */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-indigo-800">
              {isOr
                ? 'AI ଶିକ୍ଷକ ମୂଲ୍ୟାଙ୍କନ · ସମାନ ଶ୍ରେଣୀ-ଛାତ୍ର ଡାଟାବେସ୍ ଓ ସୁରକ୍ଷିତ ଅଟୋ-ଡିଲିଟ୍'
                : 'AI Teacher Grader · Shared Class Database & Zero-Retention Student Copy Cleanup'}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950">
              {isOr ? 'ବିଷୟଭିତ୍ତିକ ଉତ୍ତର ଖାତା ମୂଲ୍ୟାଙ୍କନ' : 'Subjective Paper Evaluation'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
              {isOr
                ? 'ଅପଲୋଡ୍ ହୋଇଥିବା ଉତ୍ତର ସୂଚୀ ଲୋକାଲ୍ ଷ୍ଟୋରେଜ୍‌ରେ ସୁରକ୍ଷିତ ରହେ। ମାର୍କ ସିଙ୍କ୍ ହେବା ମାତ୍ରେ ଛାତ୍ରଙ୍କ ଉତ୍ତର ଖାତା ସର୍ଭରରୁ ଅଟୋ-ଡିଲିଟ୍ ହୋଇଯାଏ। OMR ଓ Subjective ପାଇଁ ଗୋଟିଏ ଶ୍ରେଣୀ ତାଲିକା ବ୍ୟବହାର ହୁଏ।'
                : 'Uploaded Answer Keys stay saved in local storage until you manually delete them. Student answer copies are deleted from the server immediately after marks sync, and student rosters stay linked with OMR.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowRosterDrawer((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[42px] transition ${
                showRosterDrawer
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Users className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {isOr
                  ? `ସମାନ ଶ୍ରେଣୀ ତାଲିକା (${rosters.length} · ${totalStudentsCount})`
                  : `Shared Classes (${rosters.length} · ${totalStudentsCount})`}
              </span>
            </button>

            <button
              type="button"
              onClick={handleLoadSamplePaper}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
            >
              <Sparkles className="w-4 h-4 text-indigo-700 shrink-0" />
              <span>{isOr ? 'ନମୁନା ପ୍ରଶ୍ନ ଓ ଖାତା' : 'Load Sample Paper'}</span>
            </button>

            <button
              type="button"
              onClick={handleLoadMultilingualDemoBatch}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-indigo-900 hover:bg-indigo-100 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
            >
              <FileDown className="w-4 h-4 text-indigo-700 shrink-0" />
              <span>
                {isOr
                  ? 'ବହୁଭାଷୀ ଡେମୋ ବ୍ୟାଚ୍ (Odia/Hindi/Eng)'
                  : 'Demo Merit Batch (Odia/Hindi/Eng)'}
              </span>
            </button>

            {savedEvaluations.length > 0 && (
              <button
                type="button"
                onClick={() => exportBatchEvaluationsExcel(savedEvaluations)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>
                  {isOr
                    ? `ସବୁ ଛାତ୍ର Excel (${savedEvaluations.length})`
                    : `Export Class Excel (${savedEvaluations.length})`}
                </span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* SHARED CLASS & STUDENT DATABASE MANAGER DRAWER (SAME SOURCE AS OMR TAB) */}
      {showRosterDrawer && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-950 flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-700" />
                <span>
                  {isOr
                    ? 'ସମାନ ଶ୍ରେଣୀ ଓ ଛାତ୍ର ଡାଟାବେସ୍ (OMR + Subjective)'
                    : 'Shared Class & Student Database (Linked with OMR Scanner)'}
                </span>
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {isOr
                  ? 'ଏଠାରେ ଥରେ ଶ୍ରେଣୀ କିମ୍ବା ଛାତ୍ର ଯୋଗ/ସମ୍ପାଦନ କଲେ OMR ଓ ବିଷୟଭିତ୍ତିକ ମୂଲ୍ୟାଙ୍କନ ଉଭୟରେ ତୁରନ୍ତ ଉପଲବ୍ଧ ହେବ।'
                  : 'Add or update classes and students once — changes sync automatically across both OMR and Subjective evaluation.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRosterDrawer(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}</span>
            </button>
          </div>
          <ClassRosterManager
            lang={lang}
            rosters={rosters}
            selectedClassId={activeClass?.id || ''}
            onSelectClassId={(id) => {
              setActiveClassId(id);
              setSelectedStudentId('');
            }}
            onUpdateRosters={updateRosters}
            onJumpToGenerator={(id) => {
              setActiveClassId(id);
              setShowRosterDrawer(false);
            }}
            onJumpToScanner={(id) => {
              setActiveClassId(id);
              setShowRosterDrawer(false);
            }}
          />
        </section>
      )}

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
                  placeholder="Ichhapur High School"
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
            {(selectedStudentId ||
              studentName ||
              rollNo ||
              studentAnswerText ||
              studentSheetFiles.length > 0) && (
              <button
                type="button"
                onClick={handleClearStudentForNext}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 whitespace-nowrap cursor-pointer"
              >
                {isOr ? 'ପରବର୍ତ୍ତୀ ଛାତ୍ର' : 'Clear for Next'}
              </button>
            )}
          </div>

          {/* Shared Class Student Roster Picker */}
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-emerald-950 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-emerald-700" />
                <span>
                  {isOr
                    ? `${resolvedClassName} ଛାତ୍ର ତାଲିକାରୁ ବାଛନ୍ତୁ`
                    : `Select Student from ${resolvedClassName} Roster`}
                </span>
              </label>
              <button
                type="button"
                onClick={() => setShowRosterDrawer(true)}
                className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                {isOr ? '+ ଛାତ୍ର ଯୋଗ / ସମ୍ପାଦନ' : '+ Manage Roster'}
              </button>
            </div>
            <select
              value={selectedStudentId}
              onChange={(e) => handleSelectRosterStudent(e.target.value)}
              className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm text-slate-950 min-h-[40px]"
            >
              <option value="">
                {sortedClassStudents.length > 0
                  ? isOr
                    ? '— ତାଲିକାରୁ ଛାତ୍ର ବାଛନ୍ତୁ (କିମ୍ବା ତଳେ ଟାଇପ୍ / ଅଟୋ-ଚିହ୍ନଟ) —'
                    : '— Pick student from shared roster (or auto-detect from sheet) —'
                  : isOr
                  ? 'ଏହି ଶ୍ରେଣୀରେ କୌଣସି ଛାତ୍ର ନାହାନ୍ତି'
                  : 'No students in this class yet — click Manage Roster'}
              </option>
              {sortedClassStudents.map((stu) => (
                <option key={stu.id} value={stu.id}>
                  {activeClass ? formatRollDigits(stu.rollNumber, activeClass.rollDigits) : stu.rollNumber} —{' '}
                  {stu.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isOr ? 'ଛାତ୍ର/ଛାତ୍ରୀଙ୍କ ନାମ (ଐଚ୍ଛିକ)' : 'Student Name (Optional)'}
              </label>
              <input
                type="text"
                value={studentName}
                onChange={(e) => {
                  setStudentName(e.target.value);
                  setSelectedStudentId('');
                }}
                placeholder={isOr ? 'ଯଥା: ଅନନ୍ୟା ମହାନ୍ତି' : 'e.g., Ananya Mohanty (or auto-read from sheet)'}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[42px]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isOr ? 'ରୋଲ୍ ନମ୍ବର' : 'Roll No.'}
              </label>
              <input
                type="text"
                value={rollNo}
                onChange={(e) => {
                  setRollNo(e.target.value);
                  setSelectedStudentId('');
                }}
                placeholder="014"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono-tabular text-slate-950 min-h-[42px]"
              />
            </div>
          </div>

          {/* Student Sheet Upload / Camera Capture */}
          <div className="space-y-2.5">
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

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/40 px-3 py-2 text-xs">
              <label className="inline-flex items-center gap-2 font-semibold text-indigo-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fastEnhanceEnabled}
                  onChange={(e) => setFastEnhanceEnabled(e.target.checked)}
                  className="w-4 h-4 rounded border-indigo-300 text-indigo-700"
                />
                <Wand2 className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                <span>
                  {isOr
                    ? 'ଦ୍ରୁତ ହସ୍ତଲିଖିତ ସ୍କାନ୍ ଉନ୍ନତିକରଣ (Auto-Crop · Deskew · Contrast)'
                    : 'Fast Handwriting Preprocess (Auto-Crop · Auto-Deskew · Ink Contrast)'}
                </span>
              </label>
              <span className="text-[11px] font-medium text-indigo-800">
                {isOr ? 'ଓଡ଼ିଆ / ହିନ୍ଦୀ / ଇଂରାଜୀ ଅଟୋ-ଚିହ୍ନଟ' : 'Auto-detects Odia / Hindi / English'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={convertingTarget === 'student'}
                onClick={() => studentFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 cursor-pointer min-h-[40px]"
              >
                {convertingTarget === 'student' ? (
                  <Loader2 className="w-4 h-4 text-emerald-800 animate-spin" />
                ) : (
                  <ImagePlus className="w-4 h-4 text-emerald-800" />
                )}
                <span>
                  {convertingTarget === 'student'
                    ? isOr
                      ? 'Auto-Crop ଓ ପ୍ରକ୍ରିୟାକରଣ...'
                      : 'Enhancing & deskewing...'
                    : isOr
                    ? `ଉତ୍ତର ଖାତା ଫଟୋ/HEIC/PDF (${studentSheetFiles.length}/6)`
                    : `Upload Pages / HEIC / PDF (${studentSheetFiles.length}/6)`}
                </span>
              </button>

              <button
                type="button"
                disabled={convertingTarget === 'student'}
                onClick={() => studentCameraInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 cursor-pointer min-h-[40px]"
              >
                <Camera className="w-4 h-4 text-emerald-800" />
                <span>{isOr ? 'କ୍ୟାମେରାରେ ଫଟୋ ଉଠାନ୍ତୁ' : 'Scan Page via Camera'}</span>
              </button>
            </div>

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
                      <div className="px-2 py-1 bg-white border-t border-slate-200 text-[10px] font-mono-tabular font-semibold text-emerald-900 truncate">
                        {file.preprocessNote || 'HEIC→JPG'}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setStudentSheetFiles((prev) => prev.filter((item) => item.id !== file.id))
                      }
                      aria-label={`Remove page ${idx + 1}`}
                      className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-slate-900/80 text-white flex items-center justify-center hover:bg-red-700 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              rows={6}
              value={studentAnswerText}
              onChange={(e) => setStudentAnswerText(e.target.value)}
              placeholder={
                isOr
                  ? 'କିମ୍ବା ଛାତ୍ରଙ୍କ ଲିଖିତ ଉତ୍ତର ଏଠାରେ ଟାଇପ୍ / ପେଷ୍ଟ କରନ୍ତୁ...'
                  : 'Or paste/type student answers directly here (optional if answer sheet photos/PDF are uploaded above)...'
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-xs sm:text-sm text-slate-950 leading-relaxed resize-y"
            />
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

      {/* ACTIVE EVALUATION REPORT + DOWNLOAD CSV / EXCEL */}
      {activeEvaluation && (
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-200 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-500">
                  <span>{activeEvaluation.examTitle}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{activeEvaluation.className}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{activeEvaluation.subject}</span>
                </p>
                <h3 className="text-xl sm:text-2xl font-bold text-slate-950">
                  {activeEvaluation.studentName}{' '}
                  <span className="text-sm font-mono-tabular font-semibold text-slate-500">
                    ({isOr ? 'ରୋଲ୍' : 'Roll'}: {activeEvaluation.rollNo})
                  </span>
                </h3>
                {activeEvaluation.answerCopyPurgedAt && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isOr
                        ? 'ମାର୍କ ସିଙ୍କ୍ ପରେ ଛାତ୍ରଙ୍କ ଉତ୍ତର ଖାତା ସର୍ଭରରୁ ସ୍ୱୟଂଚାଳିତ ଭାବେ ଡିଲିଟ୍ ହୋଇଛି'
                        : 'Student answer copy auto-deleted from server after marks synced'}
                    </span>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => exportSingleEvaluationExcel(activeEvaluation)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-4 py-2.5 text-xs sm:text-sm font-semibold hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
                >
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  <span>{isOr ? 'Excel (.xlsx) ଡାଉନଲୋଡ୍' : 'Download Excel (.xlsx)'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => exportSingleEvaluationCsv(activeEvaluation)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white text-slate-800 px-4 py-2.5 text-xs sm:text-sm font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
                >
                  <Download className="w-4 h-4 text-emerald-800 shrink-0" />
                  <span>{isOr ? 'CSV ଡାଉନଲୋଡ୍' : 'Download CSV'}</span>
                </button>
              </div>
            </div>

            {/* 4-Column Score KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 pt-2 border-t border-slate-100">
              <div className="pt-2 sm:pt-0 sm:pr-4">
                <p className="text-xs font-semibold text-slate-500">
                  {isOr ? 'ମୋଟ ପ୍ରାପ୍ତ ମାର୍କ' : 'Total Marks Awarded'}
                </p>
                <p className="text-2xl font-bold text-slate-950 font-mono-tabular mt-0.5">
                  {activeEvaluation.totalMarksAwarded} / {activeEvaluation.totalMaxMarks}
                </p>
              </div>

              <div className="pt-2 sm:pt-0 sm:px-4">
                <p className="text-xs font-semibold text-slate-500">
                  {isOr ? 'ଶତକଡ଼ା (%)' : 'Percentage'}
                </p>
                <p className="text-2xl font-bold text-emerald-800 font-mono-tabular mt-0.5">
                  {activeEvaluation.percentage}%
                </p>
              </div>

              <div className="pt-2 sm:pt-0 sm:px-4">
                <p className="text-xs font-semibold text-slate-500">
                  {isOr ? 'ପ୍ରଦର୍ଶନ ସ୍ତର ଓ ଗ୍ରେଡ୍' : 'Performance Tier & Grade'}
                </p>
                <p className="text-lg sm:text-xl font-bold text-indigo-900 mt-0.5">
                  {activeEvaluation.feedbackTier || computeFeedbackTier(activeEvaluation.percentage)}{' '}
                  <span className="font-mono-tabular text-sm text-slate-500">
                    ({activeEvaluation.grade})
                  </span>
                </p>
              </div>

              <div className="pt-2 sm:pt-0 sm:pl-4">
                <p className="text-xs font-semibold text-slate-500">
                  {isOr ? 'ଚିହ୍ନିତ ଲିପି ଓ ପ୍ରଶ୍ନ' : 'Detected Script & Questions'}
                </p>
                <p className="text-lg sm:text-xl font-bold text-slate-950 mt-0.5">
                  {inferDetectedScript(activeEvaluation)}{' '}
                  <span className="font-mono-tabular text-sm text-slate-500">
                    · {activeEvaluation.questions.length} Qs
                  </span>
                </p>
              </div>
            </div>

            {activeEvaluation.overallSummary && (
              <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-xl p-4">
                {activeEvaluation.overallSummary}
              </p>
            )}
          </div>

          {/* Question-By-Question Marks & Detailed Improvement Feedback */}
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-base font-bold text-slate-950">
                {isOr
                  ? 'ପ୍ରଶ୍ନ-ଭିତ୍ତିକ ମାର୍କ ଓ ବିସ୍ତୃତ ଉନ୍ନତି ପରାମର୍ଶ'
                  : 'Question-by-Question Marking & Detailed Feedback'}
              </h4>
              <p className="text-xs text-slate-500">
                {isOr
                  ? 'ଶିକ୍ଷକ ଚାହିଁଲେ ମାର୍କ ବାକ୍ସରେ ପରିବର୍ତ୍ତନ କରିପାରିବେ (ଅଟୋ-ହିସାବ)'
                  : 'Teachers can fine-tune any mark inline — totals recalculate automatically'}
              </p>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {activeEvaluation.questions.map((q, idx) => {
                const pct = q.maxMarks > 0 ? Math.round((q.marksAwarded / q.maxMarks) * 100) : 0;
                const statusColor =
                  pct >= 85
                    ? 'text-emerald-800'
                    : pct >= 50
                    ? 'text-amber-700'
                    : 'text-red-700';

                return (
                  <div key={`${q.questionNo}-${idx}`} className="p-4 sm:p-5 bg-white space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className="font-mono-tabular font-bold text-indigo-800">
                            {q.questionNo}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className={`font-bold ${statusColor}`}>{q.status}</span>
                          {q.matchedLocation && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="text-slate-500 font-medium">
                                {q.matchedLocation}
                              </span>
                            </>
                          )}
                        </div>
                        <h5 className="text-sm sm:text-base font-bold text-slate-950">
                          {q.questionTopic}
                        </h5>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 font-mono-tabular">
                        <label className="text-xs font-semibold text-slate-500 sr-only">
                          Marks for {q.questionNo}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={q.maxMarks}
                          step={0.5}
                          value={q.marksAwarded}
                          onChange={(e) => handleManualMarkAdjust(idx, e.target.value)}
                          aria-label={`Marks awarded for ${q.questionNo}`}
                          className="w-20 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-right text-base font-bold text-slate-950"
                        />
                        <span className="text-sm font-bold text-slate-500">
                          / {q.maxMarks}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600">
                      <strong className="text-slate-800">
                        {isOr ? 'ଛାତ୍ରଙ୍କ ଉତ୍ତର ସାରାଂଶ:' : 'Student Response:'}
                      </strong>{' '}
                      {q.studentResponseSummary}
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {q.keyPointsCovered.length > 0 && (
                        <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/80 p-3 space-y-1">
                          <p className="font-bold text-emerald-900">
                            {isOr ? 'ସଠିକ୍ ବିନ୍ଦୁ (Key Points Covered)' : 'Key Points Covered'}
                          </p>
                          <ul className="list-disc pl-4 space-y-0.5 text-emerald-950">
                            {q.keyPointsCovered.map((pt, pIdx) => (
                              <li key={pIdx}>{pt}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {q.missingPoints.length > 0 && (
                        <div className="rounded-lg bg-amber-50/70 border border-amber-200/80 p-3 space-y-1">
                          <p className="font-bold text-amber-900">
                            {isOr ? 'ବାକି ରହିଥିବା ବିନ୍ଦୁ (Missing Points)' : 'Missing / Incomplete Points'}
                          </p>
                          <ul className="list-disc pl-4 space-y-0.5 text-amber-950">
                            {q.missingPoints.map((pt, pIdx) => (
                              <li key={pIdx}>{pt}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {(q.mistakesHighlighted || q.howToGetFullMarks) ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm">
                        <div className="rounded-lg bg-rose-50/70 border border-rose-200/80 p-3 space-y-1">
                          <p className="text-xs font-bold text-rose-900">
                            {isOr
                              ? 'ଚିହ୍ନିତ ତ୍ରୁଟି (ଛାତ୍ରଙ୍କ ଲିପିରେ)'
                              : "Highlighted Mistakes (In Student's Script)"}
                          </p>
                          <p className="text-rose-950 leading-relaxed">
                            {q.mistakesHighlighted ||
                              (q.missingPoints.length > 0
                                ? q.missingPoints.join('; ')
                                : q.detailedFeedback)}
                          </p>
                        </div>

                        <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/80 p-3 space-y-1">
                          <p className="text-xs font-bold text-emerald-900">
                            {isOr
                              ? 'ପୂର୍ଣ୍ଣ ମାର୍କ ପାଇଁ କିପରି ଲେଖିବେ (ଆଦର୍ଶ ଉତ୍ତର)'
                              : 'How to Write for Full Marks (Ideal Answer Guide)'}
                          </p>
                          <p className="text-emerald-950 leading-relaxed">
                            {q.howToGetFullMarks || q.detailedFeedback}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs sm:text-sm text-slate-800 leading-relaxed">
                        <strong className="text-slate-950">
                          {isOr ? 'ଉନ୍ନତି ପାଇଁ ବିସ୍ତୃତ ପରାମର୍ଶ:' : 'Detailed Improvement Feedback:'}
                        </strong>{' '}
                        {q.detailedFeedback}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {(activeEvaluation.strengths.length > 0 || activeEvaluation.improvementPlan.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2">
                  <h5 className="text-sm font-bold text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>{isOr ? 'ମୁଖ୍ୟ ସବଳତା (Strengths)' : 'Key Strengths'}</span>
                  </h5>
                  <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-800">
                    {activeEvaluation.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2">
                  <h5 className="text-sm font-bold text-amber-900">
                    {isOr ? 'ପରବର୍ତ୍ତୀ ପରୀକ୍ଷା ପାଇଁ ଉନ୍ନତି ଯୋଜନା' : 'Actionable Improvement Plan'}
                  </h5>
                  <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-800">
                    {activeEvaluation.improvementPlan.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* EVALUATED STUDENTS BATCH REGISTER (WITH BATCH SELECTION & MERIT-BASED SORTING) */}
      {savedEvaluations.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden no-print">
          <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-950 flex flex-wrap items-center gap-2">
                <span>
                  {isOr
                    ? `ମେରିଟ୍ କ୍ରମାନୁସାରେ ଛାତ୍ର ତାଲିକା (${meritSortedRegister.length})`
                    : `Merit-Sorted Evaluated Papers Register (${meritSortedRegister.length})`}
                </span>
                {user && profileReady && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                    <Cloud className="w-3.5 h-3.5" />
                    {isOr ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍' : 'Cloud Synced'}
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOr
                  ? `ସର୍ବାଧିକ ମାର୍କ ଅନୁସାରେ ସ୍ୱୟଂଚାଳିତ ର‍୍ୟାଙ୍କିଂ · A4 PDF ପାଇଁ ${selectedRecordsForPdf.length} ଜଣ ଛାତ୍ର ଚୟନିତ`
                  : `Auto-ranked by Total Marks descending · ${selectedRecordsForPdf.length} selected for printable A4 PDF report below`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {registerClassOptions.length > 1 && (
                <select
                  value={registerClassFilter}
                  onChange={(e) => setRegisterClassFilter(e.target.value)}
                  aria-label={isOr ? 'ଶ୍ରେଣୀ ଫିଲ୍ଟର' : 'Filter by class'}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 min-h-[38px]"
                >
                  <option value="ALL">
                    {isOr ? `ସମସ୍ତ ଶ୍ରେଣୀ (${savedEvaluations.length})` : `All Classes (${savedEvaluations.length})`}
                  </option>
                  {registerClassOptions.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={toggleSelectAllVisible}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white text-slate-800 px-3 py-2 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap cursor-pointer min-h-[38px]"
              >
                {allVisibleSelected ? (
                  <CheckSquare className="w-3.5 h-3.5 text-indigo-700" />
                ) : (
                  <Square className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>
                  {allVisibleSelected
                    ? isOr
                      ? 'ସବୁ ଅଚୟନ'
                      : 'Deselect All'
                    : isOr
                      ? 'ସବୁ ଚୟନ'
                      : 'Select All'}
                </span>
              </button>

              <a
                href="#subjective-batch-pdf-section"
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 text-white px-3.5 py-2 text-xs font-semibold hover:bg-indigo-800 whitespace-nowrap min-h-[38px]"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>
                  {isOr
                    ? `A4 PDF ରିପୋର୍ଟ (${selectedRecordsForPdf.length})`
                    : `A4 PDF Report (${selectedRecordsForPdf.length})`}
                </span>
              </a>

              <button
                type="button"
                onClick={() =>
                  exportBatchEvaluationsExcel(
                    selectedRecordsForPdf.length > 0 ? selectedRecordsForPdf : meritSortedRegister
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-3.5 py-2 text-xs font-semibold hover:bg-slate-800 whitespace-nowrap cursor-pointer min-h-[38px]"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{isOr ? 'Excel (.xlsx)' : 'Export Excel'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportBatchEvaluationsCsv(
                    selectedRecordsForPdf.length > 0 ? selectedRecordsForPdf : meritSortedRegister
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white text-slate-800 px-3 py-2 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap cursor-pointer min-h-[38px]"
              >
                <Download className="w-3.5 h-3.5 text-emerald-800" />
                <span>{isOr ? 'CSV' : 'CSV'}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-3 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      aria-label={isOr ? 'ସବୁ ଛାତ୍ର ଚୟନ କରନ୍ତୁ' : 'Select all students'}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-700 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-3 font-semibold">{isOr ? 'ର‍୍ୟାଙ୍କ୍' : 'Rank'}</th>
                  <th className="py-3 px-3 font-semibold">{isOr ? 'ରୋଲ୍' : 'Roll'}</th>
                  <th className="py-3 px-3 font-semibold">{isOr ? 'ଛାତ୍ର ନାମ' : 'Student'}</th>
                  <th className="py-3 px-3 font-semibold">{isOr ? 'ଲିପି' : 'Script'}</th>
                  <th className="py-3 px-3 font-semibold">{isOr ? 'ଶ୍ରେଣୀ / ବିଷୟ' : 'Class / Subject'}</th>
                  <th className="py-3 px-3 font-semibold text-right">{isOr ? 'ମାର୍କ' : 'Marks'}</th>
                  <th className="py-3 px-3 font-semibold text-right">%</th>
                  <th className="py-3 px-3 font-semibold">{isOr ? 'ସ୍ତର' : 'Feedback Tier'}</th>
                  <th className="py-3 px-3 font-semibold text-right">{isOr ? 'କାର୍ଯ୍ୟ' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {meritSortedRegister.map((rec, rankIdx) => {
                  const isCurrent = rec.id === activeEvalId;
                  const isChecked = selectedEvalIds.has(rec.id);
                  const detectedScript = inferDetectedScript(rec);
                  const tier = rec.feedbackTier || computeFeedbackTier(rec.percentage);
                  return (
                    <tr
                      key={rec.id}
                      onClick={() => setActiveEvalId(rec.id)}
                      className={`cursor-pointer transition-colors ${
                        isCurrent ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td
                        className="py-3 px-3 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectEval(rec.id)}
                          aria-label={`Select ${rec.studentName} for A4 PDF`}
                          className="w-4 h-4 rounded border-slate-300 text-indigo-700 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3 font-mono-tabular font-extrabold text-indigo-900">
                        #{rankIdx + 1}
                      </td>
                      <td className="py-3 px-3 font-mono-tabular font-semibold text-slate-700">
                        {rec.rollNo}
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-950">{rec.studentName}</td>
                      <td className="py-3 px-3 text-xs font-semibold text-slate-700">
                        {detectedScript}
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        {rec.className} · {rec.subject}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular font-bold text-slate-950 whitespace-nowrap">
                        {rec.totalMarksAwarded} / {rec.totalMaxMarks}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-emerald-800">
                        {rec.percentage.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 font-semibold text-xs text-slate-800 whitespace-nowrap">
                        {tier}
                      </td>
                      <td
                        className="py-3 px-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => exportSingleEvaluationExcel(rec)}
                            aria-label={`Download Excel for ${rec.studentName}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                          >
                            <FileSpreadsheet className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportSingleEvaluationCsv(rec)}
                            aria-label={`Download CSV for ${rec.studentName}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-950 hover:bg-slate-100 cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEvaluationRecord(rec)}
                            aria-label={`Delete evaluation for ${rec.studentName}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* PRINTABLE A4 MERIT PDF REPORT GENERATOR (5-COLUMN TABLE + STRUCTURED JSON) */}
      {savedEvaluations.length > 0 && (
        <SubjectiveBatchPdfReport
          lang={lang}
          selectedRecords={selectedRecordsForPdf}
          schoolName={schoolName}
          onSchoolNameChange={setSchoolName}
          defaultClassName={resolvedClassName}
          defaultSubject={subject}
          defaultExamTitle={examTitle}
        />
      )}
    </div>
  );
}
