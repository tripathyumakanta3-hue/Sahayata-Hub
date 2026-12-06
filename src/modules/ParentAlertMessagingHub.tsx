import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BellRing,
  Check,
  CheckCheck,
  Copy,
  ExternalLink,
  Eye,
  Link2,
  MessageSquare,
  Phone,
  Send,
  Settings2,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type { Language } from '../types';
import { useTeacherHubData } from '../hooks/useTeacherHubData';
import {
  buildBilingualInterventionMessage,
  type UnifiedStudentRiskProfile,
} from '../utils/earlyInterventionEngine';
import {
  buildSmsHandoffUrl,
  buildWhatsAppHandoffUrl,
  formatAlertMessageWithSender,
  formatWhatsAppDisplayRecipient,
  isValidPhoneNumber,
  normalizeIndianPhone,
  type AlertChannel,
  type AlertTriggerType,
  type ParentAlertLogRecord,
} from '../utils/alertMessagingService';

interface ParentAlertMessagingHubProps {
  lang: Language;
  preselectedStudentId?: string | null;
}

type QueueCategory = 'ABSENCE' | 'HOMEWORK' | 'LOW_MARKS' | 'ALL';

function formatShortTimestamp(iso: string): string {
  if (!iso) return '--';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso.slice(0, 16);
  }
}

function buildCategoryAlertTemplate(
  profile: UnifiedStudentRiskProfile,
  category: QueueCategory,
  lang: Language
): string {
  const isOr = lang === 'or';
  const attStr =
    profile.attendancePercent !== null ? `${profile.attendancePercent.toFixed(1)}%` : null;
  const avgStr =
    profile.academicAveragePercent !== null
      ? `${profile.academicAveragePercent.toFixed(1)}%`
      : null;
  const hwStr =
    profile.homeworkCompletionPercent !== null
      ? `${profile.homeworkCompletionPercent.toFixed(0)}%`
      : null;

  if (category === 'ABSENCE') {
    const attDisplay = attStr ?? (isOr ? 'କମ୍' : 'low');
    const perfNote = avgStr
      ? isOr
        ? ` ପରୀକ୍ଷା ହାରାହାରି: ${avgStr}।`
        : ` Recent exam average: ${avgStr}.`
      : '';
    return isOr
      ? `ନମସ୍କାର, ଆପଣଙ୍କ ସନ୍ତାନ ${profile.studentName} (ରୋଲ୍ ${profile.rollNumber}, ${profile.classLabel}) ଙ୍କ ବିଦ୍ୟାଳୟ ଉପସ୍ଥାନ ସାରାଂଶ: ବର୍ତ୍ତମାନ ଉପସ୍ଥାନ ${attDisplay}${
          profile.consecutiveAbsences > 0
            ? ` (ଲଗାତାର ${profile.consecutiveAbsences} ଦିନ ଅନୁପସ୍ଥିତ)`
            : ''
        }।${perfNote} ଦୟାକରି ନିୟମିତ ବିଦ୍ୟାଳୟ ଉପସ୍ଥିତି ନିଶ୍ଚିତ କରନ୍ତୁ।`
      : `Dear Parent, Attendance Summary for ${profile.studentName} (Roll ${profile.rollNumber}, ${profile.classLabel}): Current attendance is ${attDisplay}${
          profile.consecutiveAbsences > 0
            ? ` (${profile.consecutiveAbsences} consecutive absences)`
            : ''
        }.${perfNote} Please ensure regular school attendance.`;
  }
  if (category === 'HOMEWORK') {
    const hwDisplay = hwStr ?? (isOr ? 'ଅସମ୍ପୂର୍ଣ୍ଣ' : 'incomplete');
    return isOr
      ? `ନମସ୍କାର, ${profile.studentName} (ରୋଲ୍ ${profile.rollNumber}, ${profile.classLabel}) ଙ୍କ ଗୃହକାର୍ଯ୍ୟ ସାରାଂଶ: ସମ୍ପୂର୍ଣ୍ଣ ହାର ${hwDisplay} (${profile.homeworkMissingCount} ଟି ବାକି)${
          attStr ? ` · ଉପସ୍ଥାନ: ${attStr}` : ''
        }। ଦୟାକରି ଘରେ ଦୈନିକ ଗୃହକାର୍ଯ୍ୟ ଯାଞ୍ଚ କରନ୍ତୁ।`
      : `Dear Parent, Homework Summary for ${profile.studentName} (Roll ${profile.rollNumber}, ${profile.classLabel}): ${hwDisplay} completion (${profile.homeworkMissingCount} missing tasks)${
          attStr ? ` · Attendance: ${attStr}` : ''
        }. Please supervise daily homework completion at home.`;
  }
  if (category === 'LOW_MARKS') {
    const avgDisplay = avgStr ?? (isOr ? 'ଲକ୍ଷ୍ୟ ଠାରୁ କମ୍' : 'below target');
    const weakStr =
      profile.weakTopics.length > 0
        ? isOr
          ? ` ଦୁର୍ବଳ ବିଷୟ: ${profile.weakTopics.slice(0, 2).join(', ')}।`
          : ` Focus topics: ${profile.weakTopics.slice(0, 2).join(', ')}.`
        : '';
    const attNote = attStr
      ? isOr
        ? ` ଉପସ୍ଥାନ: ${attStr}।`
        : ` Attendance: ${attStr}.`
      : '';
    return isOr
      ? `ନମସ୍କାର, ${profile.studentName} (ରୋଲ୍ ${profile.rollNumber}, ${profile.classLabel}) ଙ୍କ ପ୍ରଦର୍ଶନ ସାରାଂଶ: OMR/ଲିଖିତ ପରୀକ୍ଷା ହାରାହାରି ${avgDisplay}।${weakStr}${attNote} ଅତିରିକ୍ତ ଅଭ୍ୟାସ ପାଇଁ ଶିକ୍ଷକଙ୍କ ସହ ଯୋଗାଯୋଗ କରନ୍ତୁ।`
      : `Dear Parent, Performance Summary for ${profile.studentName} (Roll ${profile.rollNumber}, ${profile.classLabel}): Averaged ${avgDisplay} across recent OMR & Subjective assessments.${weakStr}${attNote} Let us plan extra revision support together.`;
  }

  // Full Attendance + Performance + Homework Summary
  const metrics = [
    attStr ? (isOr ? `ଉପସ୍ଥାନ: ${attStr}` : `Attendance: ${attStr}`) : null,
    avgStr ? (isOr ? `ପରୀକ୍ଷା ହାରାହାରି: ${avgStr}` : `Exam Average: ${avgStr}`) : null,
    hwStr ? (isOr ? `ଗୃହକାର୍ଯ୍ୟ: ${hwStr}` : `Homework: ${hwStr}`) : null,
  ].filter(Boolean);

  if (metrics.length > 0) {
    const weakStr =
      profile.weakTopics.length > 0
        ? isOr
          ? ` | ଦୁର୍ବଳ ବିଷୟ: ${profile.weakTopics.slice(0, 2).join(', ')}`
          : ` | Focus Areas: ${profile.weakTopics.slice(0, 2).join(', ')}`
        : '';
    return isOr
      ? `ନମସ୍କାର, ${profile.studentName} (ରୋଲ୍ ${profile.rollNumber}, ${profile.classLabel}) ଙ୍କ ଛାତ୍ର ପ୍ରଗତି ସାରାଂଶ — ${metrics.join(' | ')}${weakStr}। ଦୟାକରି ଘରେ ଅଧ୍ୟୟନ ଓ ନିୟମିତ ଉପସ୍ଥାନରେ ସହଯୋଗ କରନ୍ତୁ।`
      : `Dear Parent, Student Progress Summary for ${profile.studentName} (Roll ${profile.rollNumber}, ${profile.classLabel}) — ${metrics.join(' | ')}${weakStr}. Please support regular attendance and revision at home.`;
  }

  return buildBilingualInterventionMessage(profile, lang);
}

function mapCategoryToTrigger(cat: QueueCategory): AlertTriggerType {
  if (cat === 'ABSENCE') return 'ATTENDANCE_LOW';
  if (cat === 'HOMEWORK') return 'HOMEWORK_MISSING';
  if (cat === 'LOW_MARKS') return 'ACADEMIC_RISK';
  return 'COMBINED_RISK';
}

export function ParentAlertMessagingHub({
  lang,
  preselectedStudentId,
}: ParentAlertMessagingHubProps) {
  const isOr = lang === 'or';
  const {
    unifiedProfiles,
    alertLogs,
    senderIdentity,
    parentContacts,
    upsertParentAlertLog,
    deleteParentAlertLog,
    updateSenderIdentity,
    updateStudentParentContact,
  } = useTeacherHubData();

  const [queueCategory, setQueueCategory] = useState<QueueCategory>('ABSENCE');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [recipientPhone, setRecipientPhone] = useState<string>('');
  const [channel, setChannel] = useState<AlertChannel>(senderIdentity.defaultChannel);
  const [messageBody, setMessageBody] = useState<string>('');
  const [showSenderEditor, setShowSenderEditor] = useState(false);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [copiedAlertId, setCopiedAlertId] = useState<string | null>(null);
  const [copiedDeepLink, setCopiedDeepLink] = useState(false);

  // On-Screen WhatsApp / SMS Confirmation Pop-Up Overlay
  const [activePopupAlert, setActivePopupAlert] = useState<ParentAlertLogRecord | null>(null);
  const [popupBatchCount, setPopupBatchCount] = useState<number>(0);
  const popupTimerRef = useRef<number | null>(null);

  // Mock Message Log Filters
  const [logChannelFilter, setLogChannelFilter] = useState<AlertChannel | 'ALL'>('ALL');

  useEffect(() => {
    return () => {
      if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
    };
  }, []);

  const showSimulatedPopup = (record: ParentAlertLogRecord, batchCount = 1) => {
    setActivePopupAlert(record);
    setPopupBatchCount(batchCount);
    if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
    popupTimerRef.current = window.setTimeout(() => {
      setActivePopupAlert(null);
    }, 8500);
  };

  // Filtered student queues by alert reason
  const categoryQueues = useMemo(() => {
    const absence = unifiedProfiles.filter(
      (p) => (p.attendancePercent !== null && p.attendancePercent < 75) || p.consecutiveAbsences >= 1
    );
    const homework = unifiedProfiles.filter(
      (p) =>
        (p.homeworkCompletionPercent !== null && p.homeworkCompletionPercent < 75) ||
        p.homeworkMissingCount >= 1
    );
    const lowMarks = unifiedProfiles.filter(
      (p) => p.academicAveragePercent !== null && p.academicAveragePercent < 60
    );
    return {
      ABSENCE: absence.length > 0 ? absence : unifiedProfiles,
      HOMEWORK: homework.length > 0 ? homework : unifiedProfiles,
      LOW_MARKS: lowMarks.length > 0 ? lowMarks : unifiedProfiles,
      ALL: unifiedProfiles,
      counts: {
        ABSENCE: absence.length,
        HOMEWORK: homework.length,
        LOW_MARKS: lowMarks.length,
        ALL: unifiedProfiles.length,
      },
    };
  }, [unifiedProfiles]);

  const activeQueue = categoryQueues[queueCategory];

  useEffect(() => {
    if (preselectedStudentId && unifiedProfiles.some((p) => p.studentId === preselectedStudentId)) {
      setSelectedStudentId(preselectedStudentId);
      return;
    }
    if (!selectedStudentId && activeQueue.length > 0) {
      setSelectedStudentId(activeQueue[0].studentId);
    }
  }, [preselectedStudentId, unifiedProfiles, activeQueue, selectedStudentId]);

  const selectedProfile = useMemo(
    () => unifiedProfiles.find((p) => p.studentId === selectedStudentId) || null,
    [unifiedProfiles, selectedStudentId]
  );

  // Sync recipient phone from Shared Master Student Roster & build contextual template
  useEffect(() => {
    if (!selectedProfile) return;
    const savedContact = parentContacts[selectedProfile.studentId];
    setRecipientPhone(savedContact?.parentPhone || '');
    setMessageBody(buildCategoryAlertTemplate(selectedProfile, queueCategory, lang));
    setErrorNotice(null);
  }, [selectedProfile, queueCategory, lang, parentContacts]);

  const finalStampedMessage = useMemo(
    () => formatAlertMessageWithSender(messageBody, senderIdentity),
    [messageBody, senderIdentity]
  );

  const normalizedPhone = useMemo(() => normalizeIndianPhone(recipientPhone), [recipientPhone]);
  const phoneIsValid = useMemo(() => isValidPhoneNumber(recipientPhone), [recipientPhone]);
  const whatsappDisplayRecipient = useMemo(
    () => formatWhatsAppDisplayRecipient(recipientPhone),
    [recipientPhone]
  );

  const whatsappDeepLink = useMemo(() => {
    if (!phoneIsValid || !finalStampedMessage.trim()) return '';
    return buildWhatsAppHandoffUrl(normalizedPhone, finalStampedMessage);
  }, [phoneIsValid, normalizedPhone, finalStampedMessage]);

  const smsDeepLink = useMemo(() => {
    if (!phoneIsValid || !finalStampedMessage.trim()) return '';
    return buildSmsHandoffUrl(normalizedPhone, finalStampedMessage);
  }, [phoneIsValid, normalizedPhone, finalStampedMessage]);

  const handleSavePhoneForStudent = (val: string) => {
    setRecipientPhone(val);
    if (selectedProfile) {
      updateStudentParentContact(selectedProfile.studentId, {
        parentPhone: val.trim(),
      });
    }
  };

  const handleCopyDeepLink = async () => {
    if (!whatsappDeepLink) return;
    try {
      await navigator.clipboard.writeText(whatsappDeepLink);
      setCopiedDeepLink(true);
      window.setTimeout(() => setCopiedDeepLink(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleSendSimulatedAlert = async (targetChannel: AlertChannel) => {
    if (!selectedProfile) return;
    setErrorNotice(null);

    if (!phoneIsValid) {
      setErrorNotice(
        isOr
          ? 'ଦୟାକରି ଅଭିଭାବକଙ୍କ 10-ଅଙ୍କ ମୋବାଇଲ୍ ନମ୍ବର ଦିଅନ୍ତୁ (ଉଦା: +91 94370 11001)।'
          : 'Enter a valid 10-digit parent mobile number (e.g., +91 94370 11001) to launch WhatsApp or SMS.'
      );
      return;
    }
    if (!finalStampedMessage.trim()) {
      setErrorNotice('Alert message cannot be empty.');
      return;
    }

    const isWhatsApp = targetChannel === 'WHATSAPP';
    const nowIso = new Date().toISOString();
    const record: ParentAlertLogRecord = {
      id: `sim_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      studentId: selectedProfile.studentId,
      studentName: selectedProfile.studentName,
      rollNumber: selectedProfile.rollNumber,
      classId: selectedProfile.classId,
      classLabel: selectedProfile.classLabel,
      recipientPhone: normalizedPhone,
      channel: targetChannel,
      senderName: senderIdentity.senderName,
      senderTag: senderIdentity.senderTag,
      schoolName: senderIdentity.schoolName,
      triggerType: mapCategoryToTrigger(queueCategory),
      message: finalStampedMessage,
      status: isWhatsApp ? 'SENT' : 'DELIVERED',
      dispatchMethod: isWhatsApp ? 'DEVICE_HANDOFF' : 'MANUAL_LOG',
      providerMessageId: `${isWhatsApp ? 'WA-LINK' : 'SIM-SMS'}-${Date.now()
        .toString(36)
        .toUpperCase()}`,
      scheduledFor: '',
      sentAt: nowIso,
      deliveredAt: isWhatsApp ? '' : nowIso,
      wasManuallyOverridden: false,
      manualOverrideNote: isWhatsApp
        ? 'Direct WhatsApp deep-link launch (manual confirmation in app)'
        : 'Simulated in-app SMS parent alert (Mock Log)',
      updatedAt: nowIso,
    };

    await upsertParentAlertLog(record);
    showSimulatedPopup(record, 1);
  };

  const handleSendBatchSimulated = async () => {
    setErrorNotice(null);
    const eligible = activeQueue
      .map((prof) => {
        const phone = parentContacts[prof.studentId]?.parentPhone || '';
        return { prof, phone: normalizeIndianPhone(phone), valid: isValidPhoneNumber(phone) };
      })
      .filter((item) => item.valid)
      .slice(0, 10);

    if (eligible.length === 0) {
      setErrorNotice(
        isOr
          ? 'ଏହି ତାଲିକାରେ କୌଣସି ବୈଧ ଅଭିଭାବକ ଫୋନ୍ ନମ୍ବର ନାହିଁ। ମାଷ୍ଟର୍ ରୋଷ୍ଟର୍‌ରେ ଫୋନ୍ ନମ୍ବର ଯୋଗ କରନ୍ତୁ।'
          : 'No valid parent phone numbers found in this queue. Add Parent Contacts in Master Roster first.'
      );
      return;
    }

    let lastRecord: ParentAlertLogRecord | null = null;
    for (const item of eligible) {
      const nowIso = new Date().toISOString();
      const body = buildCategoryAlertTemplate(item.prof, queueCategory, lang);
      const stamped = formatAlertMessageWithSender(body, senderIdentity);
      const isWaBatch = channel === 'WHATSAPP';
      const rec: ParentAlertLogRecord = {
        id: `sim_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        studentId: item.prof.studentId,
        studentName: item.prof.studentName,
        rollNumber: item.prof.rollNumber,
        classId: item.prof.classId,
        classLabel: item.prof.classLabel,
        recipientPhone: item.phone,
        channel,
        senderName: senderIdentity.senderName,
        senderTag: senderIdentity.senderTag,
        schoolName: senderIdentity.schoolName,
        triggerType: mapCategoryToTrigger(queueCategory),
        message: stamped,
        status: isWaBatch ? 'SENT' : 'DELIVERED',
        dispatchMethod: isWaBatch ? 'DEVICE_HANDOFF' : 'MANUAL_LOG',
        providerMessageId: `${isWaBatch ? 'WA-LINK' : 'SIM-SMS'}-${Math.random()
          .toString(36)
          .slice(2, 7)
          .toUpperCase()}`,
        scheduledFor: '',
        sentAt: nowIso,
        deliveredAt: isWaBatch ? '' : nowIso,
        wasManuallyOverridden: false,
        manualOverrideNote: isWaBatch
          ? `Batch WhatsApp deep links ready (${queueCategory})`
          : `Batch simulated (${queueCategory})`,
        updatedAt: nowIso,
      };
      await upsertParentAlertLog(rec);
      lastRecord = rec;
    }

    if (lastRecord) {
      showSimulatedPopup(lastRecord, eligible.length);
    }
  };

  const filteredLogs = useMemo(() => {
    return alertLogs.filter((l) => {
      if (logChannelFilter !== 'ALL' && l.channel !== logChannelFilter) return false;
      return true;
    });
  }, [alertLogs, logChannelFilter]);

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAlertId(id);
      window.setTimeout(() => setCopiedAlertId((p) => (p === id ? null : p)), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const popupOverlay =
    activePopupAlert && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-[90] w-[min(92vw,420px)] rounded-2xl border border-slate-300 bg-white shadow-2xl overflow-hidden"
          >
            <div
              className={`px-4 py-3 flex items-center justify-between gap-2 text-white ${
                activePopupAlert.channel === 'WHATSAPP' ? 'bg-emerald-700' : 'bg-indigo-700'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Smartphone className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold tracking-wide uppercase truncate">
                    {activePopupAlert.channel === 'WHATSAPP'
                      ? isOr
                        ? 'WhatsApp ପ୍ରସ୍ତୁତ — ଆପ୍‌ରେ ନିଶ୍ଚିତ କରି ପଠାନ୍ତୁ'
                        : 'WhatsApp Launched — Confirm & Send'
                      : isOr
                      ? 'SMS ସତର୍କତା ଲଗ୍ ହେଲା'
                      : 'SMS Parent Alert Logged'}
                  </p>
                  <p className="text-[11px] text-white/85 font-mono-tabular truncate">
                    {activePopupAlert.senderTag} → {activePopupAlert.recipientPhone}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivePopupAlert(null)}
                aria-label="Close alert confirmation popup"
                className="rounded-lg p-1 hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-2.5 bg-slate-50">
              {popupBatchCount > 1 && (
                <p className="text-xs font-bold text-emerald-800">
                  {isOr
                    ? `ମୋଟ ${popupBatchCount} ଜଣ ଅଭିଭାବକଙ୍କ ସତର୍କତା ପ୍ରସ୍ତୁତ ଓ ଲଗ୍ ହେଲା। ନିମ୍ନ ତାଲିକାରୁ ପ୍ରତ୍ୟେକଙ୍କ WhatsApp ଖୋଲନ୍ତୁ:`
                    : `Logged ${popupBatchCount} parent alerts. Launch individual WhatsApp chats below or open the latest:`}
                </p>
              )}

              <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="font-bold text-slate-800">
                    {activePopupAlert.studentName} · Roll {activePopupAlert.rollNumber}
                  </span>
                  <span className="font-mono-tabular">
                    {formatShortTimestamp(activePopupAlert.sentAt)}
                  </span>
                </div>
                <p className="text-xs text-slate-800 whitespace-pre-line leading-relaxed max-h-36 overflow-y-auto">
                  {activePopupAlert.message}
                </p>
                <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular">
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                    <CheckCheck className="w-3.5 h-3.5" />
                    {activePopupAlert.channel === 'WHATSAPP'
                      ? isOr
                        ? 'WhatsApp ଲିଙ୍କ୍ ପ୍ରସ୍ତୁତ'
                        : 'Deep Link Ready · Logged'
                      : isOr
                      ? 'ଲଗ୍ ହେଲା'
                      : 'Delivered · Logged'}
                  </span>
                  {activePopupAlert.channel === 'WHATSAPP' && (
                    <a
                      href={buildWhatsAppHandoffUrl(
                        activePopupAlert.recipientPhone,
                        activePopupAlert.message
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-2.5 py-1 text-[11px] font-sans font-bold"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span>{isOr ? 'WhatsApp ଖୋଲନ୍ତୁ' : 'Open WhatsApp'}</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="space-y-5 relative">
      {popupOverlay}

      {/* HEADER & SENDER IDENTITY STRIP */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
              <BellRing className="w-6 h-6 text-emerald-700 shrink-0" />
              <span>
                {isOr
                  ? 'WhatsApp ଓ SMS ଅଭିଭାବକ ସତର୍କତା'
                  : 'WhatsApp & SMS Parent Alerts'}
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {isOr
                ? 'ଛାତ୍ରଙ୍କ ଉପସ୍ଥାନ, ଗୃହକାର୍ଯ୍ୟ ଓ ପ୍ରଦର୍ଶନ ସାରାଂଶ ସହ ସିଧାସଳଖ WhatsApp ଡିପ୍ ଲିଙ୍କ୍ ଖୋଲନ୍ତୁ — କୌଣସି ବାହ୍ୟ API ସବସ୍କ୍ରିପସନ୍ ବିନା ଅଭିଭାବକଙ୍କୁ ସତର୍କତା ପଠାନ୍ତୁ।'
                : 'Generate pre-filled WhatsApp deep links with student attendance or performance summaries and launch WhatsApp directly with the parent number populated — zero API subscriptions required.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono-tabular font-semibold text-slate-600">
              {senderIdentity.senderTag} · {alertLogs.length}{' '}
              {isOr ? 'ସତର୍କତା ଲଗ୍' : 'logged alerts'}
            </span>
            <button
              type="button"
              onClick={() => setShowSenderEditor((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3 py-2 text-xs font-bold min-h-[40px] cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{isOr ? 'ପ୍ରେରକ ପରିଚୟ' : 'Sender ID'}</span>
            </button>
          </div>
        </div>

        {/* COLLAPSIBLE SENDER IDENTITY EDITOR */}
        {showSenderEditor && (
          <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-600">
                {isOr ? 'ବିଦ୍ୟାଳୟ ନାମ' : 'School Name'}
              </label>
              <input
                type="text"
                value={senderIdentity.schoolName}
                onChange={(e) =>
                  updateSenderIdentity({ ...senderIdentity, schoolName: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-600">
                {isOr ? 'ଶିକ୍ଷକଙ୍କ ନାମ' : 'Teacher / Sender Name'}
              </label>
              <input
                type="text"
                value={senderIdentity.senderName}
                onChange={(e) =>
                  updateSenderIdentity({ ...senderIdentity, senderName: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-600">
                {isOr ? 'ପ୍ରେରକ ଟ୍ୟାଗ୍ (ID)' : 'Sender Tag'}
              </label>
              <input
                type="text"
                value={senderIdentity.senderTag}
                onChange={(e) =>
                  updateSenderIdentity({
                    ...senderIdentity,
                    senderTag: e.target.value.toUpperCase().slice(0, 24),
                  })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs font-bold text-slate-900"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-600">
                {isOr ? 'ଯୋଗାଯୋଗ ଫୋନ୍' : 'Reply Phone (Optional)'}
              </label>
              <input
                type="tel"
                value={senderIdentity.replyPhone}
                onChange={(e) =>
                  updateSenderIdentity({ ...senderIdentity, replyPhone: e.target.value })
                }
                placeholder="+91..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs font-semibold text-slate-900"
              />
            </div>
          </div>
        )}

        {/* REASON CATEGORY QUICK-SWITCH BAR */}
        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                {
                  id: 'ABSENCE' as QueueCategory,
                  label: isOr
                    ? `ଅନୁପସ୍ଥିତି (${categoryQueues.counts.ABSENCE})`
                    : `Absences (${categoryQueues.counts.ABSENCE})`,
                },
                {
                  id: 'HOMEWORK' as QueueCategory,
                  label: isOr
                    ? `ବାକି ଗୃହକାର୍ଯ୍ୟ (${categoryQueues.counts.HOMEWORK})`
                    : `Missing Homework (${categoryQueues.counts.HOMEWORK})`,
                },
                {
                  id: 'LOW_MARKS' as QueueCategory,
                  label: isOr
                    ? `କମ୍ ମାର୍କ (${categoryQueues.counts.LOW_MARKS})`
                    : `Low Marks (${categoryQueues.counts.LOW_MARKS})`,
                },
                {
                  id: 'ALL' as QueueCategory,
                  label: isOr
                    ? `ସମସ୍ତ ଛାତ୍ର (${categoryQueues.counts.ALL})`
                    : `All Students (${categoryQueues.counts.ALL})`,
                },
              ] as const
            ).map((tab) => {
              const active = queueCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setQueueCategory(tab.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[40px] border transition-colors ${
                    active
                      ? 'bg-slate-950 text-white border-slate-950'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => void handleSendBatchSimulated()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-bold min-h-[40px] cursor-pointer"
          >
            <Send className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isOr
                ? `ଏହି ତାଲିକାକୁ ବ୍ୟାଚ୍ ପଠାନ୍ତୁ (${Math.min(10, activeQueue.length)})`
                : `Simulate Batch Alerts (${Math.min(10, activeQueue.length)})`}
            </span>
          </button>
        </div>
      </section>

      {/* MAIN 2-COLUMN WORKSPACE: STUDENT QUEUE + SIMULATED ALERT COMPOSER */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT COLUMN: STUDENT QUEUE LINKED TO SHARED MASTER ROSTER */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              {isOr ? 'ଛାତ୍ର ଓ ଅଭିଭାବକ ତାଲିକା' : 'Student & Parent Queue'}
            </h3>
            <span className="text-xs font-mono-tabular text-slate-500">
              {activeQueue.length} {isOr ? 'ଛାତ୍ର' : 'students'}
            </span>
          </div>

          <div className="max-h-[470px] overflow-y-auto divide-y divide-slate-100">
            {activeQueue.map((prof) => {
              const selected = prof.studentId === selectedStudentId;
              const contactPhone = parentContacts[prof.studentId]?.parentPhone || '';
              return (
                <button
                  key={prof.studentId}
                  type="button"
                  onClick={() => setSelectedStudentId(prof.studentId)}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    selected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        <span className="font-mono-tabular text-slate-500 mr-1.5">
                          #{prof.rollNumber}
                        </span>
                        {prof.studentName}
                      </p>
                      <p className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                        {prof.classLabel} · {contactPhone || (isOr ? 'ଫୋନ୍ ନାହିଁ' : 'No contact')}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-extrabold font-mono-tabular shrink-0 ${
                        prof.riskTier === 'CRITICAL'
                          ? 'text-rose-700'
                          : prof.riskTier === 'HIGH'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {prof.attendancePercent !== null
                        ? `${prof.attendancePercent.toFixed(0)}% Att`
                        : 'Tracked'}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono-tabular text-slate-600">
                    <span>
                      Marks:{' '}
                      {prof.academicAveragePercent !== null
                        ? `${prof.academicAveragePercent.toFixed(0)}%`
                        : '--'}
                    </span>
                    <span>·</span>
                    <span>
                      HW:{' '}
                      {prof.homeworkCompletionPercent !== null
                        ? `${prof.homeworkCompletionPercent.toFixed(0)}%`
                        : '--'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* RIGHT COLUMN: SIMULATED COMPOSER & INSTANT POP-UP TRIGGER */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
          {selectedProfile ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {selectedProfile.studentName}{' '}
                    <span className="font-mono-tabular text-slate-500 text-sm font-semibold">
                      · Roll {selectedProfile.rollNumber} · {selectedProfile.classLabel}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isOr
                      ? 'ଏହି ନମ୍ବର ମାଷ୍ଟର୍ ଛାତ୍ର ରୋଷ୍ଟର୍ ସହ ସିଧାସଳଖ ସିଙ୍କ୍ ହୋଇଛି।'
                      : 'Parent Contact syncs directly with the Shared Master Student Roster.'}
                  </p>
                </div>

                {/* Channel Switcher */}
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1">
                  {(['WHATSAPP', 'SMS'] as AlertChannel[]).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setChannel(ch)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                        channel === ch
                          ? ch === 'WHATSAPP'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-indigo-700 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {ch === 'WHATSAPP' ? 'WhatsApp' : 'SMS'}
                    </button>
                  ))}
                </div>
              </div>

              {errorNotice && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{errorNotice}</span>
                </div>
              )}

              {/* Parent Contact Input */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{isOr ? 'ଅଭିଭାବକ ମୋବାଇଲ୍ ନମ୍ବର' : 'Parent Contact Number'}</span>
                </label>
                <input
                  type="tel"
                  value={recipientPhone}
                  onChange={(e) => handleSavePhoneForStudent(e.target.value)}
                  placeholder="+91 94370 11001"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono-tabular text-sm font-semibold text-slate-900 min-h-[44px]"
                />
              </div>

              {/* Message Composer */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-indigo-700" />
                    <span>{isOr ? 'ସତର୍କତା ବାର୍ତ୍ତା (Pre-filled)' : 'Pre-filled Alert Summary'}</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {(['ABSENCE', 'LOW_MARKS', 'HOMEWORK', 'ALL'] as QueueCategory[]).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() =>
                          setMessageBody(buildCategoryAlertTemplate(selectedProfile, cat, lang))
                        }
                        className="rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2 py-1 font-bold text-slate-700 cursor-pointer"
                      >
                        {cat === 'ABSENCE'
                          ? isOr
                            ? 'ଉପସ୍ଥାନ'
                            : 'Attendance'
                          : cat === 'LOW_MARKS'
                          ? isOr
                            ? 'ପ୍ରଦର୍ଶନ'
                            : 'Performance'
                          : cat === 'HOMEWORK'
                          ? isOr
                            ? 'ଗୃହକାର୍ଯ୍ୟ'
                            : 'Homework'
                          : isOr
                          ? 'ସମ୍ପୂର୍ଣ୍ଣ ସାରାଂଶ'
                          : 'Full Summary'}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={4}
                  value={messageBody}
                  onChange={(e) => setMessageBody(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 leading-relaxed focus:border-emerald-600 focus:outline-none"
                />
                <p className="text-[11px] text-slate-500">
                  {isOr ? 'ପ୍ରେରକ ଷ୍ଟାମ୍ପ୍:' : 'Stamped Sender:'}{' '}
                  <span className="font-mono-tabular font-semibold text-slate-700">
                    [{senderIdentity.senderTag} · {senderIdentity.schoolName}]
                  </span>
                </p>
              </div>

              {/* Direct WhatsApp Deep-Link Preview Strip */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Link2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                      {isOr ? 'ସିଧାସଳଖ WhatsApp ଡିପ୍ ଲିଙ୍କ୍' : 'Direct WhatsApp Deep Link'}
                    </p>
                    <p className="text-xs font-mono-tabular text-slate-700 truncate">
                      {phoneIsValid
                        ? `https://${whatsappDisplayRecipient}?text=... (${finalStampedMessage.length} chars)`
                        : isOr
                        ? 'ଡିପ୍ ଲିଙ୍କ୍ ତିଆରି ପାଇଁ 10-ଅଙ୍କ ଫୋନ୍ ନମ୍ବର ଦିଅନ୍ତୁ'
                        : 'Enter a valid 10-digit parent number to generate wa.me link'}
                    </p>
                  </div>
                </div>

                {whatsappDeepLink && (
                  <button
                    type="button"
                    onClick={() => void handleCopyDeepLink()}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 px-2.5 py-1.5 text-xs font-bold cursor-pointer shrink-0"
                  >
                    {copiedDeepLink ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {copiedDeepLink
                        ? isOr
                          ? 'କପି ହେଲା'
                          : 'Copied'
                        : isOr
                        ? 'ଲିଙ୍କ୍ କପି'
                        : 'Copy Link'}
                    </span>
                  </button>
                )}
              </div>

              {/* Primary Direct WhatsApp & SMS Send Actions */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                {whatsappDeepLink ? (
                  <a
                    href={whatsappDeepLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void handleSendSimulatedAlert('WHATSAPP')}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-3 text-sm font-bold min-h-[46px] cursor-pointer shadow-xs"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>
                      {isOr
                        ? 'ସତର୍କତା ପଠାନ୍ତୁ (WhatsApp ଖୋଲନ୍ତୁ)'
                        : 'Send Alert (Open WhatsApp)'}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-90" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSendSimulatedAlert('WHATSAPP')}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-3 text-sm font-bold min-h-[46px] cursor-pointer"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>
                      {isOr
                        ? 'ସତର୍କତା ପଠାନ୍ତୁ (WhatsApp ଖୋଲନ୍ତୁ)'
                        : 'Send Alert (Open WhatsApp)'}
                    </span>
                  </button>
                )}

                {smsDeepLink && channel === 'SMS' ? (
                  <a
                    href={smsDeepLink}
                    onClick={() => void handleSendSimulatedAlert('SMS')}
                    className="sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white px-4 py-3 text-sm font-bold min-h-[46px] cursor-pointer"
                  >
                    <Smartphone className="w-4 h-4 shrink-0" />
                    <span>{isOr ? 'SMS ଆପ୍ ଖୋଲନ୍ତୁ' : 'Send via SMS'}</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSendSimulatedAlert('SMS')}
                    className="sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-4 py-3 text-sm font-bold min-h-[46px] cursor-pointer"
                  >
                    <Smartphone className="w-4 h-4 shrink-0 text-indigo-700" />
                    <span>{isOr ? 'SMS ଲଗ୍ କରନ୍ତୁ' : 'Log SMS Alert'}</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {isOr
                  ? '‘ସତର୍କତା ପଠାନ୍ତୁ’ କ୍ଲିକ୍ କଲେ ଆପଣଙ୍କ WhatsApp ଆପ୍ ଅଭିଭାବକଙ୍କ ନମ୍ବର ଓ ପ୍ରି-ଫିଲ୍ ସାରାଂଶ ସହ ଖୋଲିବ — ଆପଣ ଯାଞ୍ଚ କରି ସିଧା ପଠାଇପାରିବେ।'
                  : 'Clicking Send Alert opens your native WhatsApp app with the recipient number and student summary pre-filled so you can review and tap send manually.'}
              </p>
            </>
          ) : (
            <p className="text-sm text-slate-500 py-10 text-center">
              {isOr ? 'ବାମ ତାଲିକାରୁ ଜଣେ ଛାତ୍ର ବାଛନ୍ତୁ।' : 'Select a student from the queue to compose an alert.'}
            </p>
          )}
        </section>
      </div>

      {/* ALERT DISPATCH & WHATSAPP DEEP-LINK LOG */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              {isOr ? 'ଅଭିଭାବକ ସତର୍କତା ଓ WhatsApp ଲଗ୍' : 'Parent Alert & WhatsApp Dispatch Log'}
            </h3>
            <p className="text-xs text-slate-500">
              {isOr
                ? 'ପଠାଯାଇଥିବା ସମସ୍ତ WhatsApp ଡିପ୍ ଲିଙ୍କ୍ ଓ SMS ସତର୍କତା — ଯେକୌଣସି ଛାତ୍ରଙ୍କ WhatsApp ପୁନଃଖୋଲନ୍ତୁ'
                : 'History of launched WhatsApp deep links and SMS parent alerts — click WhatsApp on any row to reopen'}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 text-xs">
            {(['ALL', 'WHATSAPP', 'SMS'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setLogChannelFilter(f)}
                className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                  logChannelFilter === f
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f === 'ALL' ? (isOr ? 'ସବୁ' : 'All') : f}
              </button>
            ))}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {isOr
              ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ସତର୍କତା ପଠାଯାଇ ନାହିଁ। ଉପରେ ‘ସତର୍କତା ପଠାନ୍ତୁ (WhatsApp ଖୋଲନ୍ତୁ)’ କ୍ଲିକ୍ କରି ପ୍ରି-ଫିଲ୍ WhatsApp ଖୋଲନ୍ତୁ।'
              : 'No parent alerts logged yet. Click Send Alert (Open WhatsApp) above to launch WhatsApp with the student summary pre-filled.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">{isOr ? 'ସମୟ' : 'Timestamp'}</th>
                  <th className="py-2.5 px-3">{isOr ? 'ଛାତ୍ର ଓ ଫୋନ୍' : 'Student & Parent Phone'}</th>
                  <th className="py-2.5 px-3">{isOr ? 'ମାଧ୍ୟମ' : 'Channel'}</th>
                  <th className="py-2.5 px-3">{isOr ? 'ବାର୍ତ୍ତା' : 'Message'}</th>
                  <th className="py-2.5 px-3">{isOr ? 'ସ୍ଥିତି' : 'Status'}</th>
                  <th className="py-2.5 px-4 text-right">{isOr ? 'କାର୍ଯ୍ୟ' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                      {formatShortTimestamp(log.sentAt || log.updatedAt)}
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-bold text-slate-900">
                        {log.studentName}{' '}
                        <span className="font-mono-tabular text-xs text-slate-500">
                          #{log.rollNumber}
                        </span>
                      </p>
                      <p className="text-xs font-mono-tabular text-slate-500">
                        {log.classLabel} · {log.recipientPhone}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`text-xs font-extrabold ${
                          log.channel === 'WHATSAPP' ? 'text-emerald-700' : 'text-indigo-700'
                        }`}
                      >
                        {log.channel}
                      </span>
                    </td>
                    <td className="py-3 px-3 max-w-md">
                      <p className="text-xs text-slate-700 line-clamp-2 whitespace-pre-line">
                        {log.message}
                      </p>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                        <CheckCheck className="w-3.5 h-3.5" />
                        {log.dispatchMethod === 'DEVICE_HANDOFF'
                          ? isOr
                            ? 'WhatsApp ଖୋଲାଗଲା'
                            : 'WhatsApp Ready'
                          : isOr
                          ? 'ଲଗ୍ ହେଲା'
                          : 'Logged'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {log.channel === 'WHATSAPP' && isValidPhoneNumber(log.recipientPhone) && (
                          <a
                            href={buildWhatsAppHandoffUrl(log.recipientPhone, log.message)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={isOr ? 'WhatsApp ରେ ଖୋଲନ୍ତୁ' : 'Launch WhatsApp with pre-filled alert'}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 px-2 py-1 text-[11px] font-bold"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span className="hidden sm:inline">WhatsApp</span>
                          </a>
                        )}
                        <button
                          type="button"
                          title={isOr ? 'ପପ୍-ଅପ୍ ପୁନଃଦେଖନ୍ତୁ' : 'Preview alert notification'}
                          onClick={() => showSimulatedPopup(log, 1)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          title={isOr ? 'କପି କରନ୍ତୁ' : 'Copy message'}
                          onClick={() => void handleCopyMessage(log.id, log.message)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        >
                          {copiedAlertId === log.id ? (
                            <Check className="w-4 h-4 text-emerald-700" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          title={isOr ? 'ବିଲୋପ କରନ୍ତୁ' : 'Delete log entry'}
                          onClick={() => void deleteParentAlertLog(log.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
