import { useEffect, useState } from 'react';
import {
  Briefcase,
  GraduationCap,
  Landmark,
  Megaphone,
  Wrench,
} from 'lucide-react';
import type { Language } from '../types';
import { stopSpeaking } from '../utils/speech';
import { SubTabGrid, type SubTabGridItem } from '../components/SubTabGrid';
import { KaushalSkillCoursesPanel } from '../components/helpdesk/KaushalSkillCoursesPanel';
import { RojgarSebaDirectory } from '../components/helpdesk/RojgarSebaDirectory';
import { CivicIssuesHub } from './CivicIssuesHub';
import { CareerOpportunityHub } from './CareerOpportunityHub';
import { GovernmentSchemeHelpdesk } from './GovernmentSchemeHelpdesk';

export type HelpdeskSubTab = 'kaushal' | 'rojgar' | 'civic' | 'career' | 'schemes';

interface HelpdeskHubProps {
  lang: Language;
  initialSubTab?: HelpdeskSubTab;
  initialFocusJobId?: string | null;
  initialFocusReportId?: string | null;
}

const HELPDESK_SUBTAB_STORAGE_KEY = 'sahayata_helpdesk_active_subtab_v1';

interface HelpdeskTabMeta {
  id: HelpdeskSubTab;
  icon: typeof GraduationCap;
  iconBg: string;
  activeCardClass: string;
  labelEn: string;
  labelOr: string;
  shortDescEn: string;
  shortDescOr: string;
}

const HELPDESK_TABS: HelpdeskTabMeta[] = [
  {
    id: 'kaushal',
    icon: GraduationCap,
    iconBg: 'bg-amber-600 text-white',
    activeCardClass: 'bg-amber-800 text-white border-amber-900 shadow-md shadow-amber-950/15',
    labelEn: 'Kaushal Hub',
    labelOr: 'କୌଶଳ ହବ୍',
    shortDescEn: 'Skill courses & certificates',
    shortDescOr: 'ଦକ୍ଷତା କୋର୍ସ ଓ ପ୍ରମାଣପତ୍ର',
  },
  {
    id: 'rojgar',
    icon: Wrench,
    iconBg: 'bg-emerald-700 text-white',
    activeCardClass: 'bg-emerald-900 text-white border-emerald-950 shadow-md shadow-emerald-950/15',
    labelEn: 'Rojgar Seba',
    labelOr: 'ରୋଜଗାର ସେବା',
    shortDescEn: 'Local trades & wage directory',
    shortDescOr: 'ସ୍ଥାନୀୟ ଶ୍ରମିକ ଓ କାରିଗର',
  },
  {
    id: 'civic',
    icon: Megaphone,
    iconBg: 'bg-rose-600 text-white',
    activeCardClass: 'bg-slate-950 text-white border-slate-950 shadow-md shadow-slate-950/15',
    labelEn: 'Civic Report',
    labelOr: 'ନାଗରିକ ରିପୋର୍ଟ',
    shortDescEn: '30-district grievance tracker',
    shortDescOr: '୩୦ ଜିଲ୍ଲା ଅଭିଯୋଗ ଟ୍ରାକର୍',
  },
  {
    id: 'career',
    icon: Briefcase,
    iconBg: 'bg-indigo-600 text-white',
    activeCardClass: 'bg-indigo-900 text-white border-indigo-950 shadow-md shadow-indigo-950/15',
    labelEn: 'Career & Job',
    labelOr: 'କ୍ୟାରିଅର ଓ ଚାକିରି',
    shortDescEn: 'Govt & private job alerts',
    shortDescOr: 'ସରକାରୀ ଓ ବେସରକାରୀ ଚାକିରି',
  },
  {
    id: 'schemes',
    icon: Landmark,
    iconBg: 'bg-teal-700 text-white',
    activeCardClass: 'bg-teal-900 text-white border-teal-950 shadow-md shadow-teal-950/15',
    labelEn: 'Scheme Helpdesk',
    labelOr: 'ଯୋଜନା ହେଲ୍ପଡେସ୍କ',
    shortDescEn: 'Odisha & Central welfare schemes',
    shortDescOr: 'ଓଡ଼ିଶା ଓ କେନ୍ଦ୍ର ସରକାରୀ ଯୋଜନା',
  },
];

function loadSavedSubTab(): HelpdeskSubTab {
  try {
    const raw = localStorage.getItem(HELPDESK_SUBTAB_STORAGE_KEY);
    if (
      raw === 'kaushal' ||
      raw === 'rojgar' ||
      raw === 'civic' ||
      raw === 'career' ||
      raw === 'schemes'
    ) {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'kaushal';
}

export function HelpdeskHub({
  lang,
  initialSubTab,
  initialFocusJobId,
  initialFocusReportId,
}: HelpdeskHubProps) {
  const isOr = lang === 'or';
  const [activeSubTab, setActiveSubTab] = useState<HelpdeskSubTab>(
    () => initialSubTab ?? loadSavedSubTab()
  );

  useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const handleSelectSubTab = (tab: HelpdeskSubTab) => {
    stopSpeaking();
    setActiveSubTab(tab);
    try {
      localStorage.setItem(HELPDESK_SUBTAB_STORAGE_KEY, tab);
    } catch {
      // Ignore storage errors
    }
  };

  const activeMeta =
    HELPDESK_TABS.find((item) => item.id === activeSubTab) ?? HELPDESK_TABS[0];

  const gridItems: SubTabGridItem<HelpdeskSubTab>[] = HELPDESK_TABS.map((tab) => ({
    id: tab.id,
    label: isOr ? tab.labelOr : tab.labelEn,
    subtitle: isOr ? tab.shortDescOr : tab.shortDescEn,
    icon: tab.icon,
    iconBg: tab.iconBg,
    activeCardClass: tab.activeCardClass,
  }));

  return (
    <div className="space-y-5">
      {/* Unified HELPDESK Header & Structured 5-Service Sub-Tab Grid */}
      <section className="rounded-3xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-950 via-teal-950 to-emerald-950 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-teal-600/90 text-white flex items-center justify-center shadow-md shrink-0">
              <Landmark className="w-6 h-6" strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight leading-tight">
                {isOr ? 'ହେଲ୍ପଡେସ୍କ (HELPDESK)' : 'HELPDESK'}
              </h2>
              <p className="text-xs sm:text-sm text-teal-100/90 truncate">
                {isOr
                  ? 'କୌଶଳ · ରୋଜଗାର ସେବା · ନାଗରିକ ରିପୋର୍ଟ · ଚାକିରି · ସରକାରୀ ଯୋଜନା'
                  : 'Skills · Local Trades · Civic Report · Career & Jobs · Govt Schemes'}
              </p>
            </div>
          </div>
        </div>

        {/* All 5 Sub-Tabs Simultaneously Visible in Structured Grid */}
        <div className="p-3 sm:p-4 bg-slate-50/80 border-t border-slate-200/80">
          <SubTabGrid
            items={gridItems}
            activeId={activeSubTab}
            onSelect={handleSelectSubTab}
            ariaLabel={isOr ? 'ହେଲ୍ପଡେସ୍କ ସେବା ସମୂହ' : 'HELPDESK services'}
          />
        </div>
      </section>

      {/* Active Sub-Tab Workspace */}
      <div
        key={activeSubTab}
        role="tabpanel"
        aria-label={isOr ? activeMeta.labelOr : activeMeta.labelEn}
        className="app-view-enter"
      >
        {activeSubTab === 'kaushal' && <KaushalSkillCoursesPanel lang={lang} />}
        {activeSubTab === 'rojgar' && <RojgarSebaDirectory lang={lang} />}
        {activeSubTab === 'civic' && (
          <CivicIssuesHub lang={lang} initialFocusReportId={initialFocusReportId} />
        )}
        {activeSubTab === 'career' && (
          <CareerOpportunityHub lang={lang} initialFocusJobId={initialFocusJobId} />
        )}
        {activeSubTab === 'schemes' && <GovernmentSchemeHelpdesk lang={lang} />}
      </div>
    </div>
  );
}
