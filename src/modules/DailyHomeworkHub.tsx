import { useMemo, useState } from 'react';
import { Calendar, ClipboardCheck, Cloud, CloudOff, Tags } from 'lucide-react';
import type { Language } from '../types';
import { useTeacherHubData } from '../hooks/useTeacherHubData';
import { getTodayIsoDate } from '../utils/attendanceStore';
import { HomeworkChecklistAndTagsPanel } from '../components/attendance/HomeworkChecklistAndTagsPanel';

interface DailyHomeworkHubProps {
  lang: Language;
}

export function DailyHomeworkHub({ lang }: DailyHomeworkHubProps) {
  const isOr = lang === 'or';
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIsoDate());

  const {
    user,
    isOnline,
    rosters,
    omrExams,
    subjectiveEvals,
    registerScanLogs,
    homeworkChecklists,
    topicTags,
    saveHomeworkChecklist,
    deleteHomeworkChecklist,
    saveTopicTag,
    deleteTopicTag,
  } = useTeacherHubData();

  const stats = useMemo(() => {
    let totalEntries = 0;
    let submittedPoints = 0;
    for (const chk of homeworkChecklists) {
      for (const e of chk.entries) {
        totalEntries++;
        if (e.status === 'SUBMITTED') submittedPoints += 1;
        else if (e.status === 'LATE') submittedPoints += 0.75;
        else if (e.status === 'PARTIAL') submittedPoints += 0.5;
      }
    }
    const avgRate = totalEntries > 0 ? Math.round((submittedPoints / totalEntries) * 100) : null;
    const totalStudents = rosters.reduce((s, r) => s + r.students.length, 0);
    return {
      checklistsCount: homeworkChecklists.length,
      avgRate,
      taggedCount: topicTags.length,
      totalStudents,
    };
  }, [homeworkChecklists, topicTags, rosters]);

  return (
    <div className="space-y-5">
      {/* DEDICATED DAILY HOMEWORK CHECKLIST & CHAPTER TAGGING HEADER */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
              <ClipboardCheck className="w-6 h-6 text-indigo-700 shrink-0" />
              <span>
                {isOr
                  ? 'ଦୈନିକ ଗୃହକାର୍ଯ୍ୟ ତାଲିକା ଓ ଅଧ୍ୟାୟ ଟ୍ୟାଗିଂ'
                  : 'Daily Homework Checklist & Chapter Tagging'}
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {isOr
                ? 'ମାଷ୍ଟର୍ ଶ୍ରେଣୀ ତାଲିକା ଅନୁସାରେ ଦୈନିକ ଗୃହକାର୍ଯ୍ୟ ଦାଖଲ ରେକର୍ଡ୍ କରନ୍ତୁ ଏବଂ ପରୀକ୍ଷାକୁ ଅଧ୍ୟାୟ ଓ ବିଷୟ ସହ ଯୋଡ଼ନ୍ତୁ।'
                : 'Track daily student homework submission against Master Class Lists and tag OMR, Subjective, Periodic & Annual tests to syllabus chapters.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
                aria-label="Homework date"
                className="rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs sm:text-sm font-mono-tabular font-semibold text-slate-900 min-h-[42px]"
              />
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              {user && isOnline ? (
                <Cloud className="w-4 h-4 text-emerald-700 shrink-0" />
              ) : (
                <CloudOff className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <span>
                {user && isOnline
                  ? isOr
                    ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍'
                    : 'Cloud Synced'
                  : isOr
                  ? 'ଅଫଲାଇନ୍ ସଂରକ୍ଷିତ'
                  : 'Offline Ready'}
              </span>
            </div>
          </div>
        </div>

        {/* 4-COLUMN SUMMARY KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-200">
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
            <p className="text-xs font-semibold text-slate-500">
              {isOr ? 'ସଂରକ୍ଷିତ ତାଲିକା' : 'Saved Checklists'}
            </p>
            <p className="text-2xl font-extrabold font-mono-tabular text-slate-900 mt-1">
              {stats.checklistsCount}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
            <p className="text-xs font-semibold text-slate-500">
              {isOr ? 'ଗୃହକାର୍ଯ୍ୟ ଦାଖଲ ହାର' : 'Avg Submission Rate'}
            </p>
            <p
              className={`text-2xl font-extrabold font-mono-tabular mt-1 ${
                stats.avgRate === null
                  ? 'text-slate-400'
                  : stats.avgRate < 65
                  ? 'text-rose-700'
                  : 'text-emerald-700'
              }`}
            >
              {stats.avgRate !== null ? `${stats.avgRate}%` : '--'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
            <p className="text-xs font-semibold text-slate-500 flex items-center gap-1">
              <Tags className="w-3.5 h-3.5 text-indigo-700" />
              <span>{isOr ? 'ଟ୍ୟାଗ୍ ହୋଇଥିବା ପରୀକ୍ଷା' : 'Chapter-Tagged Tests'}</span>
            </p>
            <p className="text-2xl font-extrabold font-mono-tabular text-indigo-700 mt-1">
              {stats.taggedCount}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
            <p className="text-xs font-semibold text-slate-500">
              {isOr ? 'ମାଷ୍ଟର୍ ଛାତ୍ର ପ୍ରୋଫାଇଲ୍' : 'Master Student Profiles'}
            </p>
            <p className="text-2xl font-extrabold font-mono-tabular text-slate-900 mt-1">
              {stats.totalStudents}
            </p>
          </div>
        </div>
      </section>

      <HomeworkChecklistAndTagsPanel
        lang={lang}
        selectedDate={selectedDate}
        rosters={rosters}
        omrExams={omrExams}
        subjectiveEvals={subjectiveEvals}
        registerScanLogs={registerScanLogs}
        homeworkChecklists={homeworkChecklists}
        topicTags={topicTags}
        onSaveHomeworkChecklist={saveHomeworkChecklist}
        onDeleteHomeworkChecklist={deleteHomeworkChecklist}
        onSaveTopicTag={saveTopicTag}
        onDeleteTopicTag={deleteTopicTag}
      />
    </div>
  );
}
