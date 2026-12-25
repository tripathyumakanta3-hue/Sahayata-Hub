import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  MessageCircle,
  MessageSquare,
  Phone,
  Save,
  UserX,
} from 'lucide-react';
import type { AttendanceDailyRecord, Language } from '../../types';
import {
  SMART_GATE_UPDATED_EVENT,
  loadAttendanceHistoryMap,
  updateStudentGuardianInfo,
  type SmartGateStudent,
} from '../../utils/smartGateEngine';

const GUARDIAN_CONTACTS_KEY = 'sahayata_hub_guardian_contacts_v1';
const ATTENDANCE_RECORDS_KEY = 'sahayata_hub_attendance_records_v1';

interface LongAbsenteeEntry {
  key: string;
  studentId: string;
  source: 'face_scan' | 'manual_roll_call';
  name: string;
  rollNo: string;
  classLabel: string;
  guardianName?: string;
  parentPhone?: string;
  consecutiveAbsentDays: number;
  totalAbsentDays: number;
  lastSeenDate?: string;
  photoDataUrl?: string;
}

type GuardianPhoneMap = Record<string, { parentPhone?: string; parentName?: string }>;

function loadSavedGuardianContacts(): GuardianPhoneMap {
  try {
    const raw = localStorage.getItem(GUARDIAN_CONTACTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as GuardianPhoneMap) : {};
  } catch {
    return {};
  }
}

function saveGuardianContactLocal(key: string, parentPhone: string, parentName?: string): void {
  const map = loadSavedGuardianContacts();
  const cleanPhone = parentPhone.replace(/[^\d+]/g, '').slice(0, 16);
  if (cleanPhone) {
    map[key] = {
      parentPhone: cleanPhone,
      parentName: parentName?.trim().slice(0, 80) || map[key]?.parentName,
    };
  } else {
    delete map[key];
  }
  try {
    localStorage.setItem(GUARDIAN_CONTACTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizePhoneForWhatsApp(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 10) return null;
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function normalizePhoneForSms(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 10) return null;
  return digits.length === 10 ? `+91${digits}` : raw.replace(/[^\d+]/g, '');
}

function buildGuardianMessage(entry: LongAbsenteeEntry, isOr: boolean): string {
  const guardian = entry.guardianName?.trim();
  if (isOr) {
    const greeting = guardian ? `ନମସ୍କାର ${guardian},` : 'ନମସ୍କାର ଅଭିଭାବକ,';
    return `${greeting} ଆପଣଙ୍କ ସନ୍ତାନ ${entry.name} (${entry.classLabel}, ରୋଲ୍ ${entry.rollNo}) ଗତ ${entry.consecutiveAbsentDays} ଦିନ ଧରି ବିଦ୍ୟାଳୟରେ ଅନୁପସ୍ଥିତ ଅଛନ୍ତି। ଦୟାକରି ତୁରନ୍ତ ଶ୍ରେଣୀ ଶିକ୍ଷକଙ୍କ ସହ ଯୋଗାଯୋଗ କରନ୍ତୁ ଏବଂ ଛାତ୍ର/ଛାତ୍ରୀଙ୍କୁ ନିୟମିତ ବିଦ୍ୟାଳୟକୁ ପଠାନ୍ତୁ।`;
  }
  const greeting = guardian ? `Dear ${guardian},` : 'Dear Parent/Guardian,';
  return `${greeting} your ward ${entry.name} (${entry.classLabel}, Roll ${entry.rollNo}) has been absent from school for ${entry.consecutiveAbsentDays} consecutive school days. Please contact the class teacher and ensure regular attendance.`;
}

function loadRawManualAttendanceRecords(): AttendanceDailyRecord[] {
  try {
    const raw = localStorage.getItem(ATTENDANCE_RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AttendanceDailyRecord[]) : [];
  } catch {
    return [];
  }
}

function computeFaceScanAbsentees(
  students: SmartGateStudent[],
  minDays: number,
  savedContacts: GuardianPhoneMap
): LongAbsenteeEntry[] {
  if (students.length === 0) return [];
  const historyMap = loadAttendanceHistoryMap();
  // Sort recorded school dates (newest first), excluding Sundays and empty days
  const recordedDates = Object.keys(historyMap)
    .filter((iso) => {
      const list = historyMap[iso];
      if (!Array.isArray(list) || list.length === 0) return false;
      const d = new Date(`${iso}T12:00:00`);
      return !Number.isNaN(d.getTime()) && d.getDay() !== 0;
    })
    .sort((a, b) => b.localeCompare(a));

  if (recordedDates.length === 0) return [];

  const results: LongAbsenteeEntry[] = [];
  for (const stu of students) {
    let consecutiveAbsent = 0;
    let totalAbsent = 0;
    let streakOpen = true;
    let lastSeenDate: string | undefined;

    for (const dateIso of recordedDates) {
      const presentToday = (historyMap[dateIso] || []).some((r) => r.studentId === stu.id);
      if (presentToday) {
        if (!lastSeenDate) lastSeenDate = dateIso;
        streakOpen = false;
      } else {
        totalAbsent += 1;
        if (streakOpen) consecutiveAbsent += 1;
      }
    }

    if (consecutiveAbsent >= minDays) {
      const key = `face:${stu.id}`;
      const localContact = savedContacts[key];
      results.push({
        key,
        studentId: stu.id,
        source: 'face_scan',
        name: stu.name,
        rollNo: stu.rollNo,
        classLabel: `${stu.className}${stu.classSection ? `-${stu.classSection}` : ''}`,
        guardianName: stu.parentName || localContact?.parentName,
        parentPhone: stu.parentPhone || localContact?.parentPhone,
        consecutiveAbsentDays: consecutiveAbsent,
        totalAbsentDays: totalAbsent,
        lastSeenDate,
        photoDataUrl: stu.photoDataUrl,
      });
    }
  }
  return results;
}

function computeManualRollCallAbsentees(
  minDays: number,
  savedContacts: GuardianPhoneMap
): LongAbsenteeEntry[] {
  const records = loadRawManualAttendanceRecords();
  if (records.length === 0) return [];

  // Group records by classId so each class tracks its own recorded school days
  const byClass = new Map<string, AttendanceDailyRecord[]>();
  for (const rec of records) {
    if (!rec || !rec.classId || !rec.date || !Array.isArray(rec.entries)) continue;
    const d = new Date(`${rec.date}T12:00:00`);
    if (Number.isNaN(d.getTime()) || d.getDay() === 0) continue;
    const list = byClass.get(rec.classId) || [];
    list.push(rec);
    byClass.set(rec.classId, list);
  }

  const results: LongAbsenteeEntry[] = [];
  for (const [classId, classRecords] of byClass.entries()) {
    const sorted = [...classRecords].sort((a, b) => b.date.localeCompare(a.date));
    const studentMeta = new Map<
      string,
      {
        studentId: string;
        name: string;
        rollNo: string;
        guardianName?: string;
        classLabel: string;
      }
    >();

    for (const rec of sorted) {
      const classLabel = `${rec.grade}${rec.section ? `-${rec.section}` : ''}`;
      for (const e of rec.entries) {
        if (!studentMeta.has(e.studentId)) {
          studentMeta.set(e.studentId, {
            studentId: e.studentId,
            name: e.studentName,
            rollNo: e.rollNumber,
            guardianName: e.guardianName,
            classLabel,
          });
        }
      }
    }

    for (const meta of studentMeta.values()) {
      let consecutiveAbsent = 0;
      let totalAbsent = 0;
      let streakOpen = true;
      let lastSeenDate: string | undefined;

      for (const rec of sorted) {
        const entry = rec.entries.find((e) => e.studentId === meta.studentId);
        if (!entry) continue;
        if (entry.status === 'ABSENT') {
          totalAbsent += 1;
          if (streakOpen) consecutiveAbsent += 1;
        } else {
          if (!lastSeenDate) lastSeenDate = rec.date;
          streakOpen = false;
        }
      }

      if (consecutiveAbsent >= minDays) {
        const key = `manual:${classId}:${meta.studentId}`;
        const localContact = savedContacts[key];
        results.push({
          key,
          studentId: meta.studentId,
          source: 'manual_roll_call',
          name: meta.name,
          rollNo: meta.rollNo,
          classLabel: meta.classLabel,
          guardianName: meta.guardianName || localContact?.parentName,
          parentPhone: localContact?.parentPhone,
          consecutiveAbsentDays: consecutiveAbsent,
          totalAbsentDays: totalAbsent,
          lastSeenDate,
        });
      }
    }
  }
  return results;
}

interface LongAbsenteeTrackerProps {
  lang: Language;
  faceStudents: SmartGateStudent[];
  onStudentUpdated?: (updated: SmartGateStudent) => void;
}

export function LongAbsenteeTracker({
  lang,
  faceStudents,
  onStudentUpdated,
}: LongAbsenteeTrackerProps) {
  const isOr = lang === 'or';
  const [minDays, setMinDays] = useState<number>(3);
  const [refreshTick, setRefreshTick] = useState(0);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState('');
  const [savedNoticeKey, setSavedNoticeKey] = useState<string | null>(null);

  useEffect(() => {
    let timerId: number | null = null;
    const refresh = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        timerId = null;
        setRefreshTick((t) => t + 1);
      }, 0);
    };
    window.addEventListener(SMART_GATE_UPDATED_EVENT, refresh);
    window.addEventListener('sahayata-attendance-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener(SMART_GATE_UPDATED_EVENT, refresh);
      window.removeEventListener('sahayata-attendance-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const absentees = useMemo(() => {
    void refreshTick;
    const savedContacts = loadSavedGuardianContacts();
    const fromFace = computeFaceScanAbsentees(faceStudents, minDays, savedContacts);
    const fromManual = computeManualRollCallAbsentees(minDays, savedContacts);

    const seen = new Set<string>();
    const combined: LongAbsenteeEntry[] = [];
    for (const item of [...fromFace, ...fromManual]) {
      const dedupeId = `${item.name.trim().toLowerCase()}|${item.rollNo.trim().toLowerCase()}|${item.classLabel.trim().toLowerCase()}`;
      if (seen.has(dedupeId)) continue;
      seen.add(dedupeId);
      combined.push(item);
    }
    return combined.sort((a, b) => b.consecutiveAbsentDays - a.consecutiveAbsentDays);
  }, [faceStudents, minDays, refreshTick]);

  const handleSavePhone = useCallback(
    async (entry: LongAbsenteeEntry) => {
      const cleaned = phoneDraft.replace(/[^\d+]/g, '').slice(0, 16);
      if (cleaned.replace(/\D/g, '').length < 10) return;

      saveGuardianContactLocal(entry.key, cleaned, entry.guardianName);
      if (entry.source === 'face_scan') {
        const updated = await updateStudentGuardianInfo(entry.studentId, {
          parentPhone: cleaned,
          parentName: entry.guardianName,
        });
        if (updated && onStudentUpdated) {
          onStudentUpdated(updated);
        }
      }
      setEditingKey(null);
      setPhoneDraft('');
      setSavedNoticeKey(entry.key);
      setRefreshTick((t) => t + 1);
      window.setTimeout(() => {
        setSavedNoticeKey((prev) => (prev === entry.key ? null : prev));
      }, 2200);
    },
    [onStudentUpdated, phoneDraft]
  );

  return (
    <section className="rounded-2xl border border-red-200 bg-white shadow-sm overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-4 bg-red-50/70 border-b border-red-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
            <UserX className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-red-700 leading-tight flex items-center gap-2">
              <span>{isOr ? 'ଦୀର୍ଘ ଅନୁପସ୍ଥିତ ଛାତ୍ର ଟ୍ରାକର୍' : 'Long Absentee Tracker'}</span>
              <span className="px-2 py-0.5 rounded-full text-xs font-mono-tabular font-extrabold bg-red-600 text-white">
                {absentees.length}
              </span>
            </h3>
            <p className="text-xs text-red-700/80 font-medium">
              {isOr
                ? 'ଲଗାତାର୍ ଅନୁପସ୍ଥିତ ଛାତ୍ରଛାତ୍ରୀଙ୍କୁ ଲାଲ୍ ଅକ୍ଷରରେ ଚିହ୍ନଟ କରାଯାଇଛି — ଗାର୍ଡିଆନ୍‌ଙ୍କୁ ସିଧା WhatsApp ବା SMS ପଠାନ୍ତୁ।'
                : 'Students absent continuously are flagged in red — alert guardians with one click via WhatsApp or SMS.'}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl bg-white border border-red-200 p-1 shrink-0">
          {[3, 5, 7].map((days) => {
            const active = minDays === days;
            return (
              <button
                key={days}
                type="button"
                onClick={() => setMinDays(days)}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                  active
                    ? 'bg-red-600 text-white shadow-xs'
                    : 'text-red-700 hover:bg-red-50'
                }`}
              >
                {days}+ {isOr ? 'ଦିନ' : 'days'}
              </button>
            );
          })}
        </div>
      </div>

      {absentees.length === 0 ? (
        <div className="p-6 text-center space-y-1.5">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
          <p className="text-sm font-bold text-slate-900">
            {isOr
              ? `ଗତ ${minDays}+ ଦିନ ଧରି କୌଣସି ଦୀର୍ଘ ଅନୁପସ୍ଥିତ ଛାତ୍ର ନାହାନ୍ତି`
              : `No students absent for ${minDays}+ consecutive school days`}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-red-100">
          {absentees.map((entry) => {
            const waPhone = entry.parentPhone ? normalizePhoneForWhatsApp(entry.parentPhone) : null;
            const smsPhone = entry.parentPhone ? normalizePhoneForSms(entry.parentPhone) : null;
            const message = buildGuardianMessage(entry, isOr);
            const waHref = waPhone
              ? `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`
              : undefined;
            const smsHref = smsPhone
              ? `sms:${smsPhone}?body=${encodeURIComponent(message)}`
              : undefined;
            const isEditing = editingKey === entry.key;

            return (
              <div
                key={entry.key}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-red-50/35 hover:bg-red-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {entry.photoDataUrl ? (
                    <img
                      src={entry.photoDataUrl}
                      alt={entry.name}
                      className="w-11 h-11 rounded-xl object-cover border-2 border-red-300 shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-xl bg-red-100 border border-red-300 text-red-700 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm sm:text-base font-extrabold text-red-700 truncate">
                        {entry.name}
                      </p>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-red-600 text-white font-mono-tabular shrink-0">
                        {entry.consecutiveAbsentDays} {isOr ? 'ଦିନ ଅନୁପସ୍ଥିତ' : 'days absent'}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-red-700/85 truncate mt-0.5">
                      {entry.classLabel} · {isOr ? 'ରୋଲ୍' : 'Roll'} {entry.rollNo}
                      {entry.guardianName ? ` · ${entry.guardianName}` : ''}
                      {entry.lastSeenDate
                        ? ` · ${isOr ? 'ଶେଷ ଉପସ୍ଥିତ:' : 'Last seen:'} ${entry.lastSeenDate}`
                        : ` · ${isOr ? 'ଏପର୍ଯ୍ୟନ୍ତ ଉପସ୍ଥିତ ନାହାନ୍ତି' : 'No presence recorded'}`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="tel"
                        inputMode="tel"
                        value={phoneDraft}
                        onChange={(e) => setPhoneDraft(e.target.value)}
                        placeholder={isOr ? '୧୦-ଅଙ୍କ ମୋବାଇଲ୍ ନଂ' : '10-digit guardian no.'}
                        className="w-44 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-mono-tabular font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSavePhone(entry)}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-700 hover:bg-red-800 text-white px-2.5 py-1.5 text-xs font-bold cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{isOr ? 'ସେଭ୍' : 'Save'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingKey(null);
                          setPhoneDraft('');
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingKey(entry.key);
                          setPhoneDraft(entry.parentPhone || '');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 px-3 py-2 text-xs font-bold cursor-pointer min-h-[38px]"
                      >
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                        <span className="font-mono-tabular">
                          {entry.parentPhone
                            ? entry.parentPhone
                            : isOr
                            ? 'ନମ୍ବର ଯୋଡ଼ନ୍ତୁ'
                            : 'Add Phone'}
                        </span>
                      </button>

                      {savedNoticeKey === entry.key && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                          <Check className="w-3.5 h-3.5" />
                          {isOr ? 'ସେଭ୍' : 'Saved'}
                        </span>
                      )}

                      {waHref ? (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-extrabold min-h-[38px] shadow-xs"
                        >
                          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>WhatsApp</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingKey(entry.key);
                            setPhoneDraft('');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600/60 hover:bg-emerald-600 text-white px-3.5 py-2 text-xs font-extrabold cursor-pointer min-h-[38px]"
                          title={isOr ? 'ପ୍ରଥମେ ଗାର୍ଡିଆନ୍ ନମ୍ବର ଯୋଡ଼ନ୍ତୁ' : 'Add guardian phone first'}
                        >
                          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>WhatsApp</span>
                        </button>
                      )}

                      {smsHref ? (
                        <a
                          href={smsHref}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-extrabold min-h-[38px] shadow-xs"
                        >
                          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                          <span>SMS</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingKey(entry.key);
                            setPhoneDraft('');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600/60 hover:bg-blue-600 text-white px-3.5 py-2 text-xs font-extrabold cursor-pointer min-h-[38px]"
                          title={isOr ? 'ପ୍ରଥମେ ଗାର୍ଡିଆନ୍ ନମ୍ବର ଯୋଡ଼ନ୍ତୁ' : 'Add guardian phone first'}
                        >
                          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                          <span>SMS</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
