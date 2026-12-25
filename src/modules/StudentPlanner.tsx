import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  BookOpen,
  Calendar,
  Check,
  Clock,
  Coffee,
  GraduationCap,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { Language } from '../types';
import { ReadAloudButton } from '../components/ReadAloudButton';
import {
  ConcentrationModePanel,
  type ConcentrationToolShortcut,
} from '../components/learner/ConcentrationModePanel';
import {
  daysBetweenDateKeys,
  formatTime12Hour,
  getLocalDateKey,
  getLocalTimeHHMM,
  getNotificationPermissionState,
  isConcentrationModeActive,
  loadPlannerTasks,
  loadPomodoroStats,
  playStudyChime,
  requestBrowserNotificationPermission,
  savePlannerTasks,
  savePomodoroStats,
  sendBrowserNotification,
  type PlannerTask,
  type PomodoroStats,
  type TaskCategory,
  type TaskPriority,
} from '../utils/plannerStorage';

interface StudentPlannerProps {
  lang: Language;
  onOpenTool?: (toolId: ConcentrationToolShortcut['id']) => void;
}

type FilterView = 'today' | 'exams' | 'all' | 'completed';
type TimerMode = 'study' | 'break';

const STUDY_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;

const SUBJECT_OPTIONS = [
  { id: 'Science', en: 'Science', or: 'ବିଜ୍ଞାନ' },
  { id: 'Mathematics', en: 'Mathematics', or: 'ଗଣିତ' },
  { id: 'English', en: 'English', or: 'ଇଂରାଜୀ' },
  { id: 'Odia', en: 'Odia', or: 'ଓଡ଼ିଆ' },
  { id: 'Social Studies', en: 'Social Studies', or: 'ସାମାଜିକ ବିଜ୍ଞାନ' },
  { id: 'Geography', en: 'Geography', or: 'ଭୂଗୋଳ' },
  { id: 'Computer', en: 'Computer', or: 'କମ୍ପ୍ୟୁଟର' },
  { id: 'General', en: 'General Study', or: 'ସାଧାରଣ ଅଧ୍ୟୟନ' },
];

const COPY = {
  en: {
    heading: 'Student Daily Planner & Reminder',
    subtitle:
      'Plan study tasks, homework, revision slots, and exam dates with built-in 25/5 Pomodoro timer and scheduled chime reminders. Works 100% offline.',
    progressTitle: "Today's Completion Progress",
    tasksDone: 'tasks completed today',
    upcomingExams: 'Upcoming Exams',
    focusSessions: 'Focus Sessions Today',
    minutesFocused: 'min focused',
    enableAlerts: 'Enable Browser Alerts',
    alertsEnabled: 'Browser Alerts On',
    alertsBlocked: 'Browser Alerts Blocked (Chime Active)',
    alertsUnsupported: 'In-App Audio Chime Active',
    testChime: 'Test Chime',
    addTaskTitle: 'Add Study Task, Revision, or Exam Date',
    taskNameLabel: 'Task / Topic Name',
    taskNamePlaceholder: 'e.g., Revise Photosynthesis & draw diagram',
    subjectLabel: 'Subject',
    categoryLabel: 'Type',
    priorityLabel: 'Priority',
    dateLabel: 'Target Date',
    timeLabel: 'Target Time',
    remindLabel: 'Play chime & alert when time arrives',
    addBtn: 'Add to Planner',
    catStudy: 'Study Task',
    catHomework: 'Homework',
    catRevision: 'Revision Slot',
    catExam: 'Exam Date',
    prioHigh: 'High Priority',
    prioMedium: 'Medium Priority',
    prioLow: 'Low Priority',
    filterToday: 'Today',
    filterExams: 'Exam Dates',
    filterAll: 'All Tasks',
    filterCompleted: 'Completed',
    emptyToday: 'No tasks scheduled for today yet. Add your first study goal above.',
    emptyExams: 'No upcoming exam dates added yet. Select "Exam Date" above to track countdowns.',
    emptyAll: 'Your planner is empty. Add study tasks, homework, or exam dates above.',
    emptyCompleted: 'Complete tasks on your list to see them checked off here.',
    todayTag: 'Today',
    tomorrowTag: 'Tomorrow',
    overdueTag: 'Past Due',
    inDays: (n: number) => `In ${n} days`,
    toggleReminderOn: 'Reminder active',
    toggleReminderOff: 'Reminder muted',
    deleteTask: 'Delete task',
    pomodoroHeading: 'Pomodoro Study Timer',
    modeStudy: 'Study · 25 min',
    modeBreak: 'Break · 5 min',
    focusTaskLabel: 'Focusing On (Optional)',
    focusTaskNone: 'General Focused Study',
    startTimer: 'Start Timer',
    pauseTimer: 'Pause',
    resumeTimer: 'Resume',
    resetTimer: 'Reset',
    studyCompleteTitle: '25-Minute Study Session Complete!',
    studyCompleteBody: 'Great discipline. Take a 5-minute break to rest your eyes and hydrate.',
    breakCompleteTitle: '5-Minute Break Complete!',
    breakCompleteBody: 'Ready to begin your next focused 25-minute study session.',
    reminderBannerLabel: 'Scheduled Study Reminder',
    startFocusNow: 'Start 25m Timer',
    dismiss: 'Dismiss',
    clearCompleted: 'Clear Completed',
    offlineNote: 'Saved automatically on this device — works 100% offline.',
    readSummaryEmpty: 'You have no study tasks scheduled for today yet.',
  },
  or: {
    heading: 'ଛାତ୍ର ଦୈନିକ ଯୋଜନା ଓ ସ୍ମାରକ',
    subtitle:
      'ଅଧ୍ୟୟନ କାର୍ଯ୍ୟ, ଗୃହକାର୍ଯ୍ୟ, ପୁନରାବୃତ୍ତି ସମୟ ଓ ପରୀକ୍ଷା ତାରିଖ ଯୋଜନା କରନ୍ତୁ। ୨୫/୫ ପୋମୋଡୋରୋ ଟାଇମର୍ ଓ ଘଣ୍ଟି ସ୍ମାରକ ସହ ୧୦୦% ଅଫଲାଇନ୍ କାମ କରେ।',
    progressTitle: 'ଆଜିର କାର୍ଯ୍ୟ ସମ୍ପୂର୍ଣ୍ଣତା',
    tasksDone: 'କାର୍ଯ୍ୟ ଆଜି ଶେଷ ହୋଇଛି',
    upcomingExams: 'ଆଗାମୀ ପରୀକ୍ଷା',
    focusSessions: 'ଆଜିର ଏକାଗ୍ର ଅଧ୍ୟୟନ',
    minutesFocused: 'ମିନିଟ୍ ଅଧ୍ୟୟନ',
    enableAlerts: 'ବ୍ରାଉଜର୍ ଆଲର୍ଟ ଚାଲୁ କରନ୍ତୁ',
    alertsEnabled: 'ବ୍ରାଉଜର୍ ଆଲର୍ଟ ଚାଲୁ ଅଛି',
    alertsBlocked: 'ବ୍ରାଉଜର୍ ଆଲର୍ଟ ବନ୍ଦ (ଘଣ୍ଟି ଚାଲୁ ଅଛି)',
    alertsUnsupported: 'ଆପ୍ ଘଣ୍ଟି ସ୍ମାରକ ଚାଲୁ ଅଛି',
    testChime: 'ଘଣ୍ଟି ପରୀକ୍ଷା',
    addTaskTitle: 'ନୂତନ ଅଧ୍ୟୟନ, ପୁନରାବୃତ୍ତି କିମ୍ବା ପରୀକ୍ଷା ଯୋଡ଼ନ୍ତୁ',
    taskNameLabel: 'କାର୍ଯ୍ୟ / ବିଷୟବସ୍ତୁ',
    taskNamePlaceholder: 'ଉଦାହରଣ: ଆଲୋକଶ୍ଳେଷଣ ଅଧ୍ୟାୟ ପୁନରାବୃତ୍ତି କରନ୍ତୁ',
    subjectLabel: 'ବିଷୟ',
    categoryLabel: 'ପ୍ରକାର',
    priorityLabel: 'ପ୍ରାଥମିକତା',
    dateLabel: 'ଲକ୍ଷ୍ୟ ତାରିଖ',
    timeLabel: 'ଲକ୍ଷ୍ୟ ସମୟ',
    remindLabel: 'ସମୟ ହେଲେ ଘଣ୍ଟି ଓ ସୂଚନା ଦିଅନ୍ତୁ',
    addBtn: 'ଯୋଜନାରେ ଯୋଡ଼ନ୍ତୁ',
    catStudy: 'ଅଧ୍ୟୟନ କାର୍ଯ୍ୟ',
    catHomework: 'ଗୃହକାର୍ଯ୍ୟ',
    catRevision: 'ପୁନରାବୃତ୍ତି',
    catExam: 'ପରୀକ୍ଷା ତାରିଖ',
    prioHigh: 'ଉଚ୍ଚ ପ୍ରାଥମିକତା',
    prioMedium: 'ମଧ୍ୟମ ପ୍ରାଥମିକତା',
    prioLow: 'ସାଧାରଣ ପ୍ରାଥମିକତା',
    filterToday: 'ଆଜି',
    filterExams: 'ପରୀକ୍ଷା ତାରିଖ',
    filterAll: 'ସମସ୍ତ କାର୍ଯ୍ୟ',
    filterCompleted: 'ସମ୍ପୂର୍ଣ୍ଣ',
    emptyToday: 'ଆଜି ପାଇଁ କୌଣସି କାର୍ଯ୍ୟ ନାହିଁ। ଉପରେ ନୂତନ ଅଧ୍ୟୟନ ଲକ୍ଷ୍ୟ ଯୋଡ଼ନ୍ତୁ।',
    emptyExams: 'କୌଣସି ଆଗାମୀ ପରୀକ୍ଷା ଯୋଡ଼ା ହୋଇନାହିଁ। ଉପରେ "ପରୀକ୍ଷା ତାରିଖ" ବାଛି ଯୋଡ଼ନ୍ତୁ।',
    emptyAll: 'ଆପଣଙ୍କ ଯୋଜନା ତାଲିକା ଖାଲି ଅଛି। ଉପରେ କାର୍ଯ୍ୟ ଯୋଡ଼ନ୍ତୁ।',
    emptyCompleted: 'କାର୍ଯ୍ୟ ଶେଷ କରି ଚିହ୍ନ ଦେଲେ ଏଠାରେ ଦେଖାଯିବ।',
    todayTag: 'ଆଜି',
    tomorrowTag: 'ଆସନ୍ତାକାଲି',
    overdueTag: 'ସମୟ ଅତିକ୍ରାନ୍ତ',
    inDays: (n: number) => `${n} ଦିନ ବାକି`,
    toggleReminderOn: 'ସ୍ମାରକ ଚାଲୁ ଅଛି',
    toggleReminderOff: 'ସ୍ମାରକ ବନ୍ଦ ଅଛି',
    deleteTask: 'କାର୍ଯ୍ୟ ହଟାନ୍ତୁ',
    pomodoroHeading: 'ପୋମୋଡୋରୋ ଅଧ୍ୟୟନ ଟାଇମର୍',
    modeStudy: 'ଅଧ୍ୟୟନ · ୨୫ ମି.',
    modeBreak: 'ବିରତି · ୫ ମି.',
    focusTaskLabel: 'ଏବେ କେଉଁ କାର୍ଯ୍ୟ କରୁଛନ୍ତି (ବୈକଳ୍ପିକ)',
    focusTaskNone: 'ସାଧାରଣ ଏକାଗ୍ର ଅଧ୍ୟୟନ',
    startTimer: 'ଟାଇମର୍ ଆରମ୍ଭ କରନ୍ତୁ',
    pauseTimer: 'ଅଟକାନ୍ତୁ',
    resumeTimer: 'ପୁଣି ଚଲାନ୍ତୁ',
    resetTimer: 'ପୁନଃସେଟ୍',
    studyCompleteTitle: '୨୫ ମିନିଟ୍ ଅଧ୍ୟୟନ ଶେଷ ହେଲା!',
    studyCompleteBody: 'ବହୁତ ଭଲ! ଏବେ ୫ ମିନିଟ୍ ବିରତି ନେଇ ଆଖିକୁ ବିଶ୍ରାମ ଦିଅନ୍ତୁ ଓ ପାଣି ପିଅନ୍ତୁ।',
    breakCompleteTitle: '୫ ମିନିଟ୍ ବିରତି ଶେଷ ହେଲା!',
    breakCompleteBody: 'ଆଗାମୀ ୨୫ ମିନିଟ୍ ଏକାଗ୍ର ଅଧ୍ୟୟନ ପାଇଁ ପ୍ରସ୍ତୁତ ହୁଅନ୍ତୁ।',
    reminderBannerLabel: 'ନିର୍ଦ୍ଧାରିତ ଅଧ୍ୟୟନ ସ୍ମାରକ',
    startFocusNow: '୨୫ ମି. ଟାଇମର୍ ଆରମ୍ଭ',
    dismiss: 'ବନ୍ଦ କରନ୍ତୁ',
    clearCompleted: 'ସମ୍ପୂର୍ଣ୍ଣ ହଟାନ୍ତୁ',
    offlineNote: 'ଏହି ଡିଭାଇସ୍‌ରେ ଆପେ ସଂରକ୍ଷିତ ହୁଏ — ୧୦୦% ଅଫଲାଇନ୍ କାମ କରେ।',
    readSummaryEmpty: 'ଆଜି ପାଇଁ ଆପଣଙ୍କର କୌଣସି ଅଧ୍ୟୟନ କାର୍ଯ୍ୟ ଯୋଡ଼ା ହୋଇନାହିଁ।',
  },
};

export function StudentPlanner({ lang, onOpenTool }: StudentPlannerProps) {
  const c = lang === 'or' ? COPY.or : COPY.en;
  const todayKey = getLocalDateKey();

  // Tasks & persistence
  const [tasks, setTasks] = useState<PlannerTask[]>(() => loadPlannerTasks());
  const [filterView, setFilterView] = useState<FilterView>('today');

  // New task form state
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Science');
  const [category, setCategory] = useState<TaskCategory>('study');
  const [priority, setPriority] = useState<TaskPriority>('high');
  const [targetDate, setTargetDate] = useState(todayKey);
  const [targetTime, setTargetTime] = useState('17:30');
  const [reminderEnabled, setReminderEnabled] = useState(true);

  // Notification & active alert banner state
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermissionState()
  );
  const [activeAlert, setActiveAlert] = useState<{
    title: string;
    body: string;
    taskId?: string;
  } | null>(null);
  const [queuedAlerts, setQueuedAlerts] = useState<
    Array<{ title: string; body: string; taskId?: string }>
  >([]);

  // Pomodoro timer state
  const [timerMode, setTimerMode] = useState<TimerMode>('study');
  const [secondsLeft, setSecondsLeft] = useState<number>(STUDY_SECONDS);
  const [timerRunning, setTimerRunning] = useState(false);
  const [focusTaskId, setFocusTaskId] = useState<string>('');
  const [pomodoroStats, setPomodoroStats] = useState<PomodoroStats>(() => loadPomodoroStats());

  const tasksRef = useRef<PlannerTask[]>(tasks);
  tasksRef.current = tasks;

  // Persist tasks to localStorage on every update
  useEffect(() => {
    savePlannerTasks(tasks);
  }, [tasks]);

  // Persist pomodoro stats
  useEffect(() => {
    savePomodoroStats(pomodoroStats);
  }, [pomodoroStats]);

  // Scheduled task reminder polling (runs every 10 seconds, 100% client-side offline)
  useEffect(() => {
    const checkReminders = () => {
      const nowDate = getLocalDateKey();
      const nowTime = getLocalTimeHHMM();
      const notifyKey = `${nowDate}T${nowTime}`;

      const dueTasks = tasksRef.current.filter(
        (task) =>
          !task.completed &&
          task.reminderEnabled &&
          task.targetDate === nowDate &&
          task.targetTime === nowTime &&
          task.lastNotifiedKey !== notifyKey
      );

      if (dueTasks.length === 0) return;

      const dueIds = new Set(dueTasks.map((t) => t.id));
      setTasks((prev) =>
        prev.map((t) => (dueIds.has(t.id) ? { ...t, lastNotifiedKey: notifyKey } : t))
      );

      const first = dueTasks[0];
      const alertTitle =
        lang === 'or'
          ? `ଅଧ୍ୟୟନ ସମୟ: ${first.title}`
          : `Time to Study: ${first.title}`;
      const alertBody =
        lang === 'or'
          ? `${first.subject} · ନିର୍ଦ୍ଧାରିତ ସମୟ ${formatTime12Hour(first.targetTime)}`
          : `${first.subject} · Scheduled for ${formatTime12Hour(first.targetTime)}`;

      // Automatically suppress chime/alerts during active Concentration Mode and queue them
      if (isConcentrationModeActive()) {
        setQueuedAlerts((prev) => [
          ...prev,
          { title: alertTitle, body: alertBody, taskId: first.id },
        ]);
        return;
      }

      playStudyChime('reminder');
      sendBrowserNotification(alertTitle, alertBody);
      setActiveAlert({
        title: alertTitle,
        body: alertBody,
        taskId: first.id,
      });
    };

    checkReminders();
    const interval = window.setInterval(checkReminders, 10000);
    return () => window.clearInterval(interval);
  }, [lang]);

  // Pomodoro countdown effect
  useEffect(() => {
    if (!timerRunning) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playStudyChime('pomodoro');

          if (timerMode === 'study') {
            const today = getLocalDateKey();
            setPomodoroStats((stats) => ({
              date: today,
              completedSessions: (stats.date === today ? stats.completedSessions : 0) + 1,
              focusedMinutes: (stats.date === today ? stats.focusedMinutes : 0) + 25,
            }));
            sendBrowserNotification(c.studyCompleteTitle, c.studyCompleteBody);
            setActiveAlert({
              title: c.studyCompleteTitle,
              body: c.studyCompleteBody,
            });
            setTimerMode('break');
            return BREAK_SECONDS;
          } else {
            sendBrowserNotification(c.breakCompleteTitle, c.breakCompleteBody);
            setActiveAlert({
              title: c.breakCompleteTitle,
              body: c.breakCompleteBody,
            });
            setTimerMode('study');
            return STUDY_SECONDS;
          }
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [timerRunning, timerMode, c.studyCompleteTitle, c.studyCompleteBody, c.breakCompleteTitle, c.breakCompleteBody]);

  // Metrics
  const todayTasks = useMemo(
    () => tasks.filter((t) => t.targetDate === todayKey),
    [tasks, todayKey]
  );
  const todayCompletedCount = useMemo(
    () => todayTasks.filter((t) => t.completed).length,
    [todayTasks]
  );
  const todayProgressPct =
    todayTasks.length === 0
      ? 0
      : Math.round((todayCompletedCount / todayTasks.length) * 100);

  const upcomingExamsCount = useMemo(
    () =>
      tasks.filter(
        (t) => t.category === 'exam' && !t.completed && t.targetDate >= todayKey
      ).length,
    [tasks, todayKey]
  );

  const pendingTasksForFocus = useMemo(
    () => tasks.filter((t) => !t.completed),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    const priorityRank: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };
    let list = tasks;
    if (filterView === 'today') {
      list = tasks.filter((t) => t.targetDate === todayKey);
    } else if (filterView === 'exams') {
      list = tasks.filter((t) => t.category === 'exam');
    } else if (filterView === 'completed') {
      list = tasks.filter((t) => t.completed);
    }

    return [...list].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.targetDate !== b.targetDate) return a.targetDate.localeCompare(b.targetDate);
      if (a.targetTime !== b.targetTime) return a.targetTime.localeCompare(b.targetTime);
      return priorityRank[a.priority] - priorityRank[b.priority];
    });
  }, [tasks, filterView, todayKey]);

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;

    const newTask: PlannerTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: trimmed,
      subject,
      category,
      priority,
      targetDate: targetDate || todayKey,
      targetTime: targetTime || '17:00',
      completed: false,
      reminderEnabled,
      createdAt: Date.now(),
    };

    setTasks((prev) => [newTask, ...prev]);
    setTitle('');

    // Auto-switch view if user added an exam or future-date task
    if (category === 'exam' && targetDate !== todayKey) {
      setFilterView('exams');
    } else if (targetDate === todayKey) {
      setFilterView('today');
    } else {
      setFilterView('all');
    }
  };

  const handleToggleComplete = (id: string) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  };

  const handleToggleReminder = (id: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, reminderEnabled: !t.reminderEnabled } : t
      )
    );
  };

  const handleDeleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    if (focusTaskId === id) setFocusTaskId('');
  };

  const handleClearCompleted = () => {
    setTasks((prev) => prev.filter((t) => !t.completed));
  };

  const handleRequestNotifications = async () => {
    const result = await requestBrowserNotificationPermission();
    setNotifPermission(result);
    if (result === 'granted') {
      playStudyChime('reminder');
      sendBrowserNotification(
        lang === 'or' ? 'ଅଧ୍ୟୟନ ସ୍ମାରକ ସକ୍ରିୟ ହେଲା' : 'Study Reminders Enabled',
        lang === 'or'
          ? 'ନିର୍ଦ୍ଧାରିତ ସମୟରେ ଆପଣଙ୍କୁ ସୂଚନା ଓ ଘଣ୍ଟି ଦିଆଯିବ।'
          : 'You will receive alerts and a chime when scheduled study times arrive.'
      );
    }
  };

  const switchTimerMode = (mode: TimerMode) => {
    setTimerRunning(false);
    setTimerMode(mode);
    setSecondsLeft(mode === 'study' ? STUDY_SECONDS : BREAK_SECONDS);
  };

  const resetTimer = () => {
    setTimerRunning(false);
    setSecondsLeft(timerMode === 'study' ? STUDY_SECONDS : BREAK_SECONDS);
  };

  const startPomodoroForTask = (taskId?: string) => {
    if (taskId) setFocusTaskId(taskId);
    setTimerMode('study');
    setSecondsLeft(STUDY_SECONDS);
    setTimerRunning(true);
    setActiveAlert(null);
  };

  const getSubjectLabel = (subjId: string) => {
    const found = SUBJECT_OPTIONS.find((s) => s.id === subjId);
    if (!found) return subjId;
    return lang === 'or' ? found.or : found.en;
  };

  const getCategoryLabel = (cat: TaskCategory) => {
    switch (cat) {
      case 'study':
        return c.catStudy;
      case 'homework':
        return c.catHomework;
      case 'revision':
        return c.catRevision;
      case 'exam':
        return c.catExam;
    }
  };

  const getPriorityStyle = (prio: TaskPriority) => {
    switch (prio) {
      case 'high':
        return { label: c.prioHigh, colorClass: 'text-red-700', dotClass: 'bg-red-600' };
      case 'medium':
        return { label: c.prioMedium, colorClass: 'text-amber-800', dotClass: 'bg-amber-600' };
      case 'low':
        return { label: c.prioLow, colorClass: 'text-emerald-800', dotClass: 'bg-emerald-700' };
    }
  };

  const getRelativeDateLabel = (dateKey: string) => {
    const diff = daysBetweenDateKeys(todayKey, dateKey);
    if (diff === 0) return c.todayTag;
    if (diff === 1) return c.tomorrowTag;
    if (diff > 1) return c.inDays(diff);
    return c.overdueTag;
  };

  const summarySpeechText = useMemo(() => {
    if (todayTasks.length === 0) return c.readSummaryEmpty;
    const pendingToday = todayTasks.filter((t) => !t.completed);
    if (lang === 'or') {
      const base = `ଆଜି ମୋଟ ${todayTasks.length}ଟି କାର୍ଯ୍ୟ ମଧ୍ୟରୁ ${todayCompletedCount}ଟି ଶେଷ ହୋଇଛି (${todayProgressPct} ପ୍ରତିଶତ)।`;
      if (pendingToday.length === 0) {
        return `${base} ଆଜିର ସମସ୍ତ ଅଧ୍ୟୟନ କାର୍ଯ୍ୟ ସମ୍ପୂର୍ଣ୍ଣ ହୋଇଛି!`;
      }
      const next = pendingToday[0];
      return `${base} ପରବର୍ତ୍ତୀ କାର୍ଯ୍ୟ ହେଉଛି ${formatTime12Hour(next.targetTime)} ରେ ${next.title}।`;
    }
    const base = `Today you have completed ${todayCompletedCount} of ${todayTasks.length} tasks, which is ${todayProgressPct} percent.`;
    if (pendingToday.length === 0) {
      return `${base} All scheduled tasks for today are complete.`;
    }
    const next = pendingToday[0];
    return `${base} Your next pending task is ${next.title} at ${formatTime12Hour(next.targetTime)}.`;
  }, [todayTasks, todayCompletedCount, todayProgressPct, lang, c.readSummaryEmpty]);

  // Timer SVG progress calculation
  const totalModeSeconds = timerMode === 'study' ? STUDY_SECONDS : BREAK_SECONDS;
  const elapsedFraction = (totalModeSeconds - secondsLeft) / totalModeSeconds;
  const ringRadius = 74;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - elapsedFraction);

  const minutesDisplay = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secondsDisplay = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="space-y-6">
      {/* Live Reminder / Timer Completion Alert Banner */}
      {activeAlert && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <BellRing className="w-6 h-6 text-amber-800 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">
                {c.reminderBannerLabel}
              </p>
              <h3 className="text-lg font-bold text-slate-900 mt-0.5">{activeAlert.title}</h3>
              <p className="text-sm text-slate-700 mt-0.5">{activeAlert.body}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <ReadAloudButton
              text={`${activeAlert.title}. ${activeAlert.body}`}
              lang={lang}
            />
            {activeAlert.taskId && (
              <button
                type="button"
                onClick={() => startPomodoroForTask(activeAlert.taskId)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <Play className="w-4 h-4" />
                <span>{c.startFocusNow}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveAlert(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-amber-300 bg-white text-sm font-semibold text-slate-800 hover:bg-amber-100/60 cursor-pointer whitespace-nowrap min-h-[44px]"
            >
              <X className="w-4 h-4" />
              <span>{c.dismiss}</span>
            </button>
          </div>
        </div>
      )}

      {/* Top Daily Completion Progress Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">{c.heading}</h2>
            <p className="text-sm sm:text-base text-slate-600 max-w-3xl">{c.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <ReadAloudButton text={summarySpeechText} lang={lang} />
            <button
              type="button"
              onClick={() => playStudyChime('reminder')}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap min-h-[44px]"
            >
              <Volume2 className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>{c.testChime}</span>
            </button>
            {notifPermission === 'default' ? (
              <button
                type="button"
                onClick={handleRequestNotifications}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 cursor-pointer whitespace-nowrap min-h-[44px]"
              >
                <Bell className="w-4 h-4 shrink-0" />
                <span>{c.enableAlerts}</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 px-2 py-1">
                <Bell className="w-4 h-4 text-emerald-800 shrink-0" />
                <span>
                  {notifPermission === 'granted'
                    ? c.alertsEnabled
                    : notifPermission === 'denied'
                    ? c.alertsBlocked
                    : c.alertsUnsupported}
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Progress bar + key stats */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-slate-200 items-center">
          <div className="lg:col-span-7 space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-semibold text-slate-800">{c.progressTitle}</span>
              <span className="text-sm font-semibold text-slate-700 font-mono-tabular">
                {todayCompletedCount} / {todayTasks.length}{' '}
                <span className="font-sans font-normal text-slate-600">{c.tasksDone}</span> ·{' '}
                <span className="text-emerald-800 font-bold">{todayProgressPct}%</span>
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={todayProgressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={c.progressTitle}
              className="w-full h-3.5 rounded-full bg-slate-200 overflow-hidden"
            >
              <div
                className="h-full rounded-full bg-emerald-700 transition-all duration-300"
                style={{ width: `${todayProgressPct}%` }}
              />
            </div>
            <p className="text-xs text-slate-500">{c.offlineNote}</p>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold text-slate-600">{c.upcomingExams}</p>
              <p className="text-2xl font-bold text-slate-900 font-mono-tabular mt-0.5">
                {upcomingExamsCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold text-slate-600">{c.focusSessions}</p>
              <p className="text-2xl font-bold text-emerald-800 font-mono-tabular mt-0.5">
                {pomodoroStats.completedSessions}{' '}
                <span className="text-xs font-sans font-semibold text-slate-600">
                  ({pomodoroStats.focusedMinutes} {c.minutesFocused})
                </span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Enhanced Concentration Mode (Timer + 1–3 Permitted Apps + Distraction Blocking) */}
      <ConcentrationModePanel
        lang={lang}
        defaultFocusGoal={
          pendingTasksForFocus.find((t) => t.id === focusTaskId)?.title ||
          pendingTasksForFocus[0]?.title ||
          ''
        }
        queuedAlertCount={queuedAlerts.length}
        onOpenPermittedTool={onOpenTool}
        onSessionCompleted={(minutesFocused) => {
          const today = getLocalDateKey();
          setPomodoroStats((stats) => ({
            date: today,
            completedSessions: (stats.date === today ? stats.completedSessions : 0) + 1,
            focusedMinutes: (stats.date === today ? stats.focusedMinutes : 0) + minutesFocused,
          }));
        }}
        onLockStateChange={(locked) => {
          if (!locked && queuedAlerts.length > 0) {
            setActiveAlert(queuedAlerts[0]);
            setQueuedAlerts([]);
          }
        }}
      />

      {/* Main 2-Column Workspace: Left = Add Task + Task List, Right = Pomodoro Study Timer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols): Add Form + Task List */}
        <div className="lg:col-span-7 space-y-6">
          {/* Add Task Form */}
          <form
            onSubmit={handleAddTask}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-slate-900">{c.addTaskTitle}</h3>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              <div className="sm:col-span-8">
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  {c.taskNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={c.taskNamePlaceholder}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 min-h-[46px]"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  {c.subjectLabel}
                </label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 min-h-[46px]"
                >
                  {SUBJECT_OPTIONS.map((subj) => (
                    <option key={subj.id} value={subj.id}>
                      {lang === 'or' ? subj.or : subj.en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-6">
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  {c.categoryLabel}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TaskCategory)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 min-h-[46px]"
                >
                  <option value="study">{c.catStudy}</option>
                  <option value="homework">{c.catHomework}</option>
                  <option value="revision">{c.catRevision}</option>
                  <option value="exam">{c.catExam}</option>
                </select>
              </div>

              <div className="sm:col-span-6">
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  {c.priorityLabel}
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 min-h-[46px]"
                >
                  <option value="high">{c.prioHigh}</option>
                  <option value="medium">{c.prioMedium}</option>
                  <option value="low">{c.prioLow}</option>
                </select>
              </div>

              <div className="sm:col-span-6">
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  {c.dateLabel}
                </label>
                <input
                  type="date"
                  required
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 min-h-[46px]"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  {c.timeLabel}
                </label>
                <input
                  type="time"
                  required
                  value={targetTime}
                  onChange={(e) => setTargetTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-mono-tabular text-slate-900 min-h-[46px]"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer min-h-[44px]">
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                  className="w-5 h-5 rounded border-slate-300 accent-emerald-800 cursor-pointer"
                />
                <span>{c.remindLabel}</span>
              </label>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 text-white px-5 py-3 text-base font-semibold hover:bg-emerald-900 transition-colors cursor-pointer whitespace-nowrap min-h-[48px]"
              >
                <Plus className="w-5 h-5 shrink-0" />
                <span>{c.addBtn}</span>
              </button>
            </div>
          </form>

          {/* Task Filter Bar & List */}
          <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50">
              <div
                role="tablist"
                className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-200/80"
              >
                {(
                  [
                    { id: 'today', label: c.filterToday },
                    { id: 'exams', label: c.filterExams },
                    { id: 'all', label: c.filterAll },
                    { id: 'completed', label: c.filterCompleted },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={filterView === tab.id}
                    onClick={() => setFilterView(tab.id)}
                    className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
                      filterView === tab.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {tasks.some((t) => t.completed) && (
                <button
                  type="button"
                  onClick={handleClearCompleted}
                  className="text-xs font-semibold text-slate-600 hover:text-red-700 cursor-pointer whitespace-nowrap px-2 py-1.5"
                >
                  {c.clearCompleted}
                </button>
              )}
            </div>

            {filteredTasks.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <BookOpen className="w-9 h-9 text-slate-400 mx-auto" />
                <p className="text-base text-slate-600 max-w-md mx-auto">
                  {filterView === 'today'
                    ? c.emptyToday
                    : filterView === 'exams'
                    ? c.emptyExams
                    : filterView === 'completed'
                    ? c.emptyCompleted
                    : c.emptyAll}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {filteredTasks.map((task) => {
                  const prio = getPriorityStyle(task.priority);
                  const relDate = getRelativeDateLabel(task.targetDate);
                  const isExam = task.category === 'exam';

                  return (
                    <li
                      key={task.id}
                      className={`p-4 sm:p-5 flex items-start gap-3.5 transition-colors ${
                        task.completed ? 'bg-slate-50/70' : 'bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleComplete(task.id)}
                        aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                        className={`mt-0.5 w-7 h-7 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          task.completed
                            ? 'border-emerald-700 bg-emerald-700 text-white'
                            : 'border-slate-400 bg-white hover:border-emerald-700'
                        }`}
                      >
                        {task.completed && <Check className="w-4 h-4 stroke-[3]" />}
                      </button>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold">
                          <span className="inline-flex items-center gap-1.5 text-slate-800">
                            {isExam && (
                              <GraduationCap className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                            )}
                            {getCategoryLabel(task.category)}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-700">{getSubjectLabel(task.subject)}</span>
                          <span className="text-slate-300">·</span>
                          <span className={`inline-flex items-center gap-1.5 ${prio.colorClass}`}>
                            <span className={`w-2 h-2 rounded-full ${prio.dotClass}`} />
                            {prio.label}
                          </span>
                        </div>

                        <p
                          className={`text-base font-bold leading-snug ${
                            task.completed
                              ? 'line-through text-slate-500'
                              : 'text-slate-900'
                          }`}
                        >
                          {task.title}
                        </p>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-600 font-mono-tabular">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span>{task.targetDate}</span>
                            <span className="font-sans font-semibold text-emerald-800 ml-1">
                              ({relDate})
                            </span>
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span>{formatTime12Hour(task.targetTime)}</span>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleReminder(task.id)}
                          title={task.reminderEnabled ? c.toggleReminderOn : c.toggleReminderOff}
                          aria-label={
                            task.reminderEnabled ? c.toggleReminderOn : c.toggleReminderOff
                          }
                          className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                            task.reminderEnabled
                              ? 'text-emerald-800 hover:bg-emerald-50'
                              : 'text-slate-400 hover:bg-slate-100'
                          }`}
                        >
                          {task.reminderEnabled ? (
                            <Bell className="w-4 h-4" />
                          ) : (
                            <BellOff className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTask(task.id)}
                          title={c.deleteTask}
                          aria-label={c.deleteTask}
                          className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN (5 cols): Built-in Pomodoro Study Timer */}
        <aside className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-6 lg:sticky lg:top-24">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-slate-900">{c.pomodoroHeading}</h3>
            <span className="text-xs font-semibold font-mono-tabular text-emerald-800">
              25 / 5
            </span>
          </div>

          {/* Mode Toggle (Study 25 min / Break 5 min) */}
          <div
            role="tablist"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200"
          >
            <button
              type="button"
              role="tab"
              aria-selected={timerMode === 'study'}
              onClick={() => switchTimerMode('study')}
              className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px] ${
                timerMode === 'study'
                  ? 'bg-emerald-800 text-white shadow-sm'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>{c.modeStudy}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={timerMode === 'break'}
              onClick={() => switchTimerMode('break')}
              className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap min-h-[44px] ${
                timerMode === 'break'
                  ? 'bg-amber-700 text-white shadow-sm'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <Coffee className="w-4 h-4 shrink-0" />
              <span>{c.modeBreak}</span>
            </button>
          </div>

          {/* Circular Countdown Display */}
          <div className="flex flex-col items-center justify-center py-2">
            <div className="relative w-48 h-48 flex items-center justify-center">
              <svg className="w-48 h-48 -rotate-90" viewBox="0 0 180 180" aria-hidden="true">
                <circle
                  cx="90"
                  cy="90"
                  r={ringRadius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="10"
                />
                <circle
                  cx="90"
                  cy="90"
                  r={ringRadius}
                  fill="none"
                  stroke={timerMode === 'study' ? '#047857' : '#b45309'}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-4xl font-bold tracking-tight text-slate-900 font-mono-tabular">
                  {minutesDisplay}:{secondsDisplay}
                </span>
                <span className="text-xs font-semibold text-slate-600 mt-1">
                  {timerMode === 'study' ? c.modeStudy : c.modeBreak}
                </span>
              </div>
            </div>
          </div>

          {/* Focus Task Picker */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              {c.focusTaskLabel}
            </label>
            <select
              value={focusTaskId}
              onChange={(e) => setFocusTaskId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 min-h-[46px]"
            >
              <option value="">{c.focusTaskNone}</option>
              {pendingTasksForFocus.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title} ({getSubjectLabel(task.subject)})
                </option>
              ))}
            </select>
          </div>

          {/* Timer Controls */}
          <div className="grid grid-cols-12 gap-3">
            <button
              type="button"
              onClick={() => setTimerRunning((prev) => !prev)}
              className={`col-span-8 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-base font-semibold text-white transition-colors cursor-pointer min-h-[50px] ${
                timerMode === 'study'
                  ? 'bg-emerald-800 hover:bg-emerald-900'
                  : 'bg-amber-700 hover:bg-amber-800'
              }`}
            >
              {timerRunning ? (
                <>
                  <Pause className="w-5 h-5 shrink-0" />
                  <span>{c.pauseTimer}</span>
                </>
              ) : (
                <>
                  <Play className="w-5 h-5 shrink-0" />
                  <span>
                    {secondsLeft < totalModeSeconds ? c.resumeTimer : c.startTimer}
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={resetTimer}
              className="col-span-4 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer min-h-[50px]"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>{c.resetTimer}</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
