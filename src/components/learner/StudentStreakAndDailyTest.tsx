import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Flame,
  Loader2,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import { useStudentAuthUser } from '../../hooks/useStudentAuthUid';
import {
  awardTestPoints,
  calculateTestPoints,
  getRolling7Days,
  getTodayIso,
  loadStudentAttempts,
  readCachedAttempts,
  readCachedStudentProfile,
  recordDailyCheckIn,
  subscribeStudentArcade,
  type DailyGeneratedQuestion,
  type StudentLeaderboardProfile,
  type StudentTestAttempt,
} from '../../utils/studentArcadeService';
import {
  filterSyllabusForStudent,
  getCurrentCalendarMonth,
  getMonthLabel,
  loadMasterSyllabus,
  pickMonthlyDailyChapter,
  readCachedMasterSyllabus,
  subscribeMasterSyllabus,
  type MasterSyllabusEntry,
} from '../../utils/masterSyllabusService';

interface StudentStreakAndDailyTestProps {
  lang: Language;
  grade: string;
  onOpenSyllabus: () => void;
  onOpenLeaderboard: () => void;
  onOpenFriends: () => void;
}

export function StudentStreakAndDailyTest({
  lang,
  grade,
  onOpenSyllabus,
  onOpenLeaderboard,
  onOpenFriends,
}: StudentStreakAndDailyTestProps) {
  const isOr = lang === 'or';
  const { session, activeStudent } = useAuthRbac();
  const realAuth = useStudentAuthUser();
  const uid = realAuth.uid;
  const todayIso = getTodayIso();

  const [profile, setProfile] = useState<StudentLeaderboardProfile | null>(() =>
    uid ? readCachedStudentProfile(uid) : null
  );
  const [syllabus, setSyllabus] = useState<MasterSyllabusEntry[]>(() =>
    readCachedMasterSyllabus()
  );
  const [attempts, setAttempts] = useState<StudentTestAttempt[]>(() =>
    uid ? readCachedAttempts(uid) : []
  );
  const [checkedInNotice, setCheckedInNotice] = useState(false);

  // Inline Daily Test Runner state
  const [generating, setGenerating] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<DailyGeneratedQuestion[] | null>(null);
  const [quizChapter, setQuizChapter] = useState<{ subject: string; chapterTitle: string } | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [savingScore, setSavingScore] = useState(false);
  const [earnedSummary, setEarnedSummary] = useState<{
    correctCount: number;
    total: number;
    frequencyPoints: number;
    marksPoints: number;
    totalPoints: number;
    percentage: number;
  } | null>(null);

  const syncData = useCallback(async () => {
    if (!uid) return;
    try {
      const displayName =
        activeStudent.fullName || realAuth.displayName || session?.displayName || 'Student';
      const schoolId = session?.schoolId || activeStudent.schoolId || 'odisha-demo-school';
      const usernameRaw =
        realAuth.email || session?.email || session?.displayName || activeStudent.fullName || uid;

      const [{ profile: nextProfile, checkedInNow }, nextSyllabus, nextAttempts] =
        await Promise.all([
          recordDailyCheckIn({
            uid,
            usernameRaw,
            displayName,
            schoolId,
            grade: activeStudent.grade || grade,
            section: activeStudent.section,
          }),
          loadMasterSyllabus(),
          loadStudentAttempts(uid),
        ]);
      setProfile(nextProfile);
      setSyllabus(nextSyllabus);
      setAttempts(nextAttempts);
      if (checkedInNow) setCheckedInNotice(true);
    } catch {
      // Non-blocking: cached state stays rendered cleanly
    }
  }, [activeStudent.fullName, activeStudent.grade, activeStudent.schoolId, activeStudent.section, grade, realAuth.displayName, realAuth.email, session?.displayName, session?.email, session?.schoolId, uid]);

  useEffect(() => {
    void syncData();
    const unsubArcade = subscribeStudentArcade(() => {
      if (!uid) return;
      setProfile(readCachedStudentProfile(uid));
      setAttempts(readCachedAttempts(uid));
    });
    const unsubMaster = subscribeMasterSyllabus(() => {
      setSyllabus(readCachedMasterSyllabus());
    });
    return () => {
      unsubArcade();
      unsubMaster();
    };
  }, [syncData, uid]);

  const rollingDays = useMemo(() => getRolling7Days(todayIso), [todayIso]);
  const activeDateSet = useMemo(
    () => new Set(profile?.activeDates ?? []),
    [profile?.activeDates]
  );

  const todayDailyAttempt = useMemo(
    () => attempts.find((a) => a.dateIso === todayIso && a.testType === 'daily') ?? null,
    [attempts, todayIso]
  );

  const currentClass = activeStudent.grade || grade || 'Class 10';
  const currentMonth = getCurrentCalendarMonth();

  const classSyllabus = useMemo(
    () => filterSyllabusForStudent(syllabus, currentClass),
    [syllabus, currentClass]
  );

  const suggestedChapter = useMemo(
    () => pickMonthlyDailyChapter(syllabus, currentClass, todayIso),
    [syllabus, currentClass, todayIso]
  );

  const handleStartDailyTest = async () => {
    if (!suggestedChapter) {
      onOpenSyllabus();
      return;
    }
    setQuizError(null);
    setGenerating(true);
    setQuestions(null);
    setAnswers({});
    setSubmitted(false);
    setEarnedSummary(null);
    try {
      const res = await fetch('/api/practice/generate-daily-syllabus-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          className: suggestedChapter.className || currentClass,
          subject: suggestedChapter.subject,
          chapterName: suggestedChapter.chapterTitle,
          topics: suggestedChapter.topics || '',
          questionCount: 5,
          lang,
        }),
      });
      const data = (await res.json()) as {
        questions?: DailyGeneratedQuestion[];
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error(data.error || 'Could not generate today’s test. Please try again.');
      }
      setQuizChapter({
        subject: suggestedChapter.subject,
        chapterTitle: suggestedChapter.chapterTitle,
      });
      setQuestions(data.questions);
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Unable to start daily test.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!questions || !quizChapter || !uid) return;
    const correctCount = questions.reduce(
      (acc, q, idx) => acc + (answers[idx] === q.correctIndex ? 1 : 0),
      0
    );
    const preview = calculateTestPoints('daily', correctCount, questions.length);
    setSavingScore(true);
    setQuizError(null);
    try {
      const { profile: updatedProfile, attempt } = await awardTestPoints({
        uid,
        usernameRaw: realAuth.email || session?.email || session?.displayName || uid,
        displayName:
          activeStudent.fullName || realAuth.displayName || session?.displayName || 'Student',
        schoolId: session?.schoolId || activeStudent.schoolId || 'odisha-demo-school',
        grade: activeStudent.grade || grade,
        section: activeStudent.section,
        dateIso: todayIso,
        testType: 'daily',
        subject: quizChapter.subject,
        chapterTitle: quizChapter.chapterTitle,
        totalQuestions: questions.length,
        correctCount,
      });
      setProfile(updatedProfile);
      setAttempts((prev) => [attempt, ...prev]);
      setSubmitted(true);
      setEarnedSummary({
        correctCount,
        total: questions.length,
        frequencyPoints: preview.frequencyPoints,
        marksPoints: preview.marksPoints,
        totalPoints: preview.totalPoints,
        percentage: preview.percentage,
      });
    } catch (err) {
      setSubmitted(true);
      setEarnedSummary({
        correctCount,
        total: questions.length,
        frequencyPoints: preview.frequencyPoints,
        marksPoints: preview.marksPoints,
        totalPoints: preview.totalPoints,
        percentage: preview.percentage,
      });
      setQuizError(
        err instanceof Error ? 'Score shown locally; cloud sync will retry.' : null
      );
    } finally {
      setSavingScore(false);
    }
  };

  const allAnswered = Boolean(
    questions && questions.length > 0 && questions.every((_, idx) => typeof answers[idx] === 'number')
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Daily Streak Tracker Card */}
        <section
          aria-label={isOr ? 'ଦୈନିକ ଷ୍ଟ୍ରିକ୍ ଟ୍ରାକର୍' : 'Daily Streak Tracker'}
          className="lg:col-span-5 liquid-glass-elevated rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
                {isOr ? 'ଦୈନିକ ଷ୍ଟ୍ରିକ୍' : 'Daily Streak'}
              </p>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-950 font-mono tabular-nums">
                  {profile?.currentStreak ?? 0}
                </span>
                <span className="text-sm font-bold text-slate-600">
                  {isOr ? 'ଦିନ' : (profile?.currentStreak ?? 0) === 1 ? 'day' : 'days'}
                </span>
              </div>
              <p className="text-xs font-medium text-slate-600 tabular-nums">
                {isOr
                  ? `ସର୍ବୋତ୍ତମ ${profile?.bestStreak ?? 0} ଦିନ · ${profile?.totalPoints ?? 0} ପଏଣ୍ଟ`
                  : `Best ${profile?.bestStreak ?? 0} days · ${profile?.totalPoints ?? 0} pts`}
              </p>
            </div>
            <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white inline-flex items-center justify-center shadow-md shadow-orange-500/20 shrink-0">
              <Flame className="w-6 h-6" strokeWidth={2.2} />
            </span>
          </div>

          {checkedInNotice && (
            <p className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isOr
                  ? 'ଆଜିର ଚେକ୍-ଇନ୍ ସମ୍ପୂର୍ଣ୍ଣ (+10 ପଏଣ୍ଟ)!'
                  : 'Checked in for today (+10 streak pts).'}
              </span>
            </p>
          )}

          {/* Rolling 7-day activity strip */}
          <div className="grid grid-cols-7 gap-1.5">
            {rollingDays.map((day) => {
              const active = activeDateSet.has(day.dateIso);
              const isToday = day.dateIso === todayIso;
              return (
                <div
                  key={day.dateIso}
                  className={`rounded-2xl py-2 px-1 flex flex-col items-center gap-1 border text-center transition-colors ${
                    active
                      ? 'bg-teal-700 text-white border-teal-800 shadow-sm'
                      : isToday
                      ? 'bg-white/90 text-slate-900 border-teal-500/50'
                      : 'bg-white/50 text-slate-500 border-white/70'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wide opacity-80">
                    {day.shortDay.slice(0, 1)}
                  </span>
                  <span className="text-xs font-extrabold font-mono tabular-nums">
                    {day.dayNum}
                  </span>
                  {active ? (
                    <Check className="w-3 h-3 text-teal-100" strokeWidth={3} />
                  ) : (
                    <span className="w-3 h-3" aria-hidden="true" />
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-900/8">
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-900 hover:text-teal-700 cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 shrink-0" />
              <span>{isOr ? 'ଲିଡରବୋର୍ଡ ଦେଖନ୍ତୁ' : 'View Leaderboard'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenFriends}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-slate-950 cursor-pointer"
            >
              <span>{isOr ? 'ସାଙ୍ଗମାନଙ୍କ ସହ ତୁଳନା' : 'Compare with Friends'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </section>

        {/* Daily Test & Syllabus Prompt Card */}
        <section
          aria-label={isOr ? 'ଆଜିର ଦୈନିକ ଟେଷ୍ଟ୍' : "Today's Daily Test"}
          className="lg:col-span-7 liquid-glass-elevated rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-sky-900">
                {isOr ? 'ଆଜିର ଦୈନିକ ଟେଷ୍ଟ୍ · ସିଲାବସ୍ ସିଙ୍କ୍' : "Today's Daily Test · Syllabus Sync"}
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 leading-tight">
                {suggestedChapter
                  ? suggestedChapter.chapterTitle
                  : isOr
                    ? 'ମାଷ୍ଟର ସିଲାବସ୍ ପ୍ରସ୍ତୁତ ହେଉଛି'
                    : 'Monthly Syllabus Sync Ready'}
              </h2>
              <p className="text-xs sm:text-sm font-medium text-slate-600 leading-relaxed">
                {suggestedChapter ? (
                  <>
                    {suggestedChapter.subject} · {getMonthLabel(suggestedChapter.allottedMonth, lang)}
                    {suggestedChapter.topics ? ` · ${suggestedChapter.topics}` : ''}
                  </>
                ) : isOr ? (
                  `ଡେଭଲପର୍ ମୋଡ୍‌ରେ ${currentClass} ପାଇଁ ${getMonthLabel(currentMonth, lang)} ମାସର ସିଲାବସ୍ ପ୍ରକାଶିତ ହେଲେ ଦୈନିକ ଟେଷ୍ଟ୍ ସ୍ୱୟଂଚାଳିତ ଭାବେ ଦେଖାଯିବ।`
                ) : (
                  `Once chapters for ${currentClass} (${getMonthLabel(currentMonth, lang)}) are published in Developer Mode, your daily test will appear here automatically.`
                )}
              </p>
            </div>
            <span className="w-11 h-11 rounded-2xl bg-sky-700/12 border border-sky-700/15 text-sky-800 inline-flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-5 h-5" />
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center sm:text-left">
            <div className="rounded-2xl bg-white/60 border border-white/80 px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {isOr ? 'ମୋଟ ପଏଣ୍ଟ' : 'Points'}
              </p>
              <p className="text-lg font-extrabold text-slate-950 font-mono tabular-nums">
                {profile?.totalPoints ?? 0}
              </p>
            </div>
            <div className="rounded-2xl bg-white/60 border border-white/80 px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {isOr ? 'ଟେଷ୍ଟ୍ ସଂଖ୍ୟା' : 'Tests Taken'}
              </p>
              <p className="text-lg font-extrabold text-slate-950 font-mono tabular-nums">
                {profile?.testsCompleted ?? 0}
              </p>
            </div>
            <div className="rounded-2xl bg-white/60 border border-white/80 px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {isOr ? 'ଆଜିର ସ୍ଥିତି' : 'Today'}
              </p>
              <p className="text-sm sm:text-base font-extrabold text-teal-800 truncate pt-0.5 tabular-nums">
                {todayDailyAttempt
                  ? `${todayDailyAttempt.percentage}% (+${todayDailyAttempt.pointsEarned})`
                  : isOr
                  ? 'ବାକି ଅଛି'
                  : 'Ready'}
              </p>
            </div>
          </div>

          {quizError && (
            <p
              role="alert"
              className="rounded-2xl bg-rose-50/90 border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-800"
            >
              {quizError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            {suggestedChapter ? (
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleStartDailyTest()}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-teal-800 hover:bg-teal-900 disabled:opacity-60 text-white px-5 py-2.5 text-sm font-bold min-h-[44px] cursor-pointer shadow-sm transition-colors"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isOr ? 'ଟେଷ୍ଟ୍ ପ୍ରସ୍ତୁତ ହେଉଛି...' : 'Generating Test...'}</span>
                  </>
                ) : todayDailyAttempt ? (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    <span>{isOr ? 'ଆଉ ଏକ ଟେଷ୍ଟ୍ ଦିଅନ୍ତୁ' : 'Practice Again'}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>{isOr ? 'ଆଜିର ଟେଷ୍ଟ୍ ଆରମ୍ଭ କରନ୍ତୁ' : "Start Today's Test"}</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenSyllabus}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-sky-800 hover:bg-sky-900 text-white px-5 py-2.5 text-sm font-bold min-h-[44px] cursor-pointer shadow-sm transition-colors"
              >
                <BookOpenCheck className="w-4 h-4" />
                <span>{isOr ? 'ସିଲାବସ୍ ଦେଖନ୍ତୁ' : 'View Monthly Syllabus'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSyllabus}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl liquid-glass-control hover:bg-white text-slate-900 px-4 py-2.5 text-sm font-bold min-h-[44px] cursor-pointer transition-colors"
            >
              <span>
                {isOr
                  ? `ସିଲାବସ୍ ସୂଚୀ (${classSyllabus.length})`
                  : `View Syllabus (${classSyllabus.length})`}
              </span>
            </button>
          </div>
        </section>
      </div>

      {/* Inline Daily Test Runner */}
      {questions && quizChapter && (
        <section className="liquid-glass-elevated rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/10 pb-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
                {quizChapter.subject} · {questions.length} {isOr ? 'ପ୍ରଶ୍ନ' : 'Questions'}
              </p>
              <h3 className="text-lg font-extrabold text-slate-950">{quizChapter.chapterTitle}</h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setQuestions(null);
                setEarnedSummary(null);
                setSubmitted(false);
              }}
              className="text-xs font-bold text-slate-600 hover:text-slate-950 cursor-pointer"
            >
              {isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close'}
            </button>
          </div>

          {earnedSummary && (
            <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-7 h-7 text-emerald-700 shrink-0" />
                <div>
                  <p className="text-base font-extrabold text-slate-950 font-mono tabular-nums">
                    {earnedSummary.correctCount}/{earnedSummary.total} · {earnedSummary.percentage}%
                  </p>
                  <p className="text-xs font-semibold text-emerald-900 tabular-nums">
                    +{earnedSummary.frequencyPoints} daily bonus + {earnedSummary.marksPoints} score bonus ={' '}
                    <strong>+{earnedSummary.totalPoints} pts</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="rounded-xl bg-emerald-800 text-white px-4 py-2 text-xs font-bold cursor-pointer hover:bg-emerald-900"
              >
                {isOr ? 'ଲିଡରବୋର୍ଡ ଦେଖନ୍ତୁ' : 'See Leaderboard'}
              </button>
            </div>
          )}

          <div className="space-y-4">
            {questions.map((q, qIdx) => {
              const chosen = answers[qIdx];
              const isCorrect = submitted && chosen === q.correctIndex;
              return (
                <article
                  key={q.id}
                  className="rounded-2xl bg-white/75 border border-white/90 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-slate-950 leading-snug">
                      <span className="font-mono text-teal-800 mr-2 tabular-nums">Q{qIdx + 1}.</span>
                      {q.question}
                    </p>
                    <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                      {q.difficulty}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, optIdx) => {
                      const selected = chosen === optIdx;
                      const showRight = submitted && optIdx === q.correctIndex;
                      const showWrong = submitted && selected && optIdx !== q.correctIndex;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={submitted}
                          onClick={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              [qIdx]: optIdx,
                            }))
                          }
                          className={`text-left rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center gap-2 ${
                            showRight
                              ? 'bg-emerald-100/90 border-emerald-500 text-emerald-950'
                              : showWrong
                              ? 'bg-rose-100/90 border-rose-400 text-rose-950'
                              : selected
                              ? 'bg-teal-800 border-teal-900 text-white'
                              : 'bg-white/80 border-slate-200 text-slate-900 hover:border-teal-500'
                          }`}
                        >
                          <span className="font-mono font-bold shrink-0">
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          <span className="flex-1">{opt}</span>
                          {showRight && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
                          {showWrong && <XCircle className="w-4 h-4 text-rose-700 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  {submitted && (
                    <p
                      className={`text-xs leading-relaxed px-3 py-2 rounded-xl ${
                        isCorrect
                          ? 'bg-emerald-50 text-emerald-900'
                          : 'bg-slate-100 text-slate-800'
                      }`}
                    >
                      {q.explanation}
                    </p>
                  )}
                </article>
              );
            })}
          </div>

          {!submitted && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={!allAnswered || savingScore}
                onClick={() => void handleSubmitQuiz()}
                className="inline-flex items-center gap-2 rounded-2xl bg-teal-800 hover:bg-teal-900 disabled:opacity-50 text-white px-6 py-2.5 text-sm font-bold min-h-[44px] cursor-pointer"
              >
                {savingScore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isOr ? 'ପଏଣ୍ଟ ଯୋଡାଯାଉଛି...' : 'Saving score...'}</span>
                  </>
                ) : (
                  <span>{isOr ? 'ଉତ୍ତର ଦାଖଲ କରନ୍ତୁ' : 'Submit & Earn Points'}</span>
                )}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
