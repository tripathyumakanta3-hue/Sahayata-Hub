import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Camera,
  CheckCircle2,
  Database,
  Eye,
  Printer,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AttendanceStatus,
  Language,
  OmrBatchRecord,
  OmrClassSection,
  OmrExam,
} from '../../types';
import type { PersistedSubjectiveAnswerKey } from '../../utils/subjectiveAnswerKeyStore';
import type { SubjectiveEvaluationRecord } from '../../utils/subjectiveExports';
import { formatClassSectionLabel } from '../../utils/omrRosterStore';
import { shiftIsoDate } from '../../utils/attendanceStore';
import {
  detectClassAndSubjectFromDatabases,
  openPrintableOpticalRegisterSheet,
  REGISTER_SUBJECT_CATALOG,
  renderSyntheticFilledRegisterDataUrl,
  scanRegisterImageOffline,
  summarizeScannedRows,
  type HomeworkStatus,
  type OfflineRegisterScanResult,
  type ScannedRegisterStudentRow,
} from '../../utils/offlineRegisterScanner';
import {
  buildTemplateDates,
  mapScannedRowsToMasterRoster,
  openPrintableMultiDayRegisterSheet,
  renderSyntheticMultiDayRegisterDataUrl,
  scanMultiDayRegisterOffline,
  type MultiDayRegisterScanResult,
  type RegisterTemplateDays,
} from '../../utils/multiDayRegisterScanner';

export type RegisterScannerTemplateMode = '7d' | '30d' | '1d';

interface OfflineRegisterScannerPanelProps {
  lang: Language;
  selectedDate: string;
  isOnline: boolean;
  rosters: OmrClassSection[];
  omrExams: OmrExam[];
  omrResults: OmrBatchRecord[];
  subjectiveKeys: PersistedSubjectiveAnswerKey[];
  subjectiveEvals: SubjectiveEvaluationRecord[];
  onCommitScan: (scan: OfflineRegisterScanResult) => Promise<void> | void;
  onCommitMultiDayScan?: (scan: MultiDayRegisterScanResult) => Promise<void> | void;
  onOpenAnalytics?: () => void;
}

const MAX_SCORE_OPTIONS = [10, 20, 25, 50, 100];

function cycleDayStatus(current: AttendanceStatus): AttendanceStatus {
  if (current === 'PRESENT') return 'ABSENT';
  if (current === 'ABSENT') return 'LATE';
  return 'PRESENT';
}

export function OfflineRegisterScannerPanel({
  lang,
  selectedDate,
  isOnline,
  rosters,
  omrExams,
  omrResults,
  subjectiveKeys,
  subjectiveEvals,
  onCommitScan,
  onCommitMultiDayScan,
  onOpenAnalytics,
}: OfflineRegisterScannerPanelProps) {
  const isOr = lang === 'or';

  const [templateMode, setTemplateMode] = useState<RegisterScannerTemplateMode>('1d');
  const [templateClassId, setTemplateClassId] = useState<string>(() => rosters[0]?.id || '');
  const [templateSubjectCode, setTemplateSubjectCode] = useState<string>('MTH');
  const [templateMaxScore, setTemplateMaxScore] = useState<number>(20);
  const [multiDayStartDate, setMultiDayStartDate] = useState<string>(() =>
    shiftIsoDate(selectedDate, -6)
  );

  const [scanning, setScanning] = useState(false);
  const [aiEnhancing, setAiEnhancing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [commitSuccessMsg, setCommitSuccessMsg] = useState<string | null>(null);

  const [rawImageDataUrl, setRawImageDataUrl] = useState<string | null>(null);
  const [rawFileName, setRawFileName] = useState<string>('');
  const [dailyScanResult, setDailyScanResult] = useState<OfflineRegisterScanResult | null>(null);
  const [multiDayScanResult, setMultiDayScanResult] = useState<MultiDayRegisterScanResult | null>(
    null
  );
  const [showOverlayPreview, setShowOverlayPreview] = useState(false);

  // Live Camera Viewfinder State
  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (rosters.length > 0 && !rosters.some((r) => r.id === templateClassId)) {
      setTemplateClassId(rosters[0].id);
    }
  }, [rosters, templateClassId]);

  // Keep multi-day range anchored nicely to selectedDate when switching 7d <-> 30d
  useEffect(() => {
    if (templateMode === '7d') {
      setMultiDayStartDate(shiftIsoDate(selectedDate, -6));
    } else if (templateMode === '30d') {
      setMultiDayStartDate(shiftIsoDate(selectedDate, -29));
    }
  }, [templateMode, selectedDate]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const dbSources = useMemo(
    () => ({
      rosters,
      omrExams,
      omrResults,
      subjectiveKeys,
      subjectiveEvals,
    }),
    [rosters, omrExams, omrResults, subjectiveKeys, subjectiveEvals]
  );

  const runOfflineScan = useCallback(
    async (
      imageDataUrl: string,
      fileName = '',
      overrides?: { classId?: string; subject?: string; maxScore?: number }
    ) => {
      setScanning(true);
      setScanError(null);
      setCommitSuccessMsg(null);
      try {
        if (templateMode === '1d') {
          const result = await scanRegisterImageOffline({
            imageDataUrl,
            date: selectedDate,
            sources: dbSources,
            fileNameHint: fileName,
            overrideClassId: overrides?.classId,
            overrideSubject: overrides?.subject,
            overrideMaxScore: overrides?.maxScore,
          });
          setRawImageDataUrl(imageDataUrl);
          setRawFileName(fileName);
          setMultiDayScanResult(null);
          setDailyScanResult(result);
        } else {
          const days: RegisterTemplateDays = templateMode === '30d' ? 30 : 7;
          const result = await scanMultiDayRegisterOffline({
            imageDataUrl,
            rosters,
            selectedClassId: overrides?.classId || templateClassId || rosters[0]?.id || '',
            templateDays: days,
            startDate: multiDayStartDate,
          });
          setRawImageDataUrl(imageDataUrl);
          setRawFileName(fileName);
          setDailyScanResult(null);
          setMultiDayScanResult(result);
        }
      } catch (err) {
        setScanError(err instanceof Error ? err.message : 'Offline register scan failed.');
      } finally {
        setScanning(false);
      }
    },
    [dbSources, selectedDate, templateMode, rosters, templateClassId, multiDayStartDate]
  );

  const handleOpenCamera = async () => {
    setScanError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError(
        isOr
          ? 'ଏହି ବ୍ରାଉଜରରେ କ୍ୟାମେରା ଉପଲବ୍ଧ ନାହିଁ। ଦୟାକରି ଫଟୋ ଅପଲୋଡ୍ କରନ୍ତୁ।'
          : 'Camera access unavailable in this browser. Please upload a register photo instead.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setScanError(
        isOr
          ? 'କ୍ୟାମେରା ଅନୁମତି ମିଳିଲା ନାହିଁ। ଫଟୋ ଅପଲୋଡ୍ ବ୍ୟବହାର କରନ୍ତୁ।'
          : 'Camera permission denied. Use Upload Register Photo or Test Offline Scan.'
      );
    }
  };

  const runAiVisionHandwrittenScan = useCallback(
    async (imageDataUrl: string, fileName = '') => {
      setScanning(true);
      setAiEnhancing(true);
      setScanError(null);
      setCommitSuccessMsg(null);
      setRawImageDataUrl(imageDataUrl);
      setRawFileName(fileName);

      try {
        const targetRoster = rosters.find((r) => r.id === templateClassId) || rosters[0];
        if (templateMode === '1d') {
          const resp = await fetch('/api/attendance/scan-register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageDataUrl,
              rosterSummary: (targetRoster?.students || []).map((s) => ({
                rollNumber: s.rollNumber,
                name: s.name,
              })),
              knownClasses: rosters.map((r) => formatClassSectionLabel(r)),
              knownSubjects: REGISTER_SUBJECT_CATALOG.map((s) => s.label),
            }),
          });
          const payload = await resp.json();
          if (!resp.ok) throw new Error(payload?.error || 'AI vision register extraction failed.');

          const detectedContext = detectClassAndSubjectFromDatabases({
            sources: dbSources,
            ocrClassHint: String(payload.detectedClass || ''),
            ocrSubjectHint: String(payload.detectedSubject || ''),
            opticalMaxScore: Number(payload.detectedMaxScore) || templateMaxScore,
            fileNameHint: fileName,
            fallbackClassId: templateClassId || rosters[0]?.id,
          });

          const matchedRoster =
            rosters.find((r) => r.id === detectedContext.classId) || targetRoster;
          const aiRows = Array.isArray(payload.rows)
            ? (payload.rows as Array<{
                rollNumber?: string;
                studentName?: string;
                attendance?: string;
                homework?: string;
                periodicScore?: number | null;
              }>)
            : [];

          const mappedRows: ScannedRegisterStudentRow[] = (matchedRoster?.students || []).map(
            (student) => {
              const studentDigits = student.rollNumber.replace(/\D/g, '');
              const hit = aiRows.find((ar) => {
                const arDigits = String(ar.rollNumber || '').replace(/\D/g, '');
                if (studentDigits && arDigits && Number(studentDigits) === Number(arDigits)) {
                  return true;
                }
                return (
                  String(ar.studentName || '')
                    .toLowerCase()
                    .trim() === student.name.toLowerCase().trim()
                );
              });

              const rawAtt = String(hit?.attendance || 'PRESENT').toUpperCase().trim();
              const attendance: AttendanceStatus =
                rawAtt === 'ABSENT' || rawAtt === 'A'
                  ? 'ABSENT'
                  : rawAtt === 'EXCUSED' || rawAtt === 'LEAVE' || rawAtt === 'L' || rawAtt === 'E'
                  ? 'EXCUSED'
                  : rawAtt === 'LATE'
                  ? 'LATE'
                  : 'PRESENT';
              const rawHw = String(
                hit?.homework || (attendance === 'ABSENT' ? 'MISSING' : 'DONE')
              ).toUpperCase();
              const homework: HomeworkStatus =
                rawHw === 'PARTIAL' || rawHw === 'MISSING' ? (rawHw as HomeworkStatus) : 'DONE';

              const periodicScore =
                typeof hit?.periodicScore === 'number' && Number.isFinite(hit.periodicScore)
                  ? Math.max(0, Math.min(detectedContext.maxTestScore, hit.periodicScore))
                  : null;

              return {
                studentId: student.id,
                rollNumber: student.rollNumber,
                studentName: student.name,
                attendance,
                homework,
                periodicScore,
                maxScore: detectedContext.maxTestScore,
                confidence: hit ? 94 : 76,
                matchedFromRoster: true,
                needsReview: !hit,
              };
            }
          );

          setMultiDayScanResult(null);
          setDailyScanResult({
            scanId: `scan-${Date.now()}`,
            scannedAt: new Date().toISOString(),
            date: selectedDate,
            mode: 'AI_VISION_ONLINE',
            context: {
              ...detectedContext,
              detectionSource: 'AI Vision Handwritten Register Extraction → Shared Master Roster',
            },
            rows: mappedRows,
            summary: summarizeScannedRows(mappedRows),
            overlayPreviewDataUrl: imageDataUrl,
          });
        } else {
          if (!targetRoster) throw new Error('Select a class roster first.');
          const days: RegisterTemplateDays = templateMode === '30d' ? 30 : 7;
          const resp = await fetch('/api/attendance/scan-multiday-register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageDataUrl,
              templateDays: days,
              rosterSummary: targetRoster.students.map((s) => ({
                rollNumber: s.rollNumber,
                name: s.name,
              })),
              knownClasses: rosters.map((r) => formatClassSectionLabel(r)),
            }),
          });
          const payload = await resp.json();
          if (!resp.ok) throw new Error(payload?.error || 'AI multi-day register extraction failed.');

          const detectedClassStr = String(payload.detectedClass || '').toLowerCase().trim();
          const matchedRoster =
            rosters.find(
              (r) =>
                detectedClassStr.includes(r.className.toLowerCase()) &&
                detectedClassStr.includes(r.section.toLowerCase())
            ) || targetRoster;

          const dates = buildTemplateDates(multiDayStartDate, days);
          const rawRows = Array.isArray(payload.rows)
            ? (payload.rows as Array<{
                rollNumber?: string;
                studentName?: string;
                statuses?: string[];
              }>).map((r) => ({
                rollNumber: r.rollNumber,
                studentName: r.studentName,
                statuses: Array.isArray(r.statuses) ? r.statuses : [],
                confidence: 95,
              }))
            : [];

          const mapped = mapScannedRowsToMasterRoster({
            roster: matchedRoster,
            dates,
            rawRows,
          });

          setDailyScanResult(null);
          setMultiDayScanResult({
            scanId: `mscan-${Date.now()}`,
            scannedAt: new Date().toISOString(),
            classId: matchedRoster.id,
            classLabel: formatClassSectionLabel(matchedRoster),
            templateDays: days,
            startDate: multiDayStartDate,
            dates,
            mode: 'AI_OCR_ONLINE',
            detectionSource: `AI Vision ${days}-Day Handwritten Register → Shared Master Roster`,
            rows: mapped.rows,
            unmatchedRows: mapped.unmatchedRows,
            duplicateRowsPrevented: mapped.duplicateRowsPrevented,
            overlayPreviewDataUrl: imageDataUrl,
          });
        }
      } catch {
        // Seamlessly fall back to 100% offline canvas optical scanner if AI vision is unreachable
        await runOfflineScan(imageDataUrl, fileName);
      } finally {
        setScanning(false);
        setAiEnhancing(false);
      }
    },
    [dbSources, multiDayStartDate, rosters, runOfflineScan, selectedDate, templateClassId, templateMaxScore, templateMode]
  );

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    const fname = `handwritten-register-${templateMode}-${selectedDate}.jpg`;
    if (isOnline) {
      void runAiVisionHandwrittenScan(dataUrl, fname);
    } else {
      void runOfflineScan(dataUrl, fname);
    }
  };

  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (isOnline) {
          void runAiVisionHandwrittenScan(reader.result, file.name);
        } else {
          void runOfflineScan(reader.result, file.name);
        }
      }
    };
    reader.onerror = () => setScanError('Failed to read register image file.');
    reader.readAsDataURL(file);
  };

  const handleInstantSampleScan = () => {
    if (!rosters.length) {
      setScanError(
        isOr
          ? 'ପ୍ରଥମେ ଶ୍ରେଣୀ ରୋଷ୍ଟର୍‌ରେ ଛାତ୍ର ତାଲିକା ଯୋଗ କରନ୍ତୁ।'
          : 'Add at least one Master Class Roster first to run the offline register scanner.'
      );
      return;
    }
    const targetClassId = templateClassId || rosters[0].id;
    if (templateMode === '1d') {
      const sampleDataUrl = renderSyntheticFilledRegisterDataUrl({
        rosters,
        classId: targetClassId,
        subjectCode: templateSubjectCode,
        maxScore: templateMaxScore,
        date: selectedDate,
      });
      void runOfflineScan(sampleDataUrl, `optical-register-${templateSubjectCode}-${selectedDate}.png`);
    } else {
      const days: RegisterTemplateDays = templateMode === '30d' ? 30 : 7;
      const sampleDataUrl = renderSyntheticMultiDayRegisterDataUrl({
        rosters,
        classId: targetClassId,
        templateDays: days,
        startDate: multiDayStartDate,
      });
      void runOfflineScan(sampleDataUrl, `optical-${days}d-register-${multiDayStartDate}.png`);
    }
  };

  const handleAiEnhanceDaily = async () => {
    if (!rawImageDataUrl || !isOnline || !dailyScanResult) return;
    setAiEnhancing(true);
    setScanError(null);
    try {
      const targetRoster = rosters.find((r) => r.id === dailyScanResult.context.classId) || rosters[0];
      const resp = await fetch('/api/attendance/scan-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: rawImageDataUrl,
          rosterSummary: (targetRoster?.students || []).map((s) => ({
            rollNumber: s.rollNumber,
            name: s.name,
          })),
          knownClasses: rosters.map((r) => formatClassSectionLabel(r)),
          knownSubjects: REGISTER_SUBJECT_CATALOG.map((s) => s.label),
        }),
      });
      const payload = await resp.json();
      if (!resp.ok) throw new Error(payload?.error || 'Online register OCR failed.');

      const detectedContext = detectClassAndSubjectFromDatabases({
        sources: dbSources,
        ocrClassHint: String(payload.detectedClass || ''),
        ocrSubjectHint: String(payload.detectedSubject || ''),
        opticalMaxScore: Number(payload.detectedMaxScore) || dailyScanResult.context.maxTestScore,
        fileNameHint: rawFileName,
        fallbackClassId: dailyScanResult.context.classId,
      });

      const matchedRoster =
        rosters.find((r) => r.id === detectedContext.classId) || targetRoster;
      const aiRows = Array.isArray(payload.rows)
        ? (payload.rows as Array<{
            rollNumber?: string;
            studentName?: string;
            attendance?: string;
            homework?: string;
            periodicScore?: number | null;
          }>)
        : [];

      const mappedRows: ScannedRegisterStudentRow[] = (matchedRoster?.students || []).map(
        (student) => {
          const studentDigits = student.rollNumber.replace(/\D/g, '');
          const hit = aiRows.find((ar) => {
            const arDigits = String(ar.rollNumber || '').replace(/\D/g, '');
            if (studentDigits && arDigits && Number(studentDigits) === Number(arDigits)) {
              return true;
            }
            return (
              String(ar.studentName || '')
                .toLowerCase()
                .trim() === student.name.toLowerCase().trim()
            );
          });

          const rawAtt = String(hit?.attendance || 'PRESENT').toUpperCase();
          const attendance: AttendanceStatus =
            rawAtt === 'ABSENT' || rawAtt === 'LATE' || rawAtt === 'EXCUSED'
              ? (rawAtt as AttendanceStatus)
              : 'PRESENT';
          const rawHw = String(
            hit?.homework || (attendance === 'ABSENT' ? 'MISSING' : 'DONE')
          ).toUpperCase();
          const homework: HomeworkStatus =
            rawHw === 'PARTIAL' || rawHw === 'MISSING' ? (rawHw as HomeworkStatus) : 'DONE';

          const periodicScore =
            typeof hit?.periodicScore === 'number' && Number.isFinite(hit.periodicScore)
              ? Math.max(0, Math.min(detectedContext.maxTestScore, hit.periodicScore))
              : null;

          return {
            studentId: student.id,
            rollNumber: student.rollNumber,
            studentName: student.name,
            attendance,
            homework,
            periodicScore,
            maxScore: detectedContext.maxTestScore,
            confidence: hit ? 94 : 72,
            matchedFromRoster: true,
            needsReview: !hit,
          };
        }
      );

      setDailyScanResult({
        ...dailyScanResult,
        mode: 'AI_VISION_ONLINE',
        context: {
          ...detectedContext,
          detectionSource: 'AI Handwritten OCR + Master Class List (Zero Duplicates)',
        },
        rows: mappedRows,
        summary: summarizeScannedRows(mappedRows),
      });
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'AI handwritten OCR failed.');
    } finally {
      setAiEnhancing(false);
    }
  };

  const handleAiEnhanceMultiDay = async () => {
    if (!rawImageDataUrl || !isOnline || !multiDayScanResult) return;
    setAiEnhancing(true);
    setScanError(null);
    try {
      const targetRoster = rosters.find((r) => r.id === multiDayScanResult.classId) || rosters[0];
      if (!targetRoster) return;

      const resp = await fetch('/api/attendance/scan-multiday-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: rawImageDataUrl,
          templateDays: multiDayScanResult.templateDays,
          rosterSummary: targetRoster.students.map((s) => ({
            rollNumber: s.rollNumber,
            name: s.name,
          })),
          knownClasses: rosters.map((r) => formatClassSectionLabel(r)),
        }),
      });
      const payload = await resp.json();
      if (!resp.ok) throw new Error(payload?.error || 'Online multi-day register OCR failed.');

      const detectedClassStr = String(payload.detectedClass || '').toLowerCase().trim();
      const matchedRoster =
        rosters.find((r) =>
          detectedClassStr.includes(r.className.toLowerCase()) &&
          detectedClassStr.includes(r.section.toLowerCase())
        ) || targetRoster;

      const dates = buildTemplateDates(
        multiDayScanResult.startDate,
        multiDayScanResult.templateDays
      );
      const rawRows = Array.isArray(payload.rows)
        ? (payload.rows as Array<{
            rollNumber?: string;
            studentName?: string;
            statuses?: string[];
          }>).map((r) => ({
            rollNumber: r.rollNumber,
            studentName: r.studentName,
            statuses: Array.isArray(r.statuses) ? r.statuses : [],
            confidence: 95,
          }))
        : [];

      const mapped = mapScannedRowsToMasterRoster({
        roster: matchedRoster,
        dates,
        rawRows,
      });

      setMultiDayScanResult({
        ...multiDayScanResult,
        classId: matchedRoster.id,
        classLabel: formatClassSectionLabel(matchedRoster),
        mode: 'AI_OCR_ONLINE',
        detectionSource: `AI ${multiDayScanResult.templateDays}-Day Handwritten OCR + Master Class List`,
        rows: mapped.rows,
        unmatchedRows: mapped.unmatchedRows,
        duplicateRowsPrevented: mapped.duplicateRowsPrevented,
      });
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'AI multi-day OCR failed.');
    } finally {
      setAiEnhancing(false);
    }
  };

  const updateDailyRowField = (
    studentId: string,
    patch: Partial<Pick<ScannedRegisterStudentRow, 'attendance' | 'homework' | 'periodicScore'>>
  ) => {
    setDailyScanResult((prev) => {
      if (!prev) return prev;
      const nextRows = prev.rows.map((r) =>
        r.studentId === studentId ? { ...r, ...patch, needsReview: false } : r
      );
      return {
        ...prev,
        rows: nextRows,
        summary: summarizeScannedRows(nextRows),
      };
    });
  };

  const toggleMultiDayCell = (studentId: string, isoDate: string) => {
    setMultiDayScanResult((prev) => {
      if (!prev) return prev;
      const nextRows = prev.rows.map((row) => {
        if (row.studentId !== studentId) return row;
        const nextStatus = cycleDayStatus(row.dayStatuses[isoDate] || 'PRESENT');
        const nextDayStatuses = { ...row.dayStatuses, [isoDate]: nextStatus };
        let presentDays = 0;
        let absentDays = 0;
        let lateDays = 0;
        for (const d of prev.dates) {
          const st = nextDayStatuses[d] || 'PRESENT';
          if (st === 'ABSENT') absentDays++;
          else if (st === 'LATE') lateDays++;
          else presentDays++;
        }
        return {
          ...row,
          dayStatuses: nextDayStatuses,
          presentDays,
          absentDays,
          lateDays,
        };
      });
      return { ...prev, rows: nextRows };
    });
  };

  const handleCommitDaily = async () => {
    if (!dailyScanResult) return;
    setCommitting(true);
    setScanError(null);
    try {
      await onCommitScan(dailyScanResult);
      setCommitSuccessMsg(
        isOr
          ? `${dailyScanResult.context.classLabel} (${dailyScanResult.context.subject}) ର ${dailyScanResult.rows.length} ଛାତ୍ରଙ୍କ ଉପସ୍ଥାନ, ଗୃହକାର୍ଯ୍ୟ ଓ ମାର୍କ ପ୍ରୋଫାଇଲ୍‌ରେ ସିଙ୍କ୍ ହେଲା (0 ଡୁପ୍ଲିକେଟ୍)।`
          : `Mapped attendance, homework & periodic scores for ${dailyScanResult.rows.length} master roster students in ${dailyScanResult.context.classLabel} (0 duplicate profiles created).`
      );
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Failed to commit scanned register.');
    } finally {
      setCommitting(false);
    }
  };

  const handleCommitMultiDay = async () => {
    if (!multiDayScanResult || !onCommitMultiDayScan) return;
    setCommitting(true);
    setScanError(null);
    try {
      await onCommitMultiDayScan(multiDayScanResult);
      setCommitSuccessMsg(
        isOr
          ? `${multiDayScanResult.classLabel} ର ${multiDayScanResult.rows.length} ଛାତ୍ରଙ୍କ ${multiDayScanResult.templateDays} ଦିନର ଉପସ୍ଥାନ ମାଷ୍ଟର୍ ତାଲିକାରେ ସିଙ୍କ୍ ହେଲା (0 ଡୁପ୍ଲିକେଟ୍)।`
          : `Committed ${multiDayScanResult.templateDays} days of attendance (${multiDayScanResult.dates[0]} → ${
              multiDayScanResult.dates[multiDayScanResult.dates.length - 1]
            }) for ${multiDayScanResult.rows.length} students in ${multiDayScanResult.classLabel} with 0 duplicate profiles.`
      );
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Failed to commit multi-day scan.');
    } finally {
      setCommitting(false);
    }
  };

  const multiDayTotals = useMemo(() => {
    if (!multiDayScanResult) return null;
    let present = 0;
    let absent = 0;
    let late = 0;
    for (const r of multiDayScanResult.rows) {
      present += r.presentDays;
      absent += r.absentDays;
      late += r.lateDays;
    }
    const totalCells = present + absent + late;
    const avgRate = totalCells > 0 ? Math.round(((present + late) / totalCells) * 1000) / 10 : 0;
    return { present, absent, late, avgRate };
  }, [multiDayScanResult]);

  return (
    <div className="space-y-5">
      {/* TOP CONTROL CARD: 7-DAY / 30-DAY / 1-DAY TEMPLATE SWITCHER + CAPTURE ACTIONS */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <ScanLine className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>
                {isOr
                  ? 'ଅଫଲାଇନ୍ ରେଜିଷ୍ଟର୍ ସ୍କାନର୍ ଓ OCR (7-ଦିନ / 30-ଦିନ)'
                  : 'Offline Register Scanner & OCR (7-Day / 30-Day Templates)'}
              </span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {isOr
                ? 'କୌଣସି ଡୁପ୍ଲିକେଟ୍ ପ୍ରୋଫାଇଲ୍ ସୃଷ୍ଟି ନ କରି 7-ଦିନ କିମ୍ବା 30-ଦିନ ରେଜିଷ୍ଟର୍‌କୁ ସିଧାସଳଖ ମାଷ୍ଟର୍ ଶ୍ରେଣୀ ତାଲିକାରେ ମ୍ୟାପ୍ କରେ।'
                : 'Maps 7-day weekly, 30-day monthly, or daily paper registers strictly onto Master Class Lists with zero duplicate student profiles.'}
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Database className="w-4 h-4 text-indigo-700 shrink-0" />
            <span className="font-mono-tabular">
              {rosters.length} {isOr ? 'ମାଷ୍ଟର୍ ଶ୍ରେଣୀ' : 'Master Classes'} ·{' '}
              {rosters.reduce((s, r) => s + r.students.length, 0)}{' '}
              {isOr ? 'ଛାତ୍ର ପ୍ରୋଫାଇଲ୍' : 'Unique Students'}
            </span>
          </div>
        </div>

        {/* TEMPLATE MODE SELECTOR: HANDWRITTEN DAILY AI VISION | 7-DAY | 30-DAY */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
          {(
            [
              {
                id: '1d' as RegisterScannerTemplateMode,
                label: isOr ? 'ହସ୍ତଲିଖିତ ଦୈନିକ ରେଜିଷ୍ଟର୍ (AI Vision)' : 'Handwritten Daily Register (AI Vision)',
              },
              {
                id: '7d' as RegisterScannerTemplateMode,
                label: isOr ? 'ସାପ୍ତାହିକ ରେଜିଷ୍ଟର୍ (7-ଦିନ)' : 'Weekly Register (7-Day)',
              },
              {
                id: '30d' as RegisterScannerTemplateMode,
                label: isOr ? 'ମାସିକ ରେଜିଷ୍ଟର୍ (30-ଦିନ)' : 'Monthly Register (30-Day)',
              },
            ] as const
          ).map((tab) => {
            const active = templateMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTemplateMode(tab.id);
                  setScanError(null);
                  setCommitSuccessMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold min-h-[42px] cursor-pointer whitespace-nowrap border transition-colors ${
                  active
                    ? 'bg-slate-950 text-white border-slate-950'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <CalendarDays className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TEMPLATE CONFIGURATION + PRINT & TEST SCAN CONTROLS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-3 space-y-1">
            <label className="block text-xs font-bold text-slate-600">
              {isOr ? 'ମାଷ୍ଟର୍ ଶ୍ରେଣୀ ତାଲିକା' : 'Master Class List'}
            </label>
            <select
              value={templateClassId}
              onChange={(e) => setTemplateClassId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px]"
            >
              {rosters.map((r) => (
                <option key={r.id} value={r.id}>
                  {formatClassSectionLabel(r)} ({r.students.length})
                </option>
              ))}
            </select>
          </div>

          {templateMode === '1d' ? (
            <>
              <div className="lg:col-span-3 space-y-1">
                <label className="block text-xs font-bold text-slate-600">
                  {isOr ? 'ବିଷୟ' : 'Subject'}
                </label>
                <select
                  value={templateSubjectCode}
                  onChange={(e) => setTemplateSubjectCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 min-h-[44px]"
                >
                  {REGISTER_SUBJECT_CATALOG.map((s) => (
                    <option key={s.code} value={s.code}>
                      {isOr ? `${s.orLabel} (${s.code})` : `${s.label} (${s.code})`}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-2 space-y-1">
                <label className="block text-xs font-bold text-slate-600">
                  {isOr ? 'ପୂର୍ଣ୍ଣ ମାର୍କ' : 'Test Max Marks'}
                </label>
                <select
                  value={templateMaxScore}
                  onChange={(e) => setTemplateMaxScore(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono-tabular font-semibold text-slate-900 min-h-[44px]"
                >
                  {MAX_SCORE_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      /{m}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <div className="lg:col-span-5 space-y-1">
              <label className="block text-xs font-bold text-slate-600">
                {isOr
                  ? `${templateMode === '30d' ? '30-ଦିନ' : '7-ଦିନ'} ଆରମ୍ଭ ତାରିଖ`
                  : `${templateMode === '30d' ? '30-Day' : '7-Day'} Sheet Start Date`}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={multiDayStartDate}
                  onChange={(e) => {
                    if (e.target.value) setMultiDayStartDate(e.target.value);
                  }}
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono-tabular font-semibold text-slate-900 min-h-[44px]"
                />
                <span className="text-xs font-mono-tabular font-semibold text-slate-500 whitespace-nowrap">
                  → {shiftIsoDate(multiDayStartDate, templateMode === '30d' ? 29 : 6)}
                </span>
              </div>
            </div>
          )}

          <div className="lg:col-span-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                if (templateMode === '1d') {
                  openPrintableOpticalRegisterSheet({
                    rosters,
                    classId: templateClassId,
                    subjectCode: templateSubjectCode,
                    maxScore: templateMaxScore,
                    date: selectedDate,
                    lang,
                  });
                } else {
                  openPrintableMultiDayRegisterSheet({
                    rosters,
                    classId: templateClassId,
                    templateDays: templateMode === '30d' ? 30 : 7,
                    startDate: multiDayStartDate,
                    lang,
                  });
                }
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2.5 text-xs font-bold min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>
                {templateMode === '1d'
                  ? isOr
                    ? 'A4 ପ୍ରିଣ୍ଟ'
                    : 'Print A4 Sheet'
                  : isOr
                  ? `${templateMode === '30d' ? '30D' : '7D'} ପ୍ରିଣ୍ଟ`
                  : `Print ${templateMode === '30d' ? '30D' : '7D'} Template`}
              </span>
            </button>

            <button
              type="button"
              onClick={handleInstantSampleScan}
              disabled={scanning}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white px-3 py-2.5 text-xs font-bold min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              <ScanLine className="w-4 h-4 shrink-0" />
              <span>
                {isOr
                  ? 'ଅଫଲାଇନ୍ ନମୁନା ସ୍କାନ୍'
                  : `Test ${templateMode.toUpperCase()} Offline Scan`}
              </span>
            </button>
          </div>
        </div>

        {/* PRIMARY CAMERA & PHOTO CAPTURE BAR */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => void handleOpenCamera()}
            disabled={scanning}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white px-5 py-3 text-sm font-bold min-h-[48px] cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>{isOr ? 'କ୍ୟାମେରାରେ ରେଜିଷ୍ଟର୍ ସ୍କାନ୍' : 'Scan Register with Camera'}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileUpload(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={scanning}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-900 px-4 py-3 text-sm font-bold min-h-[48px] cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>{isOr ? 'ରେଜିଷ୍ଟର୍ ଫଟୋ ଅପଲୋଡ୍' : 'Upload Register Photo'}</span>
          </button>

          {!isOnline && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 ml-1">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ଅଫଲାଇନ୍ ଅପ୍ଟିକାଲ୍ ମୋଡ୍ ସକ୍ରିୟ' : 'Offline Optical Mode Ready'}</span>
            </span>
          )}
        </div>

        {/* LIVE CAMERA VIEWFINDER */}
        {cameraOpen && (
          <div className="rounded-2xl border border-slate-900 bg-slate-950 p-3 space-y-3">
            <div className="relative overflow-hidden rounded-xl bg-black aspect-[4/3] max-h-[420px] mx-auto">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              <div className="pointer-events-none absolute inset-5 border-2 border-emerald-400/80 rounded-lg" />
              <p className="pointer-events-none absolute bottom-3 inset-x-0 text-center text-xs font-bold text-white bg-slate-950/70 py-1.5">
                {isOr
                  ? 'ରେଜିଷ୍ଟର୍‌ର ୪ଟି କଳା କୋଣ ଚିହ୍ନକୁ ଫ୍ରେମ୍ ଭିତରେ ରଖନ୍ତୁ'
                  : 'Align all 4 corner markers of the register inside the green frame'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleCaptureFrame}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-sm font-bold min-h-[44px] cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                <span>{isOr ? 'ଫଟୋ ନିଅନ୍ତୁ ଓ ସ୍କାନ୍ କରନ୍ତୁ' : 'Capture & Scan Offline'}</span>
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 px-4 py-2.5 text-sm font-semibold min-h-[44px] cursor-pointer whitespace-nowrap"
              >
                <X className="w-4 h-4" />
                <span>{isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Cancel'}</span>
              </button>
            </div>
          </div>
        )}

        {scanError && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-900">
            {scanError}
          </div>
        )}

        {commitSuccessMsg && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-950">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{commitSuccessMsg}</span>
            </div>
            {onOpenAnalytics && (
              <button
                type="button"
                onClick={onOpenAnalytics}
                className="rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[36px] whitespace-nowrap"
              >
                {isOr ? 'AI ଛାତ୍ର ପ୍ରଗତି ବିଶ୍ଳେଷଣ ଦେଖନ୍ତୁ →' : 'Open AI Progress Analytics →'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* MULTI-DAY (7-DAY / 30-DAY) MASTER ROSTER MAPPED RESULT */}
      {multiDayScanResult && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {multiDayScanResult.templateDays}-DAY MASTER ROSTER MAPPED · 0 DUPLICATE PROFILES
                  </span>
                </p>
                <h4 className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
                  {multiDayScanResult.classLabel} · {multiDayScanResult.dates[0]} →{' '}
                  {multiDayScanResult.dates[multiDayScanResult.dates.length - 1]}
                </h4>
                <p className="text-xs text-slate-600 mt-0.5 font-mono-tabular">
                  {multiDayScanResult.detectionSource} · {multiDayScanResult.rows.length} matched
                  {multiDayScanResult.duplicateRowsPrevented > 0
                    ? ` · ${multiDayScanResult.duplicateRowsPrevented} duplicate rows merged`
                    : ''}
                  {multiDayTotals ? ` · Avg ${multiDayTotals.avgRate.toFixed(1)}%` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {multiDayScanResult.overlayPreviewDataUrl && (
                  <button
                    type="button"
                    onClick={() => setShowOverlayPreview((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 px-3 py-2 text-xs font-bold min-h-[40px] cursor-pointer whitespace-nowrap"
                  >
                    <Eye className="w-4 h-4 shrink-0" />
                    <span>{showOverlayPreview ? 'Hide Overlay' : 'Optical Overlay'}</span>
                  </button>
                )}

                {isOnline && rawImageDataUrl && (
                  <button
                    type="button"
                    disabled={aiEnhancing}
                    onClick={() => void handleAiEnhanceMultiDay()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-900 px-3 py-2 text-xs font-bold min-h-[40px] cursor-pointer whitespace-nowrap"
                  >
                    {aiEnhancing ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {aiEnhancing
                        ? isOr
                          ? 'AI OCR ପଢୁଛି...'
                          : 'Running Multi-Day OCR...'
                        : isOr
                        ? 'AI ହସ୍ତଲିଖିତ OCR'
                        : 'AI Handwritten OCR'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={committing}
                  onClick={() => void handleCommitMultiDay()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white px-4 py-2 text-xs font-bold min-h-[40px] cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {committing
                      ? isOr
                        ? 'ସିଙ୍କ୍ ହେଉଛି...'
                        : 'Committing...'
                      : isOr
                      ? `ସମସ୍ତ ${multiDayScanResult.templateDays} ଦିନ ସିଙ୍କ୍ କରନ୍ତୁ`
                      : `Commit All ${multiDayScanResult.templateDays} Days`}
                  </span>
                </button>
              </div>
            </div>

            {multiDayScanResult.unmatchedRows.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                <strong>
                  {multiDayScanResult.unmatchedRows.length} unrecognized OCR row(s) safely skipped
                </strong>{' '}
                to prevent duplicate student profiles:{' '}
                {multiDayScanResult.unmatchedRows
                  .slice(0, 5)
                  .map((u) => `#${u.rawRoll} ${u.rawName}`)
                  .join(', ')}
              </div>
            )}
          </div>

          {showOverlayPreview && multiDayScanResult.overlayPreviewDataUrl && (
            <div className="p-4 bg-slate-900 border-b border-slate-200 flex justify-center">
              <img
                src={multiDayScanResult.overlayPreviewDataUrl}
                alt="Multi-day optical detection overlay"
                className="max-h-[400px] rounded-lg border border-slate-700 object-contain"
              />
            </div>
          )}

          {/* INTERACTIVE 7-DAY / 30-DAY GRID PREVIEW (CLICK ANY CELL TO CYCLE P/A/L) */}
          <div className="p-3 bg-white border-b border-slate-100 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span>
              {isOr
                ? 'ଯେକୌଣସି ଦିନ ବାକ୍ସରେ କ୍ଲିକ୍ କରି P / A / L ସଂଶୋଧନ କରନ୍ତୁ।'
                : 'Click any day cell to toggle P (Present) → A (Absent) → L (Late) before committing.'}
            </span>
            <span className="font-mono-tabular font-bold">
              <span className="text-emerald-700">P = Present</span> ·{' '}
              <span className="text-rose-700">A = Absent</span> ·{' '}
              <span className="text-amber-700">L = Late</span>
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2.5 px-3 sticky left-0 bg-slate-50 z-10">Roll</th>
                  <th className="py-2.5 px-3 sticky left-12 bg-slate-50 z-10 min-w-[140px]">
                    {isOr ? 'ଛାତ୍ର (ମାଷ୍ଟର୍)' : 'Master Student'}
                  </th>
                  {multiDayScanResult.dates.map((d, idx) => (
                    <th key={d} className="py-2 px-1 text-center font-mono-tabular whitespace-nowrap">
                      {multiDayScanResult.templateDays === 7 ? d.slice(5) : `D${idx + 1}`}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-right font-mono-tabular">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {multiDayScanResult.rows.map((row) => {
                  const pct =
                    multiDayScanResult.dates.length > 0
                      ? Math.round(
                          ((row.presentDays + row.lateDays) / multiDayScanResult.dates.length) *
                            100
                        )
                      : 100;
                  return (
                    <tr key={row.studentId} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-mono-tabular font-bold text-slate-700 sticky left-0 bg-white">
                        {row.rollNumber}
                      </td>
                      <td className="py-2 px-3 font-bold text-slate-900 sticky left-12 bg-white whitespace-nowrap">
                        {row.studentName}
                      </td>
                      {multiDayScanResult.dates.map((d) => {
                        const st = row.dayStatuses[d] || 'PRESENT';
                        const code = st === 'ABSENT' ? 'A' : st === 'LATE' ? 'L' : 'P';
                        const cellCls =
                          st === 'ABSENT'
                            ? 'bg-rose-600 text-white border-rose-700'
                            : st === 'LATE'
                            ? 'bg-amber-500 text-white border-amber-600'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100';
                        return (
                          <td key={d} className="py-1.5 px-0.5 text-center">
                            <button
                              type="button"
                              title={`${row.studentName} · ${d}: ${st}`}
                              onClick={() => toggleMultiDayCell(row.studentId, d)}
                              className={`w-7 h-7 rounded-md border text-[11px] font-extrabold font-mono-tabular cursor-pointer transition-colors ${cellCls}`}
                            >
                              {code}
                            </button>
                          </td>
                        );
                      })}
                      <td
                        className={`py-2 px-3 text-right font-mono-tabular font-extrabold ${
                          pct < 75
                            ? 'text-rose-700'
                            : pct < 85
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {pct}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DAILY 1-DAY (ATTENDANCE + HOMEWORK + PERIODIC SCORE) MAPPED RESULT */}
      {dailyScanResult && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  {dailyScanResult.mode === 'OPTICAL_BARCODE_OFFLINE'
                    ? 'OFFLINE OPTICAL BARCODE VERIFIED'
                    : dailyScanResult.mode === 'AI_VISION_ONLINE'
                    ? 'AI HANDWRITTEN OCR VERIFIED'
                    : 'OFFLINE DATABASE CONTEXT MATCHED'}
                  {' · '}
                  <span className="font-mono-tabular text-slate-600">
                    {dailyScanResult.context.detectionConfidence}% confidence · 0 duplicates
                  </span>
                </p>
                <h4 className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
                  {dailyScanResult.context.classLabel} · {dailyScanResult.context.subject}
                </h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  {dailyScanResult.context.detectionSource}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {dailyScanResult.overlayPreviewDataUrl && (
                  <button
                    type="button"
                    onClick={() => setShowOverlayPreview((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 px-3 py-2 text-xs font-bold min-h-[40px] cursor-pointer whitespace-nowrap"
                  >
                    <Eye className="w-4 h-4 shrink-0" />
                    <span>{showOverlayPreview ? 'Hide Overlay' : 'Optical Overlay'}</span>
                  </button>
                )}

                {isOnline && rawImageDataUrl && (
                  <button
                    type="button"
                    disabled={aiEnhancing}
                    onClick={() => void handleAiEnhanceDaily()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-900 px-3 py-2 text-xs font-bold min-h-[40px] cursor-pointer whitespace-nowrap"
                  >
                    {aiEnhancing ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{aiEnhancing ? 'Reading...' : 'AI Handwritten OCR'}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={committing}
                  onClick={() => void handleCommitDaily()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white px-4 py-2 text-xs font-bold min-h-[40px] cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {committing
                      ? isOr
                        ? 'ସେଭ୍ ହେଉଛି...'
                        : 'Saving...'
                      : isOr
                      ? 'ନିଶ୍ଚିତ କରନ୍ତୁ ଓ ଉପସ୍ଥାନ ଲଗ୍ ପୂରଣ କରନ୍ତୁ'
                      : 'Confirm & Populate Digital Attendance Log'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {showOverlayPreview && dailyScanResult.overlayPreviewDataUrl && (
            <div className="p-4 bg-slate-900 border-b border-slate-200 flex justify-center">
              <img
                src={dailyScanResult.overlayPreviewDataUrl}
                alt="Optical detection verification overlay"
                className="max-h-[420px] rounded-lg border border-slate-700 object-contain"
              />
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">Roll</th>
                  <th className="py-2.5 px-3">{isOr ? 'ଛାତ୍ର ପ୍ରୋଫାଇଲ୍' : 'Student Profile'}</th>
                  <th className="py-2.5 px-3">{isOr ? 'ଉପସ୍ଥାନ' : 'Attendance'}</th>
                  <th className="py-2.5 px-3">{isOr ? 'ଗୃହକାର୍ଯ୍ୟ' : 'Homework'}</th>
                  <th className="py-2.5 px-4 text-right">
                    {isOr ? 'ପରୀକ୍ଷା ମାର୍କ' : `Score (/${dailyScanResult.context.maxTestScore})`}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {dailyScanResult.rows.map((row) => (
                  <tr
                    key={row.studentId}
                    className={row.attendance === 'ABSENT' ? 'bg-rose-50/40' : 'hover:bg-slate-50/70'}
                  >
                    <td className="py-2.5 px-4 font-mono-tabular font-bold text-slate-700">
                      {row.rollNumber}
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-bold text-slate-900">{row.studentName}</p>
                      <p className="text-[11px] text-slate-500 font-mono-tabular">
                        {row.confidence}% match
                      </p>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="inline-flex items-center gap-1">
                        {(['PRESENT', 'ABSENT', 'EXCUSED'] as AttendanceStatus[]).map((st) => {
                          const active =
                            row.attendance === st ||
                            (st === 'PRESENT' && row.attendance === 'LATE');
                          const label =
                            st === 'PRESENT'
                              ? isOr
                                ? 'ଉପସ୍ଥିତ'
                                : 'Present'
                              : st === 'ABSENT'
                              ? isOr
                                ? 'ଅନୁପସ୍ଥିତ'
                                : 'Absent'
                              : isOr
                              ? 'ଛୁଟି'
                              : 'Leave';
                          const tone =
                            st === 'PRESENT'
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : st === 'ABSENT'
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-blue-600 text-white border-blue-600';
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() => updateDailyRowField(row.studentId, { attendance: st })}
                              className={`px-2.5 h-9 rounded-lg border text-xs font-extrabold cursor-pointer transition-colors ${
                                active
                                  ? tone
                                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="inline-flex items-center gap-1">
                        {(
                          [
                            { v: 'DONE', label: 'Done', active: 'bg-sky-700 text-white border-sky-700' },
                            { v: 'PARTIAL', label: 'Half', active: 'bg-amber-600 text-white border-amber-600' },
                            { v: 'MISSING', label: 'Miss', active: 'bg-rose-600 text-white border-rose-600' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.v}
                            type="button"
                            onClick={() => updateDailyRowField(row.studentId, { homework: opt.v })}
                            className={`px-2.5 h-9 rounded-lg border text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                              row.homework === opt.v
                                ? opt.active
                                : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <input
                        type="number"
                        min={0}
                        max={row.maxScore}
                        step="0.5"
                        value={row.periodicScore === null ? '' : row.periodicScore}
                        placeholder="--"
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          const parsed =
                            raw === '' ? null : Math.max(0, Math.min(row.maxScore, Number(raw)));
                          updateDailyRowField(row.studentId, {
                            periodicScore: parsed !== null && Number.isFinite(parsed) ? parsed : null,
                          });
                        }}
                        className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-right text-sm font-mono-tabular font-bold text-slate-900 min-h-[36px]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
