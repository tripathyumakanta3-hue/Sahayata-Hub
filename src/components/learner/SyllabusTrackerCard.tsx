import React, { useEffect, useState } from 'react';
import { BookOpenCheck, Minus, Plus } from 'lucide-react';
import type { Language } from '../../types';
import {
  addSyllabusItem,
  loadSyllabusItems,
  subscribeSchoolStore,
  updateSyllabusProgress,
  type SyllabusTrackItem,
} from '../../utils/schoolDataStore';

interface SyllabusTrackerCardProps {
  lang: Language;
  heading?: string;
}

export function SyllabusTrackerCard({ lang, heading }: SyllabusTrackerCardProps) {
  const isOr = lang === 'or';
  const [items, setItems] = useState<SyllabusTrackItem[]>(() => loadSyllabusItems());
  const [showAdd, setShowAdd] = useState(false);
  const [grade, setGrade] = useState('Class 10');
  const [subject, setSubject] = useState('');
  const [teacher, setTeacher] = useState('');
  const [totalChapters, setTotalChapters] = useState(10);
  const [currentUnit, setCurrentUnit] = useState('');

  useEffect(() => {
    return subscribeSchoolStore(() => setItems(loadSyllabusItems()));
  }, []);

  const totalChaptersAll = items.reduce((s, i) => s + i.totalChapters, 0);
  const completedChaptersAll = items.reduce((s, i) => s + i.completedChapters, 0);
  const overallPct =
    totalChaptersAll > 0 ? Math.round((completedChaptersAll / totalChaptersAll) * 100) : 0;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    setItems(
      addSyllabusItem({
        grade,
        subject: subject.trim(),
        teacher: teacher.trim() || 'Class Teacher',
        totalChapters: Math.max(1, Math.min(40, totalChapters)),
        completedChapters: 0,
        currentUnit: currentUnit.trim() || 'Unit 1',
      })
    );
    setSubject('');
    setTeacher('');
    setCurrentUnit('');
    setShowAdd(false);
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-slate-900 text-white inline-flex items-center justify-center shrink-0">
            <BookOpenCheck className="w-5 h-5" />
          </span>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-950">
              {heading || (isOr ? 'ପାଠ୍ୟକ୍ରମ ପ୍ରଗତି ଟ୍ରାକର୍' : 'Syllabus Completion Tracker')}
            </h3>
            <p className="text-xs text-slate-500">
              {isOr
                ? `ସାମଗ୍ରିକ ଅଗ୍ରଗତି · ${completedChaptersAll}/${totalChaptersAll} ଅଧ୍ୟାୟ (${overallPct}%)`
                : `School-wide progress · ${completedChaptersAll}/${totalChaptersAll} chapters (${overallPct}%)`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer min-h-[40px] whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showAdd ? (isOr ? 'ବନ୍ଦ' : 'Cancel') : isOr ? 'ବିଷୟ ଯୋଗ କରନ୍ତୁ' : 'Add Subject'}</span>
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pb-4 border-b border-slate-100"
        >
          <select
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900"
          >
            {['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'].map(
              (cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              )
            )}
          </select>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={isOr ? 'ବିଷୟ ନାମ *' : 'Subject name *'}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs text-slate-900"
          />
          <input
            type="text"
            value={teacher}
            onChange={(e) => setTeacher(e.target.value)}
            placeholder={isOr ? 'ଶିକ୍ଷକଙ୍କ ନାମ' : 'Teacher name'}
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs text-slate-900"
          />
          <input
            type="number"
            min={1}
            max={40}
            value={totalChapters}
            onChange={(e) => setTotalChapters(Number(e.target.value) || 10)}
            placeholder="Chapters"
            className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs font-mono-tabular text-slate-900"
          />
          <button
            type="submit"
            className="min-h-[42px] rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold cursor-pointer"
          >
            {isOr ? 'ସଂରକ୍ଷଣ କରନ୍ତୁ' : 'Save Subject'}
          </button>
        </form>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
              <th className="py-2.5 pr-4">{isOr ? 'ଶ୍ରେଣୀ / ବିଷୟ' : 'Class / Subject'}</th>
              <th className="py-2.5 pr-4">{isOr ? 'ଶିକ୍ଷକ' : 'Teacher'}</th>
              <th className="py-2.5 pr-4">{isOr ? 'ବର୍ତ୍ତମାନ ଏକକ' : 'Current Unit'}</th>
              <th className="py-2.5 pr-4">{isOr ? 'ପ୍ରଗତି' : 'Progress'}</th>
              <th className="py-2.5 text-right">{isOr ? 'ଅଧ୍ୟାୟ' : 'Chapters'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {items.map((item) => {
              const pct = Math.round((item.completedChapters / Math.max(1, item.totalChapters)) * 100);
              return (
                <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <p className="font-semibold text-slate-900">{item.subject}</p>
                    <p className="text-xs text-slate-500">{item.grade}</p>
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-700 whitespace-nowrap">
                    {item.teacher}
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600 max-w-[220px] truncate">
                    {item.currentUnit}
                  </td>
                  <td className="py-3 pr-4 min-w-[140px]">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-200 ${
                            pct >= 75
                              ? 'bg-emerald-700'
                              : pct >= 45
                                ? 'bg-amber-600'
                                : 'bg-rose-600'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono-tabular text-xs font-semibold text-slate-800 w-9 text-right">
                        {pct}%
                      </span>
                    </div>
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setItems(updateSyllabusProgress(item.id, item.completedChapters - 1))
                        }
                        disabled={item.completedChapters <= 0}
                        aria-label="Decrease completed chapters"
                        className="w-7 h-7 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono-tabular text-xs font-semibold text-slate-900 w-10 text-center">
                        {item.completedChapters}/{item.totalChapters}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setItems(updateSyllabusProgress(item.id, item.completedChapters + 1))
                        }
                        disabled={item.completedChapters >= item.totalChapters}
                        aria-label="Increase completed chapters"
                        className="w-7 h-7 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
