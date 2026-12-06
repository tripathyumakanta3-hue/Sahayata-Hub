import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  GraduationCap,
  IndianRupee,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  CERTIFICATION_GUIDES,
  KAUSHAL_COURSE_CATEGORIES,
  KAUSHAL_SKILL_COURSES,
  type KaushalCourseCategory,
} from '../../data/kaushalCoursesData';
import { ReadAloudButton } from '../ReadAloudButton';

interface KaushalSkillCoursesPanelProps {
  lang: Language;
}

const STORAGE_KEY_ENROLLED = 'sahayata_kaushal_enrolled_courses_v1';
const STORAGE_KEY_COMPLETED_MODULES = 'sahayata_kaushal_completed_modules_v1';

function loadStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function KaushalSkillCoursesPanel({ lang }: KaushalSkillCoursesPanelProps) {
  const isOr = lang === 'or';
  const [section, setSection] = useState<'courses' | 'certifications'>('courses');
  const [category, setCategory] = useState<'all' | KaushalCourseCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCourseId, setExpandedCourseId] = useState<string>(KAUSHAL_SKILL_COURSES[0].id);
  const [enrolledIds, setEnrolledIds] = useState<string[]>(() =>
    loadStringArray(STORAGE_KEY_ENROLLED)
  );
  const [completedModules, setCompletedModules] = useState<string[]>(() =>
    loadStringArray(STORAGE_KEY_COMPLETED_MODULES)
  );
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ENROLLED, JSON.stringify(enrolledIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [enrolledIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_COMPLETED_MODULES, JSON.stringify(completedModules));
    } catch {
      // Ignore storage quota errors
    }
  }, [completedModules]);

  useEffect(() => {
    if (!statusNotice) return;
    const timer = window.setTimeout(() => setStatusNotice(null), 3800);
    return () => window.clearTimeout(timer);
  }, [statusNotice]);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return KAUSHAL_SKILL_COURSES.filter((course) => {
      if (category !== 'all' && course.category !== category) return false;
      if (!q) return true;
      const hay = [
        course.titleEn,
        course.titleOr,
        course.providerEn,
        course.schemeTag,
        course.summaryEn,
        course.certifyingBody,
        ...course.modules.map((m) => `${m.titleEn} ${m.titleOr}`),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [category, searchQuery]);

  const toggleEnroll = (courseId: string, title: string) => {
    setEnrolledIds((prev) => {
      const exists = prev.includes(courseId);
      const next = exists ? prev.filter((id) => id !== courseId) : [...prev, courseId];
      setStatusNotice(
        exists
          ? isOr
            ? `"${title}" ରୁ ନାମାଙ୍କନ ହଟାଗଲା।`
            : `Removed "${title}" from My Learning Plan.`
          : isOr
          ? `"${title}" ରେ ଡେମୋ ନାମାଙ୍କନ ସଫଳ ହେଲା! ମଡ୍ୟୁଲ୍ ଅଭ୍ୟାସ ଆରମ୍ଭ କରନ୍ତୁ।`
          : `Enrolled in "${title}" (Demo Mode). Track your vocational modules below.`
      );
      return next;
    });
    setExpandedCourseId(courseId);
  };

  const toggleModuleComplete = (moduleId: string) => {
    setCompletedModules((prev) =>
      prev.includes(moduleId) ? prev.filter((id) => id !== moduleId) : [...prev, moduleId]
    );
  };

  const totalModulesCount = KAUSHAL_SKILL_COURSES.reduce((acc, c) => acc + c.modules.length, 0);

  return (
    <div className="space-y-5">
      {/* Header Summary Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-semibold text-amber-800">
              {isOr
                ? 'ଦକ୍ଷତା ବିକାଶ · ବୃତ୍ତିଗତ ପ୍ରଶିକ୍ଷଣ · ପ୍ରମାଣପତ୍ର'
                : 'Skill Development · Vocational Training · Certification Guides'}
            </p>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
              {isOr ? 'କୌଶଳ ହବ୍ (Kaushal Hub)' : 'Kaushal Hub — Skills & Vocational Courses'}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isOr
                ? 'PMKVY 4.0, OSDA, RSETI ଓ ମିଶନ ଶକ୍ତି ଅଧୀନରେ ମାଗଣା ବୃତ୍ତିଗତ ପାଠ୍ୟକ୍ରମ, ପ୍ରାକ୍ଟିକାଲ୍ ମଡ୍ୟୁଲ୍ ଓ NSDC ପ୍ରମାଣପତ୍ର ମାର୍ଗଦର୍ଶିକା।'
                : 'Explore free government-sponsored skill courses under PMKVY 4.0, OSDA, RSETI, and Mission Shakti with step-by-step vocational modules and certification roadmaps.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <ReadAloudButton
              lang={lang}
              text={
                isOr
                  ? `କୌଶଳ ହବ୍। ${KAUSHAL_SKILL_COURSES.length}ଟି ମାଗଣା ଦକ୍ଷତା ବିକାଶ ପାଠ୍ୟକ୍ରମ ଏବଂ ${CERTIFICATION_GUIDES.length}ଟି ପ୍ରମାଣପତ୍ର ମାର୍ଗଦର୍ଶିକା ଉପଲବ୍ଧ।`
                  : `Kaushal Hub. ${KAUSHAL_SKILL_COURSES.length} vocational skill courses and ${CERTIFICATION_GUIDES.length} national certification guides are available offline.`
              }
            />
          </div>
        </div>

        {/* Clean Unboxed KPI Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
          <div>
            <p className="text-xs text-slate-500">{isOr ? 'ଉପଲବ୍ଧ ପାଠ୍ୟକ୍ରମ' : 'Skill Courses'}</p>
            <p className="text-xl font-extrabold text-slate-950 font-mono-tabular">
              {KAUSHAL_SKILL_COURSES.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">{isOr ? 'ନାମାଙ୍କିତ' : 'Enrolled (Demo)'}</p>
            <p className="text-xl font-extrabold text-emerald-800 font-mono-tabular">
              {enrolledIds.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">
              {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ ମଡ୍ୟୁଲ୍' : 'Modules Completed'}
            </p>
            <p className="text-xl font-extrabold text-slate-950 font-mono-tabular">
              {completedModules.length} / {totalModulesCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">
              {isOr ? 'ପ୍ରମାଣପତ୍ର ଗାଇଡ୍' : 'Certification Guides'}
            </p>
            <p className="text-xl font-extrabold text-slate-950 font-mono-tabular">
              {CERTIFICATION_GUIDES.length}
            </p>
          </div>
        </div>

        {/* Section Switcher: Courses vs Certification Guides */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div
            role="tablist"
            aria-label={isOr ? 'କୌଶଳ ବିଭାଗ' : 'Kaushal Hub sections'}
            className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200"
          >
            <button
              type="button"
              role="tab"
              aria-selected={section === 'courses'}
              onClick={() => setSection('courses')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[40px] ${
                section === 'courses'
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ପାଠ୍ୟକ୍ରମ ଓ ମଡ୍ୟୁଲ୍' : 'Courses & Modules'}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'certifications'}
              onClick={() => setSection('certifications')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[40px] ${
                section === 'certifications'
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <Award className="w-4 h-4 shrink-0" />
              <span>{isOr ? 'ପ୍ରମାଣପତ୍ର ମାର୍ଗଦର୍ଶିକା' : 'Certification Guides'}</span>
            </button>
          </div>

          {section === 'courses' && (
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isOr ? 'ସୌର, ପ୍ଲମ୍ବିଂ, Tally, ସିଲେଇ ଖୋଜନ୍ତୁ...' : 'Search solar, plumbing, Tally, tailoring...'
                }
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-700"
              />
            </div>
          )}
        </div>
      </section>

      {statusNotice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-950 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* VIEW 1: SKILL DEVELOPMENT COURSES & INTERACTIVE VOCATIONAL MODULES */}
      {section === 'courses' && (
        <div className="space-y-4">
          {/* Category Filter Bar */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {KAUSHAL_COURSE_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 border cursor-pointer min-h-[40px] ${
                    active
                      ? 'bg-emerald-800 text-white border-emerald-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  {isOr ? cat.labelOr : cat.labelEn}
                </button>
              );
            })}
          </div>

          {filteredCourses.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
              <p className="text-base font-bold text-slate-900">
                {isOr ? 'କୌଣସି ପାଠ୍ୟକ୍ରମ ମିଳିଲା ନାହିଁ' : 'No matching courses found'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setCategory('all');
                  setSearchQuery('');
                }}
                className="text-sm font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                {isOr ? 'ସମସ୍ତ ପାଠ୍ୟକ୍ରମ ଦେଖନ୍ତୁ' : 'Reset filters'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredCourses.map((course) => {
                const isExpanded = expandedCourseId === course.id;
                const isEnrolled = enrolledIds.includes(course.id);
                const doneCount = course.modules.filter((m) =>
                  completedModules.includes(m.id)
                ).length;
                const progressPct = Math.round(
                  (doneCount / Math.max(1, course.modules.length)) * 100
                );

                return (
                  <article
                    key={course.id}
                    className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
                  >
                    <div className="p-5 sm:p-6 space-y-4">
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-slate-500">
                            <span className="text-emerald-800 font-bold">{course.schemeTag}</span>
                            <span aria-hidden="true">·</span>
                            <span>{isOr ? course.levelOr : course.levelEn}</span>
                            <span aria-hidden="true">·</span>
                            <span>{isOr ? course.feeLabelOr : course.feeLabelEn}</span>
                            {isEnrolled && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-emerald-800 font-bold">
                                  {isOr ? 'ନାମାଙ୍କିତ' : 'Enrolled'} ({progressPct}%)
                                </span>
                              </>
                            )}
                          </div>

                          <h3 className="text-lg font-extrabold text-slate-950 leading-snug">
                            {isOr ? course.titleOr : course.titleEn}
                          </h3>
                          <p className="text-xs font-semibold text-slate-600">
                            {isOr ? course.providerOr : course.providerEn}
                          </p>
                          <p className="text-sm text-slate-700 leading-relaxed pt-1">
                            {isOr ? course.summaryOr : course.summaryEn}
                          </p>
                        </div>

                        <div className="flex flex-wrap md:flex-col items-stretch gap-2 shrink-0 md:min-w-[180px]">
                          <button
                            type="button"
                            onClick={() =>
                              toggleEnroll(course.id, isOr ? course.titleOr : course.titleEn)
                            }
                            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer min-h-[42px] inline-flex items-center justify-center gap-1.5 ${
                              isEnrolled
                                ? 'bg-emerald-50 text-emerald-900 border border-emerald-300 hover:bg-emerald-100'
                                : 'bg-slate-950 text-white hover:bg-slate-800'
                            }`}
                          >
                            {isEnrolled ? (
                              <>
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>{isOr ? 'ନାମାଙ୍କିତ' : 'Enrolled'}</span>
                              </>
                            ) : (
                              <>
                                <GraduationCap className="w-4 h-4 shrink-0" />
                                <span>{isOr ? 'ମାଗଣା ନାମାଙ୍କନ' : 'Enroll (Free Demo)'}</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCourseId(isExpanded ? '' : course.id)
                            }
                            aria-expanded={isExpanded}
                            className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 whitespace-nowrap cursor-pointer min-h-[40px] inline-flex items-center justify-center gap-1.5"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="w-4 h-4 shrink-0" />
                                <span>{isOr ? 'ମଡ୍ୟୁଲ୍ ଲୁଚାନ୍ତୁ' : 'Hide Modules'}</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-4 h-4 shrink-0" />
                                <span>
                                  {isOr
                                    ? `${course.modules.length}ଟି ମଡ୍ୟୁଲ୍ ଦେଖନ୍ତୁ`
                                    : `View ${course.modules.length} Modules`}
                                </span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Key Facts Row */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs text-slate-700">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                          <span>
                            <strong className="text-slate-900">
                              {isOr ? 'ଅବଧି:' : 'Duration:'}
                            </strong>{' '}
                            {isOr ? course.durationOr : course.durationEn}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <IndianRupee className="w-4 h-4 text-emerald-700 shrink-0" />
                          <span>
                            <strong className="text-slate-900">
                              {isOr ? 'ଆୟ ସମ୍ଭାବନା:' : 'Earning Scope:'}
                            </strong>{' '}
                            {isOr ? course.expectedIncomeOr : course.expectedIncomeEn}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-indigo-700 shrink-0" />
                          <span className="truncate">
                            <strong className="text-slate-900">
                              {isOr ? 'ଯୋଗ୍ୟତା:' : 'Eligibility:'}
                            </strong>{' '}
                            {isOr ? course.eligibilityOr : course.eligibilityEn}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Expandable Vocational Training Modules Checklist */}
                    {isExpanded && (
                      <div className="bg-slate-50 border-t border-slate-200 p-5 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-extrabold text-slate-950">
                              {isOr
                                ? 'ବୃତ୍ତିଗତ ପ୍ରଶିକ୍ଷଣ ମଡ୍ୟୁଲ୍ ଓ ପ୍ରାକ୍ଟିକାଲ୍ ତାଲିକା'
                                : 'Vocational Training Syllabus & Practical Checklist'}
                            </h4>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {isOr
                                ? `ପ୍ରମାଣପତ୍ର ସଂସ୍ଥା: ${course.certifyingBody}`
                                : `Certifying Body: ${course.certifyingBody}`}
                            </p>
                          </div>
                          <a
                            href={course.portalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 hover:underline whitespace-nowrap"
                          >
                            <span>{isOr ? 'ସରକାରୀ ପୋର୍ଟାଲ୍' : 'Official Training Portal'}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>

                        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
                          {course.modules.map((mod, idx) => {
                            const checked = completedModules.includes(mod.id);
                            return (
                              <label
                                key={mod.id}
                                className="flex items-start gap-3 p-4 cursor-pointer hover:bg-slate-50 transition-colors"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleModuleComplete(mod.id)}
                                  className="mt-1 w-4 h-4 accent-emerald-800 cursor-pointer shrink-0"
                                />
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span
                                      className={`text-sm font-bold ${
                                        checked ? 'line-through text-slate-500' : 'text-slate-950'
                                      }`}
                                    >
                                      {idx + 1}. {isOr ? mod.titleOr : mod.titleEn}
                                    </span>
                                    <span className="text-xs font-mono-tabular font-semibold text-slate-500">
                                      {mod.hours} {isOr ? 'ଘଣ୍ଟା' : 'hrs'}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-600 leading-relaxed">
                                    <strong className="text-slate-800">
                                      {isOr ? 'ପ୍ରାକ୍ଟିକାଲ୍ କାମ:' : 'Hands-on Task:'}
                                    </strong>{' '}
                                    {isOr ? mod.practicalTaskOr : mod.practicalTaskEn}
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: CERTIFICATION GUIDES */}
      {section === 'certifications' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {CERTIFICATION_GUIDES.map((guide) => (
            <article
              key={guide.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-5"
            >
              <div className="space-y-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-emerald-800">{guide.authority}</p>
                  <h3 className="text-base font-extrabold text-slate-950 leading-snug">
                    {isOr ? guide.titleOr : guide.titleEn}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {isOr ? guide.idealForOr : guide.idealForEn}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <p className="text-slate-500">{isOr ? 'ଅବଧି' : 'Duration'}</p>
                    <p className="font-bold text-slate-900 mt-0.5">
                      {isOr ? guide.durationOr : guide.durationEn}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">{isOr ? 'ଖର୍ଚ୍ଚ' : 'Fee'}</p>
                    <p className="font-bold text-emerald-800 mt-0.5">
                      {isOr ? guide.costOr : guide.costEn}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <p className="text-xs font-bold text-slate-900">
                    {isOr ? 'ପ୍ରମାଣପତ୍ର ପାଇବାର ପଦକ୍ଷେପ' : 'Step-by-Step Process'}
                  </p>
                  <ol className="space-y-1.5 text-xs text-slate-700 list-decimal list-inside leading-relaxed">
                    {(isOr ? guide.stepsOr : guide.stepsEn).map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <p className="text-xs font-bold text-slate-900">
                    {isOr ? 'ଆବଶ୍ୟକ କାଗଜପତ୍ର' : 'Required Documents'}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {(isOr ? guide.documentsOr : guide.documentsEn).join(' · ')}
                  </p>
                </div>
              </div>

              <a
                href={guide.portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-white px-4 py-2.5 text-xs font-bold min-h-[42px] whitespace-nowrap"
              >
                <span>{isOr ? 'ଅଫିସିଆଲ୍ ପୋର୍ଟାଲ୍ ଖୋଲନ୍ତୁ' : 'Open Official Portal'}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
