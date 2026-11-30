import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bell,
  BookOpen,
  Calendar,
  Clock,
  Coffee,
  Copy,
  Minus,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  ALL_DAYS,
  DEFAULT_DAY_PROFILE_MAP,
  buildDefaultScheduleProfiles,
  cascadeProfileEvents,
  formatMinutesToHHMM,
  formatTime12h,
  getEventDurationMinutes,
  getPeriodEventsForProfile,
  parseTimeToMinutes,
  renumberProfilePeriods,
  syncPeriodsPerDayFromProfiles,
  type BellEventType,
  type BellScheduleEvent,
  type DayId,
  type DayScheduleProfile,
  type TimetableConfig,
} from '../../utils/timetableEngine';

interface BellScheduleSettingsProps {
  lang: Language;
  config: TimetableConfig;
  onUpdateConfig: (nextConfig: TimetableConfig) => void;
}

export function BellScheduleSettings({
  lang,
  config,
  onUpdateConfig,
}: BellScheduleSettingsProps) {
  const isOr = lang === 'or';

  const [activeProfileId, setActiveProfileId] = useState<string>(
    () => config.scheduleProfiles[0]?.id ?? 'profile-weekday'
  );
  const [autoCascade, setAutoCascade] = useState<boolean>(true);

  const activeProfile: DayScheduleProfile = useMemo(
    () =>
      config.scheduleProfiles.find((p) => p.id === activeProfileId) ??
      config.scheduleProfiles[0],
    [config.scheduleProfiles, activeProfileId]
  );

  const commitProfiles = (
    nextProfiles: DayScheduleProfile[],
    nextDayMap: Record<DayId, string> = config.dayProfileMap
  ) => {
    const synced = syncPeriodsPerDayFromProfiles({
      ...config,
      scheduleProfiles: nextProfiles,
      dayProfileMap: nextDayMap,
    });
    onUpdateConfig(synced);
  };

  const updateActiveProfile = (updater: (profile: DayScheduleProfile) => DayScheduleProfile) => {
    const nextProfiles = config.scheduleProfiles.map((p) =>
      p.id === activeProfile.id ? updater(p) : p
    );
    commitProfiles(nextProfiles);
  };

  const handleAssignDayToProfile = (day: DayId, profileId: string) => {
    const nextMap: Record<DayId, string> = {
      ...config.dayProfileMap,
      [day]: profileId,
    };
    commitProfiles(config.scheduleProfiles, nextMap);
  };

  const handleUpdateEvent = (
    eventIndex: number,
    patch: Partial<BellScheduleEvent>,
    allowCascade = true
  ) => {
    updateActiveProfile((profile) => {
      const updatedEvents = profile.events.map((ev, idx) =>
        idx === eventIndex ? { ...ev, ...patch } : ev
      );
      const cascaded =
        autoCascade && allowCascade && (patch.startTime !== undefined || patch.endTime !== undefined)
          ? cascadeProfileEvents(updatedEvents, eventIndex)
          : updatedEvents;
      return {
        ...profile,
        events: renumberProfilePeriods(cascaded),
      };
    });
  };

  const handleAdjustDuration = (eventIndex: number, deltaMinutes: number) => {
    const target = activeProfile.events[eventIndex];
    if (!target) return;
    const startMin = parseTimeToMinutes(target.startTime);
    const currentDur = Math.max(5, getEventDurationMinutes(target) || 35);
    const nextDur = Math.min(180, Math.max(5, currentDur + deltaMinutes));
    const nextEnd = formatMinutesToHHMM(startMin + nextDur);
    handleUpdateEvent(eventIndex, { endTime: nextEnd }, true);
  };

  const handleAddEvent = (type: BellEventType) => {
    updateActiveProfile((profile) => {
      const periodCount = getPeriodEventsForProfile(profile).length;
      if (type === 'period' && periodCount >= 9) return profile;

      const lastEv = profile.events[profile.events.length - 1];
      const baseStart = lastEv ? parseTimeToMinutes(lastEv.endTime) : 9 * 60 + 30;
      const defaultDur = type === 'period' ? 40 : type === 'prayer' ? 15 : 20;

      const newEv: BellScheduleEvent = {
        id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        type,
        label:
          type === 'prayer'
            ? 'Morning Prayer / Assembly'
            : type === 'break'
            ? 'Recess / Lunch Break'
            : `Period ${periodCount + 1}`,
        shortLabel: type === 'prayer' ? 'PRAYER' : type === 'break' ? 'BREAK' : undefined,
        startTime: formatMinutesToHHMM(baseStart),
        endTime: formatMinutesToHHMM(baseStart + defaultDur),
      };

      const nextEvents =
        type === 'prayer'
          ? [newEv, ...profile.events]
          : [...profile.events, newEv];

      return {
        ...profile,
        events: renumberProfilePeriods(
          type === 'prayer' && autoCascade ? cascadeProfileEvents(nextEvents, 0) : nextEvents
        ),
      };
    });
  };

  const handleMoveEvent = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= activeProfile.events.length) return;
    updateActiveProfile((profile) => {
      const copy = [...profile.events];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIdx, 0, moved);
      // Reflow times cleanly from index 0 using the profile's opening start time
      const anchorStart = parseTimeToMinutes(profile.events[0]?.startTime ?? '09:30');
      let cursor = anchorStart;
      const reflowed = copy.map((ev) => {
        const dur = Math.max(5, getEventDurationMinutes(ev) || 35);
        const startTime = formatMinutesToHHMM(cursor);
        const endTime = formatMinutesToHHMM(cursor + dur);
        cursor += dur;
        return { ...ev, startTime, endTime };
      });
      return {
        ...profile,
        events: renumberProfilePeriods(reflowed),
      };
    });
  };

  const handleRemoveEvent = (index: number) => {
    const ev = activeProfile.events[index];
    if (!ev) return;
    const periodCount = getPeriodEventsForProfile(activeProfile).length;
    if (ev.type === 'period' && periodCount <= 4) return; // Minimum 4 periods per profile

    updateActiveProfile((profile) => {
      const filtered = profile.events.filter((_, idx) => idx !== index);
      const cascaded =
        autoCascade && index > 0 ? cascadeProfileEvents(filtered, index - 1) : filtered;
      return {
        ...profile,
        events: renumberProfilePeriods(cascaded),
      };
    });
  };

  const handleCreateCustomProfile = (template: 'duplicate' | 'summer_half') => {
    const id = `profile-custom-${Date.now()}`;
    const newProfile: DayScheduleProfile =
      template === 'summer_half'
        ? {
            id,
            name: isOr ? 'ଗ୍ରୀଷ୍ମକାଳୀନ ପ୍ରାତଃ ବିଦ୍ୟାଳୟ' : 'Summer Morning Schedule',
            kind: 'half',
            events: renumberProfilePeriods([
              {
                id: `${id}-prayer`,
                type: 'prayer',
                label: 'Morning Prayer / Assembly',
                shortLabel: 'PRAYER',
                startTime: '06:30',
                endTime: '06:45',
              },
              { id: `${id}-p1`, type: 'period', label: 'Period 1', startTime: '06:45', endTime: '07:20' },
              { id: `${id}-p2`, type: 'period', label: 'Period 2', startTime: '07:20', endTime: '07:55' },
              { id: `${id}-p3`, type: 'period', label: 'Period 3', startTime: '07:55', endTime: '08:30' },
              {
                id: `${id}-brk`,
                type: 'break',
                label: 'Short Recess / MDM',
                shortLabel: 'RECESS',
                startTime: '08:30',
                endTime: '08:50',
              },
              { id: `${id}-p4`, type: 'period', label: 'Period 4', startTime: '08:50', endTime: '09:25' },
              { id: `${id}-p5`, type: 'period', label: 'Period 5', startTime: '09:25', endTime: '10:00' },
              { id: `${id}-p6`, type: 'period', label: 'Period 6', startTime: '10:00', endTime: '10:35' },
            ]),
          }
        : {
            id,
            name: `${activeProfile.name} (Copy)`,
            kind: 'custom',
            events: activeProfile.events.map((ev, idx) => ({
              ...ev,
              id: `${id}-ev-${idx}`,
            })),
          };

    commitProfiles([...config.scheduleProfiles, newProfile]);
    setActiveProfileId(id);
  };

  const handleDeleteProfile = (profileId: string) => {
    if (config.scheduleProfiles.length <= 1) return;
    const remaining = config.scheduleProfiles.filter((p) => p.id !== profileId);
    const fallbackId = remaining[0].id;
    const nextDayMap = { ...config.dayProfileMap };
    for (const d of Object.keys(nextDayMap) as DayId[]) {
      if (nextDayMap[d] === profileId) {
        nextDayMap[d] = fallbackId;
      }
    }
    commitProfiles(remaining, nextDayMap);
    if (activeProfileId === profileId) {
      setActiveProfileId(fallbackId);
    }
  };

  const handleResetDefaultTimings = () => {
    const defaults = buildDefaultScheduleProfiles();
    commitProfiles(defaults, { ...DEFAULT_DAY_PROFILE_MAP });
    setActiveProfileId(defaults[0].id);
  };

  // Summary metrics & timing diagnostics for active profile
  const profileMetrics = useMemo(() => {
    const evs = activeProfile.events;
    const first = evs[0];
    const last = evs[evs.length - 1];
    let teachingMins = 0;
    let breakMins = 0;
    let periodCount = 0;
    let invalidCount = 0;

    for (let i = 0; i < evs.length; i++) {
      const dur = getEventDurationMinutes(evs[i]);
      if (dur <= 0) invalidCount++;
      if (evs[i].type === 'period') {
        periodCount++;
        teachingMins += Math.max(0, dur);
      } else {
        breakMins += Math.max(0, dur);
      }
      if (i > 0) {
        const prevEnd = parseTimeToMinutes(evs[i - 1].endTime);
        const curStart = parseTimeToMinutes(evs[i].startTime);
        if (curStart < prevEnd) invalidCount++;
      }
    }

    return {
      schoolStart: first ? formatTime12h(first.startTime) : '—',
      schoolEnd: last ? formatTime12h(last.endTime) : '—',
      periodCount,
      teachingMins,
      breakMins,
      invalidCount,
    };
  }, [activeProfile]);

  const formatHrsMins = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return `${m}m`;
    return m === 0 ? `${h}h` : `${h}h ${m}m`;
  };

  return (
    <div className="space-y-6">
      {/* SECTION 1: DAY-SPECIFIC SCHEDULE RULES (Mon–Sat -> Schedule Profile Assignment) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-emerald-800 shrink-0" />
              <span>
                {isOr
                  ? 'ଦିନ-ଭିତ୍ତିକ ସମୟସାରଣୀ ନିୟମ (ପୂର୍ଣ୍ଣ ଦିବସ ବନାମ ଅର୍ଦ୍ଧ ଦିବସ)'
                  : 'Day-Specific Schedule Rules (Full-Day vs Half-Day)'}
              </span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              {isOr
                ? 'ସପ୍ତାହର ପ୍ରତ୍ୟେକ ଦିନ ପାଇଁ ପୃଥକ୍ ବେଲ୍ ପ୍ରୋଫାଇଲ୍ ବାଛନ୍ତୁ (ଯଥା: ସୋମ–ଶୁକ୍ର ପୂର୍ଣ୍ଣ ଦିବସ ଓ ଶନିବାର ସଂକ୍ଷିପ୍ତ ଅର୍ଦ୍ଧ ଦିବସ)।'
                : 'Assign each working day to a full-day weekday schedule or a condensed half-day profile such as Saturday.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleResetDefaultTimings}
            className="app-tactile inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap min-h-[42px] self-start sm:self-auto"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>{isOr ? 'ଡିଫଲ୍ଟ ସମୟ' : 'Reset Default Bells'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ALL_DAYS.filter((d) => config.days.includes(d.id)).map((day) => {
            const assignedId = config.dayProfileMap[day.id] ?? config.scheduleProfiles[0]?.id;
            const assignedProfile =
              config.scheduleProfiles.find((p) => p.id === assignedId) ??
              config.scheduleProfiles[0];
            const periodCnt = getPeriodEventsForProfile(assignedProfile).length;
            const firstEv = assignedProfile.events[0];
            const lastEv = assignedProfile.events[assignedProfile.events.length - 1];
            const isHalf = assignedProfile.kind === 'half';

            return (
              <div
                key={day.id}
                className={`rounded-2xl border p-3.5 space-y-2.5 ${
                  isHalf
                    ? 'border-amber-300 bg-amber-50/60'
                    : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-slate-950">
                    {isOr ? day.fullOr : day.fullEn}
                  </span>
                  <span
                    className={`text-xs font-bold font-mono-tabular ${
                      isHalf ? 'text-amber-900' : 'text-emerald-800'
                    }`}
                  >
                    {periodCnt} {isOr ? 'ପିରିୟଡ୍' : 'periods'}
                  </span>
                </div>

                <select
                  aria-label={`${day.fullEn} bell profile`}
                  value={assignedProfile.id}
                  onChange={(e) => handleAssignDayToProfile(day.id, e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-bold text-slate-900 min-h-[42px]"
                >
                  {config.scheduleProfiles.map((prof) => (
                    <option key={prof.id} value={prof.id}>
                      {prof.name} ({getPeriodEventsForProfile(prof).length}P)
                    </option>
                  ))}
                </select>

                {firstEv && lastEv && (
                  <p className="text-xs font-mono-tabular text-slate-600">
                    {formatTime12h(firstEv.startTime)} – {formatTime12h(lastEv.endTime)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 2: MASTER TIMING & BELL SCHEDULE PROFILE EDITOR */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        {/* Profile Tabs + Create Custom Profile */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            {config.scheduleProfiles.map((prof) => {
              const isSelected = prof.id === activeProfile.id;
              const pCnt = getPeriodEventsForProfile(prof).length;
              return (
                <button
                  key={prof.id}
                  type="button"
                  onClick={() => setActiveProfileId(prof.id)}
                  className={`app-tactile inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold border cursor-pointer whitespace-nowrap min-h-[46px] ${
                    isSelected
                      ? 'bg-slate-950 text-white border-slate-950 shadow-sm'
                      : 'bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200/70'
                  }`}
                >
                  <Bell className="w-4 h-4 shrink-0" />
                  <span>{prof.name}</span>
                  <span
                    className={`font-mono-tabular text-xs ${
                      isSelected ? 'text-emerald-300' : 'text-emerald-800'
                    }`}
                  >
                    ({pCnt}P)
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCreateCustomProfile('duplicate')}
              className="app-tactile inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[42px]"
            >
              <Copy className="w-3.5 h-3.5 shrink-0" />
              <span>{isOr ? 'ନକଲ ପ୍ରୋଫାଇଲ୍' : 'Duplicate Profile'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleCreateCustomProfile('summer_half')}
              className="app-tactile inline-flex items-center gap-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white px-3.5 py-2 text-xs font-bold cursor-pointer min-h-[42px]"
            >
              <Sun className="w-3.5 h-3.5 shrink-0" />
              <span>{isOr ? '+ ପ୍ରାତଃ / ଗ୍ରୀଷ୍ମ ପ୍ରୋଫାଇଲ୍' : '+ Morning / Half-Day'}</span>
            </button>
          </div>
        </div>

        {/* Active Profile Name, Kind & Auto-Cascade Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label className="block text-xs font-bold text-slate-600 mb-1">
              {isOr ? 'ପ୍ରୋଫାଇଲ୍ ନାମ' : 'Schedule Profile Name'}
            </label>
            <input
              type="text"
              value={activeProfile.name}
              onChange={(e) =>
                updateActiveProfile((p) => ({ ...p, name: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-950 min-h-[46px]"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-bold text-slate-600 mb-1">
              {isOr ? 'ପ୍ରକାର' : 'Schedule Type'}
            </label>
            <select
              value={activeProfile.kind}
              onChange={(e) =>
                updateActiveProfile((p) => ({
                  ...p,
                  kind: e.target.value as DayScheduleProfile['kind'],
                }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-900 min-h-[46px]"
            >
              <option value="full">{isOr ? 'ପୂର୍ଣ୍ଣ ଦିବସ (Full Day)' : 'Full-Day Weekday'}</option>
              <option value="half">{isOr ? 'ଅର୍ଦ୍ଧ ଦିବସ (Half Day)' : 'Half-Day / Condensed'}</option>
              <option value="custom">{isOr ? 'ସ୍ୱତନ୍ତ୍ର (Custom)' : 'Custom Schedule'}</option>
            </select>
          </div>

          <div className="md:col-span-4 flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-bold text-emerald-950 cursor-pointer min-h-[46px] flex-1">
              <input
                type="checkbox"
                checked={autoCascade}
                onChange={(e) => setAutoCascade(e.target.checked)}
                className="w-4 h-4 accent-emerald-800 shrink-0"
              />
              <span>
                {isOr ? 'ପରବର୍ତ୍ତୀ ବେଲ୍ ସ୍ୱୟଂ-ସଜାଡ଼' : 'Auto-shift following bells'}
              </span>
            </label>

            {config.scheduleProfiles.length > 1 && (
              <button
                type="button"
                onClick={() => handleDeleteProfile(activeProfile.id)}
                aria-label="Delete profile"
                title={isOr ? 'ପ୍ରୋଫାଇଲ୍ ହଟାନ୍ତୁ' : 'Delete Profile'}
                className="app-tactile w-11 h-11 rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* 4-Column Live Daily Bell Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
            <p className="text-xs font-bold text-slate-500">
              {isOr ? 'ବିଦ୍ୟାଳୟ ସମୟ' : 'School Hours'}
            </p>
            <p className="text-sm sm:text-base font-extrabold text-slate-950 font-mono-tabular mt-1">
              {profileMetrics.schoolStart} – {profileMetrics.schoolEnd}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
            <p className="text-xs font-bold text-slate-500">
              {isOr ? 'ସକ୍ରିୟ ପିରିୟଡ୍' : 'Teaching Periods'}
            </p>
            <p className="text-lg font-extrabold text-emerald-900 font-mono-tabular mt-0.5">
              {profileMetrics.periodCount} {isOr ? 'ପିରିୟଡ୍' : 'Periods'}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
            <p className="text-xs font-bold text-slate-500">
              {isOr ? 'ମୋଟ ଶିକ୍ଷାଦାନ ସମୟ' : 'Teaching Time'}
            </p>
            <p className="text-lg font-extrabold text-slate-950 font-mono-tabular mt-0.5">
              {formatHrsMins(profileMetrics.teachingMins)}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
            <p className="text-xs font-bold text-slate-500">
              {isOr ? 'ପ୍ରାର୍ଥନା ଓ ବିରତି' : 'Prayer & Breaks'}
            </p>
            <p className="text-lg font-extrabold text-amber-800 font-mono-tabular mt-0.5">
              {formatHrsMins(profileMetrics.breakMins)}
            </p>
          </div>
        </div>

        {profileMetrics.invalidCount > 0 && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs sm:text-sm font-bold text-red-900 flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
            <span>
              {isOr
                ? `${profileMetrics.invalidCount}ଟି ସମୟ ସ୍ଲଟରେ ତ୍ରୁଟି କିମ୍ବା ଓଭରଲାପ୍ ଅଛି। ଦୟାକରି ଆରମ୍ଭ ଓ ଶେଷ ସମୟ ଯାଞ୍ଚ କରନ୍ତୁ।`
                : `${profileMetrics.invalidCount} bell timing slot(s) have an invalid duration or overlap with the previous event.`}
            </span>
          </div>
        )}

        {/* MASTER BELL EVENT ROWS WITH INTERACTIVE TIME PICKERS */}
        <div className="space-y-2.5">
          {activeProfile.events.map((ev, idx) => {
            const duration = getEventDurationMinutes(ev);
            const prevEnd = idx > 0 ? parseTimeToMinutes(activeProfile.events[idx - 1].endTime) : 0;
            const curStart = parseTimeToMinutes(ev.startTime);
            const hasOverlap = idx > 0 && curStart < prevEnd;
            const isInvalid = duration <= 0 || hasOverlap;

            const iconStyle =
              ev.type === 'prayer'
                ? 'bg-indigo-700 text-white'
                : ev.type === 'break'
                ? 'bg-amber-600 text-white'
                : 'bg-emerald-800 text-white';

            const rowTone = isInvalid
              ? 'border-red-300 bg-red-50/50'
              : ev.type === 'break'
              ? 'border-amber-200 bg-amber-50/40'
              : ev.type === 'prayer'
              ? 'border-indigo-200 bg-indigo-50/35'
              : 'border-slate-200 bg-white';

            const canDelete =
              ev.type !== 'period' || getPeriodEventsForProfile(activeProfile).length > 4;

            return (
              <div
                key={ev.id}
                className={`rounded-2xl border p-3.5 sm:p-4 transition-colors ${rowTone}`}
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                  {/* Event Icon + Editable Event Name */}
                  <div className="lg:col-span-4 flex items-center gap-3 min-w-0">
                    <span
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${iconStyle}`}
                    >
                      {ev.type === 'prayer' ? (
                        <Sun className="w-5 h-5" />
                      ) : ev.type === 'break' ? (
                        <Coffee className="w-5 h-5" />
                      ) : (
                        <BookOpen className="w-5 h-5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-extrabold text-slate-500">
                        {ev.type === 'prayer'
                          ? isOr
                            ? 'ପ୍ରାର୍ଥନା / ସଭା'
                            : 'Assembly / Prayer'
                          : ev.type === 'break'
                          ? isOr
                            ? 'ବିରତି / ମଧ୍ୟାହ୍ନ ଭୋଜନ'
                            : 'Recess / Lunch Break'
                          : `${isOr ? 'ଶିକ୍ଷାଦାନ ପିରିୟଡ୍' : 'Teaching Period'} · P${ev.periodNumber ?? ''}`}
                      </p>
                      <input
                        type="text"
                        aria-label={`Label for ${ev.label}`}
                        value={ev.label}
                        onChange={(e) => handleUpdateEvent(idx, { label: e.target.value }, false)}
                        className="w-full bg-transparent text-sm sm:text-base font-extrabold text-slate-950 focus:outline-none focus:bg-white focus:px-2 focus:rounded-lg border border-transparent focus:border-slate-300 py-0.5"
                      />
                    </div>
                  </div>

                  {/* Interactive Start & End Time Pickers */}
                  <div className="lg:col-span-4 grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        {isOr ? 'ଆରମ୍ଭ ସମୟ' : 'Start Time'}
                      </label>
                      <input
                        type="time"
                        aria-label={`${ev.label} start time`}
                        value={ev.startTime}
                        onChange={(e) => {
                          if (!e.target.value) return;
                          const nextStartMin = parseTimeToMinutes(e.target.value);
                          const keepDur = Math.max(5, duration > 0 ? duration : 35);
                          handleUpdateEvent(
                            idx,
                            {
                              startTime: e.target.value,
                              endTime: autoCascade
                                ? formatMinutesToHHMM(nextStartMin + keepDur)
                                : ev.endTime,
                            },
                            true
                          );
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-extrabold font-mono-tabular text-slate-950 min-h-[44px] cursor-pointer"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        {isOr ? 'ଶେଷ ସମୟ' : 'End Time'}
                      </label>
                      <input
                        type="time"
                        aria-label={`${ev.label} end time`}
                        value={ev.endTime}
                        onChange={(e) => {
                          if (!e.target.value) return;
                          handleUpdateEvent(idx, { endTime: e.target.value }, true);
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-extrabold font-mono-tabular text-slate-950 min-h-[44px] cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Duration Stepper + Reorder & Delete Actions */}
                  <div className="lg:col-span-4 flex flex-wrap items-center justify-between lg:justify-end gap-2">
                    <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                      <button
                        type="button"
                        onClick={() => handleAdjustDuration(idx, -5)}
                        aria-label="Decrease 5 minutes"
                        className="app-tactile w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-800 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span
                        className={`px-2 text-xs font-extrabold font-mono-tabular whitespace-nowrap ${
                          duration <= 0 ? 'text-red-700' : 'text-slate-900'
                        }`}
                      >
                        {duration > 0 ? `${duration}m` : 'Invalid'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAdjustDuration(idx, 5)}
                        aria-label="Increase 5 minutes"
                        className="app-tactile w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-800 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveEvent(idx, -1)}
                        aria-label="Move up"
                        className="app-tactile w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === activeProfile.events.length - 1}
                        onClick={() => handleMoveEvent(idx, 1)}
                        aria-label="Move down"
                        className="app-tactile w-10 h-10 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!canDelete}
                        onClick={() => handleRemoveEvent(idx)}
                        aria-label="Remove event"
                        className="app-tactile w-10 h-10 rounded-xl border border-red-200 bg-white text-red-700 hover:bg-red-50 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {hasOverlap && (
                  <p className="text-xs font-bold text-red-700 mt-2">
                    {isOr
                      ? 'ଏହି ଆରମ୍ଭ ସମୟ ପୂର୍ବ ଇଭେଣ୍ଟର ଶେଷ ସମୟ ସହ ଓଭରଲାପ୍ କରୁଛି।'
                      : 'Start time overlaps the previous bell slot.'}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Quick Add Event Action Bar */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-200">
          <button
            type="button"
            disabled={getPeriodEventsForProfile(activeProfile).length >= 9}
            onClick={() => handleAddEvent('period')}
            className="app-tactile inline-flex items-center gap-2 rounded-2xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-45 text-white px-4 py-3 text-sm font-extrabold cursor-pointer min-h-[46px]"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>
              {isOr
                ? `ପିରିୟଡ୍ ଯୋଡ଼ନ୍ତୁ (P${getPeriodEventsForProfile(activeProfile).length + 1})`
                : `Add Period (P${getPeriodEventsForProfile(activeProfile).length + 1})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleAddEvent('break')}
            className="app-tactile inline-flex items-center gap-2 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white px-4 py-3 text-sm font-extrabold cursor-pointer min-h-[46px]"
          >
            <Coffee className="w-4 h-4 shrink-0" />
            <span>{isOr ? '+ ବିରତି / ମଧ୍ୟାହ୍ନ ଭୋଜନ' : '+ Add Recess / Lunch'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleAddEvent('prayer')}
            className="app-tactile inline-flex items-center gap-2 rounded-2xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-950 px-4 py-3 text-sm font-extrabold cursor-pointer min-h-[46px]"
          >
            <Clock className="w-4 h-4 shrink-0" />
            <span>{isOr ? '+ ପ୍ରାର୍ଥନା / ସଭା' : '+ Add Morning Prayer'}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
