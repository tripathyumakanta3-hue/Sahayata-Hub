import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  FileUp,
  Monitor,
  Presentation,
  Trash2,
  Sparkles,
} from 'lucide-react';
import type { Language, StudyKitResult } from '../../types';
import {
  deleteScheduledStudyKit,
  getActiveWorkingDayId,
  getTodayLocalIso,
  loadActiveTimetableBundle,
  loadScheduledStudyKits,
  resolveClassScheduleForDay,
  subscribeClassroomHubEvents,
  upsertScheduledStudyKit,
  type ScheduledStudyKit,
} from '../../utils/classroomHubEngine';

interface StudyKitSchedulerCardProps {
  lang: Language;
  kitResult: StudyKitResult | null;
  prefill?: {
    className: string;
    subject: string;
    periodNumber: number;
    teacherName?: string;
  } | null;
  onOpenSmartPanel?: () => void;
}

export function StudyKitSchedulerCard({
  lang,
  kitResult,
  prefill,
  onOpenSmartPanel,
}: StudyKitSchedulerCardProps) {
  const isOr = lang === 'or';
  const [bundle, setBundle] = useState(() => loadActiveTimetableBundle());
  const [scheduledKits, setScheduledKits] = useState<ScheduledStudyKit[]>(() =>
    loadScheduledStudyKits()
  );

  const [dateIso, setDateIso] = useState<string>(() => getTodayLocalIso());
  const [recurringWeekly, setRecurringWeekly] = useState(false);
  const [className, setClassName] = useState<string>(
    () => prefill?.className || bundle.config.classes[0] || 'Class X'
  );
  const [periodNumber, setPeriodNumber] = useState<number>(() => prefill?.periodNumber || 3);
  const [subject, setSubject] = useState<string>(() => prefill?.subject || 'Science');
  const [teacherName, setTeacherName] = useState<string>(() => prefill?.teacherName || '');
  const [attachedFile, setAttachedFile] = useState<{
    name: string;
    mimeType: string;
    dataUrl: string;
  } | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Apply external prefill (e.g., when coming from Classroom Welcome Board "Quick AI Lesson Kit")
  useEffect(() => {
    if (!prefill) return;
    if (prefill.className) setClassName(prefill.className);
    if (prefill.subject) setSubject(prefill.subject);
    if (prefill.periodNumber) setPeriodNumber(prefill.periodNumber);
    if (prefill.teacherName) setTeacherName(prefill.teacherName);
  }, [prefill]);

  // Keep synced with timetable / kit updates
  useEffect(() => {
    const refresh = () => {
      setBundle(loadActiveTimetableBundle());
      setScheduledKits(loadScheduledStudyKits());
    };
    const unsub = subscribeClassroomHubEvents(refresh);
    window.addEventListener('sahayata-timetable-imported', refresh);
    return () => {
      unsub();
      window.removeEventListener('sahayata-timetable-imported', refresh);
    };
  }, []);

  // Auto-lookup the assigned regular or substitute teacher from active timetable for chosen Class & Period
  const activeDay = useMemo(() => getActiveWorkingDayId(bundle.config), [bundle.config]);
  const slotPreview = useMemo(() => {
    const periods = resolveClassScheduleForDay({
      config: bundle.config,
      timetable: bundle.timetable,
      day: activeDay,
      className,
      adjustments: bundle.adjustments,
      kits: scheduledKits,
      dateIso,
    });
    return periods.find((p) => p.periodNumber === periodNumber) ?? null;
  }, [activeDay, bundle, className, dateIso, periodNumber, scheduledKits]);

  useEffect(() => {
    if (slotPreview) {
      if (!prefill?.subject && slotPreview.subject) {
        setSubject(slotPreview.subject);
      }
      if (slotPreview.teacherName && slotPreview.teacherName !== 'Free / Self Study') {
        setTeacherName(slotPreview.teacherName);
      }
    }
  }, [slotPreview, prefill?.subject]);

  const handleUploadSlideFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 4.5 * 1024 * 1024) {
      setNotice({
        type: 'error',
        text: isOr
          ? 'ଫାଇଲ୍ ଆକାର 4.5 MB ରୁ କମ୍ ହେବା ଆବଶ୍ୟକ।'
          : 'Please select a PPT, PDF, or image file smaller than 4.5 MB.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachedFile({
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          dataUrl: reader.result,
        });
        setNotice(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleScheduleNow = () => {
    if (!kitResult && !attachedFile) {
      setNotice({
        type: 'error',
        text: isOr
          ? 'ପ୍ରଥମେ ଉପରେ AI ଅଧ୍ୟୟନ କିଟ୍ ତିଆରି କରନ୍ତୁ କିମ୍ବା ଏକ PPT / PDF ଫାଇଲ୍ ଅପଲୋଡ୍ କରନ୍ତୁ।'
          : 'Generate an AI Study Kit above or attach a PPT / PDF file first.',
      });
      return;
    }

    const newEntry: ScheduledStudyKit = {
      id: `sched-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dateIso: recurringWeekly ? '' : dateIso,
      className,
      periodNumber,
      subject: subject.trim() || slotPreview?.subject || 'General Lesson',
      teacherId: slotPreview?.teacherId,
      teacherName: teacherName.trim() || slotPreview?.teacherName || 'Assigned Teacher',
      kitType: attachedFile && !kitResult ? 'attachment' : kitResult ? 'studykit' : 'attachment',
      studyKit: kitResult ?? undefined,
      attachment: attachedFile ?? undefined,
      createdAt: new Date().toISOString(),
    };

    const next = upsertScheduledStudyKit(newEntry);
    setScheduledKits(next);
    setAttachedFile(null);
    setNotice({
      type: 'success',
      text: isOr
        ? `${className}, ପିରିୟଡ୍ ${periodNumber} (${newEntry.subject}) ପାଇଁ ଅଧ୍ୟୟନ କିଟ୍ ସିଡ୍ୟୁଲ୍ ହେଲା — ହସ୍ତାନ୍ତର ପରେ ସ୍ମାର୍ଟ ପ୍ୟାନେଲ୍‌ରେ ସ୍ୱୟଂଚାଳିତ ଖୋଲିବ!`
        : `Scheduled for ${className}, Period ${periodNumber} (${newEntry.subject}) — will auto-open full-screen on the Classroom Smart Panel after period handover!`,
    });
  };

  const periodCount = Math.max(6, bundle.config.periodsPerDay || 8);

  return (
    <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/40 p-5 sm:p-6 space-y-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-emerald-100 pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-800">
            <CalendarClock className="w-4 h-4" />
            <span>
              {isOr
                ? 'ସ୍ମାର୍ଟ କ୍ଲାସରୁମ୍ ପ୍ୟାନେଲ୍ ଅଟୋ-ଲଞ୍ଚ୍ ସିଡ୍ୟୁଲର୍'
                : 'SMART CLASSROOM PANEL AUTO-LAUNCH SCHEDULER'}
            </span>
          </div>
          <h3 className="text-lg font-extrabold text-slate-950">
            {isOr ? 'ଶ୍ରେଣୀ ଓ ପିରିୟଡ୍ ପାଇଁ ସିଡ୍ୟୁଲ୍ କରନ୍ତୁ' : 'Schedule for Class & Period'}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600">
            {isOr
              ? 'ଏହି AI ଅଧ୍ୟୟନ କିଟ୍ କିମ୍ବା PPT/PDF କୁ ନିର୍ଦ୍ଦିଷ୍ଟ ନିୟମିତ ବା ବଦଳି (Substitute) ପିରିୟଡ୍ ସହ ଲିଙ୍କ୍ କରନ୍ତୁ — ପିରିୟଡ୍ ହସ୍ତାନ୍ତର ହେବା ମାତ୍ରେ କ୍ଲାସରୁମ୍ ସ୍ମାର୍ଟ ପ୍ୟାନେଲ୍‌ରେ ସ୍ୱୟଂଚାଳିତ ଖୋଲିବ।'
              : 'Link your AI-generated Study Kit, PPT, or PDF to a specific regular or substitute period so the Classroom Smart Panel launches it automatically upon handover.'}
          </p>
        </div>

        {onOpenSmartPanel && (
          <button
            type="button"
            onClick={onOpenSmartPanel}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2.5 text-xs font-bold cursor-pointer shrink-0"
          >
            <Monitor className="w-4 h-4 text-emerald-400" />
            <span>{isOr ? 'ସ୍ମାର୍ଟ ପ୍ୟାନେଲ୍ ଖୋଲନ୍ତୁ' : 'Open Smart Panel'}</span>
          </button>
        )}
      </div>

      {/* SCHEDULE INPUT GRID */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            {isOr ? 'ତାରିଖ (Date)' : 'Date'}
          </label>
          <input
            type="date"
            disabled={recurringWeekly}
            value={dateIso}
            onChange={(e) => setDateIso(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2.5 text-sm font-mono-tabular font-semibold text-slate-900"
          />
          <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={recurringWeekly}
              onChange={(e) => setRecurringWeekly(e.target.checked)}
              className="accent-emerald-700"
            />
            <span>{isOr ? 'ସବୁଦିନ ପାଇଁ (Recurring)' : 'Repeat for any date'}</span>
          </label>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            {isOr ? 'ଶ୍ରେଣୀ (Class)' : 'Class'}
          </label>
          <select
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
          >
            {bundle.config.classes.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            {isOr ? 'ପିରିୟଡ୍ (Period)' : 'Period'}
          </label>
          <select
            value={periodNumber}
            onChange={(e) => setPeriodNumber(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
          >
            {Array.from({ length: periodCount }, (_, idx) => idx + 1).map((p) => (
              <option key={p} value={p}>
                {isOr ? `ପିରିୟଡ୍ ${p}` : `Period ${p}`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            {isOr ? 'ବିଷୟ (Subject)' : 'Subject'}
          </label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={isOr ? 'ଉଦା: ବିଜ୍ଞାନ' : 'e.g., Science'}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900"
          />
        </div>
      </div>

      {/* TIMETABLE SLOT SYNC PREVIEW + OPTIONAL PPT/PDF ATTACHMENT */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="space-y-0.5 text-xs">
          <p className="font-bold text-slate-900">
            {kitResult
              ? isOr
                ? `ସଂଯୁକ୍ତ AI କିଟ୍: ${kitResult.kitTitle}`
                : `Ready AI Study Kit: ${kitResult.kitTitle}`
              : attachedFile
              ? isOr
                ? `ସଂଯୁକ୍ତ ଫାଇଲ୍: ${attachedFile.name}`
                : `Attached File: ${attachedFile.name}`
              : isOr
              ? 'AI କିଟ୍ ତିଆରି କରନ୍ତୁ କିମ୍ବା PPT/PDF ଅପଲୋଡ୍ କରନ୍ତୁ'
              : 'Generate an AI Study Kit above OR attach a PPT / PDF file'}
          </p>
          <p className="text-slate-600">
            {slotPreview ? (
              <>
                {isOr ? 'ସମୟସାରଣୀ ଶିକ୍ଷକ:' : 'Synced Timetable Teacher:'}{' '}
                <strong className="text-emerald-800">{slotPreview.teacherName}</strong>
                {slotPreview.isSubstitute && (
                  <span className="ml-1.5 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px]">
                    {isOr ? 'ବଦଳି ପିରିୟଡ୍' : 'Substitute Slot'}
                  </span>
                )}
              </>
            ) : (
              <span>
                {isOr ? 'ଶିକ୍ଷକ:' : 'Teacher:'} {teacherName || 'Assigned Teacher'}
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.ppt,.pptx,image/*"
            onChange={handleUploadSlideFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 px-3.5 py-2.5 text-xs font-bold cursor-pointer"
          >
            <FileUp className="w-4 h-4" />
            <span>{isOr ? 'PPT / PDF ସଂଯୁକ୍ତ' : 'Attach PPT / PDF'}</span>
          </button>

          <button
            type="button"
            onClick={handleScheduleNow}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white px-4 py-2.5 text-xs sm:text-sm font-extrabold cursor-pointer shadow-sm"
          >
            <Sparkles className="w-4 h-4" />
            <span>{isOr ? 'ପିରିୟଡ୍ ପାଇଁ ସିଡ୍ୟୁଲ୍ ସେଭ୍' : 'Save Period Schedule'}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold flex items-center gap-2 ${
            notice.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : 'border-red-300 bg-red-50 text-red-950'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* CURRENTLY SCHEDULED STUDY KITS LIST */}
      {scheduledKits.length > 0 && (
        <div className="space-y-2.5 pt-1">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
            {isOr
              ? `ସିଡ୍ୟୁଲ୍ ହୋଇଥିବା ଅଧ୍ୟୟନ କିଟ୍ (${scheduledKits.length})`
              : `Scheduled Auto-Launch Study Kits (${scheduledKits.length})`}
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {scheduledKits.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-white p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-slate-950">
                    <Presentation className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="truncate">
                      {item.className} · P{item.periodNumber} · {item.subject}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 truncate">
                    {item.studyKit?.kitTitle || item.attachment?.name}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono-tabular">
                    {item.dateIso || (isOr ? 'ସବୁଦିନ' : 'Recurring')} · {item.teacherName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setScheduledKits(deleteScheduledStudyKit(item.id))}
                  aria-label="Delete scheduled study kit"
                  className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
