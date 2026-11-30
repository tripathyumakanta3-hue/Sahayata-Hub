import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pill,
  Droplets,
  Footprints,
  PhoneCall,
  HeartPulse,
  Bell,
  BellRing,
  Volume2,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Activity,
  ShieldAlert,
  Copy,
  Check,
  Edit3,
  Printer,
  Pause,
  Play,
  RotateCcw,
  PackagePlus,
  FolderLock,
  Stethoscope,
} from 'lucide-react';
import type { Language } from '../types';
import { ReadAloudButton } from '../components/ReadAloudButton';
import { HealthLockerTab } from '../components/swasthya/HealthLockerTab';
import { SymptomCheckerTab } from '../components/swasthya/SymptomCheckerTab';
import {
  announceMedicationVoice,
  createEmptyActivityDay,
  formatTime12Hour,
  getLocalDateKey,
  getRecentDateKeys,
  loadActivityMap,
  loadEmergencyContacts,
  loadMedicalId,
  loadMedications,
  loadMedLogs,
  playMedicationAlarmChime,
  saveActivityMap,
  saveEmergencyContacts,
  saveMedicalId,
  saveMedications,
  saveMedLogs,
  triggerOfflineBrowserNotification,
  type DailyActivityMap,
  type EmergencyContact,
  type EmergencyContactCategory,
  type MedicalIdProfile,
  type MedicationItem,
  type MedIntakeLogMap,
} from '../utils/swasthyaStorage';

interface SwasthyaProps {
  lang: Language;
}

interface ActiveAlarmAlert {
  doseKey: string;
  medId: string;
  medName: string;
  dosage: string;
  instructions: string;
  time: string;
}

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'] as const;

const INSTRUCTION_PRESETS_EN = [
  'After Breakfast',
  'Before Breakfast',
  'After Lunch',
  'After Dinner',
  'After Meal',
  'Before Meal',
  'With Warm Water',
  'At Bedtime',
];

const INSTRUCTION_PRESETS_OR = [
  'ଜଳଖିଆ ପରେ',
  'ଜଳଖିଆ ପୂର୍ବରୁ',
  'ମଧ୍ୟାହ୍ନ ଭୋଜନ ପରେ',
  'ରାତ୍ରି ଭୋଜନ ପରେ',
  'ଖାଦ୍ୟ ଖାଇବା ପରେ',
  'ଖାଦ୍ୟ ଖାଇବା ପୂର୍ବରୁ',
  'ଉଷୁମ ପାଣି ସହ',
  'ଶୋଇବା ପୂର୍ବରୁ',
];

function CircularProgressRing({
  percent,
  size = 112,
  strokeWidth = 9,
  strokeClass,
  valueText,
  subLabel,
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
  strokeClass: string;
  valueText: string;
  subLabel: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-200"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className={`${strokeClass} transition-[stroke-dashoffset] duration-300`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span className="text-lg font-bold text-slate-950 font-mono-tabular leading-tight">
          {valueText}
        </span>
        <span className="text-[11px] font-medium text-slate-500 mt-0.5">{subLabel}</span>
      </div>
    </div>
  );
}

export function Swasthya({ lang }: SwasthyaProps) {
  const isOr = lang === 'or';
  const [activeTab, setActiveTab] = useState<'meds' | 'activity' | 'symptom' | 'locker' | 'emergency'>('meds');

  // ============================================================================
  // 1. MEDICATION & DOSAGE SCHEDULER STATE
  // ============================================================================
  const [medications, setMedications] = useState<MedicationItem[]>(() => loadMedications());
  const [medLogs, setMedLogs] = useState<MedIntakeLogMap>(() => loadMedLogs());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [voiceSpeakEnabled, setVoiceSpeakEnabled] = useState(true);
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [activeAlarm, setActiveAlarm] = useState<ActiveAlarmAlert | null>(null);
  const firedMinuteKeysRef = useRef<Set<string>>(new Set());
  const snoozeTimerRef = useRef<number | null>(null);

  // Add / Edit Medication Form state
  const [showMedForm, setShowMedForm] = useState(false);
  const [editingMedId, setEditingMedId] = useState<string | null>(null);
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('1 Tablet');
  const [medInstructions, setMedInstructions] = useState('After Meal');
  const [medTimes, setMedTimes] = useState<string[]>(['08:00', '20:00']);
  const [newTimeInput, setNewTimeInput] = useState('14:00');
  const [medPillsRemaining, setMedPillsRemaining] = useState(15);
  const [medRefillThreshold, setMedRefillThreshold] = useState(5);
  const [medDoseUnits, setMedDoseUnits] = useState(1);
  const [medNotes, setMedNotes] = useState('');

  // ============================================================================
  // 2. DAILY ACTIVITY TRACKER STATE (WATER + ACCELEROMETER STEP COUNTER)
  // ============================================================================
  const todayKey = getLocalDateKey();
  const recentDates = useMemo(() => getRecentDateKeys(7), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [activityMap, setActivityMap] = useState<DailyActivityMap>(() => loadActivityMap());
  const [customWaterMl, setCustomWaterMl] = useState('300');
  const [customStepsInput, setCustomStepsInput] = useState('250');

  // DeviceMotion Accelerometer Pedometer state
  const [sensorActive, setSensorActive] = useState(false);
  const [sensorStatusMsg, setSensorStatusMsg] = useState<string | null>(null);
  const [sensorSensitivity, setSensorSensitivity] = useState<'low' | 'medium' | 'high'>('medium');
  const [liveAccelMagnitude, setLiveAccelMagnitude] = useState<number>(0);
  const lastStepTsRef = useRef<number>(0);
  const gravityEstimateRef = useRef<number>(9.81);
  const sensorSamplesRef = useRef<number>(0);

  // ============================================================================
  // 3. EMERGENCY CARE DIRECTORY & MEDICAL ID STATE (100% OFFLINE)
  // ============================================================================
  const [medicalId, setMedicalId] = useState<MedicalIdProfile>(() => loadMedicalId());
  const [editingMedicalId, setEditingMedicalId] = useState(false);
  const [contacts, setContacts] = useState<EmergencyContact[]>(() => loadEmergencyContacts());
  const [contactFilter, setContactFilter] = useState<'all' | EmergencyContactCategory>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // New Emergency Contact form
  const [showContactForm, setShowContactForm] = useState(false);
  const [newContactName, setNewContactName] = useState('');
  const [newContactCategory, setNewContactCategory] = useState<EmergencyContactCategory>('doctor');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactNote, setNewContactNote] = useState('');

  // Persist all Swasthya stores offline in localStorage
  useEffect(() => {
    saveMedications(medications);
  }, [medications]);

  useEffect(() => {
    saveMedLogs(medLogs);
  }, [medLogs]);

  useEffect(() => {
    saveActivityMap(activityMap);
  }, [activityMap]);

  useEffect(() => {
    saveMedicalId(medicalId);
  }, [medicalId]);

  useEffect(() => {
    saveEmergencyContacts(contacts);
  }, [contacts]);

  // Cleanup any pending snooze timer on unmount
  useEffect(() => {
    return () => {
      if (snoozeTimerRef.current) {
        window.clearTimeout(snoozeTimerRef.current);
      }
    };
  }, []);

  // ============================================================================
  // MEDICATION SCHEDULER REAL-TIME ALARM POLLING (EVERY 10 SECONDS)
  // ============================================================================
  useEffect(() => {
    const checkDueMedications = () => {
      const now = new Date();
      const dateKey = getLocalDateKey(now);
      const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const todayLogs = medLogs[dateKey] || {};

      for (const med of medications) {
        if (!med.active) continue;
        for (const t of med.times) {
          if (t !== currentHHMM) continue;
          const doseKey = `${med.id}_${t}`;
          const fireKey = `${dateKey}_${doseKey}`;
          if (todayLogs[doseKey]?.status === 'taken') continue;
          if (firedMinuteKeysRef.current.has(fireKey)) continue;

          firedMinuteKeysRef.current.add(fireKey);

          const alertObj: ActiveAlarmAlert = {
            doseKey,
            medId: med.id,
            medName: med.name,
            dosage: med.dosage,
            instructions: med.instructions,
            time: t,
          };
          setActiveAlarm(alertObj);

          if (soundEnabled) {
            playMedicationAlarmChime(3);
          }
          if (voiceSpeakEnabled) {
            announceMedicationVoice(med.name, med.dosage, med.instructions, lang);
          }
          triggerOfflineBrowserNotification(
            isOr ? `ଔଷଧ ସମୟ: ${med.name}` : `Medication Time: ${med.name}`,
            `${med.dosage} · ${med.instructions} (${formatTime12Hour(t)})`
          );
          break;
        }
      }
    };

    checkDueMedications();
    const interval = window.setInterval(checkDueMedications, 10_000);
    return () => window.clearInterval(interval);
  }, [medications, medLogs, soundEnabled, voiceSpeakEnabled, lang, isOr]);

  // ============================================================================
  // DEVICE MOTION ACCELEROMETER STEP COUNTER EFFECT
  // ============================================================================
  useEffect(() => {
    if (!sensorActive) return;

    const thresholdMap = {
      low: 2.6,
      medium: 1.85,
      high: 1.25,
    };
    const peakThreshold = thresholdMap[sensorSensitivity];
    const minStrideMs = 330;
    sensorSamplesRef.current = 0;

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity || event.acceleration;
      if (!acc) return;
      const x = acc.x ?? 0;
      const y = acc.y ?? 0;
      const z = acc.z ?? 0;
      const magnitude = Math.sqrt(x * x + y * y + z * z);

      sensorSamplesRef.current += 1;
      // Low-pass filter to track gravity baseline smoothly
      gravityEstimateRef.current = gravityEstimateRef.current * 0.9 + magnitude * 0.1;
      const linearDelta = Math.abs(magnitude - gravityEstimateRef.current);
      setLiveAccelMagnitude(Number(linearDelta.toFixed(2)));

      const now = Date.now();
      if (linearDelta >= peakThreshold && now - lastStepTsRef.current >= minStrideMs) {
        lastStepTsRef.current = now;
        const activeKey = getLocalDateKey();
        setActivityMap((prev) => {
          const existing = prev[activeKey] || createEmptyActivityDay();
          return {
            ...prev,
            [activeKey]: {
              ...existing,
              steps: existing.steps + 1,
            },
          };
        });
      }
    };

    window.addEventListener('devicemotion', handleMotion);

    // Check after 3 seconds if device emitted any accelerometer readings
    const probeTimer = window.setTimeout(() => {
      if (sensorSamplesRef.current === 0) {
        setSensorStatusMsg(
          isOr
            ? 'ଏହି ଡିଭାଇସ୍‌ରେ ମୋସନ୍ ସେନ୍ସର୍ ମିଳିଲା ନାହିଁ (ଡେସ୍କଟପ୍)। ମୋବାଇଲ୍‌ରେ ଚାଲିଲେ ଆପେ ପାଦ ଗଣିବ, କିମ୍ବା ତଳେ ମାନୁଆଲ୍ ଯୋଡ଼ନ୍ତୁ।'
            : 'No live accelerometer signal detected (typical on desktop). On smartphones, walking counts steps automatically; use quick buttons below to log manually.'
        );
      } else {
        setSensorStatusMsg(null);
      }
    }, 3000);

    return () => {
      window.removeEventListener('devicemotion', handleMotion);
      window.clearTimeout(probeTimer);
    };
  }, [sensorActive, sensorSensitivity, isOr]);

  const handleToggleSensor = async () => {
    if (sensorActive) {
      setSensorActive(false);
      setLiveAccelMagnitude(0);
      return;
    }

    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setSensorStatusMsg(
        isOr
          ? 'ଏହି ବ୍ରାଉଜରରେ ଡିଭାଇସ୍ ମୋସନ୍ ସେନ୍ସର୍ ଉପଲବ୍ଧ ନାହିଁ। ମାନୁଆଲ୍ ପାଦ ଲଗ୍ ବ୍ୟବହାର କରନ୍ତୁ।'
          : 'Device motion sensors are unavailable in this browser. Use manual step logging below.'
      );
      return;
    }

    // iOS 13+ requires explicit user-gesture permission
    const dme = DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof dme.requestPermission === 'function') {
      try {
        const perm = await dme.requestPermission();
        if (perm !== 'granted') {
          setSensorStatusMsg(
            isOr
              ? 'ମୋସନ୍ ସେନ୍ସର୍ ଅନୁମତି ଅସ୍ୱୀକୃତ ହୋଇଛି।'
              : 'Motion sensor permission was declined.'
          );
          return;
        }
      } catch {
        setSensorStatusMsg(
          isOr
            ? 'ମୋସନ୍ ସେନ୍ସର୍ ଅନୁମତି ମାଗିବାରେ ତ୍ରୁଟି।'
            : 'Could not request motion sensor permission on this device.'
        );
        return;
      }
    }

    setSensorStatusMsg(null);
    setSelectedDate(todayKey);
    setSensorActive(true);
  };

  // ============================================================================
  // MEDICATION HANDLERS
  // ============================================================================
  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
    } catch {
      setNotifPermission('denied');
    }
  };

  const handleTriggerTestAlarm = () => {
    const sample = medications.find((m) => m.active) || medications[0];
    const alertObj: ActiveAlarmAlert = {
      doseKey: sample ? `${sample.id}_${sample.times[0] || '08:00'}` : 'test-alarm',
      medId: sample?.id || '',
      medName: sample?.name || (isOr ? 'ପରୀକ୍ଷା ଔଷଧ' : 'Sample Medication'),
      dosage: sample?.dosage || '1 Tablet',
      instructions: sample?.instructions || (isOr ? 'ଖାଦ୍ୟ ପରେ' : 'After Meal'),
      time: sample?.times[0] || '08:30',
    };
    setActiveAlarm(alertObj);
    if (soundEnabled) {
      playMedicationAlarmChime(2);
    }
    if (voiceSpeakEnabled) {
      announceMedicationVoice(alertObj.medName, alertObj.dosage, alertObj.instructions, lang);
    }
    triggerOfflineBrowserNotification(
      isOr ? `ଔଷଧ ଆଲାର୍ମ: ${alertObj.medName}` : `Medication Alarm: ${alertObj.medName}`,
      `${alertObj.dosage} · ${alertObj.instructions}`
    );
  };

  const handleToggleDoseTaken = (med: MedicationItem, timeSlot: string) => {
    const doseKey = `${med.id}_${timeSlot}`;
    const existing = medLogs[todayKey]?.[doseKey];
    const wasTaken = existing?.status === 'taken';

    setMedLogs((prev) => {
      const dayMap = { ...(prev[todayKey] || {}) };
      if (wasTaken) {
        delete dayMap[doseKey];
      } else {
        dayMap[doseKey] = {
          takenAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          status: 'taken',
        };
      }
      return { ...prev, [todayKey]: dayMap };
    });

    // Update pill stock automatically
    const delta = med.doseUnitsPerIntake || 1;
    setMedications((prev) =>
      prev.map((m) => {
        if (m.id !== med.id) return m;
        const nextRemaining = wasTaken
          ? m.pillsRemaining + delta
          : Math.max(0, m.pillsRemaining - delta);
        return { ...m, pillsRemaining: nextRemaining };
      })
    );

    if (activeAlarm?.doseKey === doseKey && !wasTaken) {
      setActiveAlarm(null);
    }
  };

  const handleSnoozeAlarm = () => {
    if (!activeAlarm) return;
    const snoozed = { ...activeAlarm };
    setActiveAlarm(null);
    if (snoozeTimerRef.current) window.clearTimeout(snoozeTimerRef.current);
    snoozeTimerRef.current = window.setTimeout(() => {
      setActiveAlarm(snoozed);
      if (soundEnabled) playMedicationAlarmChime(2);
      if (voiceSpeakEnabled) {
        announceMedicationVoice(snoozed.medName, snoozed.dosage, snoozed.instructions, lang);
      }
    }, 5 * 60 * 1000);
  };

  const handleRestockMedication = (medId: string, addPills: number) => {
    setMedications((prev) =>
      prev.map((m) => (m.id === medId ? { ...m, pillsRemaining: m.pillsRemaining + addPills } : m))
    );
  };

  const resetMedForm = () => {
    setEditingMedId(null);
    setMedName('');
    setMedDosage('1 Tablet');
    setMedInstructions(isOr ? 'ଖାଦ୍ୟ ଖାଇବା ପରେ' : 'After Meal');
    setMedTimes(['08:00']);
    setMedPillsRemaining(15);
    setMedRefillThreshold(5);
    setMedDoseUnits(1);
    setMedNotes('');
    setShowMedForm(false);
  };

  const handleOpenEditMed = (med: MedicationItem) => {
    setEditingMedId(med.id);
    setMedName(med.name);
    setMedDosage(med.dosage);
    setMedInstructions(med.instructions);
    setMedTimes(med.times.length > 0 ? med.times : ['08:00']);
    setMedPillsRemaining(med.pillsRemaining);
    setMedRefillThreshold(med.refillThreshold);
    setMedDoseUnits(med.doseUnitsPerIntake || 1);
    setMedNotes(med.notes || '');
    setShowMedForm(true);
  };

  const handleSaveMedication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!medName.trim() || medTimes.length === 0) return;

    const sortedTimes = Array.from(new Set(medTimes)).sort();
    const payload: MedicationItem = {
      id: editingMedId || `med-${Date.now()}`,
      name: medName.trim(),
      dosage: medDosage.trim() || '1 Tablet',
      instructions: medInstructions.trim() || 'After Meal',
      times: sortedTimes,
      pillsRemaining: Math.max(0, Number(medPillsRemaining) || 0),
      refillThreshold: Math.max(1, Number(medRefillThreshold) || 5),
      doseUnitsPerIntake: Math.max(1, Number(medDoseUnits) || 1),
      active: true,
      notes: medNotes.trim() || undefined,
    };

    if (editingMedId) {
      setMedications((prev) => prev.map((m) => (m.id === editingMedId ? payload : m)));
    } else {
      setMedications((prev) => [...prev, payload]);
    }
    resetMedForm();
  };

  // Computed Today's Schedule (flattened chronologically)
  const todaySchedule = useMemo(() => {
    const slots: Array<{
      doseKey: string;
      time: string;
      med: MedicationItem;
      takenInfo?: { takenAt: string; status: 'taken' | 'skipped' };
    }> = [];
    const todayLogs = medLogs[todayKey] || {};

    for (const med of medications) {
      if (!med.active) continue;
      for (const time of med.times) {
        const doseKey = `${med.id}_${time}`;
        slots.push({
          doseKey,
          time,
          med,
          takenInfo: todayLogs[doseKey],
        });
      }
    }

    return slots.sort((a, b) => a.time.localeCompare(b.time));
  }, [medications, medLogs, todayKey]);

  const refillAlerts = useMemo(
    () => medications.filter((m) => m.active && m.pillsRemaining <= m.refillThreshold),
    [medications]
  );

  const takenCountToday = todaySchedule.filter((s) => s.takenInfo?.status === 'taken').length;

  const nextUpcomingDose = useMemo(() => {
    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const upcoming = todaySchedule.find(
      (s) => s.takenInfo?.status !== 'taken' && s.time >= nowHHMM
    );
    return upcoming || todaySchedule.find((s) => s.takenInfo?.status !== 'taken') || null;
  }, [todaySchedule]);

  // ============================================================================
  // DAILY ACTIVITY HANDLERS (WATER & STEPS)
  // ============================================================================
  const currentDayActivity = useMemo(
    () => activityMap[selectedDate] || createEmptyActivityDay(),
    [activityMap, selectedDate]
  );

  const updateDayActivity = (
    dateKey: string,
    updater: (prev: ReturnType<typeof createEmptyActivityDay>) => ReturnType<typeof createEmptyActivityDay>
  ) => {
    setActivityMap((prev) => {
      const base = prev[dateKey] || createEmptyActivityDay();
      return {
        ...prev,
        [dateKey]: updater(base),
      };
    });
  };

  const handleAddWater = (amountMl: number) => {
    if (amountMl <= 0) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    updateDayActivity(selectedDate, (day) => ({
      ...day,
      waterMl: day.waterMl + amountMl,
      waterEntries: [
        { id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, amountMl, time: nowTime },
        ...day.waterEntries,
      ],
    }));
  };

  const handleRemoveWaterEntry = (entryId: string) => {
    updateDayActivity(selectedDate, (day) => {
      const target = day.waterEntries.find((e) => e.id === entryId);
      if (!target) return day;
      return {
        ...day,
        waterMl: Math.max(0, day.waterMl - target.amountMl),
        waterEntries: day.waterEntries.filter((e) => e.id !== entryId),
      };
    });
  };

  const handleAddSteps = (delta: number) => {
    if (delta === 0) return;
    updateDayActivity(selectedDate, (day) => ({
      ...day,
      steps: Math.max(0, day.steps + delta),
    }));
  };

  const waterPercent = Math.round(
    (currentDayActivity.waterMl / Math.max(1, currentDayActivity.waterGoalMl)) * 100
  );
  const stepPercent = Math.round(
    (currentDayActivity.steps / Math.max(1, currentDayActivity.stepGoal)) * 100
  );
  const distanceKm = (currentDayActivity.steps * 0.00072).toFixed(2);
  const activeCalories = Math.round(currentDayActivity.steps * 0.04);

  // ============================================================================
  // EMERGENCY CARE DIRECTORY HANDLERS
  // ============================================================================
  const filteredContacts = useMemo(() => {
    if (contactFilter === 'all') return contacts;
    return contacts.filter((c) => c.category === contactFilter);
  }, [contacts, contactFilter]);

  const handleCopyPhone = (id: string, phone: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(phone).catch(() => {});
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const handleAddEmergencyContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName.trim() || !newContactPhone.trim()) return;
    const item: EmergencyContact = {
      id: `em-custom-${Date.now()}`,
      name: newContactName.trim(),
      category: newContactCategory,
      phone: newContactPhone.trim(),
      locationNote: newContactNote.trim() || (isOr ? 'ସ୍ଥାନୀୟ ଜରୁରୀକାଳୀନ ସମ୍ପର୍କ' : 'Local emergency contact'),
    };
    setContacts((prev) => [item, ...prev]);
    setNewContactName('');
    setNewContactPhone('');
    setNewContactNote('');
    setShowContactForm(false);
  };

  const medicalIdSpeechText = isOr
    ? `ଜରୁରୀକାଳୀନ ମେଡିକାଲ୍ ପରିଚୟ ପତ୍ର। ନାମ: ${medicalId.fullName || 'ଉଲ୍ଲେଖ ନାହିଁ'}। ରକ୍ତ ବର୍ଗ: ${medicalId.bloodGroup}। ଆଲର୍ଜି: ${medicalId.allergies}। ରୋଗ ବିବରଣୀ: ${medicalId.chronicConditions}। ଜରୁରୀକାଳୀନ ସମ୍ପର୍କ: ${medicalId.emergencyIceName || 'ନାହିଁ'} ${medicalId.emergencyIcePhone}।`
    : `Emergency Medical ID. Name: ${medicalId.fullName || 'Not set'}. Age: ${medicalId.age || 'Not set'}. Blood Group: ${medicalId.bloodGroup}. Allergies: ${medicalId.allergies}. Conditions: ${medicalId.chronicConditions}. Emergency Contact: ${medicalId.emergencyIceName || 'Not set'} ${medicalId.emergencyIcePhone}.`;

  const categoryLabels: Record<EmergencyContactCategory, { en: string; or: string }> = {
    ambulance: { en: 'Ambulance', or: 'ଆମ୍ବୁଲାନ୍ସ' },
    hospital: { en: 'Hospital / PHC', or: 'ଡାକ୍ତରଖାନା / PHC' },
    doctor: { en: 'Doctor / ASHA', or: 'ଡାକ୍ତର / ଆଶା ଦିଦି' },
    family: { en: 'Family / ICE', or: 'ପରିବାର' },
    helpline: { en: 'Helpline', or: 'ହେଲ୍ପଲାଇନ୍' },
  };

  return (
    <div className="space-y-8">
      {/* MODULE HEADER & SUB-TAB NAVIGATION */}
      <div className="no-print print:hidden space-y-5 border-b border-slate-200 pb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-emerald-800">
              {isOr
                ? '୧୦୦% ଅଫଲାଇନ୍ ସ୍ୱାସ୍ଥ୍ୟ ଓ ଜରୁରୀକାଳୀନ ସହାୟକ'
                : '100% Offline Health, Wellness & Emergency Care'}
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-950">
              {isOr ? 'ସ୍ୱାସ୍ଥ୍ୟ (Swasthya)' : 'Swasthya'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600">
            <span className="font-mono-tabular">
              {isOr ? 'ଆଜିର ଔଷଧ:' : 'Doses Today:'} {takenCountToday}/{todaySchedule.length}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {currentDayActivity.waterMl} ml
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {currentDayActivity.steps.toLocaleString()} {isOr ? 'ପାଦ' : 'steps'}
            </span>
          </div>
        </div>

        {/* 5 Primary Native Sub-Tabs */}
        <div
          role="tablist"
          aria-label="Swasthya sections"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          {(
            [
              {
                id: 'meds',
                icon: Pill,
                label: isOr ? 'ଔଷଧ ଓ ଆଲାର୍ମ ସୂଚୀ' : 'Medication Scheduler',
              },
              {
                id: 'activity',
                icon: Activity,
                label: isOr ? 'ଜଳ ଓ ପାଦ ଟ୍ରାକର୍' : 'Daily Activity Tracker',
              },
              {
                id: 'symptom',
                icon: Stethoscope,
                label: isOr ? 'AI ଲକ୍ଷଣ ଯାଞ୍ଚ (Symptom Checker)' : 'AI Symptom Checker',
              },
              {
                id: 'locker',
                icon: FolderLock,
                label: isOr ? 'ସ୍ୱାସ୍ଥ୍ୟ ଲକର୍ (Health Locker)' : 'Health Locker',
              },
              {
                id: 'emergency',
                icon: ShieldAlert,
                label: isOr ? 'ଜରୁରୀକାଳୀନ ସେବା ଓ ID' : 'Emergency Care Directory',
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`app-tactile inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer min-h-[48px] border ${
                  active
                    ? 'bg-rose-800 text-white border-rose-900 shadow-md shadow-rose-950/15'
                    : 'bg-white text-slate-800 border-slate-200/90 shadow-2xs hover:bg-slate-50'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-xl inline-flex items-center justify-center shrink-0 ${
                    active ? 'bg-rose-600 text-white' : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  <Icon
                    className="w-4 h-4 shrink-0"
                    strokeWidth={2.3}
                    fill="currentColor"
                    fillOpacity={0.2}
                  />
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* LIVE MEDICATION ALARM BANNER (HIGH-CONTRAST ACTIONABLE ALERT) */}
      {activeAlarm && (
        <section
          role="alert"
          aria-live="assertive"
          className="no-print print:hidden rounded-2xl border-2 border-amber-500 bg-amber-50 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
              <BellRing className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-amber-900 uppercase tracking-wide">
                {isOr ? 'ଔଷଧ ଖାଇବାର ସମୟ ହୋଇଛି' : 'Medication Alarm Triggered'} ·{' '}
                <span className="font-mono-tabular">{formatTime12Hour(activeAlarm.time)}</span>
              </p>
              <h2 className="text-xl font-bold text-slate-950 mt-0.5">{activeAlarm.medName}</h2>
              <p className="text-sm text-slate-800 mt-0.5">
                {activeAlarm.dosage} · {activeAlarm.instructions}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeAlarm.medId && (
              <button
                type="button"
                onClick={() => {
                  const med = medications.find((m) => m.id === activeAlarm.medId);
                  if (med) handleToggleDoseTaken(med, activeAlarm.time);
                  else setActiveAlarm(null);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 text-white px-4 py-2.5 text-sm font-semibold hover:bg-emerald-900 cursor-pointer min-h-[44px]"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isOr ? 'ଖାଇସାରିଛି' : 'Mark Taken'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSnoozeAlarm}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400 bg-white text-amber-950 px-4 py-2.5 text-sm font-semibold hover:bg-amber-100 cursor-pointer min-h-[44px]"
            >
              <Clock className="w-4 h-4" />
              <span>{isOr ? '୫ ମି. ପରେ' : 'Snooze 5 min'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveAlarm(null)}
              className="rounded-xl border border-slate-300 bg-white text-slate-700 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 cursor-pointer min-h-[44px]"
            >
              {isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Dismiss'}
            </button>
          </div>
        </section>
      )}

      {/* ==================================================================== */}
      {/* TAB 1: MEDICATION & DOSAGE SCHEDULER                                 */}
      {/* ==================================================================== */}
      <div key={activeTab} className="app-view-enter">
      {activeTab === 'meds' && (
        <div className="space-y-6">
          {/* Top Summary & Audio Notification Controls */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold text-slate-600">
                {isOr ? 'ଆଜିର ଡୋଜ୍ ପ୍ରଗତି' : "Today's Doses Taken"}
              </p>
              <p className="text-2xl font-bold text-slate-950 font-mono-tabular mt-1">
                {takenCountToday} / {todaySchedule.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {todaySchedule.length > 0
                  ? `${Math.round((takenCountToday / todaySchedule.length) * 100)}% ${
                      isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ' : 'completed'
                    }`
                  : isOr
                  ? 'କୌଣସି ଔଷଧ ନାହିଁ'
                  : 'No doses scheduled'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-semibold text-slate-600">
                {isOr ? 'ପରବର୍ତ୍ତୀ ଔଷଧ' : 'Next Scheduled Dose'}
              </p>
              {nextUpcomingDose ? (
                <>
                  <p className="text-2xl font-bold text-emerald-800 font-mono-tabular mt-1">
                    {formatTime12Hour(nextUpcomingDose.time)}
                  </p>
                  <p className="text-xs text-slate-700 truncate mt-1">
                    {nextUpcomingDose.med.name} · {nextUpcomingDose.med.dosage}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xl font-bold text-emerald-800 mt-1">
                    {isOr ? 'ସବୁ ସମ୍ପୂର୍ଣ୍ଣ' : 'All Done Today'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {isOr ? 'ଆଜିର ସମସ୍ତ ଡୋଜ୍ ନିଆଯାଇଛି' : 'Every scheduled pill taken'}
                  </p>
                </>
              )}
            </div>

            <div
              className={`rounded-2xl border p-5 ${
                refillAlerts.length > 0
                  ? 'border-red-300 bg-red-50/70'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <p className="text-xs font-semibold text-slate-700">
                {isOr ? 'ରିଫିଲ୍ ସତର୍କତା' : 'Refill Alerts'}
              </p>
              <p
                className={`text-2xl font-bold font-mono-tabular mt-1 ${
                  refillAlerts.length > 0 ? 'text-red-700' : 'text-slate-950'
                }`}
              >
                {refillAlerts.length}
              </p>
              <p className="text-xs text-slate-600 mt-1 truncate">
                {refillAlerts.length > 0
                  ? refillAlerts.map((r) => r.name).join(', ')
                  : isOr
                  ? 'ସମସ୍ତ ଔଷଧ ପର୍ଯ୍ୟାପ୍ତ ଅଛି'
                  : 'All stock levels healthy'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  {isOr ? 'ଅଡିଓ ଆଲାର୍ମ' : 'Audio Alarm'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSoundEnabled((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                      soundEnabled
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-slate-50 border-slate-300 text-slate-600'
                    }`}
                  >
                    {soundEnabled ? (isOr ? 'ଚାଲୁ' : 'Chime On') : isOr ? 'ବନ୍ଦ' : 'Muted'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoiceSpeakEnabled((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                      voiceSpeakEnabled
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-slate-50 border-slate-300 text-slate-600'
                    }`}
                  >
                    {voiceSpeakEnabled ? (isOr ? 'ସ୍ୱର ଚାଲୁ' : 'Voice On') : isOr ? 'ସ୍ୱର ବନ୍ଦ' : 'Voice Off'}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTriggerTestAlarm}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 cursor-pointer min-h-[40px]"
                >
                  <Volume2 className="w-3.5 h-3.5 text-emerald-800" />
                  <span>{isOr ? 'ଆଲାର୍ମ ପରୀକ୍ଷା' : 'Test Alarm'}</span>
                </button>
                {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={handleRequestNotifications}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-800 text-white px-3 py-2 text-xs font-semibold hover:bg-emerald-900 cursor-pointer min-h-[40px]"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ଅନୁମତି' : 'Notify'}</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Refill Alert Strip (when any medicine is low) */}
          {refillAlerts.length > 0 && (
            <section className="rounded-2xl border border-red-200 bg-red-50/70 p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 text-red-900 font-bold text-sm">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-700" />
                <span>
                  {isOr
                    ? 'ଔଷଧ ଷ୍ଟକ୍ କମ୍ ଅଛି — ତୁରନ୍ତ କିଣି ରଖନ୍ତୁ'
                    : 'Low Stock Refill Alerts — Restock Soon'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {refillAlerts.map((med) => (
                  <div
                    key={med.id}
                    className="rounded-xl border border-red-200 bg-white px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-950 truncate">{med.name}</p>
                      <p className="text-xs text-red-700 font-mono-tabular mt-0.5">
                        {med.pillsRemaining} {isOr ? 'ବଟିକା ବାକି' : 'pills left'} ·{' '}
                        {isOr ? 'ସୀମା:' : 'Alert at'} ≤ {med.refillThreshold}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestockMedication(med.id, 15)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
                    >
                      <PackagePlus className="w-3.5 h-3.5" />
                      <span>+15 {isOr ? 'ରିଫିଲ୍' : 'Refill'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Main 2-Column Layout: Today's Schedule + Medication Cabinet */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT (7 cols): Chronological Daily Pill Timeline */}
            <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-950">
                    {isOr ? 'ଆଜିର ଔଷଧ ସମୟସାରଣୀ' : "Today's Medication Schedule"}
                  </h2>
                  <p className="text-xs text-slate-500 font-mono-tabular mt-0.5">{todayKey}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (showMedForm) {
                      resetMedForm();
                    } else {
                      setShowMedForm(true);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-4 py-2.5 text-sm font-semibold hover:bg-emerald-900 cursor-pointer min-h-[44px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isOr ? 'ନୂଆ ଔଷଧ ଯୋଡ଼ନ୍ତୁ' : 'Add Medication'}</span>
                </button>
              </div>

              {/* Add / Edit Medication Form */}
              {showMedForm && (
                <form
                  onSubmit={handleSaveMedication}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">
                      {editingMedId
                        ? isOr
                          ? 'ଔଷଧ ତଥ୍ୟ ସମ୍ପାଦନ କରନ୍ତୁ'
                          : 'Edit Medication Schedule'
                        : isOr
                        ? 'ନୂଆ ଔଷଧ ଓ ସମୟ ଯୋଡ଼ନ୍ତୁ'
                        : 'New Medication & Alarm Schedule'}
                    </h3>
                    <button
                      type="button"
                      onClick={resetMedForm}
                      className="text-xs font-semibold text-slate-600 hover:text-slate-950 cursor-pointer"
                    >
                      {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isOr ? 'ଔଷଧର ନାମ *' : 'Medicine Name *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={medName}
                        onChange={(e) => setMedName(e.target.value)}
                        placeholder={isOr ? 'ଯଥା: ପାରାସିଟାମଲ୍ 500mg' : 'e.g., Metformin 500mg'}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[44px]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isOr ? 'ମାତ୍ରା (Dosage)' : 'Dosage'}
                      </label>
                      <input
                        type="text"
                        value={medDosage}
                        onChange={(e) => setMedDosage(e.target.value)}
                        placeholder="1 Tablet (500 mg) / 5 ml"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[44px]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isOr ? 'ଖାଇବା ନିର୍ଦ୍ଦେଶ' : 'Intake Instructions'}
                      </label>
                      <input
                        type="text"
                        list="swasthya-instruction-presets"
                        value={medInstructions}
                        onChange={(e) => setMedInstructions(e.target.value)}
                        placeholder={isOr ? 'ଖାଦ୍ୟ ଖାଇବା ପରେ' : 'After Meal'}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[44px]"
                      />
                      <datalist id="swasthya-instruction-presets">
                        {(isOr ? INSTRUCTION_PRESETS_OR : INSTRUCTION_PRESETS_EN).map((p) => (
                          <option key={p} value={p} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isOr ? 'ଆଲାର୍ମ ସମୟ ଯୋଡ଼ନ୍ତୁ' : 'Exact Pill Timings'}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          value={newTimeInput}
                          onChange={(e) => setNewTimeInput(e.target.value)}
                          className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (newTimeInput && !medTimes.includes(newTimeInput)) {
                              setMedTimes((prev) => [...prev, newTimeInput].sort());
                            }
                          }}
                          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 cursor-pointer min-h-[44px]"
                        >
                          + {isOr ? 'ସମୟ' : 'Add'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Selected times list */}
                  <div className="flex flex-wrap items-center gap-2">
                    {medTimes.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() =>
                          setMedTimes((prev) => (prev.length > 1 ? prev.filter((x) => x !== t) : prev))
                        }
                        title={isOr ? 'ହଟାଇବାକୁ କ୍ଲିକ୍ କରନ୍ତୁ' : 'Click to remove time'}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-mono-tabular font-semibold text-emerald-950 hover:bg-red-50 hover:border-red-300 cursor-pointer"
                      >
                        <Clock className="w-3.5 h-3.5 text-emerald-700" />
                        <span>{formatTime12Hour(t)}</span>
                        {medTimes.length > 1 && <span className="text-slate-400 ml-0.5">×</span>}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isOr ? 'ଷ୍ଟକ୍ (ବଟିକା)' : 'Pills in Stock'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        value={medPillsRemaining}
                        onChange={(e) => setMedPillsRemaining(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isOr ? 'ରିଫିଲ୍ ସତର୍କତା' : 'Refill Alert ≤'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={medRefillThreshold}
                        onChange={(e) => setMedRefillThreshold(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isOr ? 'ପ୍ରତି ଡୋଜ୍ ସଂଖ୍ୟା' : 'Units / Dose'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={medDoseUnits}
                        onChange={(e) => setMedDoseUnits(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ଅତିରିକ୍ତ ଟିପ୍ପଣୀ (ଐଚ୍ଛିକ)' : 'Doctor / Safety Note (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={medNotes}
                      onChange={(e) => setMedNotes(e.target.value)}
                      placeholder={isOr ? 'ଯଥା: ରକ୍ତଚାପ ଯାଞ୍ଚ କରନ୍ତୁ' : 'e.g., Do not skip morning dose'}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[44px]"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={resetMedForm}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[44px]"
                    >
                      {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className="rounded-xl bg-emerald-800 text-white px-5 py-2.5 text-sm font-semibold hover:bg-emerald-900 cursor-pointer min-h-[44px]"
                    >
                      {editingMedId
                        ? isOr
                          ? 'ଅପଡେଟ୍ କରନ୍ତୁ'
                          : 'Update Schedule'
                        : isOr
                        ? 'ସେଭ୍ କରନ୍ତୁ'
                        : 'Save Medication'}
                    </button>
                  </div>
                </form>
              )}

              {/* Chronological Dose Rows */}
              {todaySchedule.length > 0 ? (
                <div className="divide-y divide-slate-200 border-t border-slate-200">
                  {todaySchedule.map((slot) => {
                    const isTaken = slot.takenInfo?.status === 'taken';
                    const isLowStock = slot.med.pillsRemaining <= slot.med.refillThreshold;

                    return (
                      <div
                        key={slot.doseKey}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div
                            className={`px-3 py-2 rounded-xl font-mono-tabular text-sm font-bold shrink-0 text-center min-w-[84px] ${
                              isTaken
                                ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                                : 'bg-slate-100 text-slate-900 border border-slate-200'
                            }`}
                          >
                            {formatTime12Hour(slot.time)}
                          </div>
                          <div className="min-w-0">
                            <h3
                              className={`text-base font-bold ${
                                isTaken ? 'text-slate-500 line-through' : 'text-slate-950'
                              }`}
                            >
                              {slot.med.name}
                            </h3>
                            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                              <span>{slot.med.dosage}</span>
                              <span aria-hidden="true"> · </span>
                              <span>{slot.med.instructions}</span>
                              {isLowStock && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span className="font-semibold text-red-700 font-mono-tabular">
                                    {slot.med.pillsRemaining} {isOr ? 'ବାକି' : 'left'}
                                  </span>
                                </>
                              )}
                            </p>
                            {isTaken && slot.takenInfo?.takenAt && (
                              <p className="text-xs text-emerald-800 font-medium mt-0.5">
                                {isOr ? 'ନିଆଯାଇଛି:' : 'Taken at'} {slot.takenInfo.takenAt}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              announceMedicationVoice(
                                slot.med.name,
                                slot.med.dosage,
                                slot.med.instructions,
                                lang
                              )
                            }
                            aria-label={`Speak ${slot.med.name}`}
                            className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Volume2 className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleDoseTaken(slot.med, slot.time)}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer min-h-[44px] whitespace-nowrap ${
                              isTaken
                                ? 'border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                                : 'bg-emerald-800 text-white hover:bg-emerald-900'
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              {isTaken
                                ? isOr
                                  ? 'ନିଆଯାଇଛି'
                                  : 'Taken'
                                : isOr
                                ? 'ନିଅନ୍ତୁ'
                                : 'Mark Taken'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
                  {isOr
                    ? 'କୌଣସି ସକ୍ରିୟ ଔଷଧ ସୂଚୀ ନାହିଁ। ଉପରେ "ନୂଆ ଔଷଧ ଯୋଡ଼ନ୍ତୁ" କ୍ଲିକ୍ କରନ୍ତୁ।'
                    : 'No active medications scheduled. Click "Add Medication" above to set pill timings and refill alerts.'}
                </div>
              )}
            </section>

            {/* RIGHT (5 cols): Medication Cabinet & Refill Stock Inventory */}
            <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-200 pb-3">
                <h2 className="text-lg font-bold text-slate-950">
                  {isOr ? 'ଔଷଧ ଭଣ୍ଡାର ଓ ରିଫିଲ୍ ଷ୍ଟକ୍' : 'Medicine Cabinet & Refill Stock'}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {isOr
                    ? 'ପ୍ରତି ଡୋଜ୍ ନେବା ପରେ ଷ୍ଟକ୍ ଆପେ କମେ। କମ୍ ହେଲେ ରିଫିଲ୍ ସତର୍କତା ଦେଖାଇବ।'
                    : 'Stock deducts automatically when doses are taken. Alerts trigger at your refill threshold.'}
                </p>
              </div>

              <div className="divide-y divide-slate-200">
                {medications.map((med) => {
                  const low = med.pillsRemaining <= med.refillThreshold;
                  return (
                    <div key={med.id} className="py-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-950">{med.name}</h3>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {med.dosage} · {med.instructions}
                          </p>
                          <p className="text-xs font-mono-tabular text-slate-500 mt-0.5">
                            {med.times.map(formatTime12Hour).join(' · ')}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenEditMed(med)}
                            aria-label={`Edit ${med.name}`}
                            className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setMedications((prev) => prev.filter((item) => item.id !== med.id))
                            }
                            aria-label={`Delete ${med.name}`}
                            className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span
                          className={`text-xs font-mono-tabular font-semibold ${
                            low ? 'text-red-700' : 'text-slate-700'
                          }`}
                        >
                          {isOr ? 'ଷ୍ଟକ୍:' : 'Stock:'} {med.pillsRemaining}{' '}
                          {isOr ? 'ବଟିକା' : 'pills'}
                          {low && ` · ${isOr ? 'ରିଫିଲ୍ ଆବଶ୍ୟକ' : 'Refill Needed'}`}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRestockMedication(med.id, 10)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-mono-tabular font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                          >
                            +10
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRestockMedication(med.id, 30)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-mono-tabular font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                          >
                            +30
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setMedications((prev) =>
                                prev.map((m) => (m.id === med.id ? { ...m, active: !m.active } : m))
                              )
                            }
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                              med.active
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                : 'border-slate-300 bg-white text-slate-500'
                            }`}
                          >
                            {med.active
                              ? isOr
                                ? 'ସକ୍ରିୟ'
                                : 'Active'
                              : isOr
                              ? 'ବିରତି'
                              : 'Paused'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: DAILY ACTIVITY TRACKER (WATER LOGS + SENSOR STEP COUNTER)     */}
      {/* ==================================================================== */}
      {activeTab === 'activity' && (
        <div className="space-y-6">
          {/* 7-Day Interactive Date Selector Strip */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-950">
                {isOr ? 'ଦୈନିକ କାର୍ଯ୍ୟକଳାପ ଲଗ୍ (୭ ଦିନ)' : 'Daily Activity Log (Last 7 Days)'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isOr
                  ? 'ଯେକୌଣସି ଦିନ ବାଛି ପାଣି ପିଇବା ଓ ପାଦ ସଂଖ୍ୟା ଦେଖନ୍ତୁ।'
                  : 'Select a day to review or log water intake and walking steps offline.'}
              </p>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {recentDates.map((dKey) => {
                const dt = new Date(`${dKey}T12:00:00`);
                const weekday = dt.toLocaleDateString(isOr ? 'or-IN' : 'en-IN', {
                  weekday: 'short',
                });
                const dayNum = dt.getDate();
                const isSelected = selectedDate === dKey;
                const isToday = dKey === todayKey;

                return (
                  <button
                    key={dKey}
                    type="button"
                    onClick={() => setSelectedDate(dKey)}
                    className={`flex flex-col items-center justify-center rounded-xl px-3 py-2 min-w-[54px] min-h-[54px] transition-colors cursor-pointer shrink-0 border ${
                      isSelected
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="text-[11px] font-medium opacity-80">
                      {isToday ? (isOr ? 'ଆଜି' : 'Today') : weekday}
                    </span>
                    <span className="text-sm font-bold font-mono-tabular">{dayNum}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Balanced 2-Column Activity Split */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            {/* LEFT: HYDRATION & WATER INTAKE LOGGER */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-6">
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div className="flex items-center gap-2.5">
                    <Droplets className="w-5 h-5 text-sky-700 shrink-0" />
                    <div>
                      <h3 className="text-lg font-bold text-slate-950">
                        {isOr ? 'ଜଳ ପାନ ଟ୍ରାକର୍' : 'Water Intake Tracker'}
                      </h3>
                      <p className="text-xs text-slate-600">
                        {isOr ? 'ଦୈନିକ ଜଳ ଲକ୍ଷ୍ୟ ଓ ମାନୁଆଲ୍ ଲଗ୍' : 'Manual hydration log & daily goal'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs">
                    <label htmlFor="water-goal-select" className="text-slate-600 font-medium">
                      {isOr ? 'ଲକ୍ଷ୍ୟ:' : 'Goal:'}
                    </label>
                    <select
                      id="water-goal-select"
                      value={currentDayActivity.waterGoalMl}
                      onChange={(e) =>
                        updateDayActivity(selectedDate, (day) => ({
                          ...day,
                          waterGoalMl: Number(e.target.value),
                        }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono-tabular font-semibold text-slate-900"
                    >
                      <option value={2000}>2000 ml</option>
                      <option value={2500}>2500 ml</option>
                      <option value={3000}>3000 ml</option>
                      <option value={3500}>3500 ml</option>
                      <option value={4000}>4000 ml</option>
                    </select>
                  </div>
                </div>

                {/* Progress Ring + Metric Summary */}
                <div className="flex flex-wrap items-center gap-6">
                  <CircularProgressRing
                    percent={waterPercent}
                    strokeClass="text-sky-600"
                    valueText={`${waterPercent}%`}
                    subLabel={`${Math.round(currentDayActivity.waterMl / 250)} ${
                      isOr ? 'ଗ୍ଲାସ୍' : 'glasses'
                    }`}
                  />
                  <div className="space-y-1.5">
                    <p className="text-3xl font-bold text-slate-950 font-mono-tabular">
                      {currentDayActivity.waterMl.toLocaleString()}{' '}
                      <span className="text-base font-semibold text-slate-500">
                        / {currentDayActivity.waterGoalMl.toLocaleString()} ml
                      </span>
                    </p>
                    <p className="text-sm text-slate-600">
                      {currentDayActivity.waterMl >= currentDayActivity.waterGoalMl
                        ? isOr
                          ? 'ଅଭିନନ୍ଦନ! ଆଜିର ଜଳ ଲକ୍ଷ୍ୟ ପୂରଣ ହୋଇଛି।'
                          : 'Daily hydration target reached.'
                        : isOr
                        ? `ଲକ୍ଷ୍ୟ ପାଇଁ ଆଉ ${(
                            currentDayActivity.waterGoalMl - currentDayActivity.waterMl
                          ).toLocaleString()} ml ବାକି ଅଛି।`
                        : `${(
                            currentDayActivity.waterGoalMl - currentDayActivity.waterMl
                          ).toLocaleString()} ml remaining to reach goal.`}
                    </p>
                  </div>
                </div>

                {/* Quick Tap Water Buttons */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { ml: 150, label: isOr ? 'କପ୍' : 'Cup' },
                    { ml: 250, label: isOr ? 'ଗ୍ଲାସ୍' : 'Glass' },
                    { ml: 500, label: isOr ? 'ବୋତଲ୍' : 'Bottle' },
                    { ml: 1000, label: isOr ? 'ଜଗ୍' : '1L Jug' },
                  ].map((opt) => (
                    <button
                      key={opt.ml}
                      type="button"
                      onClick={() => handleAddWater(opt.ml)}
                      className="flex flex-col items-center justify-center rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-3 text-sky-950 hover:bg-sky-100 transition-colors cursor-pointer min-h-[56px]"
                    >
                      <span className="text-sm font-bold font-mono-tabular">+{opt.ml} ml</span>
                      <span className="text-[11px] font-medium text-sky-800">{opt.label}</span>
                    </button>
                  ))}
                </div>

                {/* Custom Water Entry */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddWater(Number(customWaterMl) || 0);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="number"
                    min={50}
                    max={2500}
                    step={50}
                    value={customWaterMl}
                    onChange={(e) => setCustomWaterMl(e.target.value)}
                    aria-label="Custom water amount in milliliters"
                    className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-800 cursor-pointer min-h-[44px] whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isOr ? 'ମି.ଲି. ଯୋଡ଼ନ୍ତୁ' : 'Log ml'}</span>
                  </button>
                </form>
              </div>

              {/* Recent Hydration Log Entries */}
              <div className="border-t border-slate-200 pt-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>{isOr ? 'ଆଜିର ଜଳ ଲଗ୍' : 'Intake Log'}</span>
                  <span className="font-mono-tabular text-slate-500">
                    {currentDayActivity.waterEntries.length} {isOr ? 'ଥର' : 'entries'}
                  </span>
                </div>
                {currentDayActivity.waterEntries.length > 0 ? (
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
                    {currentDayActivity.waterEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="py-2 flex items-center justify-between text-sm"
                      >
                        <div className="flex items-center gap-3 font-mono-tabular">
                          <span className="font-bold text-sky-900">+{entry.amountMl} ml</span>
                          <span className="text-xs text-slate-500">{entry.time}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveWaterEntry(entry.id)}
                          aria-label="Remove water log entry"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    {isOr
                      ? 'ଏହି ଦିନ ପାଇଁ ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଜଳ ଲଗ୍ ନାହିଁ।'
                      : 'No water logged for this date yet.'}
                  </p>
                )}
              </div>
            </section>

            {/* RIGHT: AUTOMATED DEVICE-SENSOR STEP COUNTER */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between space-y-6">
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                  <div className="flex items-center gap-2.5">
                    <Footprints className="w-5 h-5 text-emerald-800 shrink-0" />
                    <div>
                      <h3 className="text-lg font-bold text-slate-950">
                        {isOr ? 'ଅଟୋମେଟିକ୍ ପାଦ ଗଣକ (Pedometer)' : 'Automated Step Counter'}
                      </h3>
                      <p className="text-xs text-slate-600">
                        {isOr
                          ? 'ଫୋନ୍ ମୋସନ୍ ସେନ୍ସର୍ ଦ୍ୱାରା ସ୍ୱୟଂଚାଳିତ ପାଦ ଗଣନା'
                          : 'Device accelerometer sensor + manual step tracking'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs">
                    <label htmlFor="step-goal-select" className="text-slate-600 font-medium">
                      {isOr ? 'ଲକ୍ଷ୍ୟ:' : 'Goal:'}
                    </label>
                    <select
                      id="step-goal-select"
                      value={currentDayActivity.stepGoal}
                      onChange={(e) =>
                        updateDayActivity(selectedDate, (day) => ({
                          ...day,
                          stepGoal: Number(e.target.value),
                        }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono-tabular font-semibold text-slate-900"
                    >
                      <option value={3000}>3,000</option>
                      <option value={5000}>5,000</option>
                      <option value={6000}>6,000</option>
                      <option value={8000}>8,000</option>
                      <option value={10000}>10,000</option>
                    </select>
                  </div>
                </div>

                {/* Step Ring + Distance / Calories */}
                <div className="flex flex-wrap items-center gap-6">
                  <CircularProgressRing
                    percent={stepPercent}
                    strokeClass="text-emerald-700"
                    valueText={`${stepPercent}%`}
                    subLabel={isOr ? 'ଲକ୍ଷ୍ୟ' : 'goal'}
                  />
                  <div className="space-y-2">
                    <p className="text-3xl font-bold text-slate-950 font-mono-tabular">
                      {currentDayActivity.steps.toLocaleString()}{' '}
                      <span className="text-base font-semibold text-slate-500">
                        / {currentDayActivity.stepGoal.toLocaleString()}
                      </span>
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-sm text-slate-700 font-mono-tabular">
                      <span>{distanceKm} km</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeCalories} kcal</span>
                    </div>
                  </div>
                </div>

                {/* Live Accelerometer Sensor Controls */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <p className="font-bold text-slate-900">
                        {isOr ? 'ଡିଭାଇସ୍ ମୋସନ୍ ସେନ୍ସର୍' : 'Device Motion Sensor'}
                      </p>
                      <p className="text-slate-600 mt-0.5 font-mono-tabular">
                        {sensorActive
                          ? `${isOr ? 'ସକ୍ରିୟ' : 'Tracking live'} · Δ ${liveAccelMagnitude} m/s²`
                          : isOr
                          ? 'ଆରମ୍ଭ କରିବାକୁ ବଟନ୍ ଦବାନ୍ତୁ'
                          : 'Paused — tap Start to count walking steps'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={sensorSensitivity}
                        onChange={(e) =>
                          setSensorSensitivity(e.target.value as 'low' | 'medium' | 'high')
                        }
                        aria-label="Step sensor sensitivity"
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 min-h-[40px]"
                      >
                        <option value="low">{isOr ? 'କମ୍ ସମ୍ବେଦନଶୀଳ' : 'Low Sens.'}</option>
                        <option value="medium">{isOr ? 'ମଧ୍ୟମ' : 'Medium'}</option>
                        <option value="high">{isOr ? 'ଅଧିକ' : 'High Sens.'}</option>
                      </select>

                      <button
                        type="button"
                        onClick={handleToggleSensor}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer min-h-[44px] whitespace-nowrap ${
                          sensorActive
                            ? 'bg-amber-600 text-white hover:bg-amber-700'
                            : 'bg-emerald-800 text-white hover:bg-emerald-900'
                        }`}
                      >
                        {sensorActive ? (
                          <>
                            <Pause className="w-4 h-4" />
                            <span>{isOr ? 'ବିରତି' : 'Pause Sensor'}</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4" />
                            <span>{isOr ? 'ସେନ୍ସର୍ ଚାଲୁ' : 'Start Sensor'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {sensorStatusMsg && (
                    <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                      {sensorStatusMsg}
                    </p>
                  )}
                </div>

                {/* Quick Manual Step Add */}
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-slate-700">
                    {isOr ? 'ମାନୁଆଲ୍ ପାଦ ଯୋଡ଼ନ୍ତୁ' : 'Quick Manual Step Entry'}
                  </p>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[100, 500, 1000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => handleAddSteps(amt)}
                        className="rounded-xl border border-emerald-200 bg-emerald-50/70 py-2.5 text-sm font-bold font-mono-tabular text-emerald-950 hover:bg-emerald-100 cursor-pointer min-h-[44px]"
                      >
                        +{amt.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4 flex flex-wrap items-center justify-between gap-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddSteps(Number(customStepsInput) || 0);
                  }}
                  className="flex items-center gap-2 flex-1"
                >
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    value={customStepsInput}
                    onChange={(e) => setCustomStepsInput(e.target.value)}
                    aria-label="Custom steps count"
                    className="w-28 rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-4 py-2 text-sm font-semibold hover:bg-slate-800 cursor-pointer min-h-[44px] whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isOr ? 'ପାଦ ଯୋଡ଼ନ୍ତୁ' : 'Add Steps'}</span>
                  </button>
                </form>

                {currentDayActivity.steps > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateDayActivity(selectedDate, (day) => ({ ...day, steps: 0 }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[44px]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ରିସେଟ୍' : 'Reset'}</span>
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: EMERGENCY CARE DIRECTORY & OFFLINE MEDICAL ID                 */}
      {/* ==================================================================== */}
      {activeTab === 'emergency' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT (5 cols): OFFLINE MEDICAL ID CARD */}
          <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-red-700 text-white flex items-center justify-center shrink-0">
                  <HeartPulse className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-950">
                    {isOr ? 'ଜରୁରୀକାଳୀନ ମେଡିକାଲ୍ ID' : 'Offline Medical ID Card'}
                  </h2>
                  <p className="text-xs text-slate-600">
                    {isOr ? 'ଇଣ୍ଟରନେଟ୍ ବିନା ସର୍ବଦା ଉପଲବ୍ଧ' : 'Stored locally — always accessible offline'}
                  </p>
                </div>
              </div>

              <div className="no-print print:hidden flex items-center gap-1.5">
                <ReadAloudButton text={medicalIdSpeechText} lang={lang} />
                <button
                  type="button"
                  onClick={() => window.print()}
                  aria-label="Print Medical ID Card"
                  className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingMedicalId((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 cursor-pointer min-h-[44px]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{editingMedicalId ? (isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ' : 'Done') : isOr ? 'ସମ୍ପାଦନ' : 'Edit'}</span>
                </button>
              </div>
            </div>

            {editingMedicalId ? (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ପୂର୍ଣ୍ଣ ନାମ' : 'Full Name'}
                    </label>
                    <input
                      type="text"
                      value={medicalId.fullName}
                      onChange={(e) => setMedicalId((p) => ({ ...p, fullName: e.target.value }))}
                      placeholder={isOr ? 'ଯଥା: ରମେଶ ଚନ୍ଦ୍ର ସାହୁ' : 'e.g., Ramesh Chandra Sahu'}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ବୟସ' : 'Age'}
                    </label>
                    <input
                      type="text"
                      value={medicalId.age}
                      onChange={(e) => setMedicalId((p) => ({ ...p, age: e.target.value }))}
                      placeholder="58"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ରକ୍ତ ବର୍ଗ (Blood Group)' : 'Blood Group'}
                    </label>
                    <select
                      value={medicalId.bloodGroup}
                      onChange={(e) => setMedicalId((p) => ({ ...p, bloodGroup: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-tabular font-bold text-slate-950 min-h-[44px]"
                    >
                      {BLOOD_GROUPS.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ABHA / ସ୍ୱାସ୍ଥ୍ୟ କାର୍ଡ ନଂ.' : 'ABHA / BSKY Card ID'}
                    </label>
                    <input
                      type="text"
                      value={medicalId.abhaOrHealthCardId}
                      onChange={(e) =>
                        setMedicalId((p) => ({ ...p, abhaOrHealthCardId: e.target.value }))
                      }
                      placeholder="XX-XXXX-XXXX-XXXX"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOr ? 'ଗ୍ରାମ / ଠିକଣା' : 'Village / Address'}
                  </label>
                  <input
                    type="text"
                    value={medicalId.villageOrAddress}
                    onChange={(e) =>
                      setMedicalId((p) => ({ ...p, villageOrAddress: e.target.value }))
                    }
                    placeholder={isOr ? 'ଗ୍ରାମ, ବ୍ଲକ୍, ଜିଲ୍ଲା' : 'Village, Block, District'}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 min-h-[44px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOr ? 'ଆଲର୍ଜି (Allergies)' : 'Known Allergies'}
                  </label>
                  <input
                    type="text"
                    value={medicalId.allergies}
                    onChange={(e) => setMedicalId((p) => ({ ...p, allergies: e.target.value }))}
                    placeholder="Penicillin, Sulfa drugs, None known"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 min-h-[44px]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isOr ? 'ଦୀର୍ଘକାଳୀନ ରୋଗ (Conditions)' : 'Chronic Conditions'}
                  </label>
                  <input
                    type="text"
                    value={medicalId.chronicConditions}
                    onChange={(e) =>
                      setMedicalId((p) => ({ ...p, chronicConditions: e.target.value }))
                    }
                    placeholder="Hypertension, Diabetes Type 2, Asthma"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 min-h-[44px]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ଜରୁରୀକାଳୀନ ସମ୍ପର୍କ (ICE) ନାମ' : 'Emergency (ICE) Name'}
                    </label>
                    <input
                      type="text"
                      value={medicalId.emergencyIceName}
                      onChange={(e) =>
                        setMedicalId((p) => ({ ...p, emergencyIceName: e.target.value }))
                      }
                      placeholder={isOr ? 'ପରିବାର ସଦସ୍ୟଙ୍କ ନାମ' : 'Spouse / Son / Relative'}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ICE ଫୋନ୍ ନମ୍ବର' : 'ICE Phone Number'}
                    </label>
                    <input
                      type="tel"
                      value={medicalId.emergencyIcePhone}
                      onChange={(e) =>
                        setMedicalId((p) => ({ ...p, emergencyIcePhone: e.target.value }))
                      }
                      placeholder="+91 98XXXXXXXX"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ପରିବାର ଡାକ୍ତର' : 'Primary Doctor'}
                    </label>
                    <input
                      type="text"
                      value={medicalId.primaryDoctorName}
                      onChange={(e) =>
                        setMedicalId((p) => ({ ...p, primaryDoctorName: e.target.value }))
                      }
                      placeholder="Dr. S. Mohanty (PHC)"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-950 min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ଡାକ୍ତରଙ୍କ ଫୋନ୍' : 'Doctor Phone'}
                    </label>
                    <input
                      type="tel"
                      value={medicalId.primaryDoctorPhone}
                      onChange={(e) =>
                        setMedicalId((p) => ({ ...p, primaryDoctorPhone: e.target.value }))
                      }
                      placeholder="+91 94XXXXXXXX"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEditingMedicalId(false)}
                  className="w-full rounded-xl bg-emerald-800 text-white py-3 text-sm font-semibold hover:bg-emerald-900 cursor-pointer min-h-[46px]"
                >
                  {isOr ? 'ମେଡିକାଲ୍ ID ସେଭ୍ କରନ୍ତୁ' : 'Save Medical ID Offline'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Identity & Blood Group Focal Strip */}
                <div className="rounded-xl border border-red-200 bg-red-50/60 p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-red-900">
                      {isOr ? 'ରୋଗୀ / ନାଗରିକ' : 'Patient / Holder'}
                    </p>
                    <p className="text-lg font-bold text-slate-950 truncate mt-0.5">
                      {medicalId.fullName || (isOr ? 'ନାମ ଯୋଗ କରନ୍ତୁ (Edit)' : 'Tap Edit to add name')}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {medicalId.age
                        ? `${isOr ? 'ବୟସ:' : 'Age'} ${medicalId.age}`
                        : isOr
                        ? 'ବୟସ ଉଲ୍ଲେଖ ନାହିଁ'
                        : 'Age not set'}
                      {medicalId.villageOrAddress ? ` · ${medicalId.villageOrAddress}` : ''}
                    </p>
                  </div>
                  <div className="rounded-xl bg-red-700 text-white px-4 py-2.5 text-center shrink-0">
                    <p className="text-[10px] font-semibold opacity-90">
                      {isOr ? 'ରକ୍ତ ବର୍ଗ' : 'BLOOD'}
                    </p>
                    <p className="text-2xl font-bold font-mono-tabular leading-none mt-0.5">
                      {medicalId.bloodGroup}
                    </p>
                  </div>
                </div>

                {/* Clinical Details List */}
                <dl className="divide-y divide-slate-200 text-sm">
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-600 font-medium">{isOr ? 'ଆଲର୍ଜି' : 'Allergies'}</dt>
                    <dd className="font-semibold text-slate-950 text-right">
                      {medicalId.allergies || '—'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-600 font-medium">
                      {isOr ? 'ରୋଗ ବିବରଣୀ' : 'Conditions'}
                    </dt>
                    <dd className="font-semibold text-slate-950 text-right">
                      {medicalId.chronicConditions || '—'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-slate-600 font-medium">
                      {isOr ? 'ସକ୍ରିୟ ଔଷଧ' : 'Active Meds'}
                    </dt>
                    <dd className="font-semibold text-slate-950 text-right">
                      {medications.filter((m) => m.active).length > 0
                        ? medications
                            .filter((m) => m.active)
                            .map((m) => m.name)
                            .join(', ')
                        : medicalId.currentMedicationsNote}
                    </dd>
                  </div>
                  {medicalId.abhaOrHealthCardId && (
                    <div className="py-2.5 flex justify-between gap-4">
                      <dt className="text-slate-600 font-medium">
                        {isOr ? 'ABHA / ସ୍ୱାସ୍ଥ୍ୟ କାର୍ଡ' : 'ABHA / Health ID'}
                      </dt>
                      <dd className="font-mono-tabular font-semibold text-slate-950 text-right">
                        {medicalId.abhaOrHealthCardId}
                      </dd>
                    </div>
                  )}
                </dl>

                {/* One-Tap ICE & Primary Doctor Dial Actions */}
                <div className="space-y-2.5 pt-1">
                  {medicalId.emergencyIcePhone ? (
                    <a
                      href={`tel:${medicalId.emergencyIcePhone.replace(/\s+/g, '')}`}
                      className="w-full inline-flex items-center justify-between gap-3 rounded-xl bg-red-700 text-white px-4 py-3 text-sm font-semibold hover:bg-red-800 transition-colors min-h-[48px]"
                    >
                      <span className="truncate">
                        {isOr ? 'ଜରୁରୀ ସମ୍ପର୍କ (ICE):' : 'Call ICE:'}{' '}
                        {medicalId.emergencyIceName || medicalId.emergencyIceRelation}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono-tabular shrink-0">
                        <PhoneCall className="w-4 h-4" />
                        {medicalId.emergencyIcePhone}
                      </span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingMedicalId(true)}
                      className="no-print print:hidden w-full rounded-xl border border-dashed border-red-300 bg-red-50/40 px-4 py-3 text-xs font-semibold text-red-900 hover:bg-red-50 cursor-pointer min-h-[44px]"
                    >
                      +{' '}
                      {isOr
                        ? 'ପରିବାର ଜରୁରୀକାଳୀନ (ICE) ନମ୍ବର ଯୋଡ଼ନ୍ତୁ'
                        : 'Add Family Emergency (ICE) Number'}
                    </button>
                  )}

                  {medicalId.primaryDoctorPhone && (
                    <a
                      href={`tel:${medicalId.primaryDoctorPhone.replace(/\s+/g, '')}`}
                      className="w-full inline-flex items-center justify-between gap-3 rounded-xl border border-slate-300 bg-slate-50 text-slate-900 px-4 py-3 text-sm font-semibold hover:bg-slate-100 transition-colors min-h-[48px]"
                    >
                      <span className="truncate">
                        {medicalId.primaryDoctorName || (isOr ? 'ପରିବାର ଡାକ୍ତର' : 'Primary Doctor')}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono-tabular shrink-0 text-emerald-800">
                        <PhoneCall className="w-4 h-4" />
                        {medicalId.primaryDoctorPhone}
                      </span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* RIGHT (7 cols): ONE-TAP EMERGENCY HELPLINES & LOCAL CARE CONTACTS */}
          <section className="no-print print:hidden lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-950">
                  {isOr
                    ? 'ୱାନ୍-ଟ୍ୟାପ୍ ଜରୁରୀକାଳୀନ ନମ୍ବର ଓ ସ୍ଥାନୀୟ ସେବା'
                    : 'One-Tap Emergency Contacts Directory'}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {isOr
                    ? 'ଆମ୍ବୁଲାନ୍ସ, ଡାକ୍ତରଖାନା, ଆଶା ଦିଦି ଓ ପରିବାର ନମ୍ବରକୁ ଗୋଟିଏ ଟ୍ୟାପ୍‌ରେ କଲ୍ କରନ୍ତୁ (୧୦୦% ଅଫଲାଇନ୍)।'
                    : 'Instant offline dialing for Odisha & National ambulance helplines, local PHC/doctors, and family.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowContactForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 text-white px-4 py-2.5 text-sm font-semibold hover:bg-emerald-900 cursor-pointer min-h-[44px]"
              >
                <Plus className="w-4 h-4" />
                <span>{isOr ? 'ସମ୍ପର୍କ ଯୋଡ଼ନ୍ତୁ' : 'Add Local Contact'}</span>
              </button>
            </div>

            {/* Category Filter Segmented Control */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
              {(
                [
                  { id: 'all', label: isOr ? 'ସମସ୍ତ' : 'All' },
                  { id: 'ambulance', label: isOr ? 'ଆମ୍ବୁଲାନ୍ସ' : 'Ambulance' },
                  { id: 'helpline', label: isOr ? 'ହେଲ୍ପଲାଇନ୍' : 'Helplines' },
                  { id: 'hospital', label: isOr ? 'ଡାକ୍ତରଖାନା' : 'Hospitals' },
                  { id: 'doctor', label: isOr ? 'ଡାକ୍ତର / ଆଶା' : 'Doctors' },
                  { id: 'family', label: isOr ? 'ପରିବାର' : 'Family' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setContactFilter(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[36px] ${
                    contactFilter === cat.id
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Add Local Emergency Contact Form */}
            {showContactForm && (
              <form
                onSubmit={handleAddEmergencyContact}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ନାମ / ଡାକ୍ତରଖାନା *' : 'Contact / Hospital Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={newContactName}
                      onChange={(e) => setNewContactName(e.target.value)}
                      placeholder={isOr ? 'ଯଥା: ବ୍ଲକ୍ CHC / ଆଶା ଦିଦି' : 'e.g., Block CHC / ASHA Worker'}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ଫୋନ୍ ନମ୍ବର *' : 'Phone Number *'}
                    </label>
                    <input
                      type="tel"
                      required
                      value={newContactPhone}
                      onChange={(e) => setNewContactPhone(e.target.value)}
                      placeholder="98XXXXXXXX"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono-tabular text-slate-950 min-h-[44px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ବର୍ଗ' : 'Category'}
                    </label>
                    <select
                      value={newContactCategory}
                      onChange={(e) =>
                        setNewContactCategory(e.target.value as EmergencyContactCategory)
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950 min-h-[44px]"
                    >
                      <option value="doctor">{isOr ? 'ଡାକ୍ତର / ଆଶା ଦିଦି' : 'Doctor / ASHA Worker'}</option>
                      <option value="hospital">{isOr ? 'ଡାକ୍ତରଖାନା / PHC' : 'Hospital / PHC / CHC'}</option>
                      <option value="ambulance">{isOr ? 'ସ୍ଥାନୀୟ ଆମ୍ବୁଲାନ୍ସ' : 'Local Ambulance'}</option>
                      <option value="family">{isOr ? 'ପରିବାର / ପଡ଼ୋଶୀ' : 'Family / Neighbor'}</option>
                      <option value="helpline">{isOr ? 'ହେଲ୍ପଲାଇନ୍' : 'Helpline'}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isOr ? 'ସ୍ଥାନ / ବିବରଣୀ' : 'Location / Note'}
                    </label>
                    <input
                      type="text"
                      value={newContactNote}
                      onChange={(e) => setNewContactNote(e.target.value)}
                      placeholder={isOr ? 'ଯଥା: ବ୍ଲକ୍ ଛକ, ୨୪ ଘଣ୍ଟା' : 'e.g., 3 km away, 24x7 emergency'}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[44px]"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowContactForm(false)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[44px]"
                  >
                    {isOr ? 'ବାତିଲ୍' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-emerald-800 text-white px-5 py-2 text-sm font-semibold hover:bg-emerald-900 cursor-pointer min-h-[44px]"
                  >
                    {isOr ? 'ସେଭ୍ କରନ୍ତୁ' : 'Save Contact'}
                  </button>
                </div>
              </form>
            )}

            {/* Contact Rows */}
            <div className="divide-y divide-slate-200 border-t border-slate-200">
              {filteredContacts.map((contact) => {
                const isUrgent =
                  contact.category === 'ambulance' || contact.phone === '108' || contact.phone === '112';
                const catText = categoryLabels[contact.category][isOr ? 'or' : 'en'];

                return (
                  <div
                    key={contact.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500">
                        {catText}
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono-tabular font-semibold text-slate-700">
                          {contact.phone}
                        </span>
                      </p>
                      <h3 className="text-base font-bold text-slate-950 mt-0.5">{contact.name}</h3>
                      <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                        {contact.locationNote}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={`tel:${contact.phone.replace(/\s+/g, '')}`}
                        className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors min-h-[46px] whitespace-nowrap ${
                          isUrgent
                            ? 'bg-red-700 text-white hover:bg-red-800'
                            : 'bg-emerald-800 text-white hover:bg-emerald-900'
                        }`}
                      >
                        <PhoneCall className="w-4 h-4 shrink-0" />
                        <span className="font-mono-tabular">
                          {isOr ? 'କଲ୍' : 'Call'} {contact.phone}
                        </span>
                      </a>

                      <button
                        type="button"
                        onClick={() => handleCopyPhone(contact.id, contact.phone)}
                        aria-label={`Copy ${contact.phone}`}
                        className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {copiedId === contact.id ? (
                          <Check className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>

                      {!contact.isDefault && (
                        <button
                          type="button"
                          onClick={() =>
                            setContacts((prev) => prev.filter((c) => c.id !== contact.id))
                          }
                          aria-label={`Delete ${contact.name}`}
                          className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {filteredContacts.length === 0 && (
                <div className="py-8 text-center text-sm text-slate-500">
                  {isOr
                    ? 'ଏହି ବର୍ଗରେ କୌଣସି ସମ୍ପର୍କ ନାହିଁ। ଉପରେ "ସମ୍ପର୍କ ଯୋଡ଼ନ୍ତୁ" କ୍ଲିକ୍ କରନ୍ତୁ।'
                    : 'No contacts in this category yet. Click "Add Local Contact" to save one offline.'}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {activeTab === 'symptom' && (
        <SymptomCheckerTab
          lang={lang}
          medicalId={medicalId}
          onOpenEmergency={() => setActiveTab('emergency')}
        />
      )}

      {activeTab === 'locker' && (
        <HealthLockerTab
          lang={lang}
          medicalId={medicalId}
          onUpdateMedicalId={setMedicalId}
        />
      )}
      </div>
    </div>
  );
}
