import { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Search,
  RefreshCw,
  UserCog,
  Database,
  Bell,
  ChevronRight,
  SlidersHorizontal,
  Cloud,
  FileText,
} from 'lucide-react';
import type { Language } from '../types';
import { useCareerOpportunity } from '../context/CareerOpportunityContext';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import {
  computeProfileCompleteness,
  type JobSector,
  type WorkMode,
} from '../utils/careerMatchingEngine';
import { CareerProfilePanel } from '../components/career/CareerProfilePanel';
import { CareerPipelinePanel } from '../components/career/CareerPipelinePanel';
import {
  CareerJobDetailDrawer,
  formatReadableDate,
  formatWorkModeLabel,
  getDeadlineUrgency,
} from '../components/career/CareerJobDetailDrawer';
import { CareerAlertsTrackerPanel } from '../components/career/CareerAlertsTrackerPanel';
import { CareerGuidancePanel } from '../components/career/CareerGuidancePanel';

interface CareerOpportunityHubProps {
  lang: Language;
  initialFocusJobId?: string | null;
}

type CareerTab = 'matches' | 'guidance' | 'profile' | 'pipeline' | 'alerts';
type SortOption = 'match' | 'newest' | 'salary' | 'deadline';

export function CareerOpportunityHub({
  lang,
  initialFocusJobId = null,
}: CareerOpportunityHubProps) {
  const isOr = lang === 'or';
  const { user, signingIn, signIn } = useFirebaseAuth();
  const {
    profile,
    updateProfile,
    pipeline,
    loadingJobs,
    syncing,
    streamConnected,
    error,
    evaluatedMatches,
    applications,
    notifications,
    unreadCount,
    triggerSync,
    updatePipelineConfig,
    saveOrUpdateApplication,
    removeApplication,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    requestBrowserNotificationPermission,
  } = useCareerOpportunity();

  const [activeTab, setActiveTab] = useState<CareerTab>('matches');
  const [searchQuery, setSearchQuery] = useState('');
  const [sectorFilter, setSectorFilter] = useState<'all' | JobSector>('all');
  const [modeFilter, setModeFilter] = useState<'all' | WorkMode>('all');
  const [minMatchFilter, setMinMatchFilter] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortOption>('match');
  const [selectedJobId, setSelectedJobId] = useState<string | null>(initialFocusJobId);
  const [detailModalOpen, setDetailModalOpen] = useState<boolean>(Boolean(initialFocusJobId));

  useEffect(() => {
    if (initialFocusJobId) {
      setSelectedJobId(initialFocusJobId);
      setDetailModalOpen(true);
      setActiveTab('matches');
    }
  }, [initialFocusJobId]);

  const strongMatchCount = useMemo(
    () => evaluatedMatches.filter((m) => m.matchScore >= 75).length,
    [evaluatedMatches]
  );
  const goodMatchCount = useMemo(
    () => evaluatedMatches.filter((m) => m.matchScore >= 55 && m.matchScore < 75).length,
    [evaluatedMatches]
  );

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = evaluatedMatches.filter((item) => {
      if (sectorFilter !== 'all' && item.job.sector !== sectorFilter) return false;
      if (modeFilter !== 'all' && item.job.workMode !== modeFilter) return false;
      if (item.matchScore < minMatchFilter) return false;
      if (!q) return true;
      const hay = [
        item.job.title,
        item.job.organization,
        item.job.domain,
        item.job.location,
        item.job.state,
        item.job.educationLabel,
        item.job.sourceName,
        ...item.job.requiredSkills,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    const sorted = [...list];
    if (sortBy === 'newest') {
      sorted.sort(
        (a, b) => new Date(b.job.postedAt).getTime() - new Date(a.job.postedAt).getTime()
      );
    } else if (sortBy === 'salary') {
      sorted.sort((a, b) => b.job.salaryMaxMonthly - a.job.salaryMaxMonthly);
    } else if (sortBy === 'deadline') {
      sorted.sort((a, b) => {
        if (!a.job.deadlineDate && !b.job.deadlineDate) return b.matchScore - a.matchScore;
        if (!a.job.deadlineDate) return 1;
        if (!b.job.deadlineDate) return -1;
        return a.job.deadlineDate.localeCompare(b.job.deadlineDate);
      });
    } else {
      sorted.sort((a, b) => b.matchScore - a.matchScore);
    }
    return sorted;
  }, [evaluatedMatches, searchQuery, sectorFilter, modeFilter, minMatchFilter, sortBy]);

  const activeMatch = useMemo(() => {
    if (!selectedJobId) return null;
    const fromFiltered = filteredMatches.find((m) => m.job.id === selectedJobId);
    if (fromFiltered) return fromFiltered;
    return evaluatedMatches.find((m) => m.job.id === selectedJobId) ?? null;
  }, [filteredMatches, evaluatedMatches, selectedJobId]);

  const appByJobId = useMemo(() => {
    const map = new Map(applications.map((a) => [a.jobId, a]));
    return map;
  }, [applications]);

  const completeness = computeProfileCompleteness(profile);

  const openJobDetails = (jobId: string) => {
    setSelectedJobId(jobId);
    setDetailModalOpen(true);
  };

  const handleInspectFromAlert = (jobId: string) => {
    setSectorFilter('all');
    setModeFilter('all');
    setMinMatchFilter(0);
    setSearchQuery('');
    setSelectedJobId(jobId);
    setDetailModalOpen(true);
    setActiveTab('matches');
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSectorFilter('all');
    setModeFilter('all');
    setMinMatchFilter(0);
    setSortBy('match');
  };

  const tabs: Array<{
    id: CareerTab;
    label: string;
    icon: typeof Briefcase;
    count?: number;
  }> = [
    {
      id: 'matches',
      label: isOr ? 'ମ୍ୟାଚ୍ ଚାକିରି' : 'Matched Opportunities',
      icon: Briefcase,
      count: evaluatedMatches.length,
    },
    {
      id: 'guidance',
      label: isOr ? 'ରିଜ୍ୟୁମ୍ ଓ ସାକ୍ଷାତକାର' : 'Resume & Interview',
      icon: FileText,
    },
    {
      id: 'profile',
      label: isOr ? 'ମୋ ପ୍ରୋଫାଇଲ୍' : 'My Profile',
      icon: UserCog,
    },
    {
      id: 'pipeline',
      label: isOr ? 'ଇଞ୍ଜେସନ୍ ପାଇପଲାଇନ୍' : 'Ingestion Pipeline',
      icon: Database,
    },
    {
      id: 'alerts',
      label: isOr ? 'ଆଲର୍ଟ ଓ ଟ୍ରାକର୍' : 'Alerts & Tracker',
      icon: Bell,
      count: unreadCount > 0 ? unreadCount : undefined,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Workspace Header & Single Primary Action */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span>{isOr ? 'ସହାୟତା ହବ୍' : 'Sahayata Hub'}</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-slate-800">
                {isOr ? 'କ୍ୟାରିଅର ଓ ନିଯୁକ୍ତି' : 'Career & Opportunity'}
              </span>
              <span aria-hidden="true">·</span>
              <span className={streamConnected ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                {streamConnected
                  ? isOr
                    ? 'ଲାଇଭ୍ ଷ୍ଟ୍ରିମ୍ ସକ୍ରିୟ'
                    : 'Live Alert Stream Active'
                  : isOr
                  ? 'ଅଫଲାଇନ୍ କ୍ୟାସ୍'
                  : 'Local Cache'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 [text-wrap:balance]">
              {isOr
                ? 'ସରକାରୀ ଓ ଘରୋଇ ଚାକିରି ମ୍ୟାଚିଂ ଡ୍ୟାଶବୋର୍ଡ'
                : 'Government & Private Career Opportunity Hub'}
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl">
              {isOr
                ? 'ଆପଣଙ୍କ ଶିକ୍ଷାଗତ ଯୋଗ୍ୟତା, ଦକ୍ଷତା ଓ ସ୍ଥାନ ଅନୁଯାୟୀ ନିରନ୍ତର ଅଦ୍ୟତନ ହେଉଥିବା ସରକାରୀ ଓ ଘରୋଇ ପଦବୀ ଖୋଜନ୍ତୁ।'
                : 'Continuously ingested government recruitment bulletins and private job APIs, ranked transparently against your qualifications, skills, and preferences.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!user && (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signIn()}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
              >
                <Cloud className="w-4 h-4 text-slate-600 shrink-0" />
                <span>{isOr ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍' : 'Sign in to Sync'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={syncing}
              onClick={() => void triggerSync({ useAiDiscovery: false })}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${syncing ? 'animate-spin' : ''}`} />
              <span>
                {syncing
                  ? isOr
                    ? 'ସିଙ୍କ୍ ହେଉଛି...'
                    : 'Syncing Feed...'
                  : isOr
                  ? 'ନୂତନ ଚାକିରି ସିଙ୍କ୍'
                  : 'Sync Live Feed'}
              </span>
            </button>
          </div>
        </div>

        {/* Full-Width 4-Column Tabular KPI Summary Row */}
        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
          <div>
            <dt className="text-xs font-medium text-slate-500">
              {isOr ? 'ଉଚ୍ଚ ମ୍ୟାଚ୍ (≥75%)' : 'Strong Matches (≥75%)'}
            </dt>
            <dd className="text-2xl font-bold text-emerald-800 font-mono tabular-nums mt-0.5">
              {strongMatchCount}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">
              {isOr ? 'ମୋଟ ସକ୍ରିୟ ପଦବୀ' : 'Active Postings'}
            </dt>
            <dd className="text-2xl font-bold text-slate-950 font-mono tabular-nums mt-0.5">
              {pipeline?.totalJobs ?? 0}{' '}
              <span className="text-xs font-sans font-medium text-slate-500">
                ({pipeline?.governmentCount ?? 0}G / {pipeline?.privateCount ?? 0}P)
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">
              {isOr ? 'ପ୍ରୋଫାଇଲ୍ ପ୍ରସ୍ତୁତି' : 'Profile Readiness'}
            </dt>
            <dd className="text-2xl font-bold text-slate-950 font-mono tabular-nums mt-0.5">
              {completeness}%
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">
              {isOr ? 'ଅପଠିତ ଆଲର୍ଟ' : 'Unread Alerts'}
            </dt>
            <dd className="text-2xl font-bold text-slate-950 font-mono tabular-nums mt-0.5">
              {unreadCount}
            </dd>
          </div>
        </dl>

        {/* Clean Single-Line Segmented Workspace Tabs */}
        <div
          role="tablist"
          aria-label="Career hub sections"
          className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl overflow-x-auto no-scrollbar"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
                  active
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className="font-mono tabular-nums text-xs text-emerald-800 font-bold">
                    ({tab.count})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-rose-800">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void triggerSync({ useAiDiscovery: false })}
            className="text-xs font-bold underline whitespace-nowrap cursor-pointer"
          >
            {isOr ? 'ପୁନଃ ଚେଷ୍ଟା' : 'Retry'}
          </button>
        </div>
      )}

      {/* TAB 1: MATCHED OPPORTUNITIES (Master-Detail Split Workspace) */}
      {activeTab === 'matches' && (
        <div className="space-y-4">
          {/* Filter & Search Toolbar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isOr
                    ? 'ପଦବୀ, ସଂସ୍ଥା (OSSC, RRB, React), ସ୍ଥାନ କିମ୍ବା ଦକ୍ଷତା ଖୋଜନ୍ତୁ...'
                    : 'Search role, organization (OSSC, IBPS, React), location, or skill...'
                }
                className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 bg-slate-50/50 focus:bg-white focus:outline-none focus:border-emerald-700 min-h-[42px]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Sector Segmented Filter */}
              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-xl">
                {(
                  [
                    { id: 'all', en: 'All', or: 'ସବୁ' },
                    { id: 'government', en: 'Govt', or: 'ସରକାରୀ' },
                    { id: 'private', en: 'Private', or: 'ଘରୋଇ' },
                  ] as Array<{ id: 'all' | JobSector; en: string; or: string }>
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSectorFilter(s.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[36px] ${
                      sectorFilter === s.id
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {isOr ? s.or : s.en}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter by work mode"
                value={modeFilter}
                onChange={(e) => setModeFilter(e.target.value as 'all' | WorkMode)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white min-h-[40px]"
              >
                <option value="all">{isOr ? 'ସବୁ ମୋଡ୍' : 'All Modes'}</option>
                <option value="onsite">{isOr ? 'ଅଫିସ୍' : 'On-site'}</option>
                <option value="hybrid">{isOr ? 'ହାଇବ୍ରିଡ୍' : 'Hybrid'}</option>
                <option value="remote">{isOr ? 'ରିମୋଟ୍' : 'Remote'}</option>
              </select>

              <select
                aria-label="Minimum match filter"
                value={minMatchFilter}
                onChange={(e) => setMinMatchFilter(Number(e.target.value))}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white font-mono tabular-nums min-h-[40px]"
              >
                <option value={0}>{isOr ? 'ସବୁ ମ୍ୟାଚ୍ %' : 'Any Match %'}</option>
                <option value={55}>≥ 55% Match</option>
                <option value={70}>≥ 70% Match</option>
                <option value={80}>≥ 80% Match</option>
              </select>

              <select
                aria-label="Sort opportunities"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white min-h-[40px]"
              >
                <option value="match">{isOr ? 'ସର୍ବାଧିକ ମ୍ୟାଚ୍' : 'Best Match'}</option>
                <option value="newest">{isOr ? 'ନୂତନତମ' : 'Newest Posted'}</option>
                <option value="salary">{isOr ? 'ସର୍ବାଧିକ ଦରମା' : 'Highest Pay'}</option>
                <option value="deadline">{isOr ? 'ଶୀଘ୍ର ଶେଷ ତାରିଖ' : 'Earliest Deadline'}</option>
              </select>
            </div>
          </div>

          {/* Loading Skeleton */}
          {loadingJobs ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 animate-pulse"
                >
                  <div className="h-3 w-40 bg-slate-200 rounded" />
                  <div className="h-5 w-3/4 bg-slate-200 rounded" />
                  <div className="h-3.5 w-1/2 bg-slate-100 rounded" />
                  <div className="h-3 w-full bg-slate-100 rounded" />
                </div>
              ))}
            </div>
          ) : filteredMatches.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
              <SlidersHorizontal className="w-7 h-7 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-900">
                {isOr ? 'ଏହି ଫିଲ୍ଟର୍ ସହିତ କୌଣସି ଚାକିରି ମିଳିଲା ନାହିଁ' : 'No opportunities match the active filters'}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {isOr
                  ? 'ଫିଲ୍ଟର୍ ରିସେଟ୍ କରନ୍ତୁ କିମ୍ବା ଇଞ୍ଜେସନ୍ ପାଇପଲାଇନ୍ ରୁ ନୂତନ ପଦବୀ ସନ୍ଧାନ କରନ୍ତୁ।'
                  : 'Reset filters to browse all ingested openings, or run a live web discovery scan from the Ingestion Pipeline tab.'}
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer min-h-[40px]"
              >
                {isOr ? 'ଫିଲ୍ଟର୍ ରିସେଟ୍ କରନ୍ତୁ' : 'Reset Filters'}
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600">
                <span className="font-mono tabular-nums font-bold text-slate-800">
                  {filteredMatches.length}{' '}
                  {isOr
                    ? 'ଟି ପଦବୀ · ସମ୍ପୂର୍ଣ୍ଣ ବିବରଣୀ ଦେଖିବାକୁ ଯେକୌଣସି କାର୍ଡ ଉପରେ ଟ୍ୟାପ୍ କରନ୍ତୁ'
                    : 'opportunities · Tap any job card to view full details & apply'}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className="font-bold text-emerald-800 hover:underline cursor-pointer"
                >
                  {isOr ? 'ପ୍ରୋଫାଇଲ୍ ସୁଧାରନ୍ତୁ' : 'Tune Profile'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredMatches.map((item) => {
                  const isSelected = detailModalOpen && selectedJobId === item.job.id;
                  const tracked = appByJobId.get(item.job.id);
                  const urgency = getDeadlineUrgency(item.job.deadlineDate, lang);
                  const scoreClass =
                    item.matchScore >= 75
                      ? 'text-emerald-800'
                      : item.matchScore >= 55
                      ? 'text-amber-700'
                      : 'text-slate-600';
                  const vacancyLabel = item.job.vacanciesCount
                    ? isOr
                      ? `${item.job.vacanciesCount.toLocaleString('en-IN')} ପଦବୀ`
                      : `${item.job.vacanciesCount.toLocaleString('en-IN')} ${
                          item.job.vacanciesCount === 1 ? 'Post' : 'Posts'
                        }`
                    : isOr
                    ? 'ଏକାଧିକ ପଦବୀ'
                    : 'Multiple Posts';

                  return (
                    <button
                      key={item.job.id}
                      type="button"
                      onClick={() => openJobDetails(item.job.id)}
                      className={`group text-left bg-white border rounded-2xl p-4 sm:p-5 transition-all cursor-pointer flex flex-col justify-between gap-4 hover:border-emerald-700 hover:shadow-md focus-visible:outline-emerald-700 ${
                        isSelected
                          ? 'border-emerald-700 ring-2 ring-emerald-700/20'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="space-y-2 min-w-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span
                              className={
                                item.job.sector === 'government'
                                  ? 'text-emerald-800 font-bold'
                                  : 'text-indigo-700 font-bold'
                              }
                            >
                              {item.job.sector === 'government'
                                ? isOr
                                  ? 'ସରକାରୀ'
                                  : 'Government'
                                : isOr
                                ? 'ଘରୋଇ'
                                : 'Private'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatWorkModeLabel(item.job.workMode, lang)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums font-semibold text-slate-700">
                              {vacancyLabel}
                            </span>
                            {tracked && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-emerald-800 font-bold">{tracked.status}</span>
                              </>
                            )}
                          </div>

                          <span
                            className={`text-base font-extrabold font-mono tabular-nums shrink-0 ${scoreClass}`}
                          >
                            {item.matchScore}%
                          </span>
                        </div>

                        <h3 className="text-base font-extrabold text-slate-950 group-hover:text-emerald-900 leading-snug line-clamp-2">
                          {item.job.title}
                        </h3>

                        <p className="text-xs sm:text-sm font-medium text-slate-700 truncate">
                          {item.job.organization}
                        </p>

                        <p className="text-xs font-mono tabular-nums text-slate-600 truncate">
                          {item.job.location} · {item.job.salaryDisplay}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="text-slate-500">
                            {isOr ? 'ଶେଷ ତାରିଖ:' : 'Last Date:'}{' '}
                          </span>
                          <span
                            className={`font-mono tabular-nums font-bold ${
                              urgency.urgent ? 'text-rose-700' : 'text-slate-800'
                            }`}
                          >
                            {formatReadableDate(item.job.deadlineDate, lang)}
                          </span>
                        </div>

                        <span className="inline-flex items-center gap-1 font-bold text-emerald-800 group-hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0">
                          <span>{isOr ? 'ବିବରଣୀ ଦେଖନ୍ତୁ' : 'View Details'}</span>
                          <ChevronRight className="w-4 h-4 shrink-0" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PROFILE MANAGEMENT */}
      {activeTab === 'profile' && (
        <CareerProfilePanel
          lang={lang}
          profile={profile}
          strongMatchCount={strongMatchCount}
          goodMatchCount={goodMatchCount}
          onUpdateProfile={updateProfile}
          onRequestBrowserPush={requestBrowserNotificationPermission}
          onDoneNavigateToMatches={() => setActiveTab('matches')}
        />
      )}

      {/* TAB 3: AUTOMATED SCRAPING & API INGESTION PIPELINE */}
      {activeTab === 'pipeline' && (
        <CareerPipelinePanel
          lang={lang}
          pipeline={pipeline}
          syncing={syncing}
          streamConnected={streamConnected}
          onTriggerSync={triggerSync}
          onUpdateConfig={updatePipelineConfig}
        />
      )}

      {/* TAB 2: RESUME, INTERVIEW GUIDANCE & YOUTH OPPORTUNITIES */}
      {activeTab === 'guidance' && (
        <CareerGuidancePanel
          lang={lang}
          profile={profile}
          onEditProfile={() => setActiveTab('profile')}
        />
      )}

      {/* TAB 4: REAL-TIME ALERTS & APPLICATION TRACKER */}
      {activeTab === 'alerts' && (
        <CareerAlertsTrackerPanel
          lang={lang}
          notifications={notifications}
          applications={applications}
          onMarkRead={markNotificationRead}
          onMarkAllRead={markAllNotificationsRead}
          onDeleteNotification={deleteNotification}
          onInspectJob={handleInspectFromAlert}
          onUpdateApplicationStatus={(app, status) => {
            const found = evaluatedMatches.find((m) => m.job.id === app.jobId);
            if (found) {
              saveOrUpdateApplication(found.job, found.matchScore, status, app.notes);
            } else {
              saveOrUpdateApplication(
                {
                  id: app.jobId,
                  title: app.jobTitle,
                  organization: app.organization,
                  sector: app.sector,
                  departmentOrIndustry: '',
                  domain: '',
                  location: app.location,
                  state: '',
                  workMode: 'onsite',
                  minEducation: 'graduate',
                  educationLabel: '',
                  requiredSkills: [],
                  minExperienceYears: 0,
                  maxExperienceYears: 5,
                  salaryMinMonthly: 0,
                  salaryMaxMonthly: 0,
                  salaryDisplay: '',
                  vacanciesCount: null,
                  ageLimitMin: null,
                  ageLimitMax: null,
                  deadlineDate: null,
                  postedAt: app.savedAt,
                  ingestedAt: app.savedAt,
                  sourceId: 'tracked',
                  sourceName: 'Tracked',
                  sourceType: 'VERIFIED_PORTAL',
                  applyUrl: app.applyUrl,
                  summary: '',
                  highlights: [],
                },
                app.matchScore,
                status,
                app.notes
              );
            }
          }}
          onRemoveApplication={removeApplication}
        />
      )}

      {/* JOB DETAILS MODAL / DRAWER (Opens immediately on tapping any job card) */}
      {activeMatch && (
        <CareerJobDetailDrawer
          open={detailModalOpen}
          lang={lang}
          evaluated={activeMatch}
          profile={profile}
          savedApp={appByJobId.get(activeMatch.job.id)}
          onClose={() => setDetailModalOpen(false)}
          onSaveStatus={(status, notes) =>
            saveOrUpdateApplication(
              activeMatch.job,
              activeMatch.matchScore,
              status,
              notes
            )
          }
          onRemoveSaved={() => removeApplication(activeMatch.job.id)}
        />
      )}
    </div>
  );
}
