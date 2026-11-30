import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderLock,
  HeartPulse,
  Droplet,
  Scale,
  FileUp,
  FileText,
  Image as ImageIcon,
  Calendar,
  Search,
  Eye,
  Download,
  Trash2,
  Printer,
  Plus,
  X,
  Info,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  UserRound,
  Activity,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  getLocalDateKey,
  type MedicalIdProfile,
} from '../../utils/swasthyaStorage';
import {
  ALLOWED_VAULT_MIME_TYPES,
  MAX_VAULT_FILE_BYTES,
  calculateBmi,
  createSampleVitalsForDemo,
  deleteVaultFileBlob,
  formatFileSize,
  getBpReferenceTag,
  getSugarReferenceTag,
  loadHealthProfileMetrics,
  loadVaultDocuments,
  loadVaultFileBlob,
  loadVitalLogs,
  saveHealthProfileMetrics,
  saveVaultDocuments,
  saveVaultFileBlob,
  saveVitalLogs,
  type BloodSugarContext,
  type HealthProfileMetrics,
  type HealthVaultDocument,
  type HealthVitalLog,
  type VaultDocCategory,
  type VitalReadingType,
} from '../../utils/healthLockerStore';
import { ReadAloudButton } from '../ReadAloudButton';

interface HealthLockerTabProps {
  lang: Language;
  medicalId: MedicalIdProfile;
  onUpdateMedicalId: (updater: (prev: MedicalIdProfile) => MedicalIdProfile) => void;
}

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'] as const;

const CHRONIC_PRESETS = [
  { en: 'Hypertension (BP)', or: 'ଉଚ୍ଚ ରକ୍ତଚାପ (BP)' },
  { en: 'Type-2 Diabetes', or: 'ମଧୁମେହ (Diabetes)' },
  { en: 'Thyroid', or: 'ଥାଇରଏଡ୍' },
  { en: 'Asthma', or: 'ଶ୍ୱାସରୋଗ (Asthma)' },
  { en: 'Arthritis', or: 'ଗଣ୍ଠିବାତ' },
] as const;

type TimelineFilter =
  | 'all'
  | 'bp'
  | 'sugar'
  | 'other_vitals'
  | 'prescription'
  | 'lab_report'
  | 'certificate'
  | 'discharge';

type DateRangeFilter = 'all' | '7d' | '30d' | '180d';

interface TimelineEntry {
  id: string;
  timestampMs: number;
  dateLabel: string;
  timeLabel: string;
  kind: 'vital' | 'document';
  vital?: HealthVitalLog;
  doc?: HealthVaultDocument;
}

function getLocalDateTimeInputDefault(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

export function HealthLockerTab({
  lang,
  medicalId,
  onUpdateMedicalId,
}: HealthLockerTabProps) {
  const isOr = lang === 'or';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 1. Vitals & Profile Tracker state
  const [profileMetrics, setProfileMetrics] = useState<HealthProfileMetrics>(() =>
    loadHealthProfileMetrics()
  );
  const [profileSavedToast, setProfileSavedToast] = useState(false);

  const [vitalLogs, setVitalLogs] = useState<HealthVitalLog[]>(() => loadVitalLogs());
  const [vitalFormType, setVitalFormType] = useState<VitalReadingType>('bp');
  const [vitalRecordedAt, setVitalRecordedAt] = useState<string>(() =>
    getLocalDateTimeInputDefault()
  );
  const [systolicInput, setSystolicInput] = useState('120');
  const [diastolicInput, setDiastolicInput] = useState('80');
  const [pulseInput, setPulseInput] = useState('72');
  const [sugarInput, setSugarInput] = useState('105');
  const [sugarContext, setSugarContext] = useState<BloodSugarContext>('fasting');
  const [weightVitalInput, setWeightVitalInput] = useState(profileMetrics.weightKg || '');
  const [spo2Input, setSpo2Input] = useState('98');
  const [tempInput, setTempInput] = useState('98.4');
  const [vitalNotes, setVitalNotes] = useState('');
  const [vitalError, setVitalError] = useState<string | null>(null);

  // 2. Document & Prescription Vault state
  const [vaultDocs, setVaultDocs] = useState<HealthVaultDocument[]>(() => loadVaultDocuments());
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<VaultDocCategory>('prescription');
  const [docDate, setDocDate] = useState<string>(() => getLocalDateKey());
  const [docDoctor, setDocDoctor] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Document Preview Lightbox state
  const [previewDoc, setPreviewDoc] = useState<HealthVaultDocument | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // 3. Unified Chronological Timeline Filters
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');
  const [dateRange, setDateRange] = useState<DateRangeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Persist local stores automatically
  useEffect(() => {
    saveHealthProfileMetrics(profileMetrics);
  }, [profileMetrics]);

  useEffect(() => {
    saveVitalLogs(vitalLogs);
  }, [vitalLogs]);

  useEffect(() => {
    saveVaultDocuments(vaultDocs);
  }, [vaultDocs]);

  // Revoke object URL cleanly when preview closes or unmounts
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Escape key closes preview lightbox
  useEffect(() => {
    if (!previewDoc) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        handleClosePreview();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewDoc]);

  const bmiValue = useMemo(
    () => calculateBmi(profileMetrics.heightCm, profileMetrics.weightKg),
    [profileMetrics.heightCm, profileMetrics.weightKg]
  );

  const latestBp = useMemo(
    () =>
      [...vitalLogs]
        .filter((v) => v.type === 'bp' && v.systolic && v.diastolic)
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0] ?? null,
    [vitalLogs]
  );

  const latestSugar = useMemo(
    () =>
      [...vitalLogs]
        .filter((v) => v.type === 'sugar' && typeof v.sugarValue === 'number')
        .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))[0] ?? null,
    [vitalLogs]
  );

  const recentBpHistory = useMemo(
    () =>
      [...vitalLogs]
        .filter((v) => v.type === 'bp' && v.systolic && v.diastolic)
        .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
        .slice(-7),
    [vitalLogs]
  );

  const recentSugarHistory = useMemo(
    () =>
      [...vitalLogs]
        .filter((v) => v.type === 'sugar' && typeof v.sugarValue === 'number' && v.sugarContext !== 'hba1c')
        .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
        .slice(-7),
    [vitalLogs]
  );

  // Profile Helpers
  const handleSaveProfileFeedback = () => {
    setProfileMetrics((prev) => ({ ...prev, updatedAt: new Date().toISOString() }));
    setProfileSavedToast(true);
    window.setTimeout(() => setProfileSavedToast(false), 2000);
  };

  const handleAppendChronicCondition = (condition: string) => {
    const current = (medicalId.chronicConditions || '').trim();
    const cleaned =
      current.toLowerCase() === 'none reported' || current.toLowerCase() === 'none'
        ? ''
        : current;
    if (cleaned.toLowerCase().includes(condition.toLowerCase())) return;
    const nextVal = cleaned ? `${cleaned}, ${condition}` : condition;
    onUpdateMedicalId((prev) => ({ ...prev, chronicConditions: nextVal }));
  };

  // Log Vital Handler
  const handleAddVital = (e: React.FormEvent) => {
    e.preventDefault();
    setVitalError(null);

    const recordId = `vital-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const timestamp = vitalRecordedAt || getLocalDateTimeInputDefault();
    const cleanNote = vitalNotes.trim() || undefined;

    if (vitalFormType === 'bp') {
      const sys = Math.round(Number(systolicInput));
      const dia = Math.round(Number(diastolicInput));
      const pulse = pulseInput.trim() ? Math.round(Number(pulseInput)) : undefined;
      if (!sys || !dia || sys < 50 || sys > 280 || dia < 30 || dia > 180) {
        setVitalError(
          isOr
            ? 'ଦୟାକରି ସଠିକ୍ ରକ୍ତଚାପ (Systolic 50–280, Diastolic 30–180 mmHg) ଲେଖନ୍ତୁ।'
            : 'Enter valid blood pressure values (Systolic 50–280, Diastolic 30–180 mmHg).'
        );
        return;
      }
      const item: HealthVitalLog = {
        id: recordId,
        type: 'bp',
        recordedAt: timestamp,
        systolic: sys,
        diastolic: dia,
        pulseBpm: pulse && pulse >= 30 && pulse <= 220 ? pulse : undefined,
        notes: cleanNote,
      };
      setVitalLogs((prev) => [item, ...prev]);
    } else if (vitalFormType === 'sugar') {
      const val = Number(sugarInput);
      const maxVal = sugarContext === 'hba1c' ? 20 : 700;
      const minVal = sugarContext === 'hba1c' ? 3 : 25;
      if (!val || val < minVal || val > maxVal) {
        setVitalError(
          isOr
            ? 'ଦୟାକରି ସଠିକ୍ ରକ୍ତ ଶର୍କରା ମୂଲ୍ୟ ଲେଖନ୍ତୁ।'
            : 'Enter a valid blood sugar reading.'
        );
        return;
      }
      const item: HealthVitalLog = {
        id: recordId,
        type: 'sugar',
        recordedAt: timestamp,
        sugarValue: Number(val.toFixed(1)),
        sugarContext,
        notes: cleanNote,
      };
      setVitalLogs((prev) => [item, ...prev]);
    } else if (vitalFormType === 'weight') {
      const w = Number(weightVitalInput);
      if (!w || w < 10 || w > 350) {
        setVitalError(isOr ? 'ସଠିକ୍ ଓଜନ (kg) ଲେଖନ୍ତୁ।' : 'Enter a valid weight in kg.');
        return;
      }
      const item: HealthVitalLog = {
        id: recordId,
        type: 'weight',
        recordedAt: timestamp,
        weightKg: Number(w.toFixed(1)),
        notes: cleanNote,
      };
      setVitalLogs((prev) => [item, ...prev]);
      setProfileMetrics((prev) => ({
        ...prev,
        weightKg: String(Number(w.toFixed(1))),
        updatedAt: new Date().toISOString(),
      }));
    } else if (vitalFormType === 'spo2') {
      const sp = Math.round(Number(spo2Input));
      if (!sp || sp < 50 || sp > 100) {
        setVitalError(isOr ? 'ସଠିକ୍ SpO2 (50–100%) ଲେଖନ୍ତୁ।' : 'Enter valid SpO2 (50–100%).');
        return;
      }
      setVitalLogs((prev) => [
        { id: recordId, type: 'spo2', recordedAt: timestamp, spo2Percent: sp, notes: cleanNote },
        ...prev,
      ]);
    } else if (vitalFormType === 'temp') {
      const tmp = Number(tempInput);
      if (!tmp || tmp < 90 || tmp > 110) {
        setVitalError(isOr ? 'ସଠିକ୍ ତାପମାତ୍ରା (90–110 °F) ଲେଖନ୍ତୁ।' : 'Enter valid temperature (90–110 °F).');
        return;
      }
      setVitalLogs((prev) => [
        {
          id: recordId,
          type: 'temp',
          recordedAt: timestamp,
          tempFahrenheit: Number(tmp.toFixed(1)),
          notes: cleanNote,
        },
        ...prev,
      ]);
    }

    setVitalNotes('');
    setVitalRecordedAt(getLocalDateTimeInputDefault());
  };

  // Vault Document Selection & Upload
  const handleSelectVaultFile = (file: File | null | undefined) => {
    setVaultError(null);
    if (!file) return;
    const mime = (file.type || '').toLowerCase();
    const isPdfByExt = file.name.toLowerCase().endsWith('.pdf');
    const resolvedMime = mime || (isPdfByExt ? 'application/pdf' : '');

    if (!ALLOWED_VAULT_MIME_TYPES.has(resolvedMime)) {
      setVaultError(
        isOr
          ? 'କେବଳ PDF କିମ୍ବା ଫଟୋ (JPG, PNG, WebP) ଅପଲୋଡ୍ କରିପାରିବେ।'
          : 'Only PDF documents and images (JPG, PNG, WebP) are supported.'
      );
      return;
    }

    if (file.size > MAX_VAULT_FILE_BYTES) {
      setVaultError(
        isOr
          ? 'ଫାଇଲ୍ ଆକାର 15 MB ରୁ କମ୍ ହେବା ଉଚିତ୍।'
          : 'File size must be under 15 MB.'
      );
      return;
    }

    setPendingFile(file);
    if (!docTitle.trim()) {
      const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      setDocTitle(baseName.slice(0, 80));
    }
  };

  const handleSaveVaultDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingFile) {
      setVaultError(
        isOr ? 'ଦୟାକରି ପ୍ରଥମେ PDF କିମ୍ବା ଫଟୋ ବାଛନ୍ତୁ।' : 'Please choose a PDF or image file first.'
      );
      return;
    }

    setUploadingDoc(true);
    setVaultError(null);

    try {
      const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const mimeType =
        pendingFile.type ||
        (pendingFile.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

      const storedInIdb = await saveVaultFileBlob(docId, pendingFile);
      let fallbackDataUrl: string | undefined;

      // If IndexedDB is blocked in strict private mode, fallback to data URL for files <= 2MB
      if (!storedInIdb) {
        if (pendingFile.size <= 2 * 1024 * 1024) {
          fallbackDataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () =>
              typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Read failed'));
            reader.onerror = () => reject(new Error('Read failed'));
            reader.readAsDataURL(pendingFile);
          });
        } else {
          throw new Error(
            isOr
              ? 'ବ୍ରାଉଜର୍ ଅଫଲାଇନ୍ ଷ୍ଟୋରେଜ୍ ଉପଲବ୍ଧ ନାହିଁ। ଦୟାକରି 2 MB ରୁ ଛୋଟ ଫାଇଲ୍ ବ୍ୟବହାର କରନ୍ତୁ।'
              : 'Offline binary storage is unavailable in this browser mode. Please upload a file under 2 MB.'
          );
        }
      }

      const newDoc: HealthVaultDocument = {
        id: docId,
        title: docTitle.trim() || pendingFile.name,
        category: docCategory,
        recordDate: docDate || getLocalDateKey(),
        uploadedAt: new Date().toISOString(),
        doctorOrFacility: docDoctor.trim(),
        notes: docNotes.trim() || undefined,
        fileName: pendingFile.name,
        mimeType,
        fileSizeBytes: pendingFile.size,
        hasBinaryBlob: storedInIdb,
        fallbackDataUrl,
      };

      setVaultDocs((prev) => [newDoc, ...prev]);
      setPendingFile(null);
      setDocTitle('');
      setDocDoctor('');
      setDocNotes('');
      setDocDate(getLocalDateKey());
    } catch (err) {
      setVaultError(
        err instanceof Error
          ? err.message
          : isOr
          ? 'ଡକ୍ୟୁମେଣ୍ଟ୍ ସେଭ୍ ହୋଇପାରିଲା ନାହିଁ।'
          : 'Could not save document to locker.'
      );
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleOpenPreview = async (doc: HealthVaultDocument) => {
    setPreviewDoc(doc);
    setPreviewLoading(true);
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);

    try {
      if (doc.hasBinaryBlob) {
        const blob = await loadVaultFileBlob(doc.id);
        if (blob) {
          const url = URL.createObjectURL(blob);
          setPreviewUrl(url);
          setPreviewLoading(false);
          return;
        }
      }
      if (doc.fallbackDataUrl) {
        setPreviewUrl(doc.fallbackDataUrl);
      }
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleClosePreview = () => {
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setPreviewDoc(null);
  };

  const handleDownloadVaultDoc = async (doc: HealthVaultDocument) => {
    let urlToDownload: string | null = null;
    let shouldRevoke = false;

    if (doc.hasBinaryBlob) {
      const blob = await loadVaultFileBlob(doc.id);
      if (blob) {
        urlToDownload = URL.createObjectURL(blob);
        shouldRevoke = true;
      }
    }
    if (!urlToDownload && doc.fallbackDataUrl) {
      urlToDownload = doc.fallbackDataUrl;
    }
    if (!urlToDownload) return;

    const a = document.createElement('a');
    a.href = urlToDownload;
    a.download = doc.fileName || `${doc.title.replace(/[^a-z0-9]+/gi, '-')}.bin`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    if (shouldRevoke) {
      window.setTimeout(() => URL.revokeObjectURL(urlToDownload!), 1500);
    }
  };

  const handleDeleteVaultDoc = async (docId: string) => {
    setVaultDocs((prev) => prev.filter((d) => d.id !== docId));
    await deleteVaultFileBlob(docId);
    if (previewDoc?.id === docId) {
      handleClosePreview();
    }
  };

  const handleLoadSampleHistory = () => {
    const sampleVitals = createSampleVitalsForDemo();
    setVitalLogs((prev) => [...sampleVitals, ...prev]);
    if (!profileMetrics.heightCm) {
      setProfileMetrics((prev) => ({
        ...prev,
        heightCm: '168',
        weightKg: prev.weightKg || '68.5',
        updatedAt: new Date().toISOString(),
      }));
    }
  };

  // ============================================================================
  // UNIFIED CHRONOLOGICAL TIMELINE (VITALS + DOCUMENTS MERGED & FILTERED)
  // ============================================================================
  const docCategoryMeta: Record<VaultDocCategory, { en: string; or: string }> = {
    prescription: { en: 'Prescription', or: 'ପ୍ରେସକ୍ରିପସନ୍' },
    lab_report: { en: 'Lab Test Report', or: 'ଲ୍ୟାବ୍ ରିପୋର୍ଟ' },
    certificate: { en: 'Medical Certificate', or: 'ମେଡିକାଲ୍ ସାର୍ଟିଫିକେଟ୍' },
    discharge: { en: 'Discharge / Scan', or: 'ଡିସଚାର୍ଜ / ସ୍କାନ୍' },
    other: { en: 'Health Record', or: 'ସ୍ୱାସ୍ଥ୍ୟ ନଥି' },
  };

  const sugarContextLabel: Record<BloodSugarContext, { en: string; or: string }> = {
    fasting: { en: 'Fasting', or: 'ଖାଲି ପେଟରେ (Fasting)' },
    post_meal: { en: 'Post-Meal (PP)', or: 'ଖାଦ୍ୟ ପରେ (PP)' },
    random: { en: 'Random', or: 'ଯେକୌଣସି ସମୟରେ' },
    hba1c: { en: 'HbA1c', or: 'HbA1c (%)' },
  };

  const unifiedTimeline = useMemo<TimelineEntry[]>(() => {
    const entries: TimelineEntry[] = [];

    for (const v of vitalLogs) {
      const dt = new Date(v.recordedAt);
      const validMs = Number.isNaN(dt.getTime()) ? Date.now() : dt.getTime();
      const datePart = v.recordedAt.slice(0, 10);
      const timePart = v.recordedAt.includes('T') ? v.recordedAt.slice(11, 16) : '';
      entries.push({
        id: `tl-v-${v.id}`,
        timestampMs: validMs,
        dateLabel: datePart,
        timeLabel: timePart,
        kind: 'vital',
        vital: v,
      });
    }

    for (const d of vaultDocs) {
      const dt = new Date(`${d.recordDate}T12:00:00`);
      const validMs = Number.isNaN(dt.getTime()) ? Date.now() : dt.getTime();
      entries.push({
        id: `tl-d-${d.id}`,
        timestampMs: validMs,
        dateLabel: d.recordDate,
        timeLabel: '',
        kind: 'document',
        doc: d,
      });
    }

    // Apply filters
    const nowMs = Date.now();
    const cutoffMs =
      dateRange === '7d'
        ? nowMs - 7 * 86400_000
        : dateRange === '30d'
        ? nowMs - 30 * 86400_000
        : dateRange === '180d'
        ? nowMs - 180 * 86400_000
        : 0;

    const q = searchQuery.trim().toLowerCase();

    return entries
      .filter((entry) => {
        if (cutoffMs > 0 && entry.timestampMs < cutoffMs) return false;

        if (timelineFilter !== 'all') {
          if (timelineFilter === 'bp' && !(entry.kind === 'vital' && entry.vital?.type === 'bp')) {
            return false;
          }
          if (
            timelineFilter === 'sugar' &&
            !(entry.kind === 'vital' && entry.vital?.type === 'sugar')
          ) {
            return false;
          }
          if (
            timelineFilter === 'other_vitals' &&
            !(
              entry.kind === 'vital' &&
              entry.vital &&
              entry.vital.type !== 'bp' &&
              entry.vital.type !== 'sugar'
            )
          ) {
            return false;
          }
          if (
            (timelineFilter === 'prescription' ||
              timelineFilter === 'lab_report' ||
              timelineFilter === 'certificate' ||
              timelineFilter === 'discharge') &&
            !(entry.kind === 'document' && entry.doc?.category === timelineFilter)
          ) {
            return false;
          }
        }

        if (q) {
          const haystack =
            entry.kind === 'document' && entry.doc
              ? `${entry.doc.title} ${entry.doc.doctorOrFacility} ${entry.doc.notes || ''} ${entry.doc.fileName} ${entry.doc.recordDate}`.toLowerCase()
              : entry.vital
              ? `${entry.vital.type} ${entry.vital.notes || ''} ${entry.vital.sugarContext || ''} ${entry.vital.recordedAt}`.toLowerCase()
              : '';
          if (!haystack.includes(q)) return false;
        }

        return true;
      })
      .sort((a, b) => b.timestampMs - a.timestampMs);
  }, [vitalLogs, vaultDocs, timelineFilter, dateRange, searchQuery]);

  // Spoken personal summary for accessibility
  const lockerSpeechSummary = isOr
    ? `ସ୍ୱାସ୍ଥ୍ୟ ଲକର୍ ସାରାଂଶ। ରକ୍ତ ବର୍ଗ: ${medicalId.bloodGroup}। ଉଚ୍ଚତା: ${profileMetrics.heightCm || 'ଉଲ୍ଲେଖ ନାହିଁ'} ସେଣ୍ଟିମିଟର, ଓଜନ: ${profileMetrics.weightKg || 'ଉଲ୍ଲେଖ ନାହିଁ'} କିଲୋଗ୍ରାମ। ${
        latestBp ? `ସଦ୍ୟ ରକ୍ତଚାପ: ${latestBp.systolic} ବାଇ ${latestBp.diastolic}।` : ''
      } ${
        latestSugar ? `ସଦ୍ୟ ରକ୍ତ ଶର୍କରା: ${latestSugar.sugarValue}।` : ''
      } ସୁରକ୍ଷିତ ନଥି ସଂଖ୍ୟା: ${vaultDocs.length}।`
    : `Personal Health Locker Summary. Blood Group: ${medicalId.bloodGroup}. Height: ${
        profileMetrics.heightCm || 'not set'
      } cm, Weight: ${profileMetrics.weightKg || 'not set'} kg. ${
        latestBp ? `Latest Blood Pressure: ${latestBp.systolic} over ${latestBp.diastolic} mmHg.` : ''
      } ${
        latestSugar ? `Latest Blood Sugar: ${latestSugar.sugarValue}.` : ''
      } Stored vault records: ${vaultDocs.length}.`;

  return (
    <div className="space-y-6">
      {/* MEDICAL DISCLAIMER NOTICE */}
      <section
        aria-label={isOr ? 'ଚିକିତ୍ସା ସୂଚନା' : 'Medical Disclaimer'}
        className="rounded-2xl border border-amber-300 bg-amber-50/70 px-5 py-4 flex items-start gap-3"
      >
        <Info className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs sm:text-sm text-amber-950 leading-relaxed">
          <p className="font-bold">
            {isOr ? 'ଚିକିତ୍ସା ସମ୍ବନ୍ଧୀୟ ସତର୍କ ସୂଚନା (Medical Disclaimer)' : 'Medical Disclaimer'}
          </p>
          <p>
            {isOr
              ? 'ଏହି ସୁବିଧା କେବଳ ବ୍ୟକ୍ତିଗତ ସ୍ୱାସ୍ଥ୍ୟ ନଥି ସଂରକ୍ଷଣ ଏବଂ ସୂଚନା ଉଦ୍ଦେଶ୍ୟରେ ଉଦ୍ଦିଷ୍ଟ। ଏହା କୌଣସି ଚିକିତ୍ସା ପରାମର୍ଶ, ରୋଗ ନିରୂପଣ କିମ୍ବା ଉପଚାର ନୁହେଁ। ଯେକୌଣସି ସ୍ୱାସ୍ଥ୍ୟ ସମସ୍ୟା କିମ୍ବା ରିପୋର୍ଟ ବୁଝିବା ପାଇଁ ସର୍ବଦା ଜଣେ ଯୋଗ୍ୟ ଡାକ୍ତରଙ୍କ ପରାମର୍ଶ ନିଅନ୍ତୁ।'
              : 'This feature is intended solely for personal record-keeping and informational purposes. It does not constitute medical advice, diagnosis, or treatment. Always consult with a qualified healthcare professional regarding any medical condition or interpretation of health data.'}
          </p>
        </div>
      </section>

      {/* TOP 4-METRIC HEALTH LOCKER SNAPSHOT STRIP */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-1">
          <p className="text-xs font-semibold text-slate-500">
            {isOr ? 'ସଦ୍ୟ ରକ୍ତଚାପ (Blood Pressure)' : 'Latest Blood Pressure'}
          </p>
          {latestBp && latestBp.systolic && latestBp.diastolic ? (
            <>
              <p className="text-2xl font-bold text-slate-950 font-mono-tabular">
                {latestBp.systolic}/{latestBp.diastolic}{' '}
                <span className="text-xs font-medium text-slate-500">mmHg</span>
              </p>
              <p className="text-xs text-slate-600 font-mono-tabular">
                {latestBp.recordedAt.slice(0, 10)}
                {' · '}
                <span
                  className={
                    getBpReferenceTag(latestBp.systolic, latestBp.diastolic).tone === 'high'
                      ? 'text-red-700 font-semibold'
                      : getBpReferenceTag(latestBp.systolic, latestBp.diastolic).tone === 'caution'
                      ? 'text-amber-700 font-semibold'
                      : 'text-emerald-700 font-semibold'
                  }
                >
                  {isOr
                    ? getBpReferenceTag(latestBp.systolic, latestBp.diastolic).labelOr
                    : getBpReferenceTag(latestBp.systolic, latestBp.diastolic).labelEn}
                </span>
              </p>
            </>
          ) : (
            <p className="text-sm font-medium text-slate-500 pt-1">
              {isOr ? 'କୌଣସି BP ଲଗ୍ ନାହିଁ' : 'No BP reading logged yet'}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-1">
          <p className="text-xs font-semibold text-slate-500">
            {isOr ? 'ସଦ୍ୟ ରକ୍ତ ଶର୍କରା (Blood Sugar)' : 'Latest Blood Sugar'}
          </p>
          {latestSugar && typeof latestSugar.sugarValue === 'number' ? (
            <>
              <p className="text-2xl font-bold text-slate-950 font-mono-tabular">
                {latestSugar.sugarValue}{' '}
                <span className="text-xs font-medium text-slate-500">
                  {latestSugar.sugarContext === 'hba1c' ? '%' : 'mg/dL'}
                </span>
              </p>
              <p className="text-xs text-slate-600 font-mono-tabular">
                {latestSugar.recordedAt.slice(0, 10)}
                {' · '}
                {latestSugar.sugarContext
                  ? isOr
                    ? sugarContextLabel[latestSugar.sugarContext].or
                    : sugarContextLabel[latestSugar.sugarContext].en
                  : ''}
              </p>
            </>
          ) : (
            <p className="text-sm font-medium text-slate-500 pt-1">
              {isOr ? 'କୌଣସି ଶର୍କରା ଲଗ୍ ନାହିଁ' : 'No sugar reading logged yet'}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-1">
          <p className="text-xs font-semibold text-slate-500">
            {isOr ? 'ରକ୍ତ ବର୍ଗ ଓ BMI' : 'Blood Group & BMI'}
          </p>
          <p className="text-2xl font-bold text-slate-950 font-mono-tabular">
            {medicalId.bloodGroup || '—'}
            {bmiValue !== null && (
              <span className="text-sm font-semibold text-slate-600 ml-2.5">
                · BMI {bmiValue}
              </span>
            )}
          </p>
          <p className="text-xs text-slate-600 font-mono-tabular">
            {profileMetrics.heightCm ? `${profileMetrics.heightCm} cm` : isOr ? 'ଉଚ୍ଚତା —' : 'Height —'}
            {' · '}
            {profileMetrics.weightKg ? `${profileMetrics.weightKg} kg` : isOr ? 'ଓଜନ —' : 'Weight —'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-slate-500">
              {isOr ? 'ସୁରକ୍ଷିତ ନଥି ଓ ଲଗ୍' : 'Vault Records & Vitals'}
            </p>
            <p className="text-2xl font-bold text-slate-950 font-mono-tabular mt-0.5">
              {vaultDocs.length}{' '}
              <span className="text-xs font-medium text-slate-500">
                {isOr ? 'ଫାଇଲ୍' : 'files'} · {vitalLogs.length} {isOr ? 'ଲଗ୍' : 'vitals'}
              </span>
            </p>
          </div>
          <div className="no-print print:hidden flex items-center gap-2">
            <ReadAloudButton text={lockerSpeechSummary} lang={lang} />
          </div>
        </div>
      </section>

      {/* MAIN 2-COLUMN WORKSPACE: PROFILE + VITALS LOGGER (LEFT) | DOCUMENT VAULT + TRENDS (RIGHT) */}
      <div className="no-print print:hidden grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (5 cols): Personal Profile & Dynamic Vitals Logger */}
        <div className="lg:col-span-5 space-y-6">
          {/* 1A. PERSONAL HEALTH PROFILE (SYNCED WITH EMERGENCY MEDICAL ID) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <UserRound className="w-5 h-5 text-rose-700 shrink-0" />
                <div>
                  <h2 className="text-base font-bold text-slate-950">
                    {isOr ? 'ବ୍ୟକ୍ତିଗତ ସ୍ୱାସ୍ଥ୍ୟ ପ୍ରୋଫାଇଲ୍' : 'Personal Health Profile'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isOr
                      ? 'ଜରୁରୀକାଳୀନ Medical ID ସହ ସ୍ୱୟଂଚାଳିତ ସଂଯୁକ୍ତ'
                      : 'Synced locally with Emergency Medical ID'}
                  </p>
                </div>
              </div>
              {profileSavedToast && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {isOr ? 'ସେଭ୍ ହେଲା' : 'Saved'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ଉଚ୍ଚତା (cm)' : 'Height (cm)'}
                </label>
                <input
                  type="number"
                  min={50}
                  max={250}
                  step="0.5"
                  value={profileMetrics.heightCm}
                  onChange={(e) =>
                    setProfileMetrics((prev) => ({ ...prev, heightCm: e.target.value }))
                  }
                  onBlur={handleSaveProfileFeedback}
                  placeholder="168"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular text-slate-950 min-h-[42px]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ଓଜନ (kg)' : 'Weight (kg)'}
                </label>
                <input
                  type="number"
                  min={10}
                  max={300}
                  step="0.1"
                  value={profileMetrics.weightKg}
                  onChange={(e) =>
                    setProfileMetrics((prev) => ({ ...prev, weightKg: e.target.value }))
                  }
                  onBlur={handleSaveProfileFeedback}
                  placeholder="68.5"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular text-slate-950 min-h-[42px]"
                />
              </div>

              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ରକ୍ତ ବର୍ଗ' : 'Blood Group'}
                </label>
                <select
                  value={medicalId.bloodGroup}
                  onChange={(e) => {
                    onUpdateMedicalId((prev) => ({ ...prev, bloodGroup: e.target.value }));
                    handleSaveProfileFeedback();
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-950 min-h-[42px]"
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                {isOr ? 'ଦୀର୍ଘକାଳୀନ ରୋଗ ବିବରଣୀ (Chronic Diseases)' : 'Chronic Disease Details'}
              </label>
              <textarea
                rows={2}
                value={medicalId.chronicConditions}
                onChange={(e) =>
                  onUpdateMedicalId((prev) => ({ ...prev, chronicConditions: e.target.value }))
                }
                onBlur={handleSaveProfileFeedback}
                placeholder={
                  isOr
                    ? 'ଯଥା: ଉଚ୍ଚ ରକ୍ତଚାପ (୨୦୨୨ ରୁ), ଟାଇପ୍-୨ ମଧୁମେହ...'
                    : 'e.g., Hypertension since 2022, Type-2 Diabetes, Thyroid...'
                }
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {CHRONIC_PRESETS.map((preset) => (
                  <button
                    key={preset.en}
                    type="button"
                    onClick={() => {
                      handleAppendChronicCondition(isOr ? preset.or : preset.en);
                      handleSaveProfileFeedback();
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    + {isOr ? preset.or : preset.en}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                {isOr ? 'ଔଷଧ କିମ୍ବା ଖାଦ୍ୟ ଆଲର୍ଜି' : 'Known Allergies'}
              </label>
              <input
                type="text"
                value={medicalId.allergies}
                onChange={(e) =>
                  onUpdateMedicalId((prev) => ({ ...prev, allergies: e.target.value }))
                }
                onBlur={handleSaveProfileFeedback}
                placeholder={isOr ? 'ଯଥା: ପେନିସିଲିନ୍, ଧୂଳି ଆଲର୍ଜି' : 'e.g., Penicillin, Sulfa drugs, None known'}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 min-h-[42px]"
              />
            </div>
          </section>

          {/* 1B. DYNAMIC DAILY / PERIODIC VITALS LOGGER */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <HeartPulse className="w-5 h-5 text-rose-700 shrink-0" />
                <div>
                  <h2 className="text-base font-bold text-slate-950">
                    {isOr ? 'ଦୈନିକ ସ୍ୱାସ୍ଥ୍ୟ ମାପ ଲଗ୍ (Vitals)' : 'Log Daily / Periodic Vitals'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isOr ? 'BP, ରକ୍ତ ଶର୍କରା, ଓଜନ, SpO2 ଓ ଜ୍ୱର' : 'Blood Pressure, Blood Sugar, Weight, SpO2 & Temp'}
                  </p>
                </div>
              </div>
            </div>

            {/* Vital Type Selector */}
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
              {(
                [
                  { id: 'bp', en: 'BP', or: 'BP' },
                  { id: 'sugar', en: 'Sugar', or: 'ଶର୍କରା' },
                  { id: 'weight', en: 'Weight', or: 'ଓଜନ' },
                  { id: 'spo2', en: 'SpO2', or: 'SpO2' },
                  { id: 'temp', en: 'Temp', or: 'ଜ୍ୱର' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setVitalFormType(t.id);
                    setVitalError(null);
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer min-h-[38px] ${
                    vitalFormType === t.id
                      ? 'bg-rose-800 text-white shadow-2xs'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  {isOr ? t.or : t.en}
                </button>
              ))}
            </div>

            <form onSubmit={handleAddVital} className="space-y-3.5">
              {vitalFormType === 'bp' && (
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isOr ? 'ଉପର (Sys)' : 'Systolic'}
                    </label>
                    <input
                      type="number"
                      required
                      value={systolicInput}
                      onChange={(e) => setSystolicInput(e.target.value)}
                      placeholder="120"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isOr ? 'ତଳ (Dia)' : 'Diastolic'}
                    </label>
                    <input
                      type="number"
                      required
                      value={diastolicInput}
                      onChange={(e) => setDiastolicInput(e.target.value)}
                      placeholder="80"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isOr ? 'ନାଡ଼ି (bpm)' : 'Pulse (bpm)'}
                    </label>
                    <input
                      type="number"
                      value={pulseInput}
                      onChange={(e) => setPulseInput(e.target.value)}
                      placeholder="72"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular min-h-[42px]"
                    />
                  </div>
                </div>
              )}

              {vitalFormType === 'sugar' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {sugarContext === 'hba1c'
                        ? 'HbA1c (%)'
                        : isOr
                        ? 'ଶର୍କରା ସ୍ତର (mg/dL)'
                        : 'Blood Sugar (mg/dL)'}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={sugarInput}
                      onChange={(e) => setSugarInput(e.target.value)}
                      placeholder={sugarContext === 'hba1c' ? '6.1' : '105'}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {isOr ? 'ପରୀକ୍ଷା ସମୟ' : 'Reading Context'}
                    </label>
                    <select
                      value={sugarContext}
                      onChange={(e) => setSugarContext(e.target.value as BloodSugarContext)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[42px]"
                    >
                      <option value="fasting">{isOr ? 'ଖାଲି ପେଟରେ (Fasting)' : 'Fasting'}</option>
                      <option value="post_meal">{isOr ? 'ଖାଦ୍ୟ ପରେ (Post-Meal PP)' : 'Post-Meal (PP)'}</option>
                      <option value="random">{isOr ? 'ଯେକୌଣସି ସମୟରେ (Random)' : 'Random'}</option>
                      <option value="hba1c">HbA1c (%)</option>
                    </select>
                  </div>
                </div>
              )}

              {vitalFormType === 'weight' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଓଜନ (kg)' : 'Weight (kg)'}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={weightVitalInput}
                    onChange={(e) => setWeightVitalInput(e.target.value)}
                    placeholder="68.5"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular min-h-[42px]"
                  />
                </div>
              )}

              {vitalFormType === 'spo2' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଅମ୍ଳଜାନ ସ୍ତର (SpO2 %)' : 'Oxygen Saturation (SpO2 %)'}
                  </label>
                  <input
                    type="number"
                    required
                    value={spo2Input}
                    onChange={(e) => setSpo2Input(e.target.value)}
                    placeholder="98"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular min-h-[42px]"
                  />
                </div>
              )}

              {vitalFormType === 'temp' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଶରୀର ତାପମାତ୍ରା (°F)' : 'Body Temperature (°F)'}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={tempInput}
                    onChange={(e) => setTempInput(e.target.value)}
                    placeholder="98.4"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular min-h-[42px]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ତାରିଖ ଓ ସମୟ' : 'Date & Time'}
                  </label>
                  <input
                    type="datetime-local"
                    value={vitalRecordedAt}
                    onChange={(e) => setVitalRecordedAt(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs sm:text-sm font-mono-tabular min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଟିପ୍ପଣୀ (ବୈକଳ୍ପିକ)' : 'Note (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={vitalNotes}
                    onChange={(e) => setVitalNotes(e.target.value)}
                    placeholder={isOr ? 'ଯଥା: ସକାଳ ଔଷଧ ପୂର୍ବରୁ' : 'e.g., Before morning dose'}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm min-h-[42px]"
                  />
                </div>
              </div>

              {vitalError && (
                <p className="text-xs font-semibold text-red-700 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{vitalError}</span>
                </p>
              )}

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-rose-800 text-white px-5 py-3 text-sm font-bold hover:bg-rose-900 cursor-pointer min-h-[46px]"
              >
                <Plus className="w-4 h-4" />
                <span>{isOr ? 'ସ୍ୱାସ୍ଥ୍ୟ ମାପ ସେଭ୍ କରନ୍ତୁ' : 'Save Vital Reading'}</span>
              </button>
            </form>
          </section>
        </div>

        {/* RIGHT COLUMN (7 cols): Document & Prescription Vault + Mini Vitals Trend */}
        <div className="lg:col-span-7 space-y-6">
          {/* 2. DOCUMENT & PRESCRIPTION VAULT */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
              <div className="flex items-center gap-2.5">
                <FolderLock className="w-5 h-5 text-emerald-800 shrink-0" />
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-950">
                    {isOr
                      ? 'ଡକ୍ୟୁମେଣ୍ଟ୍ ଓ ପ୍ରେସକ୍ରିପସନ୍ ଭଲ୍ଟ (Vault)'
                      : 'Document & Prescription Vault'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isOr
                      ? 'PDF ଓ ଫଟୋ (ପ୍ରେସକ୍ରିପସନ୍, ଲ୍ୟାବ୍ ରିପୋର୍ଟ, ସାର୍ଟିଫିକେଟ୍) ଆପଣଙ୍କ ଡିଭାଇସ୍‌ରେ ସୁରକ୍ଷିତ ରହେ'
                      : 'Store PDFs & images of prescriptions, lab test reports, and medical certificates privately on your device'}
                  </p>
                </div>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => {
                handleSelectVaultFile(e.target.files?.[0]);
                e.target.value = '';
              }}
              className="hidden"
            />

            <form onSubmit={handleSaveVaultDocument} className="space-y-4">
              {/* Upload Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  handleSelectVaultFile(e.dataTransfer.files?.[0]);
                }}
                className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                  isDraggingFile
                    ? 'border-emerald-600 bg-emerald-50/70'
                    : pendingFile
                    ? 'border-emerald-400 bg-emerald-50/40'
                    : 'border-slate-300 bg-slate-50 hover:border-emerald-500'
                }`}
              >
                {pendingFile ? (
                  <div className="flex items-center justify-between gap-3 text-left">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-lg bg-white border border-emerald-200 text-emerald-800 inline-flex items-center justify-center shrink-0">
                        {pendingFile.type === 'application/pdf' ||
                        pendingFile.name.toLowerCase().endsWith('.pdf') ? (
                          <FileText className="w-5 h-5" />
                        ) : (
                          <ImageIcon className="w-5 h-5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-950 truncate">
                          {pendingFile.name}
                        </p>
                        <p className="text-xs text-slate-600 font-mono-tabular">
                          {formatFileSize(pendingFile.size)} ·{' '}
                          {isOr ? 'ସେଭ୍ ପାଇଁ ପ୍ରସ୍ତୁତ' : 'Ready to lock in vault'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingFile(null)}
                      aria-label="Remove selected file"
                      className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <FileUp className="w-7 h-7 text-emerald-800 mx-auto" />
                    <p className="text-sm font-bold text-slate-900">
                      {isOr
                        ? 'ପ୍ରେସକ୍ରିପସନ୍, ଲ୍ୟାବ୍ ରିପୋର୍ଟ କିମ୍ବା ସାର୍ଟିଫିକେଟ୍ ଅପଲୋଡ୍ କରନ୍ତୁ'
                        : 'Drop PDF or image here, or choose a medical file'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {isOr ? 'PDF, JPG, PNG, WebP · ସର୍ବାଧିକ 15 MB' : 'PDF, JPG, PNG, WebP · up to 15 MB · Stored locally offline'}
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-1 inline-flex items-center gap-2 rounded-xl bg-slate-900 text-white px-4 py-2 text-xs sm:text-sm font-bold hover:bg-slate-800 cursor-pointer min-h-[40px]"
                    >
                      <FileUp className="w-4 h-4" />
                      <span>{isOr ? 'ଫାଇଲ୍ ବାଛନ୍ତୁ' : 'Select PDF / Image'}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Document Metadata Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଡକ୍ୟୁମେଣ୍ଟ୍ ଶୀର୍ଷକ' : 'Document Title'}
                  </label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder={
                      isOr ? 'ଯଥା: CBC ରକ୍ତ ପରୀକ୍ଷା ରିପୋର୍ଟ' : 'e.g., CBC Blood Test Report / Dr. Das Rx'
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm min-h-[42px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ବର୍ଗ (Category)' : 'Record Category'}
                  </label>
                  <select
                    value={docCategory}
                    onChange={(e) => setDocCategory(e.target.value as VaultDocCategory)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[42px]"
                  >
                    <option value="prescription">{isOr ? 'ପ୍ରେସକ୍ରିପସନ୍ (Prescription)' : 'Prescription'}</option>
                    <option value="lab_report">{isOr ? 'ଲ୍ୟାବ୍ ଟେଷ୍ଟ୍ ରିପୋର୍ଟ' : 'Lab Test Report'}</option>
                    <option value="certificate">{isOr ? 'ମେଡିକାଲ୍ ସାର୍ଟିଫିକେଟ୍' : 'Medical Certificate'}</option>
                    <option value="discharge">{isOr ? 'ଡିସଚାର୍ଜ / ସ୍କାନ୍ ରିପୋର୍ଟ' : 'Discharge / Scan Summary'}</option>
                    <option value="other">{isOr ? 'ଅନ୍ୟାନ୍ୟ ସ୍ୱାସ୍ଥ୍ୟ ନଥି' : 'Vaccination / Other'}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ରିପୋର୍ଟ ତାରିଖ' : 'Record Date'}
                  </label>
                  <input
                    type="date"
                    value={docDate}
                    onChange={(e) => setDocDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-tabular min-h-[42px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isOr ? 'ଡାକ୍ତର / ଡାକ୍ତରଖାନା / ଲ୍ୟାବ୍' : 'Doctor / Hospital / Lab'}
                  </label>
                  <input
                    type="text"
                    value={docDoctor}
                    onChange={(e) => setDocDoctor(e.target.value)}
                    placeholder={isOr ? 'ଯଥା: SCB ମେଡିକାଲ୍ / PHC' : 'e.g., Dr. Mohanty · City Diagnostics'}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm min-h-[42px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isOr ? 'ସଂକ୍ଷିପ୍ତ ବିବରଣୀ (ବୈକଳ୍ପିକ)' : 'Notes (Optional)'}
                </label>
                <input
                  type="text"
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                  placeholder={
                    isOr
                      ? 'ଯଥା: ପରବର୍ତ୍ତୀ ଚେକ୍-ଅପ୍ ୧ ମାସ ପରେ'
                      : 'e.g., Follow-up visit scheduled after 30 days'
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm min-h-[42px]"
                />
              </div>

              {vaultError && (
                <p className="text-xs font-semibold text-red-700 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{vaultError}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={uploadingDoc || !pendingFile}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-5 py-3 text-sm font-bold hover:bg-emerald-900 disabled:opacity-50 cursor-pointer min-h-[46px]"
              >
                <FolderLock className="w-4 h-4" />
                <span>
                  {uploadingDoc
                    ? isOr
                      ? 'ଭଲ୍ଟରେ ସେଭ୍ ହେଉଛି...'
                      : 'Saving to Vault...'
                    : isOr
                    ? 'ସ୍ୱାସ୍ଥ୍ୟ ଲକରରେ ସୁରକ୍ଷିତ ରଖନ୍ତୁ'
                    : 'Save Record to Health Locker'}
                </span>
              </button>
            </form>
          </section>

          {/* RECENT VITALS TREND VISUALIZATION (CLEAN SVG BAR CHART) */}
          {(recentBpHistory.length > 0 || recentSugarHistory.length > 0) && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-rose-700" />
                  <h3 className="text-sm font-bold text-slate-950">
                    {isOr ? 'ସଦ୍ୟ BP ଓ ଶର୍କରା ଧାରା (Personal Log Trend)' : 'Recent Vitals Trend'}
                  </h3>
                </div>
                <span className="text-xs text-slate-500 font-mono-tabular">
                  {isOr ? 'ଶେଷ ୭ଟି ଲଗ୍' : 'Last 7 readings'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {recentBpHistory.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                    <p className="text-xs font-bold text-slate-700">
                      {isOr ? 'ରକ୍ତଚାପ (Sys / Dia mmHg)' : 'Blood Pressure (mmHg)'}
                    </p>
                    <div className="flex items-end gap-2 h-24 pt-2">
                      {recentBpHistory.map((item) => {
                        const sysPct = Math.min(100, Math.max(18, ((item.systolic || 120) / 200) * 100));
                        const diaPct = Math.min(100, Math.max(12, ((item.diastolic || 80) / 200) * 100));
                        return (
                          <div
                            key={item.id}
                            className="flex-1 flex flex-col items-center justify-end gap-1 h-full"
                            title={`${item.recordedAt.slice(0, 10)}: ${item.systolic}/${item.diastolic} mmHg`}
                          >
                            <span className="text-[10px] font-mono-tabular font-bold text-slate-700">
                              {item.systolic}
                            </span>
                            <div className="w-full max-w-[24px] flex items-end gap-0.5 h-16">
                              <div
                                className="flex-1 bg-rose-700 rounded-t"
                                style={{ height: `${sysPct}%` }}
                              />
                              <div
                                className="flex-1 bg-slate-400 rounded-t"
                                style={{ height: `${diaPct}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-mono-tabular text-slate-500">
                              {item.recordedAt.slice(5, 10)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {recentSugarHistory.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                    <p className="text-xs font-bold text-slate-700">
                      {isOr ? 'ରକ୍ତ ଶର୍କରା (mg/dL)' : 'Blood Sugar (mg/dL)'}
                    </p>
                    <div className="flex items-end gap-2 h-24 pt-2">
                      {recentSugarHistory.map((item) => {
                        const pct = Math.min(100, Math.max(15, ((item.sugarValue || 100) / 300) * 100));
                        return (
                          <div
                            key={item.id}
                            className="flex-1 flex flex-col items-center justify-end gap-1 h-full"
                            title={`${item.recordedAt.slice(0, 10)}: ${item.sugarValue} mg/dL`}
                          >
                            <span className="text-[10px] font-mono-tabular font-bold text-slate-700">
                              {item.sugarValue}
                            </span>
                            <div className="w-full max-w-[22px] flex items-end h-16">
                              <div
                                className="w-full bg-indigo-700 rounded-t"
                                style={{ height: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-mono-tabular text-slate-500">
                              {item.recordedAt.slice(5, 10)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* ==================================================================== */}
      {/* 3. UNIFIED CHRONOLOGICAL MEDICAL TIMELINE (FILTERABLE & PRINTABLE)   */}
      {/* ==================================================================== */}
      <section className="print-paper-sheet rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-bold text-slate-950">
              {isOr
                ? 'କ୍ରମିକ ଚିକିତ୍ସା ଇତିହାସ ଟାଇମଲାଇନ୍ (Chronological Timeline)'
                : 'Chronological Health Timeline'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-mono-tabular">
              {isOr
                ? `ମୋଟ ${unifiedTimeline.length}ଟି ନଥି ଓ ସ୍ୱାସ୍ଥ୍ୟ ମାପ ପ୍ରଦର୍ଶିତ`
                : `Showing ${unifiedTimeline.length} stored records & vital readings`}
            </p>
          </div>

          <div className="no-print print:hidden flex flex-wrap items-center gap-2">
            {vitalLogs.length === 0 && (
              <button
                type="button"
                onClick={handleLoadSampleHistory}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 cursor-pointer min-h-[40px] whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isOr ? 'ନମୁନା BP/ଶର୍କରା ଲଗ୍' : 'Load Sample Vitals'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-4 py-2 text-xs sm:text-sm font-bold hover:bg-slate-800 cursor-pointer min-h-[40px] whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>{isOr ? 'ଇତିହାସ ପ୍ରିଣ୍ଟ / PDF' : 'Print Summary'}</span>
            </button>
          </div>
        </div>

        {/* Search + Date Range + Category Filters */}
        <div className="no-print print:hidden space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-7 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isOr
                    ? 'ଡାକ୍ତର, ଡକ୍ୟୁମେଣ୍ଟ୍ ନାମ କିମ୍ବା ଟିପ୍ପଣୀ ଖୋଜନ୍ତୁ...'
                    : 'Search doctor, document title, lab name, or notes...'
                }
                className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm text-slate-900 min-h-[42px]"
              />
            </div>

            <div className="md:col-span-5 flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
              {(
                [
                  { id: 'all', en: 'All Time', or: 'ସବୁ' },
                  { id: '7d', en: '7 Days', or: '୭ ଦିନ' },
                  { id: '30d', en: '30 Days', or: '୩୦ ଦିନ' },
                  { id: '180d', en: '6 Months', or: '୬ ମାସ' },
                ] as const
              ).map((rng) => (
                <button
                  key={rng.id}
                  type="button"
                  onClick={() => setDateRange(rng.id)}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer min-h-[34px] ${
                    dateRange === rng.id
                      ? 'bg-white text-slate-950 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {isOr ? rng.or : rng.en}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: 'all', en: 'All Records', or: 'ସମସ୍ତ ନଥି' },
                { id: 'bp', en: 'Blood Pressure', or: 'ରକ୍ତଚାପ (BP)' },
                { id: 'sugar', en: 'Blood Sugar', or: 'ରକ୍ତ ଶର୍କରା' },
                { id: 'other_vitals', en: 'Weight / SpO2 / Temp', or: 'ଓଜନ / SpO2 / ଜ୍ୱର' },
                { id: 'prescription', en: 'Prescriptions', or: 'ପ୍ରେସକ୍ରିପସନ୍' },
                { id: 'lab_report', en: 'Lab Reports', or: 'ଲ୍ୟାବ୍ ରିପୋର୍ଟ' },
                { id: 'certificate', en: 'Certificates', or: 'ସାର୍ଟିଫିକେଟ୍' },
                { id: 'discharge', en: 'Discharge / Scans', or: 'ଡିସଚାର୍ଜ / ସ୍କାନ୍' },
              ] as const
            ).map((flt) => (
              <button
                key={flt.id}
                type="button"
                onClick={() => setTimelineFilter(flt.id)}
                className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] border ${
                  timelineFilter === flt.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                }`}
              >
                {isOr ? flt.or : flt.en}
              </button>
            ))}
          </div>
        </div>

        {/* Timeline Feed */}
        {unifiedTimeline.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 py-10 px-5 text-center space-y-2.5">
            <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-800">
              {isOr
                ? 'ଏହି ଫିଲ୍ଟର୍‌ରେ କୌଣସି ସ୍ୱାସ୍ଥ୍ୟ ରେକର୍ଡ ମିଳିଲା ନାହିଁ।'
                : 'No health records or vitals match your current view.'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {isOr
                ? 'ଉପରେ ଥିବା ଫର୍ମରୁ Blood Pressure, Blood Sugar ଲଗ୍ କରନ୍ତୁ କିମ୍ବା ପ୍ରେସକ୍ରିପସନ୍ / ଲ୍ୟାବ୍ ରିପୋର୍ଟ PDF ଅପଲୋଡ୍ କରନ୍ତୁ।'
                : 'Log a Blood Pressure or Blood Sugar reading, or upload a prescription PDF / lab report image above to build your personal medical timeline.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
            {unifiedTimeline.map((entry) => {
              if (entry.kind === 'vital' && entry.vital) {
                const v = entry.vital;
                let primaryTitle = '';
                let primaryMetric = '';
                let refTag: { labelEn: string; labelOr: string; tone: 'nominal' | 'caution' | 'high' } | null = null;

                if (v.type === 'bp' && v.systolic && v.diastolic) {
                  primaryTitle = isOr ? 'ରକ୍ତଚାପ (Blood Pressure)' : 'Blood Pressure Reading';
                  primaryMetric = `${v.systolic}/${v.diastolic} mmHg${
                    v.pulseBpm ? ` · Pulse ${v.pulseBpm} bpm` : ''
                  }`;
                  refTag = getBpReferenceTag(v.systolic, v.diastolic);
                } else if (v.type === 'sugar' && typeof v.sugarValue === 'number') {
                  const ctx = v.sugarContext || 'random';
                  primaryTitle = `${isOr ? 'ରକ୍ତ ଶର୍କରା' : 'Blood Sugar'} · ${
                    isOr ? sugarContextLabel[ctx].or : sugarContextLabel[ctx].en
                  }`;
                  primaryMetric = `${v.sugarValue} ${ctx === 'hba1c' ? '%' : 'mg/dL'}`;
                  refTag = getSugarReferenceTag(v.sugarValue, ctx);
                } else if (v.type === 'weight' && typeof v.weightKg === 'number') {
                  primaryTitle = isOr ? 'ଶରୀର ଓଜନ' : 'Weight Check-in';
                  primaryMetric = `${v.weightKg} kg`;
                } else if (v.type === 'spo2' && typeof v.spo2Percent === 'number') {
                  primaryTitle = isOr ? 'ଅମ୍ଳଜାନ ସ୍ତର (SpO2)' : 'Blood Oxygen (SpO2)';
                  primaryMetric = `${v.spo2Percent}%`;
                } else if (v.type === 'temp' && typeof v.tempFahrenheit === 'number') {
                  primaryTitle = isOr ? 'ଶରୀର ତାପମାତ୍ରା' : 'Body Temperature';
                  primaryMetric = `${v.tempFahrenheit} °F`;
                }

                return (
                  <div
                    key={entry.id}
                    className="print-avoid-break p-4 sm:p-5 bg-white hover:bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0 mt-0.5 ${
                          v.type === 'bp'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : v.type === 'sugar'
                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {v.type === 'bp' ? (
                          <HeartPulse className="w-5 h-5" />
                        ) : v.type === 'sugar' ? (
                          <Droplet className="w-5 h-5" />
                        ) : (
                          <Scale className="w-5 h-5" />
                        )}
                      </span>

                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-mono-tabular text-slate-500">
                          {entry.dateLabel}
                          {entry.timeLabel ? ` · ${entry.timeLabel}` : ''}
                          {' · '}
                          {primaryTitle}
                          {refTag && (
                            <>
                              {' · '}
                              <span
                                className={
                                  refTag.tone === 'high'
                                    ? 'text-red-700 font-bold'
                                    : refTag.tone === 'caution'
                                    ? 'text-amber-700 font-bold'
                                    : 'text-emerald-700 font-bold'
                                }
                              >
                                {isOr ? refTag.labelOr : refTag.labelEn}
                              </span>
                            </>
                          )}
                        </p>
                        <p className="text-base sm:text-lg font-bold text-slate-950 font-mono-tabular">
                          {primaryMetric}
                        </p>
                        {v.notes && (
                          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                            {v.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="no-print print:hidden flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => setVitalLogs((prev) => prev.filter((item) => item.id !== v.id))}
                        aria-label="Delete vital log"
                        className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              }

              if (entry.kind === 'document' && entry.doc) {
                const doc = entry.doc;
                const isPdf = doc.mimeType === 'application/pdf';
                return (
                  <div
                    key={entry.id}
                    className="print-avoid-break p-4 sm:p-5 bg-white hover:bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 inline-flex items-center justify-center shrink-0 mt-0.5">
                        {isPdf ? <FileText className="w-5 h-5" /> : <ImageIcon className="w-5 h-5" />}
                      </span>

                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-mono-tabular text-slate-500">
                          {doc.recordDate}
                          {' · '}
                          <span className="font-semibold text-emerald-800">
                            {isOr ? docCategoryMeta[doc.category].or : docCategoryMeta[doc.category].en}
                          </span>
                          {' · '}
                          {isPdf ? 'PDF' : 'Image'} · {formatFileSize(doc.fileSizeBytes)}
                        </p>
                        <h3 className="text-base font-bold text-slate-950 truncate">{doc.title}</h3>
                        <p className="text-xs sm:text-sm text-slate-600">
                          {doc.doctorOrFacility ? `${doc.doctorOrFacility}` : doc.fileName}
                          {doc.notes ? ` — ${doc.notes}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="no-print print:hidden flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => void handleOpenPreview(doc)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer min-h-[40px] whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{isOr ? 'ଦେଖନ୍ତୁ' : 'View'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadVaultDoc(doc)}
                        aria-label={`Download ${doc.title}`}
                        className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteVaultDoc(doc.id)}
                        aria-label={`Delete ${doc.title}`}
                        className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              }

              return null;
            })}
          </div>
        )}
      </section>

      {/* ==================================================================== */}
      {/* SAFE DOCUMENT PREVIEW LIGHTBOX MODAL                                 */}
      {/* ==================================================================== */}
      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewDoc.title}
          className="no-print print:hidden fixed inset-0 z-50 bg-slate-950/75 p-4 sm:p-6 flex items-center justify-center"
          onClick={handleClosePreview}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-mono-tabular text-slate-500">
                  {previewDoc.recordDate} ·{' '}
                  {isOr
                    ? docCategoryMeta[previewDoc.category].or
                    : docCategoryMeta[previewDoc.category].en}{' '}
                  · {formatFileSize(previewDoc.fileSizeBytes)}
                </p>
                <h3 className="text-base sm:text-lg font-bold text-slate-950 truncate">
                  {previewDoc.title}
                </h3>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDownloadVaultDoc(previewDoc)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-3.5 py-2 text-xs font-bold hover:bg-emerald-900 cursor-pointer min-h-[40px]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isOr ? 'ଡାଉନଲୋଡ୍' : 'Download'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClosePreview}
                  aria-label="Close document preview"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center min-h-[360px]">
              {previewLoading ? (
                <p className="text-sm font-semibold text-slate-600">
                  {isOr ? 'ଡକ୍ୟୁମେଣ୍ଟ୍ ଲୋଡ୍ ହେଉଛି...' : 'Loading record preview...'}
                </p>
              ) : !previewUrl ? (
                <p className="text-sm font-medium text-slate-600">
                  {isOr
                    ? 'ଫାଇଲ୍ ପ୍ରିଭ୍ୟୁ ଉପଲବ୍ଧ ନାହିଁ। ଦୟାକରି ଡାଉନଲୋଡ୍ କରନ୍ତୁ।'
                    : 'Preview unavailable in this browser context. Use Download above to view the file.'}
                </p>
              ) : previewDoc.mimeType === 'application/pdf' ? (
                <iframe
                  src={previewUrl}
                  title={previewDoc.title}
                  className="w-full h-[65vh] rounded-lg border border-slate-300 bg-white"
                />
              ) : (
                <img
                  src={previewUrl}
                  alt={previewDoc.title}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[68vh] object-contain rounded-lg border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
