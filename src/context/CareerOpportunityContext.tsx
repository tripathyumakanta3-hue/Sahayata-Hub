import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import {
  evaluateJobAgainstProfile,
  type CareerPipelineSnapshot,
  type CareerUserProfile,
  type EvaluatedJobMatch,
  type IngestedJobPosting,
} from '../utils/careerMatchingEngine';
import {
  deleteCareerApplicationFromFirestore,
  deleteCareerNotificationFromFirestore,
  loadLocalCareerApplications,
  loadLocalCareerNotifications,
  loadLocalCareerProfile,
  loadSeenCareerJobIds,
  saveLocalCareerApplications,
  saveLocalCareerNotifications,
  saveLocalCareerProfile,
  saveSeenCareerJobIds,
  subscribeCareerApplications,
  subscribeCareerNotifications,
  subscribeCareerProfile,
  upsertCareerApplicationToFirestore,
  upsertCareerNotificationToFirestore,
  upsertCareerProfileToFirestore,
  type CareerApplicationStatus,
  type CareerMatchNotification,
  type CareerSavedApplication,
} from '../utils/careerOpportunityService';

interface CareerOpportunityContextValue {
  profile: CareerUserProfile;
  updateProfile: (next: CareerUserProfile) => void;
  pipeline: CareerPipelineSnapshot | null;
  loadingJobs: boolean;
  syncing: boolean;
  streamConnected: boolean;
  error: string | null;
  evaluatedMatches: EvaluatedJobMatch[];
  applications: CareerSavedApplication[];
  notifications: CareerMatchNotification[];
  unreadCount: number;
  activeToast: CareerMatchNotification | null;
  dismissToast: () => void;
  triggerSync: (options?: { useAiDiscovery?: boolean; focusQuery?: string }) => Promise<number>;
  updatePipelineConfig: (config: { autoSyncEnabled?: boolean; intervalMinutes?: number }) => Promise<void>;
  saveOrUpdateApplication: (job: IngestedJobPosting, matchScore: number, status: CareerApplicationStatus, notes?: string) => void;
  removeApplication: (jobId: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  deleteNotification: (id: string) => void;
  requestBrowserNotificationPermission: () => Promise<boolean>;
}

const CareerOpportunityContext = createContext<CareerOpportunityContextValue | null>(null);

const CAREER_PIPELINE_CACHE_KEY = 'sahayata_career_pipeline_cache_v1';

function buildOfflineDemoPipeline(): CareerPipelineSnapshot {
  const nowIso = new Date().toISOString();
  const jobs: IngestedJobPosting[] = [
    {
      id: 'offline-ossc-jr-clerk',
      title: 'Junior Clerk & Data Entry Operator (Combined Exam)',
      organization: 'Odisha Staff Selection Commission (OSSC)',
      sector: 'government',
      departmentOrIndustry: 'State Government Administration',
      domain: 'Government & Public Administration',
      location: 'All 30 Districts, Odisha',
      state: 'Odisha',
      workMode: 'onsite',
      minEducation: 'graduate',
      educationLabel: 'Any Graduate with Basic Computer Skills',
      requiredSkills: ['MS Office', 'Data Entry', 'Odia Typing', 'Communication'],
      minExperienceYears: 0,
      maxExperienceYears: 5,
      salaryMinMonthly: 25500,
      salaryMaxMonthly: 35000,
      salaryDisplay: '₹25,500 – ₹35,000 / month (Level 7)',
      vacanciesCount: 412,
      ageLimitMin: 21,
      ageLimitMax: 38,
      deadlineDate: '2026-12-30',
      postedAt: nowIso,
      ingestedAt: nowIso,
      sourceId: 'offline-odisha-govt',
      sourceName: 'OSSC Official Bulletin (Offline Demo)',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.ossc.gov.in/',
      summary: 'State-wide recruitment for block & district level clerical and digital administration posts across Odisha.',
      highlights: ['Odisha Domicile Eligible', 'Age relaxation for SEBC/SC/ST/Women', 'CBT Mode'],
    },
    {
      id: 'offline-osssc-ri-amin',
      title: 'Revenue Inspector (RI), ICDS Supervisor & Amin',
      organization: 'Odisha Sub-Ordinate Staff Selection Commission (OSSSC)',
      sector: 'government',
      departmentOrIndustry: 'Revenue & Disaster Management Dept',
      domain: 'Government & Public Administration',
      location: 'Sambalpur, Subarnapur, Cuttack & All Districts',
      state: 'Odisha',
      workMode: 'onsite',
      minEducation: '12th',
      educationLabel: '+2 / Graduate with Computer Knowledge',
      requiredSkills: ['Computer Fundamentals', 'Record Keeping', 'Field Survey', 'Odia'],
      minExperienceYears: 0,
      maxExperienceYears: 5,
      salaryMinMonthly: 21700,
      salaryMaxMonthly: 35400,
      salaryDisplay: '₹21,700 – ₹35,400 / month',
      vacanciesCount: 685,
      ageLimitMin: 20,
      ageLimitMax: 38,
      deadlineDate: '2026-12-28',
      postedAt: nowIso,
      ingestedAt: nowIso,
      sourceId: 'offline-osssc',
      sourceName: 'OSSSC Recruitment Portal (Offline Demo)',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.osssc.gov.in/',
      summary: 'District cadre posts for land records, revenue administration, and panchayat coordination.',
      highlights: ['Zero Exam Fee', 'Home District Posting Priority', 'Permanent State Govt Post'],
    },
    {
      id: 'offline-tcs-bbsr-support',
      title: 'Junior IT Support & Operations Associate (Freshers)',
      organization: 'Odisha IT Park — Bhubaneswar Tech Services',
      sector: 'private',
      departmentOrIndustry: 'IT & Digital Operations',
      domain: 'Technology & Software',
      location: 'Bhubaneswar, Khordha (Hybrid)',
      state: 'Odisha',
      workMode: 'hybrid',
      minEducation: 'graduate',
      educationLabel: 'B.Sc / BCA / B.Tech / Any Graduate',
      requiredSkills: ['Excel', 'Troubleshooting', 'Customer Support', 'English'],
      minExperienceYears: 0,
      maxExperienceYears: 2,
      salaryMinMonthly: 22000,
      salaryMaxMonthly: 32000,
      salaryDisplay: '₹22,000 – ₹32,000 / month',
      vacanciesCount: 45,
      ageLimitMin: 18,
      ageLimitMax: 30,
      deadlineDate: '2026-12-26',
      postedAt: nowIso,
      ingestedAt: nowIso,
      sourceId: 'offline-private-odisha',
      sourceName: 'Odisha Youth Job Board (Offline Demo)',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.ncs.gov.in/',
      summary: 'Entry-level operations and desktop support role for Odisha graduates with 4-week paid onboarding.',
      highlights: ['Freshers Welcome', 'Paid Training', 'PF & Health Insurance'],
    },
    {
      id: 'offline-solar-field-tech',
      title: 'Rooftop Solar & Electrical Field Technician (Apprentice)',
      organization: 'Western Odisha Green Energy Solutions',
      sector: 'private',
      departmentOrIndustry: 'Renewable Energy & Utilities',
      domain: 'Engineering & Technical',
      location: 'Sambalpur, Bargarh & Subarnapur',
      state: 'Odisha',
      workMode: 'onsite',
      minEducation: 'diploma_iti',
      educationLabel: 'ITI Electrician / Diploma / PMKVY Solar',
      requiredSkills: ['Electrical Wiring', 'Solar PV', 'Multimeter', 'Safety'],
      minExperienceYears: 0,
      maxExperienceYears: 3,
      salaryMinMonthly: 16500,
      salaryMaxMonthly: 24000,
      salaryDisplay: '₹16,500 – ₹24,000 / month + Travel Allowance',
      vacanciesCount: 28,
      ageLimitMin: 18,
      ageLimitMax: 35,
      deadlineDate: '2026-12-25',
      postedAt: nowIso,
      ingestedAt: nowIso,
      sourceId: 'offline-osda',
      sourceName: 'OSDA & NAPS Placement Feed (Offline Demo)',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.apprenticeshipindia.gov.in/',
      summary: 'Install and service PM Surya Ghar residential solar systems across Western Odisha blocks.',
      highlights: ['Toolkit Provided', 'Local District Posting', 'NAPS Stipend Eligible'],
    },
    {
      id: 'offline-junior-data-analyst',
      title: 'Junior Data Analyst & MIS Executive (Excel, SQL, Power BI)',
      organization: 'Kalinga FinServe & AgriTech Pvt. Ltd.',
      sector: 'private',
      departmentOrIndustry: 'FinTech & Supply Chain Analytics',
      domain: 'IT & Software',
      location: 'Bhubaneswar / Cuttack (Hybrid)',
      state: 'Odisha',
      workMode: 'hybrid',
      minEducation: 'graduate',
      educationLabel: 'Any Graduate (B.Sc / B.Com / B.Tech / BBA)',
      requiredSkills: ['Data Analysis', 'MS Office & Excel', 'SQL & Databases', 'Python'],
      minExperienceYears: 0,
      maxExperienceYears: 3,
      salaryMinMonthly: 24000,
      salaryMaxMonthly: 48000,
      salaryDisplay: '₹24,000 – ₹48,000 / month',
      vacanciesCount: 12,
      ageLimitMin: 20,
      ageLimitMax: 32,
      deadlineDate: '2026-12-24',
      postedAt: nowIso,
      ingestedAt: nowIso,
      sourceId: 'offline-ncs-private',
      sourceName: 'NCS Private Jobs Feed (Offline Demo)',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.ncs.gov.in/',
      summary: 'Maintain daily district supply-chain MIS dashboards, automate Excel/Power BI reporting, and analyze regional rural disbursement KPIs.',
      highlights: ['Strong Advance Excel & basic SQL queries', 'Ideal for quantitative freshers & graduates', '5-day work week with annual bonus'],
    },
    {
      id: 'offline-accounts-gst-exec',
      title: 'Accounts & GST Executive (Tally Prime + E-Filing)',
      organization: 'Eastern Minerals & Logistics Enterprises',
      sector: 'private',
      departmentOrIndustry: 'Manufacturing & Logistics',
      domain: 'Banking & Finance',
      location: 'Rourkela / Jajpur / Cuttack, Odisha',
      state: 'Odisha',
      workMode: 'onsite',
      minEducation: 'graduate',
      educationLabel: 'B.Com / M.Com / BBA Finance + Tally Prime',
      requiredSkills: ['Accounting & Tally', 'MS Office & Excel', 'Odia Language'],
      minExperienceYears: 0,
      maxExperienceYears: 5,
      salaryMinMonthly: 18000,
      salaryMaxMonthly: 34000,
      salaryDisplay: '₹18,000 – ₹34,000 / month',
      vacanciesCount: 9,
      ageLimitMin: 21,
      ageLimitMax: 35,
      deadlineDate: '2026-12-20',
      postedAt: nowIso,
      ingestedAt: nowIso,
      sourceId: 'offline-ncs-private',
      sourceName: 'NCS Private Jobs Feed (Offline Demo)',
      sourceType: 'VERIFIED_PORTAL',
      applyUrl: 'https://www.ncs.gov.in/',
      summary: 'Manage daily ledger vouchers, GSTR-1/3B reconciliation, TDS returns, vendor billing, and payroll sheets in Tally Prime.',
      highlights: ['Direct hiring across Cuttack, Kalinganagar & Rourkela', 'ESIC + EPF + Accommodation support', 'Fresh B.Com graduates with Tally GST encouraged'],
    },
  ];
  return {
    running: false,
    autoSyncEnabled: true,
    intervalMinutes: 15,
    lastSyncAt: nowIso,
    nextSyncAt: null,
    totalRuns: 1,
    totalJobs: jobs.length,
    governmentCount: jobs.filter((j) => j.sector === 'government').length,
    privateCount: jobs.filter((j) => j.sector === 'private').length,
    connectors: [],
    jobs,
  };
}

function loadCachedCareerPipeline(): CareerPipelineSnapshot {
  try {
    const raw = localStorage.getItem(CAREER_PIPELINE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CareerPipelineSnapshot;
      if (parsed && Array.isArray(parsed.jobs) && parsed.jobs.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Ignore cache parse issues
  }
  return buildOfflineDemoPipeline();
}

export function CareerOpportunityProvider({ children }: { children: ReactNode }) {
  const { user, authReady, profileReady } = useFirebaseAuth();

  const [profile, setProfile] = useState<CareerUserProfile>(() => loadLocalCareerProfile());
  const [profileInCloud, setProfileInCloud] = useState(false);

  const [pipeline, setPipeline] = useState<CareerPipelineSnapshot | null>(() =>
    loadCachedCareerPipeline()
  );
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [streamConnected, setStreamConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [applications, setApplications] = useState<CareerSavedApplication[]>(() =>
    loadLocalCareerApplications()
  );
  const [cloudAppIds, setCloudAppIds] = useState<Set<string>>(() => new Set());

  const [notifications, setNotifications] = useState<CareerMatchNotification[]>(() =>
    loadLocalCareerNotifications()
  );
  const [cloudNotifIds, setCloudNotifIds] = useState<Set<string>>(() => new Set());

  const [activeToast, setActiveToast] = useState<CareerMatchNotification | null>(null);

  const profileRef = useRef(profile);
  profileRef.current = profile;

  const userUidRef = useRef<string | null>(null);
  userUidRef.current = authReady && profileReady && user?.uid ? user.uid : null;

  const seenJobIdsRef = useRef<Set<string>>(loadSeenCareerJobIds());
  const cloudNotifIdsRef = useRef<Set<string>>(cloudNotifIds);
  cloudNotifIdsRef.current = cloudNotifIds;
  const profileSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 1. Sync Career Profile, Applications & Notifications with Firestore when authenticated
  useEffect(() => {
    if (!authReady || !profileReady || !user?.uid) return;

    const unsubProfile = subscribeCareerProfile(user.uid, (cloudProfile) => {
      if (cloudProfile) {
        setProfileInCloud(true);
        setProfile(cloudProfile);
        saveLocalCareerProfile(cloudProfile);
      } else {
        setProfileInCloud(false);
      }
    });

    const unsubApps = subscribeCareerApplications(user.uid, (cloudApps) => {
      setCloudAppIds(new Set(cloudApps.map((a) => a.id)));
      setApplications((prev) => {
        const merged = new Map<string, CareerSavedApplication>();
        for (const item of prev) merged.set(item.jobId, item);
        for (const item of cloudApps) merged.set(item.jobId, item);
        const list = Array.from(merged.values()).sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt)
        );
        saveLocalCareerApplications(list);
        return list;
      });
    });

    const unsubNotifs = subscribeCareerNotifications(user.uid, (cloudNotifs) => {
      setCloudNotifIds(new Set(cloudNotifs.map((n) => n.id)));
      setNotifications((prev) => {
        const merged = new Map<string, CareerMatchNotification>();
        for (const item of prev) merged.set(item.id, item);
        for (const item of cloudNotifs) merged.set(item.id, item);
        const list = Array.from(merged.values())
          .sort((a, b) => b.pushedAt.localeCompare(a.pushedAt))
          .slice(0, 60);
        saveLocalCareerNotifications(list);
        return list;
      });
    });

    return () => {
      unsubProfile();
      unsubApps();
      unsubNotifs();
    };
  }, [authReady, profileReady, user?.uid]);

  // Helper: evaluate incoming newly discovered jobs & push real-time notifications
  const processNewlyDiscoveredJobs = useCallback((newJobs: IngestedJobPosting[], allowToast: boolean) => {
    if (!newJobs || newJobs.length === 0) return;
    const currentProfile = profileRef.current;
    const unseen = newJobs.filter((j) => !seenJobIdsRef.current.has(j.id));
    if (unseen.length === 0) return;

    for (const j of unseen) {
      seenJobIdsRef.current.add(j.id);
    }
    saveSeenCareerJobIds(seenJobIdsRef.current);

    if (!currentProfile.realtimeAlertsEnabled) return;

    const matchedHighRelevance = unseen
      .map((j) => evaluateJobAgainstProfile(j, currentProfile))
      .filter((ev) => ev.matchScore >= currentProfile.minMatchAlertScore)
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, 6);

    if (matchedHighRelevance.length === 0) return;

    const nowIso = new Date().toISOString();
    const createdNotifs: CareerMatchNotification[] = matchedHighRelevance.map((ev) => ({
      id: `notif_${ev.job.id}`,
      jobId: ev.job.id,
      jobTitle: ev.job.title,
      organization: ev.job.organization,
      sector: ev.job.sector,
      location: ev.job.location,
      matchScore: ev.matchScore,
      matchSummary:
        ev.matchReasons.slice(0, 2).join(' · ') ||
        `${ev.matchScore}% profile alignment`,
      sourceName: ev.job.sourceName,
      applyUrl: ev.job.applyUrl,
      read: false,
      dismissed: false,
      pushedAt: nowIso,
    }));

    setNotifications((prev) => {
      const existingIds = new Set(prev.map((n) => n.id));
      const additions = createdNotifs.filter((n) => !existingIds.has(n.id));
      if (additions.length === 0) return prev;
      const merged = [...additions, ...prev].slice(0, 60);
      saveLocalCareerNotifications(merged);

      // Persist newly generated match alerts to Firestore if signed in
      const uid = userUidRef.current;
      if (uid) {
        for (const item of additions) {
          void upsertCareerNotificationToFirestore(
            uid,
            item,
            cloudNotifIdsRef.current.has(item.id)
          );
        }
      }

      if (allowToast && additions[0]) {
        setActiveToast(additions[0]);

        // Optional Browser Web Notification when explicitly enabled
        if (
          currentProfile.browserPushEnabled &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(
              `${additions[0].matchScore}% Career Match: ${additions[0].jobTitle}`,
              {
                body: `${additions[0].organization} · ${additions[0].location}`,
                icon: '/icon.svg',
                tag: additions[0].id,
              }
            );
          } catch {
            // Ignore browser notification errors in restricted iframes
          }
        }
      }

      return merged;
    });
  }, []);

  // 2. Fetch initial job snapshot from server pipeline
  const fetchSnapshot = useCallback(async (isInitialBoot = false) => {
    try {
      const resp = await fetch('/api/career/jobs');
      if (!resp.ok) throw new Error('Unable to fetch career opportunities.');
      const data = (await resp.json()) as CareerPipelineSnapshot;
      setPipeline(data);
      try {
        localStorage.setItem(CAREER_PIPELINE_CACHE_KEY, JSON.stringify(data));
      } catch {
        // Ignore storage quota errors
      }
      setError(null);

      // On first load ever, seed top strong matches into notifications inbox without interrupting arrival (no arrival popup!)
      if (isInitialBoot && seenJobIdsRef.current.size === 0 && data.jobs.length > 0) {
        processNewlyDiscoveredJobs(data.jobs, false);
      } else if (data.jobs.length > 0) {
        processNewlyDiscoveredJobs(data.jobs, true);
      }
    } catch {
      // Fall back gracefully to cached/demo Odisha job postings in offline mode
      setPipeline((prev) => prev ?? loadCachedCareerPipeline());
      setError(null);
    } finally {
      setLoadingJobs(false);
    }
  }, [processNewlyDiscoveredJobs]);

  useEffect(() => {
    void fetchSnapshot(true);
  }, [fetchSnapshot]);

  // 3. Subscribe to Server-Sent Events (/api/career/stream) for real-time pushed vacancies
  useEffect(() => {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
    const es = new EventSource('/api/career/stream');

    es.addEventListener('connected', () => {
      setStreamConnected(true);
    });

    es.addEventListener('pipeline_status', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as {
          running?: boolean;
          autoSyncEnabled?: boolean;
          intervalMinutes?: number;
          nextSyncAt?: string | null;
        };
        if (typeof data.running === 'boolean') setSyncing(data.running);
        setPipeline((prev) =>
          prev
            ? {
                ...prev,
                running: data.running ?? prev.running,
                autoSyncEnabled: data.autoSyncEnabled ?? prev.autoSyncEnabled,
                intervalMinutes: data.intervalMinutes ?? prev.intervalMinutes,
                nextSyncAt: data.nextSyncAt !== undefined ? data.nextSyncAt : prev.nextSyncAt,
              }
            : prev
        );
      } catch {
        // Ignore malformed SSE frame
      }
    });

    es.addEventListener('job_batch', (event) => {
      try {
        const payload = JSON.parse((event as MessageEvent).data) as {
          newlyDiscovered?: IngestedJobPosting[];
        };
        if (Array.isArray(payload.newlyDiscovered) && payload.newlyDiscovered.length > 0) {
          processNewlyDiscoveredJobs(payload.newlyDiscovered, true);
        }
        void fetchSnapshot(false);
      } catch {
        // Ignore
      }
    });

    es.onerror = () => {
      setStreamConnected(false);
    };

    return () => {
      es.close();
      setStreamConnected(false);
    };
  }, [fetchSnapshot, processNewlyDiscoveredJobs]);

  // Auto-hide toast after 10 seconds
  useEffect(() => {
    if (!activeToast) return;
    const t = setTimeout(() => setActiveToast(null), 10_000);
    return () => clearTimeout(t);
  }, [activeToast]);

  // 4. Profile update (instant local + debounced Firestore persistence)
  const updateProfile = useCallback(
    (next: CareerUserProfile) => {
      const stamped: CareerUserProfile = {
        ...next,
        updatedAt: new Date().toISOString(),
      };
      setProfile(stamped);
      saveLocalCareerProfile(stamped);

      if (profileSaveTimerRef.current) clearTimeout(profileSaveTimerRef.current);
      const uid = userUidRef.current;
      if (uid) {
        profileSaveTimerRef.current = setTimeout(() => {
          void upsertCareerProfileToFirestore(uid, stamped, profileInCloud).then(() => {
            setProfileInCloud(true);
          });
        }, 900);
      }
    },
    [profileInCloud]
  );

  // 5. Manual Sync Trigger (with optional AI Search Discovery)
  const triggerSync = useCallback(
    async (options?: { useAiDiscovery?: boolean; focusQuery?: string }): Promise<number> => {
      setSyncing(true);
      setError(null);
      try {
        const resp = await fetch('/api/career/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(options ?? {}),
        });
        const data = (await resp.json()) as CareerPipelineSnapshot & {
          newlyDiscovered?: IngestedJobPosting[];
          error?: string;
        };
        if (!resp.ok) {
          throw new Error(data.error || 'Sync failed.');
        }
        setPipeline(data);
        const discovered = Array.isArray(data.newlyDiscovered) ? data.newlyDiscovered : [];
        if (discovered.length > 0) {
          processNewlyDiscoveredJobs(discovered, true);
        }
        return discovered.length;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Sync failed.');
        return 0;
      } finally {
        setSyncing(false);
      }
    },
    [processNewlyDiscoveredJobs]
  );

  const updatePipelineConfig = useCallback(
    async (config: { autoSyncEnabled?: boolean; intervalMinutes?: number }) => {
      try {
        const resp = await fetch('/api/career/pipeline/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(config),
        });
        if (!resp.ok) return;
        const updated = (await resp.json()) as {
          autoSyncEnabled: boolean;
          intervalMinutes: number;
          nextSyncAt: string | null;
        };
        setPipeline((prev) =>
          prev
            ? {
                ...prev,
                autoSyncEnabled: updated.autoSyncEnabled,
                intervalMinutes: updated.intervalMinutes,
                nextSyncAt: updated.nextSyncAt,
              }
            : prev
        );
      } catch {
        // Ignore network glitch
      }
    },
    []
  );

  // 6. Save / Track Application Status
  const saveOrUpdateApplication = useCallback(
    (
      job: IngestedJobPosting,
      matchScore: number,
      status: CareerApplicationStatus,
      notes = ''
    ) => {
      const nowIso = new Date().toISOString();
      const appId = `app_${job.id}`;
      setApplications((prev) => {
        const existing = prev.find((a) => a.jobId === job.id);
        const nextItem: CareerSavedApplication = {
          id: existing?.id ?? appId,
          jobId: job.id,
          jobTitle: job.title,
          organization: job.organization,
          sector: job.sector,
          location: job.location,
          applyUrl: job.applyUrl,
          matchScore,
          status,
          notes: notes !== undefined ? notes : existing?.notes ?? '',
          savedAt: existing?.savedAt ?? nowIso,
          updatedAt: nowIso,
        };
        const rest = prev.filter((a) => a.jobId !== job.id);
        const nextList = [nextItem, ...rest];
        saveLocalCareerApplications(nextList);

        const uid = userUidRef.current;
        if (uid) {
          void upsertCareerApplicationToFirestore(
            uid,
            nextItem,
            cloudAppIds.has(nextItem.id)
          );
        }
        return nextList;
      });
    },
    [cloudAppIds]
  );

  const removeApplication = useCallback(
    (jobId: string) => {
      setApplications((prev) => {
        const target = prev.find((a) => a.jobId === jobId);
        const nextList = prev.filter((a) => a.jobId !== jobId);
        saveLocalCareerApplications(nextList);
        const uid = userUidRef.current;
        if (uid && target && cloudAppIds.has(target.id)) {
          void deleteCareerApplicationFromFirestore(uid, target.id);
        }
        return nextList;
      });
    },
    [cloudAppIds]
  );

  // 7. Notification inbox actions
  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
      saveLocalCareerNotifications(next);
      const target = next.find((n) => n.id === id);
      const uid = userUidRef.current;
      if (uid && target) {
        void upsertCareerNotificationToFirestore(
          uid,
          target,
          cloudNotifIdsRef.current.has(target.id)
        );
      }
      return next;
    });
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => {
      const unread = prev.filter((n) => !n.read);
      if (unread.length === 0) return prev;
      const next = prev.map((n) => ({ ...n, read: true }));
      saveLocalCareerNotifications(next);
      const uid = userUidRef.current;
      if (uid) {
        for (const item of unread.slice(0, 20)) {
          void upsertCareerNotificationToFirestore(
            uid,
            { ...item, read: true },
            cloudNotifIdsRef.current.has(item.id)
          );
        }
      }
      return next;
    });
  }, []);

  const deleteNotification = useCallback((id: string) => {
    setNotifications((prev) => {
      const next = prev.filter((n) => n.id !== id);
      saveLocalCareerNotifications(next);
      const uid = userUidRef.current;
      if (uid && cloudNotifIdsRef.current.has(id)) {
        void deleteCareerNotificationFromFirestore(uid, id);
      }
      return next;
    });
  }, []);

  const requestBrowserNotificationPermission = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    if (Notification.permission === 'granted') {
      updateProfile({ ...profileRef.current, browserPushEnabled: true });
      return true;
    }
    try {
      const perm = await Notification.requestPermission();
      const granted = perm === 'granted';
      updateProfile({ ...profileRef.current, browserPushEnabled: granted });
      return granted;
    } catch {
      return false;
    }
  }, [updateProfile]);

  // 8. Memoized intelligent matching scores for every ingested job
  const evaluatedMatches = useMemo<EvaluatedJobMatch[]>(() => {
    const jobs = pipeline?.jobs ?? [];
    return jobs
      .map((job) => evaluateJobAgainstProfile(job, profile))
      .sort((a, b) => b.matchScore - a.matchScore);
  }, [pipeline?.jobs, profile]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read && !n.dismissed).length,
    [notifications]
  );

  const value = useMemo<CareerOpportunityContextValue>(
    () => ({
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
      activeToast,
      dismissToast: () => setActiveToast(null),
      triggerSync,
      updatePipelineConfig,
      saveOrUpdateApplication,
      removeApplication,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotification,
      requestBrowserNotificationPermission,
    }),
    [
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
      activeToast,
      triggerSync,
      updatePipelineConfig,
      saveOrUpdateApplication,
      removeApplication,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotification,
      requestBrowserNotificationPermission,
    ]
  );

  return (
    <CareerOpportunityContext.Provider value={value}>
      {children}
    </CareerOpportunityContext.Provider>
  );
}

export function useCareerOpportunity(): CareerOpportunityContextValue {
  const ctx = useContext(CareerOpportunityContext);
  if (!ctx) {
    throw new Error('useCareerOpportunity must be used inside CareerOpportunityProvider');
  }
  return ctx;
}
