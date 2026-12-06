import { useState } from 'react';
import {
  BarChart3,
  ClipboardCheck,
  Database,
  Send,
  UserCheck,
  Users,
} from 'lucide-react';
import type { Language } from '../types';
import { useSharedClassRosters } from '../contexts/SharedClassRosterContext';
import { SmartAttendance, type SmartAttendanceWorkspaceMode } from './SmartAttendance';
import { AiProgressAnalyticsHub } from './AiProgressAnalyticsHub';
import { DailyHomeworkHub } from './DailyHomeworkHub';
import { ParentAlertMessagingHub } from './ParentAlertMessagingHub';
import { ClassRosterManager } from '../components/omr/ClassRosterManager';
import { SubTabGrid } from '../components/SubTabGrid';

export type TrackStudentSectionId =
  | 'attendance'
  | 'analytics'
  | 'homework'
  | 'alerts'
  | 'roster';

interface TrackStudentHubProps {
  lang: Language;
  onJumpToOmr?: () => void;
}

export function TrackStudentHub({ lang, onJumpToOmr }: TrackStudentHubProps) {
  const isOr = lang === 'or';
  const { rosters, activeClassId, setActiveClassId, updateRosters, totalStudentsCount } =
    useSharedClassRosters();

  const [activeSection, setActiveSection] = useState<TrackStudentSectionId>('attendance');
  const [attendanceSubMode, setAttendanceSubMode] =
    useState<SmartAttendanceWorkspaceMode>('live');
  const [alertTargetStudentId, setAlertTargetStudentId] = useState<string | null>(null);

  const sections: Array<{
    id: TrackStudentSectionId;
    label: string;
    subtitle: string;
    icon: typeof UserCheck;
    iconBg: string;
    activeCardClass: string;
  }> = [
    {
      id: 'attendance',
      label: isOr ? 'ଉପସ୍ଥାନ' : 'Attendance',
      subtitle: isOr ? 'ଅନଲାଇନ୍ ଓ AI ସ୍କାନର୍' : 'Online & AI Vision',
      icon: UserCheck,
      iconBg: 'bg-emerald-600 text-white',
      activeCardClass: 'bg-emerald-900 text-white border-emerald-950 shadow-md shadow-emerald-950/15',
    },
    {
      id: 'analytics',
      label: isOr ? 'AI ପ୍ରଗତି ଓ ମାର୍କ' : 'AI Analytics & Marks',
      subtitle: isOr ? 'OMR + ଲିଖିତ ଫଳାଫଳ' : 'OMR + Subjective trends',
      icon: BarChart3,
      iconBg: 'bg-indigo-600 text-white',
      activeCardClass: 'bg-indigo-900 text-white border-indigo-950 shadow-md shadow-indigo-950/15',
    },
    {
      id: 'homework',
      label: isOr ? 'ଗୃହକାର୍ଯ୍ୟ' : 'Homework',
      subtitle: isOr ? 'ଦୈନିକ କାର୍ଯ୍ୟ ଓ ଯାଞ୍ଚ' : 'Daily class tasks',
      icon: ClipboardCheck,
      iconBg: 'bg-amber-600 text-white',
      activeCardClass: 'bg-amber-800 text-white border-amber-900 shadow-md shadow-amber-950/15',
    },
    {
      id: 'alerts',
      label: isOr ? 'WhatsApp ଓ SMS' : 'WhatsApp & SMS Alerts',
      subtitle: isOr ? 'ଅଭିଭାବକ ସତର୍କତା' : 'Direct parent alerts',
      icon: Send,
      iconBg: 'bg-teal-600 text-white',
      activeCardClass: 'bg-teal-900 text-white border-teal-950 shadow-md shadow-teal-950/15',
    },
    {
      id: 'roster',
      label: isOr ? 'ମାଷ୍ଟର୍ ଛାତ୍ର ତାଲିକା' : 'Master Student Roster',
      subtitle: isOr ? 'ଶ୍ରେଣୀ, ରୋଲ୍ ଓ ଫୋନ୍' : 'Unified class database',
      icon: Users,
      iconBg: 'bg-slate-800 text-white',
      activeCardClass: 'bg-slate-950 text-white border-slate-950 shadow-md shadow-slate-950/20',
    },
  ];

  return (
    <div className="space-y-5">
      {/* TRACK STUDENT UNIFIED COMMAND BAR & STRUCTURED 5-SECTION GRID */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
              <UserCheck className="w-6 h-6 text-emerald-700 shrink-0" />
              <span>{isOr ? 'ଛାତ୍ର ଟ୍ରାକିଂ କେନ୍ଦ୍ର (Track Student)' : 'Track Student'}</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              {isOr
                ? 'ଗୋଟିଏ ମାଷ୍ଟର୍ ଛାତ୍ର ରୋଷ୍ଟର୍ ସହ ସଂଯୁକ୍ତ ଉପସ୍ଥାନ, OMR + Subjective ମାର୍କ ବିଶ୍ଳେଷଣ, ଗୃହକାର୍ଯ୍ୟ ଏବଂ WhatsApp/SMS ଅଭିଭାବକ ସତର୍କତା।'
                : 'Attendance, OMR + Subjective marks analytics, homework tracking, and direct WhatsApp/SMS parent alerts powered by one shared Master Student Roster.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold text-slate-800">
              <Database className="w-4 h-4 text-emerald-700 shrink-0" />
              {rosters.length} {isOr ? 'ଶ୍ରେଣୀ' : 'Classes'} · {totalStudentsCount}{' '}
              {isOr ? 'ଛାତ୍ର' : 'Students'}
            </span>
            <span className="text-slate-300 hidden sm:inline">·</span>
            <span className="hidden sm:inline text-slate-500">
              {isOr ? 'OMR ଓ Subjective ସହ ସିଙ୍କ୍' : 'Synced with OMR & Subjective'}
            </span>
          </div>
        </div>

        {/* SIMULTANEOUS STRUCTURED SUB-SECTION GRID */}
        <div className="pt-3 border-t border-slate-200">
          <SubTabGrid
            items={sections}
            activeId={activeSection}
            onSelect={setActiveSection}
            ariaLabel={isOr ? 'ଛାତ୍ର ଟ୍ରାକିଂ ବିଭାଗ' : 'Track Student Sections'}
            compact
          />
        </div>
      </section>

      {/* ACTIVE TRACK STUDENT SECTION */}
      {activeSection === 'attendance' && (
        <SmartAttendance
          lang={lang}
          initialMode={attendanceSubMode}
          onOpenParentAlerts={(stuId) => {
            if (stuId) setAlertTargetStudentId(stuId);
            setActiveSection('alerts');
          }}
          onOpenAnalytics={() => setActiveSection('analytics')}
        />
      )}

      {activeSection === 'analytics' && (
        <AiProgressAnalyticsHub
          lang={lang}
          onJumpToAttendanceScanner={() => {
            setAttendanceSubMode('scanner');
            setActiveSection('attendance');
          }}
          onJumpToHomeworkHub={() => setActiveSection('homework')}
          onSendParentAlert={(studentId) => {
            setAlertTargetStudentId(studentId);
            setActiveSection('alerts');
          }}
        />
      )}

      {activeSection === 'homework' && <DailyHomeworkHub lang={lang} />}

      {activeSection === 'alerts' && (
        <ParentAlertMessagingHub
          lang={lang}
          preselectedStudentId={alertTargetStudentId}
        />
      )}

      {activeSection === 'roster' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 px-4 py-3 text-xs sm:text-sm text-emerald-950 font-medium">
            {isOr
              ? 'ଏକକ ସତ୍ୟ ଉତ୍ସ (Single Source of Truth): ଏଠାରେ ଶ୍ରେଣୀ, ରୋଲ୍ ନମ୍ବର, ଛାତ୍ରଙ୍କ ନାମ କିମ୍ବା ଅଭିଭାବକ ଫୋନ୍ ନମ୍ବର ଯୋଗ ବା ପରିବର୍ତ୍ତନ କଲେ ତାହା ସ୍ୱୟଂଚାଳିତ ଭାବେ ଉପସ୍ଥାନ, ମାର୍କ ବିଶ୍ଳେଷଣ, ଗୃହକାର୍ଯ୍ୟ, ସତର୍କତା, OMR ସ୍କାନ୍ ଏବଂ ସବଜେକ୍ଟିଭ୍ ମୂଲ୍ୟାଙ୍କନରେ ପ୍ରତିଫଳିତ ହେବ।'
              : 'Single Source of Truth: Any Class, Roll Number, Student Name, or Parent Contact added or updated here automatically reflects across Attendance, Marks & AI Analytics, Homework, SMS/WhatsApp Alerts, OMR Scan, and Subjective Evaluation.'}
          </div>
          <ClassRosterManager
            lang={lang}
            rosters={rosters}
            selectedClassId={activeClassId}
            onSelectClassId={setActiveClassId}
            onUpdateRosters={updateRosters}
            onJumpToScanner={onJumpToOmr ? () => onJumpToOmr() : undefined}
          />
        </div>
      )}
    </div>
  );
}
