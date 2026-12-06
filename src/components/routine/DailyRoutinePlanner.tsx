import { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Circle,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
  Undo2,
  Volume2,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  buildTemplateAgendas,
  formatHHMM12,
  inferTimeSlotFromHHMM,
  playAgendaAlertChime,
  resetRoutineForTomorrow,
  ROUTINE_TEMPLATES,
  ROUTINE_TIME_SLOTS,
  type AgendaItem,
  type RoutineTemplateId,
  type RoutineTimeSlot,
  type TaskPriority,
} from '../../utils/routineEngine';
import { speakText } from '../../utils/speech';

interface DailyRoutinePlannerProps {
  lang: Language;
  agendas: AgendaItem[];
  onChangeAgendas: (updater: (prev: AgendaItem[]) => AgendaItem[]) => void;
  notifPerm: string;
  onRequestNotifPermission: () => Promise<void>;
}

const PRIORITY_META: Record<
  TaskPriority,
  { en: string; or: string; textClass: string }
> = {
  high: { en: 'High Priority', or: 'ଉଚ୍ଚ ପ୍ରାଥମିକତା', textClass: 'text-red-700 font-semibold' },
  medium: { en: 'Medium', or: 'ମଧ୍ୟମ', textClass: 'text-amber-700 font-semibold' },
  low: { en: 'Low', or: 'ସାଧାରଣ', textClass: 'text-slate-500 font-medium' },
};

export function DailyRoutinePlanner({
  lang,
  agendas,
  onChangeAgendas,
  notifPerm,
  onRequestNotifPermission,
}: DailyRoutinePlannerProps) {
  const isOr = lang === 'or';

  // Quick-add form state
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('07:30');
  const [timeSlot, setTimeSlot] = useState<RoutineTimeSlot>('morning');
  const [priority, setPriority] = useState<TaskPriority>('high');
  const [recurring, setRecurring] = useState(true);
  const [alertEnabled, setAlertEnabled] = useState(true);

  // Template / Reset feedback & Undo snapshot
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<AgendaItem[] | null>(null);
  const [activeTemplateId, setActiveTemplateId] = useState<RoutineTemplateId | null>(null);

  const stats = useMemo(() => {
    const total = agendas.length;
    const completed = agendas.filter((a) => a.completed).length;
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    const armedReminders = agendas.filter((a) => !a.completed && a.alertEnabled).length;
    const dailyHabits = agendas.filter((a) => a.recurring).length;
    return { total, completed, pct, armedReminders, dailyHabits };
  }, [agendas]);

  const groupedBySlot = useMemo(() => {
    const map: Record<RoutineTimeSlot, AgendaItem[]> = {
      morning: [],
      work: [],
      study: [],
      evening: [],
    };
    const sorted = [...agendas].sort((a, b) => a.time.localeCompare(b.time));
    for (const item of sorted) {
      const slot = item.timeSlot || inferTimeSlotFromHHMM(item.time);
      map[slot].push(item);
    }
    return map;
  }, [agendas]);

  const handleTimeInputChange = (nextTime: string) => {
    setTime(nextTime);
    setTimeSlot(inferTimeSlotFromHHMM(nextTime));
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const newItem: AgendaItem = {
      id: `ag-${Date.now()}`,
      title: cleanTitle,
      time,
      timeSlot,
      priority,
      recurring,
      category:
        timeSlot === 'study'
          ? 'learning'
          : timeSlot === 'evening'
          ? 'family'
          : timeSlot === 'morning'
          ? 'health'
          : 'main',
      isMainAgenda: priority === 'high',
      alertEnabled,
      completed: false,
    };

    onChangeAgendas((prev) => [...prev, newItem].sort((a, b) => a.time.localeCompare(b.time)));
    setTitle('');
    setUndoSnapshot(null);

    if (alertEnabled && notifPerm === 'default') {
      await onRequestNotifPermission();
    }
  };

  const handleApplyTemplate = (templateId: RoutineTemplateId) => {
    setUndoSnapshot(agendas);
    setActiveTemplateId(templateId);
    const next = buildTemplateAgendas(templateId, lang);
    onChangeAgendas(() => next);
    const tpl = ROUTINE_TEMPLATES.find((t) => t.id === templateId);
    setFeedbackMsg(
      isOr
        ? `“${tpl?.nameOr}” ଟେମ୍ପଲେଟ୍ ଲୋଡ୍ ହୋଇଛି — ଯେକୌଣସି ସମୟ ସିଧା ବଦଳାଇ ପାରିବେ।`
        : `Loaded "${tpl?.nameEn}" schedule — click any time to customize.`
    );
  };

  const handleResetForTomorrow = () => {
    setUndoSnapshot(agendas);
    const { nextItems, carriedHabitsCount, clearedOneOffCount } = resetRoutineForTomorrow(agendas);
    onChangeAgendas(() => nextItems);
    setFeedbackMsg(
      isOr
        ? `ଆସନ୍ତାକାଲି ପାଇଁ ପ୍ରସ୍ତୁତ: ${carriedHabitsCount}ଟି ଦୈନିକ ଅଭ୍ୟାସ ଆଗକୁ ନିଆଗଲା${
            clearedOneOffCount > 0 ? ` ଏବଂ ${clearedOneOffCount}ଟି ସମ୍ପୂର୍ଣ୍ଣ କାର୍ଯ୍ୟ ସଫା ହେଲା` : ''
          }।`
        : `Ready for tomorrow: ${carriedHabitsCount} recurring daily habit${
            carriedHabitsCount === 1 ? '' : 's'
          } carried forward${
            clearedOneOffCount > 0 ? ` and ${clearedOneOffCount} completed one-off task cleared` : ''
          }.`
    );
  };

  const handleUndo = () => {
    if (!undoSnapshot) return;
    onChangeAgendas(() => undoSnapshot);
    setUndoSnapshot(null);
    setFeedbackMsg(null);
  };

  const handleToggleBell = async (item: AgendaItem) => {
    const nextEnabled = !item.alertEnabled;
    onChangeAgendas((prev) =>
      prev.map((a) => (a.id === item.id ? { ...a, alertEnabled: nextEnabled } : a))
    );
    if (nextEnabled) {
      playAgendaAlertChime();
      if (notifPerm === 'default') {
        await onRequestNotifPermission();
      }
    }
  };

  // SVG Ring math
  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (stats.pct / 100) * ringCircumference;

  return (
    <div className="space-y-5">
      {/* 1. DAILY PROGRESS % RING + RESET FOR TOMORROW + TEMPLATES */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          {/* Progress Ring & Live Metrics */}
          <div className="flex items-center gap-4">
            <div className="relative w-20 h-20 shrink-0" aria-label={`Daily progress ${stats.pct}%`}>
              <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                <circle
                  cx="40"
                  cy="40"
                  r={ringRadius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="7"
                />
                <circle
                  cx="40"
                  cy="40"
                  r={ringRadius}
                  fill="none"
                  stroke="#065f46"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-[stroke-dashoffset] duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-lg font-bold text-slate-950 font-mono-tabular">
                  {stats.pct}%
                </span>
              </div>
            </div>

            <div className="space-y-1 min-w-0">
              <h2 className="text-lg font-bold tracking-tight text-slate-950">
                {isOr ? 'ଆଜିର ସ୍ମାର୍ଟ ଦୈନିକ ରୁଟିନ୍' : 'Smart Daily Routine'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 font-mono-tabular">
                <strong className="text-slate-950">
                  {stats.completed}/{stats.total}
                </strong>{' '}
                {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ' : 'done'}
                <span aria-hidden="true"> · </span>
                <span>
                  {stats.armedReminders} {isOr ? 'ସକ୍ରିୟ ଆଲର୍ଟ' : 'active reminders'}
                </span>
                <span aria-hidden="true"> · </span>
                <span>
                  {stats.dailyHabits} {isOr ? 'ଦୈନିକ ଅଭ୍ୟାସ' : 'daily habits'}
                </span>
              </p>
              <p className="text-xs text-slate-500">
                {notifPerm === 'granted'
                  ? isOr
                    ? 'ବ୍ରାଉଜର୍ ନୋଟିଫିକେସନ୍ ଓ ଘଣ୍ଟି ଆଲର୍ଟ ସକ୍ରିୟ ଅଛି।'
                    : 'Browser notifications & chime alerts are active.'
                  : notifPerm === 'denied'
                  ? isOr
                    ? 'ବ୍ରାଉଜର୍ ନୋଟିଫିକେସନ୍ ବନ୍ଦ ଅଛି (ଇନ୍-ଆପ୍ ଘଣ୍ଟି ଆଲର୍ଟ ଚାଲିବ)।'
                    : 'Browser popups blocked — in-app chime & voice alerts remain active.'
                  : isOr
                  ? 'ଯେକୌଣସି କାର୍ଯ୍ୟର ଘଣ୍ଟି ଅନ୍ କଲେ ସମୟରେ ନୋଟିଫିକେସନ୍ ଆସିବ।'
                  : 'Toggle any task bell to get a browser notification + chime on time.'}
              </p>
            </div>
          </div>

          {/* Primary Action: Reset for Tomorrow */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetForTomorrow}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
            >
              <RotateCcw className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>{isOr ? 'ଆସନ୍ତାକାଲି ପାଇଁ ରିସେଟ୍' : 'Reset for Tomorrow'}</span>
            </button>
          </div>
        </div>

        {/* One-Click Routine Templates */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              {isOr ? 'ଏକ-କ୍ଲିକ୍ ରୁଟିନ୍ ଟେମ୍ପଲେଟ୍:' : 'One-Click Routine Templates:'}
            </p>
            <p className="text-xs text-slate-500 hidden sm:block">
              {isOr ? 'ଲୋଡ୍ ପରେ ସମୟ ନିଜ ଇଚ୍ଛାରେ ବଦଳାନ୍ତୁ' : 'Tap to populate & customize times'}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {ROUTINE_TEMPLATES.map((tpl) => {
              const selected = activeTemplateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleApplyTemplate(tpl.id)}
                  className={`text-left rounded-xl border px-3.5 py-3 transition-colors cursor-pointer min-h-[58px] ${
                    selected
                      ? 'border-emerald-700 bg-emerald-50/60 text-slate-950'
                      : 'border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300 text-slate-900'
                  }`}
                >
                  <p className="text-xs sm:text-sm font-bold leading-snug">
                    {isOr ? tpl.nameOr : tpl.nameEn}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                    {isOr ? tpl.summaryOr : tpl.summaryEn}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Status Feedback + Undo */}
        {feedbackMsg && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium text-emerald-950">
            <span>{feedbackMsg}</span>
            {undoSnapshot && (
              <button
                type="button"
                onClick={handleUndo}
                className="inline-flex items-center gap-1 font-bold text-emerald-900 hover:underline cursor-pointer shrink-0"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>{isOr ? 'ପୂର୍ବବତ୍ କରନ୍ତୁ' : 'Undo'}</span>
              </button>
            )}
          </div>
        )}

        {/* Quick-Add Task Bar */}
        <form
          onSubmit={handleQuickAdd}
          className="pt-4 border-t border-slate-200 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                isOr
                  ? 'ନୂଆ କାର୍ଯ୍ୟ ଲେଖନ୍ତୁ (ଯଥା: ସକାଳ ଗଣିତ ଅଭ୍ୟାସ, ବିଦ୍ୟାଳୟ ପ୍ରସ୍ତୁତି)...'
                  : 'Quick-add a task (e.g., Lesson prep, Evening tuition, Medicine)...'
              }
              className="sm:col-span-6 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[44px]"
            />
            <input
              type="time"
              required
              value={time}
              onChange={(e) => handleTimeInputChange(e.target.value)}
              aria-label={isOr ? 'କାର୍ଯ୍ୟ ସମୟ' : 'Task time'}
              className="sm:col-span-3 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono-tabular font-bold text-slate-950 min-h-[44px]"
            />
            <select
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value as RoutineTimeSlot)}
              aria-label={isOr ? 'ସମୟ ବିଭାଗ' : 'Time slot'}
              className="sm:col-span-3 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm text-slate-950 min-h-[44px]"
            >
              {ROUTINE_TIME_SLOTS.map((slot) => (
                <option key={slot.id} value={slot.id}>
                  {isOr ? slot.labelOr : slot.labelEn}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                aria-label={isOr ? 'ପ୍ରାଥମିକତା' : 'Task priority'}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 min-h-[36px]"
              >
                <option value="high">{isOr ? 'ଉଚ୍ଚ ପ୍ରାଥମିକତା' : 'High Priority'}</option>
                <option value="medium">{isOr ? 'ମଧ୍ୟମ ପ୍ରାଥମିକତା' : 'Medium Priority'}</option>
                <option value="low">{isOr ? 'ସାଧାରଣ' : 'Low Priority'}</option>
              </select>

              <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={recurring}
                  onChange={(e) => setRecurring(e.target.checked)}
                  className="h-4 w-4 accent-emerald-800"
                />
                <span>{isOr ? 'ପ୍ରତିଦିନର ଅଭ୍ୟାସ' : 'Daily Habit'}</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={alertEnabled}
                  onChange={(e) => setAlertEnabled(e.target.checked)}
                  className="h-4 w-4 accent-emerald-800"
                />
                <span>{isOr ? 'ଘଣ୍ଟି ଆଲର୍ଟ' : 'Reminder Bell'}</span>
              </label>
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-800 text-white px-4 py-2 text-xs sm:text-sm font-semibold hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'କାର୍ଯ୍ୟ ଯୋଡ଼ନ୍ତୁ' : 'Add Task'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* 2. TIME-BLOCKED DAILY PLANNER (4 PRACTICAL TIME SLOTS) */}
      <section className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-200 overflow-hidden">
        {ROUTINE_TIME_SLOTS.map((slot) => {
          const slotTasks = groupedBySlot[slot.id];
          const slotDone = slotTasks.filter((t) => t.completed).length;

          return (
            <div key={slot.id} className="p-5 sm:p-6 space-y-3">
              {/* Slot Heading Row */}
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <h3 className="text-sm sm:text-base font-bold text-slate-950">
                    {isOr ? slot.labelOr : slot.labelEn}
                  </h3>
                  <span className="text-xs text-slate-500 font-mono-tabular">
                    {isOr ? slot.rangeOr : slot.rangeEn}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-xs font-mono-tabular text-slate-500">
                  <span>
                    {slotDone}/{slotTasks.length} {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ' : 'done'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTimeSlot(slot.id);
                      setTime(slot.defaultTime);
                    }}
                    className="font-semibold text-emerald-800 hover:underline cursor-pointer"
                  >
                    + {isOr ? 'ଯୋଡ଼ନ୍ତୁ' : 'Add'}
                  </button>
                </div>
              </div>

              {/* Tasks Inside Time Block */}
              {slotTasks.length > 0 ? (
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {slotTasks.map((item) => {
                    const pMeta = PRIORITY_META[item.priority || 'medium'];
                    return (
                      <div
                        key={item.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              onChangeAgendas((prev) =>
                                prev.map((a) =>
                                  a.id === item.id ? { ...a, completed: !a.completed } : a
                                )
                              )
                            }
                            aria-label={`Mark "${item.title}" ${
                              item.completed ? 'incomplete' : 'complete'
                            }`}
                            className="inline-flex items-center justify-center w-9 h-9 -ml-1.5 rounded-lg text-emerald-800 hover:bg-emerald-50 cursor-pointer shrink-0"
                          >
                            {item.completed ? (
                              <CheckCircle2 className="w-5 h-5" />
                            ) : (
                              <Circle className="w-5 h-5 text-slate-400" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                              <input
                                type="time"
                                value={item.time}
                                aria-label={`Edit time for ${item.title}`}
                                onChange={(e) => {
                                  const nextT = e.target.value;
                                  if (!nextT) return;
                                  onChangeAgendas((prev) =>
                                    prev
                                      .map((a) =>
                                        a.id === item.id
                                          ? {
                                              ...a,
                                              time: nextT,
                                              timeSlot: inferTimeSlotFromHHMM(nextT),
                                            }
                                          : a
                                      )
                                      .sort((a, b) => a.time.localeCompare(b.time))
                                  );
                                }}
                                className="font-mono-tabular font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-emerald-700 outline-none cursor-pointer"
                              />
                              <span aria-hidden="true">·</span>
                              <span className={pMeta.textClass}>
                                {isOr ? pMeta.or : pMeta.en}
                              </span>
                              {item.recurring && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 text-slate-600">
                                    <Repeat className="w-3 h-3" />
                                    <span>{isOr ? 'ଦୈନିକ' : 'Daily Habit'}</span>
                                  </span>
                                </>
                              )}
                            </div>

                            <p
                              className={`text-sm sm:text-[15px] font-semibold leading-snug ${
                                item.completed ? 'line-through text-slate-400' : 'text-slate-950'
                              }`}
                            >
                              {item.title}
                            </p>

                            {item.notes && (
                              <p className="text-xs text-slate-500">{item.notes}</p>
                            )}
                          </div>
                        </div>

                        {/* Task Action Controls: Reminder Bell, Test Chime, Delete */}
                        <div className="flex items-center gap-1.5 pl-9 sm:pl-0 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleBell(item)}
                            title={
                              item.alertEnabled
                                ? isOr
                                  ? 'ଆଲର୍ଟ ବନ୍ଦ କରନ୍ତୁ'
                                  : 'Reminder Bell ON — click to mute'
                                : isOr
                                ? 'ଆଲର୍ଟ ଚାଲୁ କରନ୍ତୁ'
                                : 'Reminder Bell OFF — click to enable'
                            }
                            aria-pressed={item.alertEnabled}
                            className={`inline-flex items-center gap-1 px-2.5 h-9 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              item.alertEnabled
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                                : 'border-slate-200 bg-white text-slate-400 hover:text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {item.alertEnabled ? (
                              <Bell className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <BellOff className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span className="hidden md:inline">
                              {item.alertEnabled
                                ? isOr
                                  ? 'ଅନ୍'
                                  : 'Alert'
                                : isOr
                                ? 'ବନ୍ଦ'
                                : 'Muted'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              playAgendaAlertChime();
                              window.setTimeout(() => {
                                speakText(
                                  isOr
                                    ? `କାର୍ଯ୍ୟ ସ୍ମାରକ: ${item.title}। ସମୟ ${formatHHMM12(item.time)}।`
                                    : `Routine reminder: ${item.title}, scheduled at ${formatHHMM12(item.time)}.`,
                                  lang
                                );
                              }, 450);
                            }}
                            title={isOr ? 'ଆଲର୍ଟ ପରୀକ୍ଷା କରନ୍ତୁ' : 'Test chime & voice reminder'}
                            aria-label={`Test alert for ${item.title}`}
                            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer shrink-0"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onChangeAgendas((prev) => prev.filter((a) => a.id !== item.id))
                            }
                            aria-label={`Delete ${item.title}`}
                            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-red-600 hover:bg-red-50 hover:border-red-200 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400 pt-1">
                  {isOr
                    ? 'ଏହି ସମୟ ବିଭାଗରେ କୌଣସି କାର୍ଯ୍ୟ ନାହିଁ — ଉପରୁ ଯୋଡ଼ନ୍ତୁ କିମ୍ବା ଟେମ୍ପଲେଟ୍ ବାଛନ୍ତୁ।'
                    : 'No tasks scheduled in this block yet.'}
                </p>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
