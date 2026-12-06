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
import type {
  CivicAuthorityDirectoryItem,
  CivicCategoryId,
  CivicGeoLocation,
  CivicLocalityType,
  CivicReportRecord,
  CivicSeverity,
  CivicStatus,
} from '../utils/civicTypes';
import {
  createCivicReportInFirestore,
  loadLocalCivicReports,
  saveLocalCivicReports,
  subscribeCivicReports,
  updateCivicReportStatusInFirestore,
} from '../utils/civicService';

export interface SubmitCivicReportInput {
  category: CivicCategoryId;
  severity: CivicSeverity;
  title: string;
  description: string;
  localityType: CivicLocalityType;
  district: string;
  wardOrPanchayat: string;
  landmark: string;
  reporterName: string;
  reporterPhone: string;
  geo: CivicGeoLocation;
  photoDataUrl: string | null;
}

export interface CivicLiveToast {
  id: string;
  reportId: string;
  trackingCode: string;
  title: string;
  authorityName: string;
  status: CivicStatus;
  note: string;
}

interface CivicIssuesContextValue {
  reports: CivicReportRecord[];
  authorities: CivicAuthorityDirectoryItem[];
  webhookConfigured: boolean;
  loading: boolean;
  submitting: boolean;
  streamConnected: boolean;
  error: string | null;
  activeToast: CivicLiveToast | null;
  dismissToast: () => void;
  refreshReports: () => Promise<void>;
  submitReport: (input: SubmitCivicReportInput) => Promise<CivicReportRecord>;
  updateAuthorityStatus: (
    reportId: string,
    payload: {
      status?: CivicStatus;
      actor?: string;
      assignedCrew?: string;
      note?: string;
      action?: 'update_status' | 'escalate' | 'confirm_resolution';
    }
  ) => Promise<CivicReportRecord>;
  simulateNextStep: (reportId: string) => Promise<CivicReportRecord>;
}

const CivicIssuesContext = createContext<CivicIssuesContextValue | null>(null);

function mergeReportLists(
  primary: CivicReportRecord[],
  secondary: CivicReportRecord[]
): CivicReportRecord[] {
  const byId = new Map<string, CivicReportRecord>();
  for (const item of secondary) {
    byId.set(item.id, item);
  }
  for (const item of primary) {
    const existing = byId.get(item.id);
    if (!existing || item.updatedAt >= existing.updatedAt) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function CivicIssuesProvider({ children }: { children: ReactNode }) {
  const { user, authReady } = useFirebaseAuth();
  const [reports, setReports] = useState<CivicReportRecord[]>(() => loadLocalCivicReports());
  const [authorities, setAuthorities] = useState<CivicAuthorityDirectoryItem[]>([]);
  const [webhookConfigured, setWebhookConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [streamConnected, setStreamConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeToast, setActiveToast] = useState<CivicLiveToast | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const userRef = useRef(user);
  userRef.current = user;

  const showLiveToast = useCallback((report: CivicReportRecord) => {
    const latest = report.timeline[report.timeline.length - 1];
    setActiveToast({
      id: `${report.id}_${Date.now()}`,
      reportId: report.id,
      trackingCode: report.trackingCode,
      title: report.title,
      authorityName: report.authority.authorityName,
      status: report.status,
      note: latest?.note || `Status updated to ${report.status.replace('_', ' ')}`,
    });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setActiveToast(null);
    }, 6500);
  }, []);

  const dismissToast = useCallback(() => {
    setActiveToast(null);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const upsertIntoState = useCallback((incoming: CivicReportRecord) => {
    setReports((prev) => {
      const next = mergeReportLists([incoming], prev);
      saveLocalCivicReports(next);
      return next;
    });
  }, []);

  const refreshReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [reportsRes, authRes] = await Promise.all([
        fetch('/api/civic/reports'),
        fetch('/api/civic/authorities'),
      ]);
      if (reportsRes.ok) {
        const data = (await reportsRes.json()) as {
          reports?: CivicReportRecord[];
          webhookConfigured?: boolean;
        };
        if (Array.isArray(data.reports)) {
          setReports((prev) => {
            const merged = mergeReportLists(data.reports!, prev);
            saveLocalCivicReports(merged);
            return merged;
          });
        }
        if (typeof data.webhookConfigured === 'boolean') {
          setWebhookConfigured(data.webhookConfigured);
        }
      }
      if (authRes.ok) {
        const authData = (await authRes.json()) as {
          authorities?: CivicAuthorityDirectoryItem[];
          webhookConfigured?: boolean;
        };
        if (Array.isArray(authData.authorities)) {
          setAuthorities(authData.authorities);
        }
        if (typeof authData.webhookConfigured === 'boolean') {
          setWebhookConfigured(authData.webhookConfigured);
        }
      }
    } catch {
      setError('Could not connect to the Civic Routing server. Showing locally saved records.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial fetch + SSE live stream
  useEffect(() => {
    void refreshReports();
    const es = new EventSource('/api/civic/stream');

    es.addEventListener('connected', () => {
      setStreamConnected(true);
    });

    es.addEventListener('report_created', (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent).data) as { report?: CivicReportRecord };
        if (parsed.report) {
          upsertIntoState(parsed.report);
        }
      } catch {
        // Ignore malformed frame
      }
    });

    es.addEventListener('report_updated', (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent).data) as { report?: CivicReportRecord };
        if (parsed.report) {
          upsertIntoState(parsed.report);
          showLiveToast(parsed.report);
          if (userRef.current?.uid) {
            void updateCivicReportStatusInFirestore(userRef.current.uid, parsed.report);
          }
        }
      } catch {
        // Ignore malformed frame
      }
    });

    es.onerror = () => {
      setStreamConnected(false);
    };

    return () => {
      es.close();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [refreshReports, showLiveToast, upsertIntoState]);

  // Firestore real-time sync when signed in
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    const unsub = subscribeCivicReports(user.uid, (cloudReports) => {
      setReports((prev) => {
        const merged = mergeReportLists(prev, cloudReports);
        saveLocalCivicReports(merged);
        return merged;
      });
    });
    return () => unsub();
  }, [authReady, user?.uid]);

  const submitReport = useCallback(
    async (input: SubmitCivicReportInput): Promise<CivicReportRecord> => {
      setSubmitting(true);
      setError(null);
      try {
        const resp = await fetch('/api/civic/reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        const data = (await resp.json()) as { report?: CivicReportRecord; error?: string };
        if (!resp.ok || !data.report) {
          throw new Error(data.error || 'Could not submit civic issue report.');
        }
        upsertIntoState(data.report);
        showLiveToast(data.report);
        if (userRef.current?.uid) {
          void createCivicReportInFirestore(userRef.current.uid, data.report);
        }
        return data.report;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to submit civic report.';
        setError(msg);
        throw err;
      } finally {
        setSubmitting(false);
      }
    },
    [showLiveToast, upsertIntoState]
  );

  const updateAuthorityStatus = useCallback(
    async (
      reportId: string,
      payload: {
        status?: CivicStatus;
        actor?: string;
        assignedCrew?: string;
        note?: string;
        action?: 'update_status' | 'escalate' | 'confirm_resolution';
      }
    ): Promise<CivicReportRecord> => {
      const resp = await fetch(`/api/civic/reports/${encodeURIComponent(reportId)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as { report?: CivicReportRecord; error?: string };
      if (!resp.ok || !data.report) {
        throw new Error(data.error || 'Could not update grievance status.');
      }
      upsertIntoState(data.report);
      if (userRef.current?.uid) {
        void updateCivicReportStatusInFirestore(userRef.current.uid, data.report);
      }
      return data.report;
    },
    [upsertIntoState]
  );

  const simulateNextStep = useCallback(
    async (reportId: string): Promise<CivicReportRecord> => {
      const resp = await fetch(`/api/civic/reports/${encodeURIComponent(reportId)}/simulate-step`, {
        method: 'POST',
      });
      const data = (await resp.json()) as { report?: CivicReportRecord; error?: string };
      if (!resp.ok || !data.report) {
        throw new Error(data.error || 'Could not advance grievance status.');
      }
      upsertIntoState(data.report);
      if (userRef.current?.uid) {
        void updateCivicReportStatusInFirestore(userRef.current.uid, data.report);
      }
      return data.report;
    },
    [upsertIntoState]
  );

  const value = useMemo<CivicIssuesContextValue>(
    () => ({
      reports,
      authorities,
      webhookConfigured,
      loading,
      submitting,
      streamConnected,
      error,
      activeToast,
      dismissToast,
      refreshReports,
      submitReport,
      updateAuthorityStatus,
      simulateNextStep,
    }),
    [
      reports,
      authorities,
      webhookConfigured,
      loading,
      submitting,
      streamConnected,
      error,
      activeToast,
      dismissToast,
      refreshReports,
      submitReport,
      updateAuthorityStatus,
      simulateNextStep,
    ]
  );

  return <CivicIssuesContext.Provider value={value}>{children}</CivicIssuesContext.Provider>;
}

export function useCivicIssues(): CivicIssuesContextValue {
  const ctx = useContext(CivicIssuesContext);
  if (!ctx) {
    throw new Error('useCivicIssues must be used inside CivicIssuesProvider');
  }
  return ctx;
}
