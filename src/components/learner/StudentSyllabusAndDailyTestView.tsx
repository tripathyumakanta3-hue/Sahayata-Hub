import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { Language } from '../../types';
import { useAuthRbac } from '../../context/AuthRbacContext';
import { useStudentAuthUser } from '../../hooks/useStudentAuthUid';
import {
  awardTestPoints,
  calculateTestPoints,
  getTodayIso,
  loadStudentAttempts,
  type DailyGeneratedQuestion,
  type StudentTestAttempt,
} from '../../utils/studentArcadeService';
import {
  SYLLABUS_CLASSES,
  SYLLABUS_SUBJECTS,
  filterSyllabusForStudent,
  getAcademicMonthOrder,
  getCurrentCalendarMonth,
  getMonthLabel,
  loadMasterSyllabus,
  pickMonthlyDailyChapter,
  readCachedMasterSyllabus,
  subscribeMasterSyllabus,
  type MasterSyllabusEntry,
} from '../../utils/masterSyllabusService';

interface StudentSyllabusAndDailyTestViewProps {
  lang: Language;
  grade: string;
  onOpenLeaderboard: () => void;
}

export function StudentSyllabusAndDailyTestView({
  lang,
  grade,
  onOpenLeaderboard,
}: StudentSyllabusAndDailyTestViewProps) {
  const isOr = lang === 'or';
  const { session, activeStudent } = useAuthRbac();
  const realAuth = useStudentAuthUser();
  const uid = realAuth.uid;
  const todayIso = getTodayIso();
  const currentMonth = getCurrentCalendarMonth();
  const currentMonthOrder = getAcademicMonthOrder(currentMonth);

  const defaultClass = useMemo(() => {
    const raw = (activeStudent.grade || grade || 'Class 10').trim();
    const matched = SYLLABUS_CLASSES.find((c) => {
      const a = c.match(/\d+/)?.[0];
      const b = raw.match(/\d+/)?.[0];
      return Boolean(a && b && a === b);
    });
    return matched || 'Class 10';
  }, [activeStudent.grade, grade]);

  const [selectedClass, setSelectedClass] = useState<string>(defaultClass);
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [masterEntries, setMasterEntries] = useState<MasterSyllabusEntry[]>(() =>
    readCachedMasterSyllabus()
  );
  const [attempts, setAttempts] = useState<StudentTestAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Quiz state
  const [activeQuizChapter, setActiveQuizChapter] = useState<MasterSyllabusEntry | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<DailyGeneratedQuestion[] | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submittingScore, setSubmittingScore] = useState(false);
  const [resultBanner, setResultBanner] = useState<{
    correct: number;
    total: number;
    pct: number;
    freqPts: number;
    marksPts: number;
    totalPts: number;
  } | null>(null);

  useEffect(() => {
    setSelectedClass(defaultClass);
  }, [defaultClass]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [syl, att] = await Promise.all([
        loadMasterSyllabus(),
        uid ? loadStudentAttempts(uid) : Promise.resolve([]),
      ]);
      setMasterEntries(syl);
      setAttempts(att);
    } catch {
      setErrorMsg(
        isOr
          ? 'ମାଷ୍ଟର ସିଲାବସ୍ ତଥ୍ୟ ଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ।'
          : 'Could not sync the Master Syllabus right now.'
      );
    } finally {
      setLoading(false);
    }
  }, [isOr, uid]);

  useEffect(() => {
    void loadAll();
    return subscribeMasterSyllabus(() => {
      setMasterEntries(readCachedMasterSyllabus());
    });
  }, [loadAll]);

  const filteredChapters = useMemo(
    () => filterSyllabusForStudent(masterEntries, selectedClass, selectedSubject),
    [masterEntries, selectedClass, selectedSubject]
  );

  const dailyPick = useMemo(
    () => pickMonthlyDailyChapter(masterEntries, selectedClass, todayIso),
    [masterEntries, selectedClass, todayIso]
  );

  const groupedBySchedule = useMemo(() => {
    const thisMonth: MasterSyllabusEntry[] = [];
    const upcoming: MasterSyllabusEntry[] = [];
    const earlier: MasterSyllabusEntry[] = [];
    for (const item of filteredChapters) {
      if (item.allottedMonth === currentMonth) {
        thisMonth.push(item);
      } else if (getAcademicMonthOrder(item.allottedMonth) > currentMonthOrder) {
        upcoming.push(item);
      } else {
        earlier.push(item);
      }
    }
    return { thisMonth, upcoming, earlier };
  }, [currentMonth, currentMonthOrder, filteredChapters]);

  const handleLaunchTest = async (chapter: MasterSyllabusEntry) => {
    setErrorMsg(null);
    setGeneratingId(chapter.id);
    setQuestions(null);
    setAnswers({});
    setSubmitted(false);
    setResultBanner(null);
    setActiveQuizChapter(chapter);
    try {
      const res = await fetch('/api/practice/generate-daily-syllabus-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          className: chapter.className || selectedClass,
          subject: chapter.subject,
          chapterName: chapter.chapterTitle,
          topics: chapter.topics || '',
          questionCount: 5,
          lang,
        }),
      });
      const data = (await res.json()) as {
        questions?: DailyGeneratedQuestion[];
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error(data.error || 'Could not generate questions for this chapter.');
      }
      setQuestions(data.questions);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Test generation failed.');
      setActiveQuizChapter(null);
    } finally {
      setGeneratingId(null);
    }
  };

  const handleSubmit = async () => {
    if (!uid || !questions || !activeQuizChapter) return;
    const isDaily = dailyPick?.id === activeQuizChapter.id;
    const testType = isDaily ? 'daily' : 'practice';
    const correctCount = questions.reduce(
      (acc, q, idx) => acc + (answers[idx] === q.correctIndex ? 1 : 0),
      0
    );
    const breakdown = calculateTestPoints(testType, correctCount, questions.length);
    setSubmittingScore(true);
    try {
      const { attempt } = await awardTestPoints({
        uid,
        usernameRaw: realAuth.email || session?.email || session?.displayName || uid,
        displayName:
          activeStudent.fullName || realAuth.displayName || session?.displayName || 'Student',
        schoolId: session?.schoolId || activeStudent.schoolId || 'odisha-demo-school',
        grade: selectedClass,
        section: activeStudent.section,
        dateIso: todayIso,
        testType,
        subject: activeQuizChapter.subject,
        chapterTitle: activeQuizChapter.chapterTitle,
        totalQuestions: questions.length,
        correctCount,
      });
      setAttempts((prev) => [attempt, ...prev]);
    } catch {
      // Score banner still renders cleanly
    } finally {
      setSubmitted(true);
      setResultBanner({
        correct: correctCount,
        total: questions.length,
        pct: breakdown.percentage,
        freqPts: breakdown.frequencyPoints,
        marksPts: breakdown.marksPoints,
        totalPts: breakdown.totalPoints,
      });
      setSubmittingScore(false);
    }
  };

  const allAnswered = Boolean(
    questions && questions.length > 0 && questions.every((_, idx) => typeof answers[idx] === 'number')
  );

  const renderChapterGroup = (
    title: string,
    subtitle: string,
    rows: MasterSyllabusEntry[],
    highlightCurrent = false
  ) => {
    if (rows.length === 0) return null;
    return (
      <section className="liquid-glass-card rounded-3xl p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-900/10 pb-2.5">
          <div>
            <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
              <CalendarClock
                className={`w-4 h-4 shrink-0 ${
                  highlightCurrent ? 'text-teal-700' : 'text-slate-500'
                }`}
              />
              <span>{title}</span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">{subtitle}</p>
          </div>
          <span className="text-xs font-mono font-bold text-slate-600 tabular-nums">
            {rows.length} {rows.length === 1 ? 'chapter' : 'chapters'}
          </span>
        </div>

        <div className="divide-y divide-slate-900/8">
          {rows.map((ch) => {
            const isTodayPick = dailyPick?.id === ch.id;
            return (
              <div
                key={ch.id}
                className="py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-slate-950 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-teal-800 tabular-nums">
                      Ch {ch.chapterNumber}.
                    </span>
                    <span>{ch.chapterTitle}</span>
                    {isTodayPick && (
                      <span className="text-[11px] font-bold text-teal-800">
                        · {isOr ? 'ଆଜିର ପ୍ରସ୍ତାବିତ ଟେଷ୍ଟ୍' : "Today's Pick"}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-600 truncate mt-0.5">
                    {ch.subject} · {getMonthLabel(ch.allottedMonth, lang)}
                    {ch.topics ? ` · ${ch.topics}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={generatingId === ch.id}
                  onClick={() => void handleLaunchTest(ch)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-800 hover:bg-teal-900 disabled:opacity-60 text-white px-4 py-2 text-xs font-bold cursor-pointer shrink-0"
                >
                  {generatingId === ch.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{isOr ? 'ଟେଷ୍ଟ୍ ଦିଅନ୍ତୁ' : 'Take Test'}</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="liquid-glass-hero rounded-3xl p-5 sm:p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <span className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 inline-flex items-center justify-center shrink-0">
            <BookOpenCheck className="w-6 h-6 text-emerald-200" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-100">
              {isOr
                ? `ମାଷ୍ଟର ସିଲାବସ୍ ସିଙ୍କ୍ · ${getMonthLabel(currentMonth, lang)}`
                : `Synced Master Syllabus · ${getMonthLabel(currentMonth, lang)}`}
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              {isOr ? 'ମାସିକ ସିଲାବସ୍ ଓ ଦୈନିକ ଟେଷ୍ଟ୍' : 'Monthly Syllabus & Daily Tests'}
            </h2>
          </div>
        </div>
        <p className="text-xs sm:text-sm font-semibold text-teal-100 tabular-nums">
          {filteredChapters.length} {isOr ? 'ଅଧ୍ୟାୟ' : 'chapters'} · {attempts.length}{' '}
          {isOr ? 'ଟେଷ୍ଟ୍ ଇତିହାସ' : 'tests completed'}
        </p>
      </section>

      {/* Class & Subject Filter Bar (read-only synced view; upload removed) */}
      <section className="liquid-glass-elevated rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-xs sm:text-sm font-extrabold text-slate-950">
            {isOr ? 'ଶ୍ରେଣୀ ଓ ବିଷୟ ଅନୁସାରେ ସିଲାବସ୍ ଦେଖନ୍ତୁ' : 'Class & Subject Pacing Schedule'}
          </p>
          <p className="text-xs text-slate-600">
            {isOr
              ? 'ଏହି ସିଲାବସ୍ ଡେଭଲପର୍ ମୋଡ୍‌ରୁ ନିର୍ଦ୍ଧାରିତ ମାସ ଅନୁସାରେ ସିଧାସଳଖ ସିଙ୍କ୍ ହୋଇଛି।'
              : 'Automatically synchronized from Developer Mode by allotted completion month.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
            <span>{isOr ? 'ଶ୍ରେଣୀ:' : 'Class:'}</span>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="min-h-[38px] rounded-xl liquid-glass-control px-3 text-xs font-extrabold text-slate-950"
            >
              {SYLLABUS_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
            <span>{isOr ? 'ବିଷୟ:' : 'Subject:'}</span>
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="min-h-[38px] rounded-xl liquid-glass-control px-3 text-xs font-extrabold text-slate-950"
            >
              <option value="All">{isOr ? 'ସମସ୍ତ ବିଷୟ' : 'All Subjects'}</option>
              {SYLLABUS_SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {errorMsg && (
        <p
          role="alert"
          className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-800"
        >
          {errorMsg}
        </p>
      )}

      {/* Active Quiz Runner */}
      {questions && activeQuizChapter && (
        <section className="liquid-glass-elevated rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 pb-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
                {activeQuizChapter.subject} · {getMonthLabel(activeQuizChapter.allottedMonth, lang)} ·{' '}
                {dailyPick?.id === activeQuizChapter.id ? "Today's Daily Test" : 'Chapter Practice'}
              </p>
              <h3 className="text-lg font-extrabold text-slate-950">
                Ch {activeQuizChapter.chapterNumber}. {activeQuizChapter.chapterTitle}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setQuestions(null);
                setActiveQuizChapter(null);
                setResultBanner(null);
              }}
              className="text-xs font-bold text-slate-600 hover:text-slate-950 cursor-pointer"
            >
              {isOr ? 'ବନ୍ଦ କରନ୍ତୁ' : 'Close Quiz'}
            </button>
          </div>

          {resultBanner && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-7 h-7 text-emerald-700 shrink-0" />
                <div>
                  <p className="text-base font-extrabold text-slate-950 font-mono tabular-nums">
                    {resultBanner.correct}/{resultBanner.total} · {resultBanner.pct}%
                  </p>
                  <p className="text-xs font-semibold text-emerald-900 tabular-nums">
                    +{resultBanner.freqPts} frequency + {resultBanner.marksPts} marks ={' '}
                    <strong>+{resultBanner.totalPts} pts</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="rounded-xl bg-emerald-800 text-white px-4 py-2 text-xs font-bold cursor-pointer hover:bg-emerald-900"
              >
                {isOr ? 'ଲିଡରବୋର୍ଡ' : 'View Leaderboard'}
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
                  className="rounded-2xl bg-white/80 border border-white/90 p-4 space-y-3"
                >
                  <p className="text-sm font-bold text-slate-950 leading-snug">
                    <span className="font-mono text-teal-800 mr-2 tabular-nums">Q{qIdx + 1}.</span>
                    {q.question}
                  </p>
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
                          onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                          className={`text-left rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer flex items-center gap-2 ${
                            showRight
                              ? 'bg-emerald-100 border-emerald-500 text-emerald-950'
                              : showWrong
                                ? 'bg-rose-100 border-rose-400 text-rose-950'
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
                      className={`text-xs px-3 py-2 rounded-xl ${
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
                disabled={!allAnswered || submittingScore}
                onClick={() => void handleSubmit()}
                className="inline-flex items-center gap-2 rounded-2xl bg-teal-800 hover:bg-teal-900 disabled:opacity-50 text-white px-6 py-2.5 text-sm font-bold min-h-[44px] cursor-pointer"
              >
                {submittingScore ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>{isOr ? 'ଉତ୍ତର ଦାଖଲ କରନ୍ତୁ' : 'Submit & Earn Points'}</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* Synced Syllabus Grouped by Allotted Completion Month */}
      {loading ? (
        <section className="liquid-glass-card rounded-3xl p-10 flex items-center justify-center gap-2 text-slate-600 text-sm font-semibold">
          <Loader2 className="w-4 h-4 animate-spin text-teal-800" />
          <span>{isOr ? 'ମାଷ୍ଟର ସିଲାବସ୍ ସିଙ୍କ୍ ହେଉଛି...' : 'Syncing master syllabus...'}</span>
        </section>
      ) : filteredChapters.length === 0 ? (
        <section className="liquid-glass-card rounded-3xl p-6 sm:p-8 text-center space-y-2">
          <h3 className="text-base font-extrabold text-slate-950">
            {isOr
              ? `${selectedClass} ପାଇଁ ସିଲାବସ୍ ଏପର୍ଯ୍ୟନ୍ତ ପ୍ରକାଶିତ ହୋଇନାହିଁ`
              : `No Master Syllabus Published for ${selectedClass}`}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto">
            {isOr
              ? 'ଡେଭଲପର୍ ମୋଡ୍‌ର "ମାଷ୍ଟର ସିଲାବସ୍" ଟ୍ୟାବ୍‌ରୁ ଶ୍ରେଣୀ ଓ ମାସ ଅନୁସାରେ ଅଧ୍ୟାୟ ଯୋଡାଗଲେ ଏହା ଏଠାରେ ସ୍ୱୟଂଚାଳିତ ଭାବେ ଦେଖାଯିବ।'
              : 'Once an administrator or developer publishes chapters for this class and subject in Developer Mode → Master Syllabus, they automatically appear here by allotted month.'}
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {renderChapterGroup(
            isOr
              ? `ଏହି ମାସର ନିର୍ଦ୍ଧାରିତ ସିଲାବସ୍ (${getMonthLabel(currentMonth, lang)})`
              : `Allotted for ${getMonthLabel(currentMonth, lang)} (Complete Now)`,
            isOr
              ? 'ଆଜିର ଦୈନିକ ଟେଷ୍ଟ୍ ଏହି ଅଧ୍ୟାୟଗୁଡିକରୁ ପ୍ରସ୍ତୁତ ହୁଏ।'
              : 'Daily tests prioritize these chapters to keep you on pace this month.',
            groupedBySchedule.thisMonth,
            true
          )}
          {renderChapterGroup(
            isOr ? 'ଆଗାମୀ ମାସର ସିଲାବସ୍' : 'Upcoming Months',
            isOr
              ? 'ଆଗୁଆ ଅଭ୍ୟାସ କରି ଲିଡରବୋର୍ଡରେ ଆଗକୁ ବଢନ୍ତୁ।'
              : 'Preview and practice ahead of schedule for bonus points.',
            groupedBySchedule.upcoming
          )}
          {renderChapterGroup(
            isOr ? 'ପୂର୍ବ ମାସର ଅଧ୍ୟାୟ (ରିଭିଜନ୍)' : 'Earlier Months (Revision)',
            isOr
              ? 'ପୁରୁଣା ଅଧ୍ୟାୟଗୁଡିକୁ ପୁନଃ ଅଭ୍ୟାସ କରନ୍ତୁ।'
              : 'Revisit earlier chapters to keep retention sharp.',
            groupedBySchedule.earlier
          )}
        </div>
      )}

      {/* Recent Test Attempts History */}
      {attempts.length > 0 && (
        <section className="liquid-glass-card rounded-3xl overflow-hidden">
          <div className="px-5 pt-5 pb-3">
            <h3 className="text-base font-extrabold text-slate-950">
              {isOr ? 'ପୂର୍ବ ଟେଷ୍ଟ୍ ଇତିହାସ' : 'Recent Test Attempts'}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-y border-slate-900/10 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-5">{isOr ? 'ତାରିଖ' : 'Date'}</th>
                  <th className="py-3 px-4">{isOr ? 'ଅଧ୍ୟାୟ' : 'Chapter'}</th>
                  <th className="py-3 px-4">{isOr ? 'ପ୍ରକାର' : 'Type'}</th>
                  <th className="py-3 px-4 text-right">{isOr ? 'ସ୍କୋର' : 'Score'}</th>
                  <th className="py-3 px-5 text-right">{isOr ? 'ପଏଣ୍ଟ' : 'Points'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-900/6 text-xs sm:text-sm">
                {attempts.slice(0, 15).map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 px-5 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {a.dateIso}
                    </td>
                    <td className="py-3 px-4 min-w-0">
                      <p className="font-bold text-slate-950 truncate">{a.chapterTitle}</p>
                      <p className="text-[11px] text-slate-500">{a.subject}</p>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-slate-700 capitalize">
                      {a.testType}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {a.correctCount}/{a.totalQuestions} ({a.percentage}%)
                    </td>
                    <td className="py-3 px-5 text-right font-mono font-extrabold text-teal-800 tabular-nums whitespace-nowrap">
                      +{a.pointsEarned} pts
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
