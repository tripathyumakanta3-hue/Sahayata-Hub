import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BadgeCheck,
  Camera,
  Check,
  CheckCheck,
  ChevronLeft,
  Clock,
  CloudDownload,
  Database,
  Film,
  Globe,
  GraduationCap,
  HeartPulse,
  KeyRound,
  Languages,
  Landmark,
  Loader2,
  Lock,
  Megaphone,
  Mic,
  Paperclip,
  Pin,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  Sprout,
  Square,
  Trash2,
  Users,
  Volume2,
  Wifi,
  WifiOff,
  Wrench,
  X,
  Zap,
  CloudRain,
  AlertTriangle,
} from 'lucide-react';
import type { ModuleId } from '../../types';
import {
  CHAT_ACTION_CATALOG,
  CHAT_LANGUAGES,
  ROLE_BADGE_META,
  type ChatActionId,
  type ChatLanguageCode,
  type RegionalUiLang,
  type VerifiedRoleBadge,
} from '../../data/sambalpuriCultureData';
import { speakText } from '../../utils/speech';
import {
  clearRegionalSmartCache,
  enqueueOfflineOutbox,
  getSmartCacheStats,
  loadCachedGroupMessages,
  loadOfflineOutbox,
  removeOfflineOutboxItem,
  saveActiveGroupCache,
  type OfflineQueuedMessage,
} from '../../utils/regionalChatCache';
import {
  PrivacyShieldModal,
  type VerifiedIdentityInfo,
} from './PrivacyShieldModal';

// ---------------------------------------------------------------------------
// TYPES MATCHING /server/regionalCommunity.ts
// ---------------------------------------------------------------------------
type RegionalGroupCategory =
  | 'culture'
  | 'krishi'
  | 'village'
  | 'multilingual'
  | 'broadcast'
  | 'school_class'
  | 'custom';
type RegionalGroupType = 'community' | 'broadcast' | 'school_class';
type RegionalMediaKind = 'image' | 'video' | 'audio';

interface RegionalGroupPermissions {
  allowMemberMessages: boolean;
  allowMemberMedia: boolean;
  requireInviteCode: boolean;
}

interface RegionalGroup {
  id: string;
  name: string;
  subtitle: string;
  category: RegionalGroupCategory;
  groupType: RegionalGroupType;
  inviteCode: string;
  isPrivate: boolean;
  classGrade?: string;
  subject?: string;
  createdByHandle: string;
  adminHandles: string[];
  mutedHandles: string[];
  approvedHandles: string[];
  permissions: RegionalGroupPermissions;
  recommendedActions: ChatActionId[];
  pinnedMessageId?: string;
  createdAt: string;
  updatedAt: string;
  memberHandles: string[];
  lastMessagePreview?: string;
  lastMessageAt?: string;
  messageCount?: number;
  onlineCount?: number;
}

interface RegionalMessage {
  id: string;
  clientTempId?: string;
  groupId: string;
  senderHandle: string;
  senderDisplayName: string;
  senderRoleBadge: VerifiedRoleBadge;
  senderVerified: boolean;
  sourceLang: ChatLanguageCode;
  originalText: string;
  translations: Partial<Record<ChatLanguageCode, string>>;
  mediaUrl?: string;
  mediaKind?: RegionalMediaKind;
  mediaName?: string;
  isVoiceOrigin?: boolean;
  actionCards?: ChatActionId[];
  createdAt: string;
}

interface RegionalWhatsAppChatProps {
  uiLang: RegionalUiLang;
  initialDraftText?: string | null;
  onDraftConsumed?: () => void;
  onNavigateModule?: (moduleId: ModuleId) => void;
}

const IDENTITY_META_KEY = 'sahayata_regional_handle_profile_v2';
const CHAT_PREF_LANG_KEY = 'sahayata_regional_chat_lang_v2';
const LOW_BANDWIDTH_KEY = 'sahayata_regional_low_bw_v1';

function loadSavedHandleProfile(): VerifiedIdentityInfo {
  try {
    const raw = localStorage.getItem(IDENTITY_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VerifiedIdentityInfo>;
      if (parsed?.handle && parsed.handle.startsWith('@')) {
        return {
          handle: parsed.handle,
          displayName: parsed.displayName || parsed.handle.slice(1),
          roleBadge: parsed.roleBadge || 'verified_citizen',
          district: parsed.district || 'Sambalpur',
          privacyShieldActive: true,
          encryptedVaultStored: Boolean(parsed.encryptedVaultStored),
        };
      }
    }
  } catch {
    // ignore
  }
  const suffix = Math.floor(100 + Math.random() * 899);
  return {
    handle: `@samaj_user_${suffix}`,
    displayName: 'ସମ୍ବଲପୁରୀ ବନ୍ଧୁ',
    roleBadge: 'verified_citizen',
    district: 'Sambalpur',
    privacyShieldActive: true,
    encryptedVaultStored: false,
  };
}

function getInitialChatLang(uiLang: RegionalUiLang): ChatLanguageCode {
  try {
    const saved = localStorage.getItem(CHAT_PREF_LANG_KEY);
    if (saved === 'sbp' || saved === 'des' || saved === 'or' || saved === 'hi' || saved === 'en') {
      return saved;
    }
  } catch {
    // ignore
  }
  return uiLang === 'en' ? 'en' : uiLang === 'or' ? 'or' : 'sbp';
}

function getInitialLowBandwidth(): boolean {
  try {
    return localStorage.getItem(LOW_BANDWIDTH_KEY) === '1';
  } catch {
    return false;
  }
}

function formatClock(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function getLangDisplay(code: ChatLanguageCode): string {
  return CHAT_LANGUAGES.find((l) => l.code === code)?.nativeLabel ?? code;
}

function getActionIcon(actionId: ChatActionId) {
  switch (actionId) {
    case 'crop_diagnostic':
      return Sprout;
    case 'book_laborer':
      return Wrench;
    case 'govt_scheme':
      return Landmark;
    case 'weather_alert':
      return CloudRain;
    case 'civic_report':
      return AlertTriangle;
    case 'learner_hub':
      return GraduationCap;
    case 'health_help':
      return HeartPulse;
    default:
      return Zap;
  }
}

function getActionLabel(actionId: ChatActionId, uiLang: RegionalUiLang): string {
  const meta = CHAT_ACTION_CATALOG[actionId];
  if (!meta) return actionId;
  if (uiLang === 'en') return meta.labelEn;
  if (uiLang === 'sbp') return meta.labelSbp;
  return meta.labelOr;
}

function getRoleBadgeLabel(badge: VerifiedRoleBadge, uiLang: RegionalUiLang): string {
  const meta = ROLE_BADGE_META[badge] || ROLE_BADGE_META.verified_citizen;
  if (uiLang === 'en') return meta.labelEn;
  if (uiLang === 'sbp') return meta.labelSbp;
  return meta.labelOr;
}

function readFileAsDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

// ---------------------------------------------------------------------------
// MAIN PRIVACY-FIRST REGIONAL CHAT COMPONENT
// ---------------------------------------------------------------------------
export function RegionalWhatsAppChat({
  uiLang,
  initialDraftText,
  onDraftConsumed,
  onNavigateModule,
}: RegionalWhatsAppChatProps) {
  const isSbp = uiLang === 'sbp';
  const isEn = uiLang === 'en';

  // Hybrid Identity & Privacy Shield (Bearer sessionToken kept strictly in React memory!)
  const [identity, setIdentity] = useState<VerifiedIdentityInfo>(() => loadSavedHandleProfile());
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  // Language & Voice Translation settings
  const [myLang, setMyLang] = useState<ChatLanguageCode>(() => getInitialChatLang(uiLang));
  const [autoTranslateEnabled, setAutoTranslateEnabled] = useState(true);
  const [autoSpeakIncoming, setAutoSpeakIncoming] = useState(false);

  // Low-Bandwidth, Smart Cache & Offline Outbox state
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lowBandwidthMode, setLowBandwidthMode] = useState<boolean>(() => getInitialLowBandwidth());
  const [revealedMediaIds, setRevealedMediaIds] = useState<Record<string, boolean>>({});
  const [showCachePanel, setShowCachePanel] = useState(false);
  const [cacheStats, setCacheStats] = useState(() => getSmartCacheStats());
  const [offlineOutbox, setOfflineOutbox] = useState<OfflineQueuedMessage[]>(() =>
    loadOfflineOutbox()
  );
  const [syncingOutbox, setSyncingOutbox] = useState(false);

  // Groups, Pagination & Active Conversation state
  const [groups, setGroups] = useState<RegionalGroup[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string>('samaj-krishi-mandi');
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [groupSearch, setGroupSearch] = useState('');
  const [messages, setMessages] = useState<RegionalMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);

  // Create Group / School Class & Join Private Code state
  const [showNewGroupForm, setShowNewGroupForm] = useState(false);
  const [newGroupType, setNewGroupType] = useState<RegionalGroupType>('community');
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupSubtitle, setNewGroupSubtitle] = useState('');
  const [newGroupCategory, setNewGroupCategory] = useState<RegionalGroupCategory>('village');
  const [newClassGrade, setNewClassGrade] = useState('Class 10');
  const [newClassSubject, setNewClassSubject] = useState('Science');
  const [newGroupPrivate, setNewGroupPrivate] = useState(false);
  const [newAllowMemberMessages, setNewAllowMemberMessages] = useState(true);
  const [newAllowMemberMedia, setNewAllowMemberMedia] = useState(true);
  const [creatingGroup, setCreatingGroup] = useState(false);

  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joiningPrivate, setJoiningPrivate] = useState(false);

  // School & Community Admin Governance Panel state
  const [showGovernancePanel, setShowGovernancePanel] = useState(false);
  const [govApproveHandle, setGovApproveHandle] = useState('');
  const [govMuteHandle, setGovMuteHandle] = useState('');
  const [updatingGov, setUpdatingGov] = useState(false);

  // Composer, Media & Chat-to-Action Picker state
  const [draftText, setDraftText] = useState('');
  const [selectedActionCards, setSelectedActionCards] = useState<ChatActionId[]>([]);
  const [showActionPicker, setShowActionPicker] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [pendingMedia, setPendingMedia] = useState<{
    mediaUrl: string;
    mediaKind: RegionalMediaKind;
    mediaName: string;
  } | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatNotice, setChatNotice] = useState<string | null>(null);

  // Voice-First Auto-Translation recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [processingVoice, setProcessingVoice] = useState(false);
  const [voicePreview, setVoicePreview] = useState<{
    transcript: string;
    detectedLang: ChatLanguageCode;
    translations: Record<ChatLanguageCode, string>;
    audioMediaUrl?: string;
  } | null>(null);

  // Lightbox & TTS playback state
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [translatingMsgId, setTranslatingMsgId] = useState<string | null>(null);
  const [expandedOriginalIds, setExpandedOriginalIds] = useState<Record<string, boolean>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeAudioElRef = useRef<HTMLAudioElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const activeGroupRef = useRef(activeGroupId);
  activeGroupRef.current = activeGroupId;
  const myLangRef = useRef(myLang);
  myLangRef.current = myLang;
  const autoSpeakRef = useRef(autoSpeakIncoming);
  autoSpeakRef.current = autoSpeakIncoming;
  const sessionTokenRef = useRef(sessionToken);
  sessionTokenRef.current = sessionToken;

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sessionTokenRef.current) {
      h.Authorization = `Bearer ${sessionTokenRef.current}`;
    }
    return h;
  }, []);

  // Apply pre-filled draft from Part 1 (Cultural Calendar / Dictionary)
  useEffect(() => {
    if (initialDraftText && initialDraftText.trim()) {
      setDraftText(initialDraftText.trim());
      setMobileShowChat(true);
      onDraftConsumed?.();
    }
  }, [initialDraftText, onDraftConsumed]);

  // Persist non-sensitive UI preferences only (NEVER persist sessionToken)
  useEffect(() => {
    try {
      localStorage.setItem(CHAT_PREF_LANG_KEY, myLang);
    } catch {
      // ignore
    }
  }, [myLang]);

  useEffect(() => {
    try {
      localStorage.setItem(LOW_BANDWIDTH_KEY, lowBandwidthMode ? '1' : '0');
    } catch {
      // ignore
    }
  }, [lowBandwidthMode]);

  // Save active group messages to smart local cache whenever they update
  useEffect(() => {
    if (activeGroupId && messages.length > 0) {
      saveActiveGroupCache(activeGroupId, messages);
      setCacheStats(getSmartCacheStats());
    }
  }, [activeGroupId, messages]);

  // Monitor Online / Offline connectivity & auto-flush Offline Outbox FIFO
  const flushOfflineOutbox = useCallback(async () => {
    const queued = loadOfflineOutbox();
    if (queued.length === 0) return;
    setSyncingOutbox(true);
    let sentCount = 0;

    for (const item of queued) {
      try {
        const res = await fetch(
          `/api/regional/groups/${encodeURIComponent(item.groupId)}/messages`,
          {
            method: 'POST',
            headers: authHeaders(),
            body: JSON.stringify({
              clientTempId: item.clientTempId,
              senderHandle: item.senderHandle,
              senderDisplayName: item.senderDisplayName,
              sourceLang: item.sourceLang,
              text: item.text,
              actionCards: item.actionCards,
              autoTranslate: autoTranslateEnabled,
            }),
          }
        );
        if (res.ok) {
          const data = (await res.json()) as { message?: RegionalMessage };
          const remaining = removeOfflineOutboxItem(item.clientTempId);
          setOfflineOutbox(remaining);
          sentCount += 1;
          if (data.message && item.groupId === activeGroupRef.current) {
            setMessages((prev) =>
              prev.some((m) => m.id === data.message!.id) ? prev : [...prev, data.message!]
            );
          }
        } else if (res.status >= 400 && res.status < 500) {
          // Non-retryable permission error — clear from outbox and surface reason
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          const remaining = removeOfflineOutboxItem(item.clientTempId);
          setOfflineOutbox(remaining);
          if (errData.error) setChatError(errData.error);
        } else {
          break;
        }
      } catch {
        break;
      }
    }

    if (sentCount > 0) {
      setChatNotice(
        isEn
          ? `Synced ${sentCount} offline queued message(s) to cloud.`
          : `ଅଫଲାଇନ୍ କ୍ୟୁ ରୁ ${sentCount}ଟି ମେସେଜ୍ ସଫଳତାର ସହ ପଠାଗଲା।`
      );
    }
    setSyncingOutbox(false);
  }, [authHeaders, autoTranslateEnabled, isEn]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      flushOfflineOutbox();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    if (navigator.onLine && loadOfflineOutbox().length > 0) {
      flushOfflineOutbox();
    }
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushOfflineOutbox]);

  // Helper: speak message cleanly via Gemini Neural TTS (fallback to Web Speech API)
  const playSpokenMessage = useCallback(
    async (text: string, langCode: ChatLanguageCode, messageId?: string) => {
      if (!text.trim()) return;
      if (activeAudioElRef.current) {
        activeAudioElRef.current.pause();
        activeAudioElRef.current = null;
      }
      if (messageId) setSpeakingMessageId(messageId);
      try {
        const res = await fetch('/api/regional/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: text.slice(0, 420), lang: langCode }),
        });
        if (res.ok) {
          const data = (await res.json()) as { audioDataUrl?: string };
          if (data.audioDataUrl) {
            const audio = new Audio(data.audioDataUrl);
            activeAudioElRef.current = audio;
            audio.onended = () => setSpeakingMessageId(null);
            audio.onerror = () => {
              setSpeakingMessageId(null);
              speakText(text, langCode === 'en' ? 'en' : 'or');
            };
            await audio.play();
            return;
          }
        }
        speakText(text, langCode === 'en' ? 'en' : 'or');
        setSpeakingMessageId(null);
      } catch {
        speakText(text, langCode === 'en' ? 'en' : 'or');
        setSpeakingMessageId(null);
      }
    },
    []
  );

  // 1. Load groups list (scoped to caller handle so approved private school classes appear)
  const fetchGroups = useCallback(async () => {
    try {
      const params = new URLSearchParams({ handle: identity.handle });
      const res = await fetch(`/api/regional/groups?${params.toString()}`, {
        headers: sessionTokenRef.current
          ? { Authorization: `Bearer ${sessionTokenRef.current}` }
          : undefined,
      });
      if (!res.ok) return;
      const data = (await res.json()) as { groups?: RegionalGroup[] };
      if (Array.isArray(data.groups) && data.groups.length > 0) {
        setGroups(data.groups);
      }
    } catch {
      // ignore offline error
    }
  }, [identity.handle]);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups, sessionToken]);

  // 2. Load messages for active group (Smart Cache first -> Fresh Cloud Page)
  useEffect(() => {
    let cancelled = false;
    setShowGovernancePanel(false);
    setChatError(null);

    const cached = loadCachedGroupMessages<RegionalMessage>(activeGroupId);
    if (cached.length > 0) {
      setMessages(cached);
      setLoadingMessages(false);
    } else {
      setMessages([]);
      setLoadingMessages(true);
    }

    fetch(`/api/regional/groups/${encodeURIComponent(activeGroupId)}/messages?limit=25`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            messages?: RegionalMessage[];
            hasMore?: boolean;
            nextCursor?: string | null;
          } | null
        ) => {
          if (!cancelled && data && Array.isArray(data.messages)) {
            setMessages(data.messages);
            setHasMoreOlder(Boolean(data.hasMore));
            setNextCursor(data.nextCursor ?? null);
          }
        }
      )
      .catch(() => {
        // Keep cached messages visible cleanly if offline
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeGroupId]);

  // Load Older Cloud History (Dynamic Cloud Pagination)
  const handleLoadOlderMessages = async () => {
    if (!nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await fetch(
        `/api/regional/groups/${encodeURIComponent(activeGroupId)}/messages?limit=25&before=${encodeURIComponent(nextCursor)}`
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        messages?: RegionalMessage[];
        hasMore?: boolean;
        nextCursor?: string | null;
      };
      if (Array.isArray(data.messages) && data.messages.length > 0) {
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const older = data.messages!.filter((m) => !existingIds.has(m.id));
          return [...older, ...prev];
        });
      }
      setHasMoreOlder(Boolean(data.hasMore));
      setNextCursor(data.nextCursor ?? null);
    } finally {
      setLoadingOlder(false);
    }
  };

  // Scroll to bottom when active group changes or new bottom message arrives
  const lastMsgId = messages[messages.length - 1]?.id;
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [lastMsgId, activeGroupId]);

  // 3. Real-Time SSE stream for messages, governance updates & moderation
  useEffect(() => {
    const params = new URLSearchParams({
      handle: identity.handle,
      groupId: activeGroupId,
    });
    const es = new EventSource(`/api/regional/stream?${params.toString()}`);

    es.addEventListener('group:created', (ev) => {
      try {
        const created = JSON.parse((ev as MessageEvent).data) as RegionalGroup;
        setGroups((prev) =>
          prev.some((g) => g.id === created.id) ? prev : [created, ...prev]
        );
      } catch {
        // ignore
      }
    });

    es.addEventListener('group:updated', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as { group?: RegionalGroup };
        if (!payload.group) return;
        setGroups((prev) =>
          prev.map((g) => (g.id === payload.group!.id ? { ...g, ...payload.group! } : g))
        );
      } catch {
        // ignore
      }
    });

    es.addEventListener('presence:update', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as {
          counts?: Record<string, number>;
        };
        if (payload.counts) {
          setGroups((prev) =>
            prev.map((g) => ({
              ...g,
              onlineCount: payload.counts?.[g.id] ?? 0,
            }))
          );
        }
      } catch {
        // ignore
      }
    });

    es.addEventListener('message:created', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as {
          message: RegionalMessage;
          group?: RegionalGroup;
        };
        const incoming = payload.message;
        if (!incoming) return;

        if (payload.group) {
          setGroups((prev) => {
            const exists = prev.some((g) => g.id === payload.group!.id);
            const updated = exists
              ? prev.map((g) =>
                  g.id === payload.group!.id
                    ? {
                        ...g,
                        ...payload.group!,
                        messageCount: (g.messageCount ?? 0) + 1,
                      }
                    : g
                )
              : [payload.group!, ...prev];
            return [...updated].sort((a, b) =>
              (b.lastMessageAt || b.updatedAt).localeCompare(a.lastMessageAt || a.updatedAt)
            );
          });
        }

        if (incoming.groupId === activeGroupRef.current) {
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );

          if (autoSpeakRef.current && incoming.senderHandle !== identity.handle) {
            const spoken =
              incoming.translations?.[myLangRef.current] || incoming.originalText;
            if (spoken) {
              playSpokenMessage(spoken, myLangRef.current, incoming.id);
            }
          }
        }
      } catch {
        // ignore
      }
    });

    es.addEventListener('message:deleted', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as {
          groupId: string;
          messageId: string;
        };
        if (payload.groupId === activeGroupRef.current) {
          setMessages((prev) => prev.filter((m) => m.id !== payload.messageId));
        }
      } catch {
        // ignore
      }
    });

    es.addEventListener('message:translated', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as {
          groupId: string;
          messageId: string;
          translations: Partial<Record<ChatLanguageCode, string>>;
        };
        if (payload.groupId === activeGroupRef.current) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === payload.messageId
                ? { ...m, translations: { ...m.translations, ...payload.translations } }
                : m
            )
          );
        }
      } catch {
        // ignore
      }
    });

    return () => {
      es.close();
    };
  }, [identity.handle, activeGroupId, playSpokenMessage]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (activeAudioElRef.current) activeAudioElRef.current.pause();
    };
  }, []);

  // -------------------------------------------------------------------------
  // ACTIVE GROUP & GOVERNANCE PERMISSION HELPERS
  // -------------------------------------------------------------------------
  const activeGroup = groups.find((g) => g.id === activeGroupId) ?? groups[0] ?? null;

  const isCurrentUserAdmin = useMemo(() => {
    if (!activeGroup) return false;
    if (activeGroup.adminHandles.includes(identity.handle)) return true;
    if (
      sessionToken &&
      activeGroup.groupType === 'school_class' &&
      identity.roleBadge === 'certified_teacher' &&
      activeGroup.id === 'school-class-10-science'
    ) {
      return true;
    }
    if (sessionToken && identity.roleBadge === 'verified_official') {
      return true;
    }
    return false;
  }, [activeGroup, identity.handle, identity.roleBadge, sessionToken]);

  const isCurrentUserMuted = Boolean(
    activeGroup?.mutedHandles.includes(identity.handle) && !isCurrentUserAdmin
  );

  const canSendInActiveGroup = useMemo(() => {
    if (!activeGroup) return false;
    if (activeGroup.groupType === 'broadcast') return isCurrentUserAdmin;
    if (isCurrentUserMuted) return false;
    if (!activeGroup.permissions.allowMemberMessages && !isCurrentUserAdmin) return false;
    return true;
  }, [activeGroup, isCurrentUserAdmin, isCurrentUserMuted]);

  const canShareMediaInActiveGroup = useMemo(() => {
    if (!activeGroup) return false;
    if (isCurrentUserAdmin) return true;
    return activeGroup.permissions.allowMemberMedia && canSendInActiveGroup;
  }, [activeGroup, isCurrentUserAdmin, canSendInActiveGroup]);

  const pinnedMessage = useMemo(() => {
    if (!activeGroup?.pinnedMessageId) return null;
    return messages.find((m) => m.id === activeGroup.pinnedMessageId) ?? null;
  }, [activeGroup?.pinnedMessageId, messages]);

  const activeGroupQueuedMessages = useMemo(
    () => offlineOutbox.filter((m) => m.groupId === activeGroupId),
    [offlineOutbox, activeGroupId]
  );

  // -------------------------------------------------------------------------
  // HANDLERS
  // -------------------------------------------------------------------------
  const handleIdentityVerified = (token: string, verified: VerifiedIdentityInfo) => {
    // Keep sessionToken strictly in memory (React state), NEVER localStorage
    setSessionToken(token);
    setIdentity(verified);
    try {
      // Only non-sensitive public display fields persisted locally
      localStorage.setItem(
        IDENTITY_META_KEY,
        JSON.stringify({
          handle: verified.handle,
          displayName: verified.displayName,
          roleBadge: verified.roleBadge,
          district: verified.district,
          privacyShieldActive: true,
          encryptedVaultStored: true,
        })
      );
    } catch {
      // ignore
    }
    setChatNotice(
      isEn
        ? `Privacy Shield active for ${verified.handle} (${ROLE_BADGE_META[verified.roleBadge].labelEn}).`
        : `${verified.handle} ପାଇଁ SIM-ଯାଞ୍ଚିତ ଗୋପନୀୟତା ସୁରକ୍ଷା ଚାଲୁ ହେଲା।`
    );
  };

  const handleCreateGroup = async () => {
    const name = newGroupName.trim();
    if (!name || creatingGroup) return;
    setCreatingGroup(true);
    setChatError(null);
    setChatNotice(null);
    try {
      const res = await fetch('/api/regional/groups', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          name,
          subtitle: newGroupSubtitle.trim() || undefined,
          category:
            newGroupType === 'school_class'
              ? 'school_class'
              : newGroupType === 'broadcast'
                ? 'broadcast'
                : newGroupCategory,
          groupType: newGroupType,
          isPrivate: newGroupType === 'school_class' ? true : newGroupPrivate,
          classGrade: newGroupType === 'school_class' ? newClassGrade : undefined,
          subject: newGroupType === 'school_class' ? newClassSubject : undefined,
          allowMemberMessages:
            newGroupType === 'broadcast' ? false : newAllowMemberMessages,
          allowMemberMedia: newGroupType === 'broadcast' ? false : newAllowMemberMedia,
          creatorHandle: identity.handle,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        group?: RegionalGroup;
        error?: string;
      };
      if (!res.ok || !data.group) {
        setChatError(data.error || 'Could not create group.');
        return;
      }
      setGroups((prev) =>
        prev.some((g) => g.id === data.group!.id) ? prev : [data.group!, ...prev]
      );
      setActiveGroupId(data.group.id);
      setMobileShowChat(true);
      setNewGroupName('');
      setNewGroupSubtitle('');
      setShowNewGroupForm(false);
      setChatNotice(
        isEn
          ? `Created "${data.group.name}" · Join Code: ${data.group.inviteCode}`
          : `"${data.group.name}" ତିଆରି ହେଲା · Join Code: ${data.group.inviteCode}`
      );
    } catch {
      setChatError(
        isEn ? 'Unable to create group right now.' : 'ଗ୍ରୁପ୍ ତିଆରି ହୋଇପାରିଲା ନାହିଁ।'
      );
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleJoinPrivateByCode = async () => {
    const code = joinCodeInput.trim().toUpperCase();
    if (!code || joiningPrivate) return;
    setJoiningPrivate(true);
    setChatError(null);
    setChatNotice(null);
    try {
      const res = await fetch('/api/regional/groups/join-private', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          inviteCode: code,
          handle: identity.handle,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        group?: RegionalGroup;
        error?: string;
      };
      if (!res.ok || !data.group) {
        setChatError(data.error || 'Invalid join code.');
        return;
      }
      setGroups((prev) =>
        prev.some((g) => g.id === data.group!.id)
          ? prev.map((g) => (g.id === data.group!.id ? data.group! : g))
          : [data.group!, ...prev]
      );
      setActiveGroupId(data.group.id);
      setMobileShowChat(true);
      setJoinCodeInput('');
      setChatNotice(
        isEn
          ? `Joined "${data.group.name}" with ${identity.handle}.`
          : `"${data.group.name}" ରେ ସଫଳତାର ସହ ଯୋଗ ଦେଲେ।`
      );
    } catch {
      setChatError(isEn ? 'Could not join private group.' : 'ଗ୍ରୁପ୍‌ରେ ଯୋଗ ଦେଇପାରିଲେ ନାହିଁ।');
    } finally {
      setJoiningPrivate(false);
    }
  };

  const handleUpdateGovernance = async (patch: {
    allowMemberMessages?: boolean;
    allowMemberMedia?: boolean;
    isPrivate?: boolean;
    approveHandle?: string;
    muteHandle?: string;
    unmuteHandle?: string;
    removeHandle?: string;
    pinnedMessageId?: string | null;
  }) => {
    if (!activeGroup) return;
    if (!sessionToken) {
      setShowPrivacyModal(true);
      setChatError(
        isEn
          ? 'Please verify your SIM/@handle first to exercise Admin Governance controls.'
          : 'ଆଡମିନ୍ ନିୟନ୍ତ୍ରଣ ପାଇଁ ପ୍ରଥମେ SIM/OTP ଯାଞ୍ଚ କରନ୍ତୁ।'
      );
      return;
    }
    setUpdatingGov(true);
    setChatError(null);
    try {
      const res = await fetch(
        `/api/regional/groups/${encodeURIComponent(activeGroup.id)}/governance`,
        {
          method: 'PATCH',
          headers: authHeaders(),
          body: JSON.stringify(patch),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        group?: RegionalGroup;
        error?: string;
      };
      if (!res.ok || !data.group) {
        setChatError(data.error || 'Governance update failed.');
        return;
      }
      setGroups((prev) =>
        prev.map((g) => (g.id === data.group!.id ? { ...g, ...data.group! } : g))
      );
      if (patch.approveHandle) setGovApproveHandle('');
      if (patch.muteHandle) setGovMuteHandle('');
      setChatNotice(
        isEn ? 'Group governance updated.' : 'ଗ୍ରୁପ୍ ପରିଚାଳନା ନିୟମ ଅପଡେଟ୍ ହେଲା।'
      );
    } catch {
      setChatError(isEn ? 'Could not update governance.' : 'ନିୟମ ଅପଡେଟ୍ ହୋଇପାରିଲା ନାହିଁ।');
    } finally {
      setUpdatingGov(false);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!activeGroup) return;
    if (!sessionToken) {
      setShowPrivacyModal(true);
      setChatError(
        isEn
          ? 'Please verify your @handle via SIM/OTP to moderate or delete messages.'
          : 'ମେସେଜ୍ ହଟାଇବା ପାଇଁ ପ୍ରଥମେ SIM/OTP ଯାଞ୍ଚ କରନ୍ତୁ।'
      );
      return;
    }
    setChatError(null);
    try {
      const res = await fetch(
        `/api/regional/groups/${encodeURIComponent(activeGroup.id)}/messages/${encodeURIComponent(msgId)}`,
        {
          method: 'DELETE',
          headers: authHeaders(),
        }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setChatError(data.error || 'Could not remove message.');
        return;
      }
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
    } catch {
      setChatError(isEn ? 'Failed to remove message.' : 'ମେସେଜ୍ ହଟାଯାଇ ପାରିଲା ନାହିଁ।');
    }
  };

  const handleMediaFileSelected = async (file: File | null) => {
    if (!file) return;
    setChatError(null);
    if (!canShareMediaInActiveGroup) {
      setChatError(
        isEn
          ? 'Media sharing is restricted by the group admin.'
          : 'ଏହି ଗ୍ରୁପ୍‌ରେ ଫଟୋ/ଭିଡିଓ ପଠାଇବା ଆଡମିନ୍ ଦ୍ୱାରା ବନ୍ଦ ଅଛି।'
      );
      return;
    }
    if (file.size > 14 * 1024 * 1024) {
      setChatError(
        isEn
          ? 'Please pick a photo or video smaller than 14 MB.'
          : 'ଦୟାକରି 14 MB ରୁ କମ୍ ଫଟୋ ବା ଭିଡିଓ ବାଛନ୍ତୁ।'
      );
      return;
    }
    setUploadingMedia(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await fetch('/api/regional/media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl, fileName: file.name }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        mediaUrl?: string;
        mediaKind?: RegionalMediaKind;
        mediaName?: string;
        error?: string;
      };
      if (!res.ok || !data.mediaUrl || !data.mediaKind) {
        setChatError(data.error || 'Could not upload file.');
        return;
      }
      setPendingMedia({
        mediaUrl: data.mediaUrl,
        mediaKind: data.mediaKind,
        mediaName: data.mediaName || file.name,
      });
    } catch {
      setChatError(
        isEn ? 'Failed to upload photo/video.' : 'ଫଟୋ/ଭିଡିଓ ଅପଲୋଡ୍ ହୋଇପାରିଲା ନାହିଁ।'
      );
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleSendMessage = async (override?: {
    text?: string;
    sourceLang?: ChatLanguageCode;
    translations?: Partial<Record<ChatLanguageCode, string>>;
    mediaUrl?: string;
    mediaKind?: RegionalMediaKind;
    mediaName?: string;
    isVoiceOrigin?: boolean;
  }) => {
    const textToSend = (override?.text ?? draftText).trim();
    const mediaToSend = override?.mediaUrl
      ? {
          mediaUrl: override.mediaUrl,
          mediaKind: override.mediaKind ?? ('audio' as RegionalMediaKind),
          mediaName: override.mediaName ?? 'voice-note.webm',
        }
      : pendingMedia;

    if (!textToSend && !mediaToSend) return;
    if (!canSendInActiveGroup) {
      setChatError(
        isEn
          ? 'Messaging is restricted in this channel.'
          : 'ଏହି ଚ୍ୟାନେଲ୍‌ରେ ମେସେଜ୍ ପଠାଇବା ପ୍ରତିବନ୍ଧିତ ଅଛି।'
      );
      return;
    }

    const clientTempId = `tmp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    // Offline Resilience: Queue message immediately when device is offline
    if (!isOnline && !mediaToSend) {
      const updatedQueue = enqueueOfflineOutbox({
        clientTempId,
        groupId: activeGroupId,
        senderHandle: identity.handle,
        senderDisplayName: identity.displayName,
        sourceLang: override?.sourceLang ?? myLang,
        text: textToSend,
        actionCards: selectedActionCards.length > 0 ? selectedActionCards : undefined,
        queuedAt: new Date().toISOString(),
      });
      setOfflineOutbox(updatedQueue);
      if (!override) {
        setDraftText('');
        setSelectedActionCards([]);
      }
      setChatNotice(
        isEn
          ? 'Offline: Message queued safely and will auto-deliver when internet returns.'
          : 'ଅଫଲାଇନ୍: ମେସେଜ୍ ସୁରକ୍ଷିତ ଭାବେ କ୍ୟୁ ରେ ରହିଲା, ଇଣ୍ଟରନେଟ୍ ଆସିଲେ ଆପେ ପଠାଯିବ।'
      );
      return;
    }

    setSending(true);
    setChatError(null);
    setChatNotice(null);

    try {
      const res = await fetch(
        `/api/regional/groups/${encodeURIComponent(activeGroupId)}/messages`,
        {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({
            clientTempId,
            senderHandle: identity.handle,
            senderDisplayName: identity.displayName,
            sourceLang: override?.sourceLang ?? myLang,
            text: textToSend,
            translations: override?.translations,
            mediaUrl: mediaToSend?.mediaUrl,
            mediaKind: mediaToSend?.mediaKind,
            mediaName: mediaToSend?.mediaName,
            isVoiceOrigin: override?.isVoiceOrigin ?? false,
            autoTranslate: autoTranslateEnabled,
            actionCards: selectedActionCards.length > 0 ? selectedActionCards : undefined,
          }),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        message?: RegionalMessage;
        error?: string;
      };
      if (!res.ok || !data.message) {
        setChatError(data.error || 'Message failed to send.');
        return;
      }

      setMessages((prev) =>
        prev.some((m) => m.id === data.message!.id) ? prev : [...prev, data.message!]
      );
      if (!override) {
        setDraftText('');
        setPendingMedia(null);
        setSelectedActionCards([]);
        setShowActionPicker(false);
      }
      setVoicePreview(null);
    } catch {
      // Network drop fallback -> queue text message into Offline Outbox automatically
      if (!mediaToSend && textToSend) {
        const updatedQueue = enqueueOfflineOutbox({
          clientTempId,
          groupId: activeGroupId,
          senderHandle: identity.handle,
          senderDisplayName: identity.displayName,
          sourceLang: override?.sourceLang ?? myLang,
          text: textToSend,
          actionCards: selectedActionCards.length > 0 ? selectedActionCards : undefined,
          queuedAt: new Date().toISOString(),
        });
        setOfflineOutbox(updatedQueue);
        if (!override) {
          setDraftText('');
          setSelectedActionCards([]);
        }
        setChatNotice(
          isEn
            ? 'Connection dropped: Message saved in Offline Queue for automatic retry.'
            : 'ନେଟୱର୍କ ବିଚ୍ଛିନ୍ନ: ମେସେଜ୍ ଅଫଲାଇନ୍ କ୍ୟୁ ରେ ସଞ୍ଚିତ ହେଲା।'
        );
      } else {
        setChatError(isEn ? 'Could not send message.' : 'ମେସେଜ୍ ପଠାଯାଇ ପାରିଲା ନାହିଁ।');
      }
    } finally {
      setSending(false);
    }
  };

  // Voice-First Dialect-to-Language Auto-Translation Recorder
  const handleToggleVoiceRecord = async () => {
    setChatError(null);
    if (!canSendInActiveGroup) {
      setChatError(
        isEn
          ? 'Only verified admins can post in this channel.'
          : 'ଏହି ଚ୍ୟାନେଲ୍‌ରେ କେବଳ ଯାଞ୍ଚିତ ଆଡମିନ୍ ପୋଷ୍ଟ କରିପାରିବେ।'
      );
      return;
    }

    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setChatError(
        isEn
          ? 'Microphone recording is not supported in this browser.'
          : 'ଏହି ବ୍ରାଉଜରରେ ମାଇକ୍ରୋଫୋନ୍ ରେକର୍ଡିଂ ସୁବିଧା ନାହିଁ।'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 400) {
          setChatError(
            isEn
              ? 'Recording was too short. Tap the mic and speak clearly.'
              : 'ରେକର୍ଡିଂ ବହୁତ ଛୋଟ ଥିଲା। ମାଇକ୍ ଦବାଇ ସ୍ପଷ୍ଟ ଭାବେ କୁହନ୍ତୁ।'
          );
          return;
        }

        setProcessingVoice(true);
        try {
          const audioDataUrl = await readFileAsDataUrl(blob);

          const [translateRes, mediaRes] = await Promise.all([
            fetch('/api/regional/voice-translate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioDataUrl,
                speakerLangHint: myLang,
              }),
            }),
            fetch('/api/regional/media', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                dataUrl: audioDataUrl,
                fileName: `voice-${Date.now()}.webm`,
              }),
            }),
          ]);

          const translateData = (await translateRes.json()) as {
            ok?: boolean;
            transcript?: string;
            detectedLang?: ChatLanguageCode;
            translations?: Record<ChatLanguageCode, string>;
            error?: string;
          };
          const mediaData = mediaRes.ok
            ? ((await mediaRes.json()) as { mediaUrl?: string })
            : null;

          if (!translateRes.ok || !translateData.transcript || !translateData.translations) {
            setChatError(
              translateData.error ||
                (isEn
                  ? 'Could not transcribe voice. Please try speaking clearly.'
                  : 'ଭଏସ୍ ବୁଝାପଡ଼ିଲା ନାହିଁ। ଦୟାକରି ସ୍ପଷ୍ଟ ଭାବେ କୁହନ୍ତୁ।')
            );
            return;
          }

          setVoicePreview({
            transcript: translateData.transcript,
            detectedLang: translateData.detectedLang || myLang,
            translations: translateData.translations,
            audioMediaUrl: mediaData?.mediaUrl,
          });
        } catch {
          setChatError(
            isEn
              ? 'Voice auto-translation failed. Please try again.'
              : 'ଭଏସ୍ ଅଟୋ-ଅନୁବାଦ ହୋଇପାରିଲା ନାହିଁ। ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।'
          );
        } finally {
          setProcessingVoice(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingSeconds(0);
      setIsRecording(true);
      recordTimerRef.current = setInterval(() => {
        setRecordingSeconds((s) => {
          if (s >= 45) {
            recorder.stop();
            setIsRecording(false);
            if (recordTimerRef.current) clearInterval(recordTimerRef.current);
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setChatError(
        isEn
          ? 'Please allow microphone access to use Voice-First Auto-Translation.'
          : 'ଭଏସ୍ ଅଟୋ-ଟ୍ରାନ୍ସଲେଟ୍ ପାଇଁ ମାଇକ୍ରୋଫୋନ୍ ଅନୁମତି ଦିଅନ୍ତୁ।'
      );
    }
  };

  const handleTranslateExistingMessage = async (msg: RegionalMessage) => {
    if (!msg.originalText || translatingMsgId) return;
    setTranslatingMsgId(msg.id);
    try {
      const res = await fetch('/api/regional/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: msg.originalText,
          sourceLang: msg.sourceLang,
          groupId: msg.groupId,
          messageId: msg.id,
        }),
      });
      const data = (await res.json()) as {
        translations?: Partial<Record<ChatLanguageCode, string>>;
      };
      if (res.ok && data.translations) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id
              ? { ...m, translations: { ...m.translations, ...data.translations } }
              : m
          )
        );
      }
    } finally {
      setTranslatingMsgId(null);
    }
  };

  const toggleActionCardSelection = (id: ChatActionId) => {
    setSelectedActionCards((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 3)
    );
  };

  const filteredGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.subtitle.toLowerCase().includes(q) ||
        g.inviteCode.toLowerCase().includes(q) ||
        (g.classGrade && g.classGrade.toLowerCase().includes(q)) ||
        (g.subject && g.subject.toLowerCase().includes(q))
    );
  }, [groups, groupSearch]);

  // -------------------------------------------------------------------------
  // RENDER
  // -------------------------------------------------------------------------
  return (
    <div className="space-y-4">
      {/* 1. HYBRID IDENTITY & PRIVACY SHIELD + CLOUD BANDWIDTH BAR */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3.5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Active Handle & Privacy Shield Indicator */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  sessionToken
                    ? 'bg-emerald-50 text-[#075E54]'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                <ShieldCheck className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-slate-950">
                  <span className="font-mono">{identity.handle}</span>
                  <span className="text-slate-300">·</span>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold ${
                      ROLE_BADGE_META[identity.roleBadge].accentTextClass
                    }`}
                  >
                    <BadgeCheck className="w-3.5 h-3.5" />
                    {getRoleBadgeLabel(identity.roleBadge, uiLang)}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-600 mt-0.5">
                  {sessionToken
                    ? isEn
                      ? 'SIM/OTP Verified · Mobile Hidden in AES-256 Vault'
                      : 'SIM/OTP ଯାଞ୍ଚିତ · ମୋବାଇଲ୍ ନମ୍ବର ଏନକ୍ରିପ୍ଟେଡ୍ ଓ ଗୋପନୀୟ'
                    : isEn
                      ? 'Guest @handle · Verify SIM/OTP to unlock Trust Badges & Admin Controls'
                      : 'ଅତିଥି @handle · Trust Badge ଓ ଆଡମିନ୍ ନିୟନ୍ତ୍ରଣ ପାଇଁ SIM/OTP ଯାଞ୍ଚ କରନ୍ତୁ'}
                </p>
              </div>
            </div>
          </div>

          {/* Right Action Controls: Verify SIM, Low-Bandwidth, Smart Cache */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPrivacyModal(true)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer min-h-[40px] transition ${
                sessionToken
                  ? 'bg-emerald-50 text-[#075E54] border border-emerald-300 hover:bg-emerald-100'
                  : 'bg-[#075E54] text-white hover:bg-[#054c44]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>
                {sessionToken
                  ? isEn
                    ? 'Switch Role / Shield'
                    : 'ପଦବୀ / @handle ବଦଳାନ୍ତୁ'
                  : isEn
                    ? 'Verify SIM & Claim @handle'
                    : 'SIM ଯାଞ୍ଚ ଓ @handle ନିଅନ୍ତୁ'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setLowBandwidthMode((v) => !v)}
              aria-pressed={lowBandwidthMode}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer min-h-[40px] ${
                lowBandwidthMode
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <CloudDownload className="w-3.5 h-3.5" />
              <span>
                {isEn
                  ? `Data Saver: ${lowBandwidthMode ? 'ON' : 'OFF'}`
                  : `ଡାଟା ସେଭର୍: ${lowBandwidthMode ? 'ଚାଲୁ' : 'ବନ୍ଦ'}`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCacheStats(getSmartCacheStats());
                setShowCachePanel((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer min-h-[40px]"
            >
              <Database className="w-3.5 h-3.5 text-[#075E54]" />
              <span className="font-mono-tabular">
                {cacheStats.usedKb}/{cacheStats.maxKb} KB
              </span>
            </button>
          </div>
        </div>

        {/* Expandable Smart Cache, Pruning & Connectivity Drawer */}
        {showCachePanel && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 font-extrabold text-slate-900">
                {isOnline ? (
                  <Wifi className="w-4 h-4 text-emerald-700" />
                ) : (
                  <WifiOff className="w-4 h-4 text-amber-700" />
                )}
                <span>
                  {isEn
                    ? `Cloud-First Smart Cache · ${cacheStats.cachedGroupsCount} active groups · ${cacheStats.cachedMessagesCount} msgs (${cacheStats.usedKb} KB / ${cacheStats.maxKb} KB limit)`
                    : `କ୍ଲାଉଡ୍ ସ୍ମାର୍ଟ କ୍ୟାସ୍ · ${cacheStats.cachedGroupsCount}ଟି ଗ୍ରୁପ୍ · ${cacheStats.cachedMessagesCount}ଟି ମେସେଜ୍ (${cacheStats.usedKb} KB / ${cacheStats.maxKb} KB)`}
                </span>
              </div>
              <p className="text-slate-600">
                {isEn
                  ? 'Media and older history live on the cloud. Local device cache auto-prunes duplicates and entries older than 48 hours.'
                  : 'ଫଟୋ-ଭିଡିଓ ଓ ପୁରୁଣା ଚାଟ୍ କ୍ଲାଉଡ୍‌ରେ ସୁରକ୍ଷିତ ରହେ। ଫୋନ୍ ମେମୋରୀ ହାଲୁକା ରଖିବା ପାଇଁ ୪୮ ଘଣ୍ଟାରୁ ପୁରୁଣା କ୍ୟାସ୍ ଆପେ ସଫା ହୁଏ।'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {offlineOutbox.length > 0 && (
                <button
                  type="button"
                  disabled={!isOnline || syncingOutbox}
                  onClick={flushOfflineOutbox}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#075E54] text-white font-bold cursor-pointer disabled:opacity-50 min-h-[36px]"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingOutbox ? 'animate-spin' : ''}`} />
                  <span>
                    {isEn
                      ? `Sync Queue (${offlineOutbox.length})`
                      : `କ୍ୟୁ ପଠାନ୍ତୁ (${offlineOutbox.length})`}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  clearRegionalSmartCache();
                  setCacheStats(getSmartCacheStats());
                  setChatNotice(
                    isEn
                      ? 'Local smart cache pruned. Cloud history remains intact.'
                      : 'ଫୋନ୍ କ୍ୟାସ୍ ସଫା ହେଲା। କ୍ଲାଉଡ୍ ଇତିହାସ ସୁରକ୍ଷିତ ଅଛି।'
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-rose-50 hover:text-rose-800 hover:border-rose-300 text-slate-800 font-bold cursor-pointer min-h-[36px]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Prune Local Cache' : 'କ୍ୟାସ୍ ସଫା କରନ୍ତୁ'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Offline Banner when disconnected or outbox pending */}
        {(!isOnline || offlineOutbox.length > 0) && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 font-semibold">
            <span className="inline-flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-amber-700 shrink-0" />
              {!isOnline
                ? isEn
                  ? `Offline Mode: Reading cached chats. Messages you send are queued (${offlineOutbox.length} pending).`
                  : `ଅଫଲାଇନ୍ ମୋଡ୍: ଆପଣଙ୍କ ମେସେଜ୍ କ୍ୟୁ ରେ ସଞ୍ଚିତ ହେବ (${offlineOutbox.length}ଟି ବାକି ଅଛି)।`
                : isEn
                  ? `${offlineOutbox.length} offline queued message(s) ready to sync.`
                  : `${offlineOutbox.length}ଟି ଅଫଲାଇନ୍ ମେସେଜ୍ ପଠାଇବାକୁ ପ୍ରସ୍ତୁତ।`}
            </span>
            {isOnline && offlineOutbox.length > 0 && (
              <button
                type="button"
                disabled={syncingOutbox}
                onClick={flushOfflineOutbox}
                className="px-3 py-1 rounded-lg bg-amber-900 text-white font-bold cursor-pointer"
              >
                {syncingOutbox
                  ? isEn
                    ? 'Syncing...'
                    : 'ପଠାଯାଉଛି...'
                  : isEn
                    ? 'Sync Now'
                    : 'ଏବେ ପଠାନ୍ତୁ'}
              </button>
            )}
          </div>
        )}

        {/* 5-Way Dialect-to-Language Voice Translation Bar */}
        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Globe className="w-4 h-4 text-[#075E54]" />
              <span>
                {isSbp
                  ? 'ମୋର୍ ଭାଷା / ଉପଭାଷା:'
                  : isEn
                    ? 'My Dialect / Language:'
                    : 'ମୋର ଭାଷା / ଉପଭାଷା:'}
              </span>
            </div>

            <div
              role="group"
              aria-label="Choose chat reading and speaking dialect or language"
              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              {CHAT_LANGUAGES.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setMyLang(opt.code)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer min-h-[34px] whitespace-nowrap ${
                    myLang === opt.code
                      ? 'bg-[#075E54] text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  {opt.nativeLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setAutoTranslateEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-bold cursor-pointer min-h-[36px] ${
                autoTranslateEnabled
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <Languages className="w-3.5 h-3.5" />
              <span>
                {isEn
                  ? `Auto-Translate: ${autoTranslateEnabled ? 'ON' : 'OFF'}`
                  : `ଅଟୋ-ଅନୁବାଦ: ${autoTranslateEnabled ? 'ଚାଲୁ' : 'ବନ୍ଦ'}`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setAutoSpeakIncoming((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-bold cursor-pointer min-h-[36px] ${
                autoSpeakIncoming
                  ? 'bg-[#8B1E24] border-[#8B1E24] text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>
                {isEn
                  ? `Auto-Speak: ${autoSpeakIncoming ? 'ON' : 'OFF'}`
                  : `ଆପେ ଶୁଣାନ୍ତୁ: ${autoSpeakIncoming ? 'ଚାଲୁ' : 'ବନ୍ଦ'}`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. MAIN WHATSAPP-STYLE DUAL-PANE CHAT WORKSPACE */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-12 min-h-[640px]">
        {/* LEFT PANE: VERIFIED COMMUNITIES, BROADCASTS & PRIVATE SCHOOL CLASSES */}
        <aside
          className={`lg:col-span-4 border-r border-slate-200 flex flex-col bg-white ${
            mobileShowChat ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Sidebar Header */}
          <div className="bg-[#075E54] text-white px-4 py-3.5 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold leading-tight">
                {isSbp
                  ? 'ସମାଜ୍, ବ୍ରଡ୍‌କାଷ୍ଟ୍ ଓ ସ୍କୁଲ୍ କ୍ଲାସ୍'
                  : isEn
                    ? 'Verified Communities'
                    : 'ଯାଞ୍ଚିତ ସମାଜ ଓ ସ୍କୁଲ୍ ଗ୍ରୁପ୍'}
              </h3>
              <p className="text-[11px] text-emerald-100 mt-0.5">
                {isEn
                  ? `${groups.length} active channels & school classes`
                  : `${groups.length}ଟି ସକ୍ରିୟ ଗ୍ରୁପ୍ ଓ ଶ୍ରେଣୀ`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowNewGroupForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-2 text-xs font-extrabold text-white cursor-pointer min-h-[40px] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'New' : 'ନୂଆ'}</span>
            </button>
          </div>

          {/* Inline Create Community / Private School Class / Broadcast Form */}
          {showNewGroupForm && (
            <div className="p-3.5 bg-emerald-50/85 border-b border-emerald-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-emerald-950">
                  {isEn ? 'Create Group or School Class' : 'ନୂଆ ଗ୍ରୁପ୍ ବା ସ୍କୁଲ୍ ଶ୍ରେଣୀ ତିଆରି କରନ୍ତୁ'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewGroupForm(false)}
                  className="text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Group Type Selector */}
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'community', label: isEn ? 'Community' : 'ସମାଜ' },
                    { id: 'school_class', label: isEn ? 'School Class' : 'ସ୍କୁଲ୍ କ୍ଲାସ୍' },
                    { id: 'broadcast', label: isEn ? 'Broadcast' : 'ବ୍ରଡ୍‌କାଷ୍ଟ୍' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setNewGroupType(t.id);
                      if (t.id === 'school_class') setNewGroupPrivate(true);
                      if (t.id === 'broadcast') setNewGroupPrivate(false);
                    }}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer min-h-[34px] ${
                      newGroupType === t.id
                        ? 'bg-[#075E54] text-white'
                        : 'bg-white border border-emerald-200 text-slate-700'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                maxLength={65}
                placeholder={
                  newGroupType === 'school_class'
                    ? isEn
                      ? 'e.g. Class 9 Mathematics · Section B'
                      : 'ଯଥା: ନବମ ଶ୍ରେଣୀ ଗଣିତ · ବିଭାଗ ଖ'
                    : newGroupType === 'broadcast'
                      ? isEn
                        ? 'e.g. Subarnapur Block Official Alerts'
                        : 'ଯଥା: ସୁବର୍ଣ୍ଣପୁର ବ୍ଲକ୍ ସରକାରୀ ସୂଚନା'
                      : isEn
                        ? 'Group Name (e.g. Barpali Weavers Guild)'
                        : 'ଗ୍ରୁପ୍ ନାଁ (ଯଥା: ବରପାଲି ବୁଣାକାର ସମାଜ)'
                }
                className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 min-h-[40px]"
              />

              {newGroupType === 'school_class' && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newClassGrade}
                    onChange={(e) => setNewClassGrade(e.target.value)}
                    placeholder="Class 10"
                    className="rounded-xl border border-emerald-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 min-h-[36px]"
                  />
                  <input
                    type="text"
                    value={newClassSubject}
                    onChange={(e) => setNewClassSubject(e.target.value)}
                    placeholder="Science / Odia"
                    className="rounded-xl border border-emerald-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 min-h-[36px]"
                  />
                </div>
              )}

              <input
                type="text"
                value={newGroupSubtitle}
                onChange={(e) => setNewGroupSubtitle(e.target.value)}
                maxLength={110}
                placeholder={
                  isEn
                    ? 'Short description or purpose'
                    : 'ସଂକ୍ଷିପ୍ତ ଉଦ୍ଦେଶ୍ୟ (ଯଥା: ଗୃହକାର୍ଯ୍ୟ ଓ ସନ୍ଦେହ)'
                }
                className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs text-slate-900 min-h-[38px]"
              />

              {newGroupType !== 'broadcast' && (
                <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-slate-800">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newGroupType === 'school_class' ? true : newGroupPrivate}
                      onChange={(e) => setNewGroupPrivate(e.target.checked)}
                      className="accent-[#075E54]"
                    />
                    <span>{isEn ? 'Private (Join Code)' : 'ଘରୋଇ (Join Code)'}</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newAllowMemberMessages}
                      onChange={(e) => setNewAllowMemberMessages(e.target.checked)}
                      className="accent-[#075E54]"
                    />
                    <span>{isEn ? 'Members can chat' : 'ସଦସ୍ୟ ଲେଖିପାରିବେ'}</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newAllowMemberMedia}
                      onChange={(e) => setNewAllowMemberMedia(e.target.checked)}
                      className="accent-[#075E54]"
                    />
                    <span>{isEn ? 'Allow media' : 'ଫଟୋ-ଭିଡିଓ'}</span>
                  </label>
                </div>
              )}

              <div className="flex items-center gap-2">
                {newGroupType === 'community' && (
                  <select
                    value={newGroupCategory}
                    onChange={(e) => setNewGroupCategory(e.target.value as RegionalGroupCategory)}
                    className="flex-1 rounded-xl border border-emerald-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 min-h-[40px]"
                  >
                    <option value="village">
                      {isEn ? 'Village & Local Help' : 'ଗାଁ ଓ ପଞ୍ଚାୟତ'}
                    </option>
                    <option value="culture">
                      {isEn ? 'Sambalpuri Culture' : 'ସମ୍ବଲପୁରୀ ସଂସ୍କୃତି'}
                    </option>
                    <option value="krishi">{isEn ? 'Krishi & Mandi' : 'କୃଷି ଓ ମଣ୍ଡି'}</option>
                    <option value="multilingual">
                      {isEn ? 'Multilingual Friends' : 'ବହୁଭାଷୀ ବନ୍ଧୁ'}
                    </option>
                  </select>
                )}
                <button
                  type="button"
                  disabled={!newGroupName.trim() || creatingGroup}
                  onClick={handleCreateGroup}
                  className="ml-auto px-4 py-2 rounded-xl bg-[#075E54] hover:bg-[#054c44] disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer min-h-[40px] whitespace-nowrap"
                >
                  {creatingGroup ? '...' : isEn ? 'Create' : 'ତିଆରି କରନ୍ତୁ'}
                </button>
              </div>
            </div>
          )}

          {/* Join Private School Class by Invite Code + Search */}
          <div className="p-3 border-b border-slate-100 space-y-2">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleJoinPrivateByCode();
                }}
                placeholder={
                  isEn ? 'Join Class Code (e.g. CLS-10A)' : 'ଶ୍ରେଣୀ କୋଡ୍ (ଯଥା: CLS-10A)'
                }
                maxLength={14}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-mono text-slate-900 min-h-[38px]"
              />
              <button
                type="button"
                disabled={!joinCodeInput.trim() || joiningPrivate}
                onClick={handleJoinPrivateByCode}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold cursor-pointer min-h-[38px] whitespace-nowrap"
              >
                {joiningPrivate ? '...' : isEn ? 'Join' : 'ଯୋଗ ଦିଅନ୍ତୁ'}
              </button>
            </div>

            <input
              type="search"
              value={groupSearch}
              onChange={(e) => setGroupSearch(e.target.value)}
              placeholder={isEn ? 'Search groups or classes...' : 'ଗ୍ରୁପ୍ ବା ଶ୍ରେଣୀ ଖୋଜନ୍ତୁ...'}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 min-h-[38px]"
            />
          </div>

          {/* Groups List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-[540px]">
            {filteredGroups.map((grp) => {
              const isSelected = grp.id === activeGroupId;
              const Icon =
                grp.groupType === 'broadcast'
                  ? Megaphone
                  : grp.groupType === 'school_class'
                    ? GraduationCap
                    : Users;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => {
                    setActiveGroupId(grp.id);
                    setMobileShowChat(true);
                  }}
                  className={`w-full text-left px-4 py-3.5 transition flex items-start gap-3 cursor-pointer ${
                    isSelected ? 'bg-emerald-50/90' : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                      grp.groupType === 'broadcast'
                        ? 'bg-[#8B1E24] text-white'
                        : grp.groupType === 'school_class'
                          ? 'bg-indigo-700 text-white'
                          : grp.category === 'krishi'
                            ? 'bg-emerald-800 text-white'
                            : 'bg-[#075E54] text-white'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-extrabold text-slate-950 truncate">{grp.name}</p>
                      <span className="text-[11px] font-mono-tabular text-slate-400 shrink-0">
                        {formatClock(grp.lastMessageAt || grp.updatedAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 truncate mt-0.5">
                      {grp.lastMessagePreview || grp.subtitle}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono-tabular mt-1 flex items-center gap-1.5 flex-wrap">
                      <span>{grp.inviteCode}</span>
                      {grp.groupType === 'broadcast' && (
                        <>
                          <span>·</span>
                          <span className="font-sans font-bold text-[#8B1E24]">
                            {isEn ? 'Verified Broadcast' : 'ସରକାରୀ ବ୍ରଡ୍‌କାଷ୍ଟ୍'}
                          </span>
                        </>
                      )}
                      {grp.groupType === 'school_class' && (
                        <>
                          <span>·</span>
                          <span className="font-sans font-bold text-indigo-700">
                            {grp.isPrivate
                              ? isEn
                                ? 'Private Class'
                                : 'ଘରୋଇ ଶ୍ରେଣୀ'
                              : isEn
                                ? 'School Class'
                                : 'ସ୍କୁଲ୍ ଶ୍ରେଣୀ'}
                          </span>
                        </>
                      )}
                      {(grp.onlineCount ?? 0) > 0 && (
                        <>
                          <span>·</span>
                          <span>
                            {grp.onlineCount} {isEn ? 'online' : 'ଅନଲାଇନ୍'}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* RIGHT PANE: ACTIVE CHAT ROOM + CHAT-TO-ACTION + SCHOOL GOVERNANCE */}
        <div
          className={`lg:col-span-8 flex flex-col bg-[#EFEAE2] ${
            mobileShowChat ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Active Group Top Bar */}
          <div className="bg-[#075E54] text-white px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileShowChat(false)}
                aria-label="Back to groups"
                className="lg:hidden w-10 h-10 rounded-xl bg-white/15 inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h4 className="text-sm sm:text-base font-extrabold truncate">
                    {activeGroup?.name || 'Community Group'}
                  </h4>
                  {activeGroup?.isPrivate && <Lock className="w-3.5 h-3.5 text-emerald-200 shrink-0" />}
                </div>
                <p className="text-[11px] text-emerald-100 truncate">
                  {activeGroup?.subtitle}
                  {activeGroup?.inviteCode ? ` · ${activeGroup.inviteCode}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {(isCurrentUserAdmin || activeGroup?.groupType === 'school_class') && (
                <button
                  type="button"
                  onClick={() => setShowGovernancePanel((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer min-h-[36px] ${
                    showGovernancePanel
                      ? 'bg-white text-[#075E54]'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  }`}
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {isEn ? 'Governance' : 'ପରିଚାଳନା'}
                  </span>
                </button>
              )}
              <span className="text-[11px] text-emerald-100 font-semibold hidden sm:inline">
                {getLangDisplay(myLang)}
              </span>
            </div>
          </div>

          {/* Authentic Pasapalli Woven Divider Strip */}
          <div
            aria-hidden="true"
            className="h-1.5 w-full bg-[repeating-linear-gradient(90deg,#8B1E24_0_12px,#111827_12px_20px,#F8FAFC_20px_24px,#8B1E24_24px_36px)] opacity-90"
          />

          {/* CHAT-TO-ACTION QUICK ECOSYSTEM BAR */}
          {activeGroup && activeGroup.recommendedActions.length > 0 && onNavigateModule && (
            <div className="bg-white/95 border-b border-slate-200 px-3.5 py-2 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold text-slate-600 inline-flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-[#8B1E24]" />
                {isEn ? 'Quick Services:' : 'ତୁରନ୍ତ ସେବା:'}
              </span>
              {activeGroup.recommendedActions.map((actId) => {
                const ActionIcon = getActionIcon(actId);
                const meta = CHAT_ACTION_CATALOG[actId];
                if (!meta) return null;
                return (
                  <button
                    key={actId}
                    type="button"
                    onClick={() => onNavigateModule(meta.moduleId)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-[#075E54] text-emerald-950 hover:text-white border border-emerald-200 text-xs font-bold transition cursor-pointer min-h-[32px]"
                  >
                    <ActionIcon className="w-3.5 h-3.5" />
                    <span>{getActionLabel(actId, uiLang)}</span>
                    <ArrowUpRight className="w-3 h-3 opacity-75" />
                  </button>
                );
              })}
            </div>
          )}

          {/* SCHOOL & COMMUNITY ADMIN GOVERNANCE PANEL */}
          {showGovernancePanel && activeGroup && (
            <div className="bg-slate-50 border-b border-slate-200 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h5 className="font-extrabold text-slate-950">
                    {activeGroup.groupType === 'school_class'
                      ? isEn
                        ? `School Ecosystem Admin · ${activeGroup.classGrade || 'Class'} ${activeGroup.subject || ''}`
                        : `ସ୍କୁଲ୍ ଶ୍ରେଣୀ ଆଡମିନ୍ ନିୟନ୍ତ୍ରଣ (${activeGroup.inviteCode})`
                      : isEn
                        ? 'Group Admin Governance Controls'
                        : 'ଗ୍ରୁପ୍ ଆଡମିନ୍ ନିୟନ୍ତ୍ରଣ'}
                  </h5>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {isEn
                      ? `Admins: ${activeGroup.adminHandles.join(', ')} · Join Code: ${activeGroup.inviteCode}`
                      : `ଆଡମିନ୍: ${activeGroup.adminHandles.join(', ')} · Join Code: ${activeGroup.inviteCode}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGovernancePanel(false)}
                  className="text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!sessionToken && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 flex flex-wrap items-center justify-between gap-2 text-amber-950 font-semibold">
                  <span>
                    {isEn
                      ? 'Verify as a Certified Teacher or Verified Official to change class rules.'
                      : 'ଶ୍ରେଣୀ ନିୟମ ବଦଳାଇବା ପାଇଁ ପ୍ରମାଣିତ ଶିକ୍ଷକ ବା ଅଧିକାରୀ ଭାବେ SIM/OTP ଯାଞ୍ଚ କରନ୍ତୁ।'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPrivacyModal(true)}
                    className="px-3 py-1 rounded-lg bg-[#075E54] text-white font-bold cursor-pointer"
                  >
                    {isEn ? 'Verify Now' : 'ଯାଞ୍ଚ କରନ୍ତୁ'}
                  </button>
                </div>
              )}

              {/* Permission Toggles */}
              <div className="flex flex-wrap gap-2">
                {activeGroup.groupType !== 'broadcast' && (
                  <>
                    <button
                      type="button"
                      disabled={updatingGov}
                      onClick={() =>
                        handleUpdateGovernance({
                          allowMemberMessages: !activeGroup.permissions.allowMemberMessages,
                        })
                      }
                      className={`px-3 py-2 rounded-xl border font-bold cursor-pointer min-h-[36px] ${
                        activeGroup.permissions.allowMemberMessages
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                          : 'bg-rose-50 border-rose-300 text-rose-900'
                      }`}
                    >
                      {activeGroup.permissions.allowMemberMessages
                        ? isEn
                          ? 'Member Messaging: Allowed'
                          : 'ସଦସ୍ୟ ମେସେଜ୍: ଅନୁମତି ଅଛି'
                        : isEn
                          ? 'Announcement-Only Mode'
                          : 'କେବଳ ଆଡମିନ୍ ଘୋଷଣା'}
                    </button>

                    <button
                      type="button"
                      disabled={updatingGov}
                      onClick={() =>
                        handleUpdateGovernance({
                          allowMemberMedia: !activeGroup.permissions.allowMemberMedia,
                        })
                      }
                      className={`px-3 py-2 rounded-xl border font-bold cursor-pointer min-h-[36px] ${
                        activeGroup.permissions.allowMemberMedia
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                          : 'bg-amber-50 border-amber-300 text-amber-950'
                      }`}
                    >
                      {activeGroup.permissions.allowMemberMedia
                        ? isEn
                          ? 'Member Photos/Videos: Allowed'
                          : 'ଫଟୋ/ଭିଡିଓ: ଅନୁମତି ଅଛି'
                        : isEn
                          ? 'Member Media: Locked'
                          : 'ଫଟୋ/ଭିଡିଓ: ବନ୍ଦ ଅଛି'}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={updatingGov}
                  onClick={() => handleUpdateGovernance({ isPrivate: !activeGroup.isPrivate })}
                  className={`px-3 py-2 rounded-xl border font-bold cursor-pointer min-h-[36px] ${
                    activeGroup.isPrivate
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-950'
                      : 'bg-white border-slate-300 text-slate-800'
                  }`}
                >
                  {activeGroup.isPrivate
                    ? isEn
                      ? 'Access: Private Invite-Only'
                      : 'ପ୍ରବେଶ: କେବଳ କୋଡ୍ / ଅନୁମୋଦିତ'
                    : isEn
                      ? 'Access: Open Directory'
                      : 'ପ୍ରବେଶ: ଖୋଲା'}
                </button>
              </div>

              {/* Approve / Mute Handles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={govApproveHandle}
                    onChange={(e) => setGovApproveHandle(e.target.value)}
                    placeholder="@student_ravi"
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono min-h-[36px]"
                  />
                  <button
                    type="button"
                    disabled={!govApproveHandle.trim() || updatingGov}
                    onClick={() => handleUpdateGovernance({ approveHandle: govApproveHandle })}
                    className="px-3 py-1.5 rounded-xl bg-[#075E54] text-white font-bold cursor-pointer disabled:opacity-40 min-h-[36px]"
                  >
                    {isEn ? 'Approve' : 'ଅନୁମୋଦନ'}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={govMuteHandle}
                    onChange={(e) => setGovMuteHandle(e.target.value)}
                    placeholder="@handle_to_mute"
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono min-h-[36px]"
                  />
                  <button
                    type="button"
                    disabled={!govMuteHandle.trim() || updatingGov}
                    onClick={() => handleUpdateGovernance({ muteHandle: govMuteHandle })}
                    className="px-3 py-1.5 rounded-xl bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-40 min-h-[36px]"
                  >
                    {isEn ? 'Mute' : 'ମ୍ୟୁଟ୍'}
                  </button>
                </div>
              </div>

              {activeGroup.mutedHandles.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-bold text-slate-600">
                    {isEn ? 'Muted Handles:' : 'ମ୍ୟୁଟ୍ ସଦସ୍ୟ:'}
                  </span>
                  {activeGroup.mutedHandles.map((mh) => (
                    <button
                      key={mh}
                      type="button"
                      onClick={() => handleUpdateGovernance({ unmuteHandle: mh })}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-100 text-rose-900 font-mono font-bold cursor-pointer"
                    >
                      <span>{mh}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PINNED NOTICE BANNER */}
          {pinnedMessage && (
            <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center justify-between gap-3 text-xs text-amber-950">
              <div className="flex items-center gap-2 min-w-0">
                <Pin className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                <p className="truncate font-semibold">
                  <strong className="font-extrabold">
                    {isEn ? 'Pinned:' : 'ପିନ୍ ସୂଚନା:'}
                  </strong>{' '}
                  {pinnedMessage.translations?.[myLang] || pinnedMessage.originalText}
                </p>
              </div>
              {isCurrentUserAdmin && (
                <button
                  type="button"
                  onClick={() => handleUpdateGovernance({ pinnedMessageId: null })}
                  className="text-amber-800 hover:text-amber-950 font-bold shrink-0 cursor-pointer"
                >
                  {isEn ? 'Unpin' : 'ହଟାନ୍ତୁ'}
                </button>
              )}
            </div>
          )}

          {/* SCROLLABLE MESSAGE BUBBLES FEED */}
          <div className="flex-1 p-3.5 sm:p-5 space-y-3 overflow-y-auto max-h-[430px] min-h-[330px]">
            {/* Cloud Pagination: Load Older Messages */}
            {hasMoreOlder && (
              <div className="flex justify-center">
                <button
                  type="button"
                  disabled={loadingOlder}
                  onClick={handleLoadOlderMessages}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer shadow-xs"
                >
                  {loadingOlder ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CloudDownload className="w-3.5 h-3.5 text-[#075E54]" />
                  )}
                  <span>
                    {isEn ? 'Load Older Messages from Cloud' : 'କ୍ଲାଉଡ୍ ରୁ ପୁରୁଣା ମେସେଜ୍ ଲୋଡ୍ କରନ୍ତୁ'}
                  </span>
                </button>
              </div>
            )}

            {loadingMessages ? (
              <div className="py-16 flex items-center justify-center gap-2 text-sm font-semibold text-slate-600">
                <Loader2 className="w-4 h-4 animate-spin text-[#075E54]" />
                <span>{isEn ? 'Loading cloud messages...' : 'କ୍ଲାଉଡ୍ ମେସେଜ୍ ଲୋଡ୍ ହେଉଛି...'}</span>
              </div>
            ) : messages.length === 0 && activeGroupQueuedMessages.length === 0 ? (
              <div className="py-16 text-center text-sm text-slate-600">
                {isEn
                  ? 'No messages yet. Speak or type in your dialect to start!'
                  : 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ମେସେଜ୍ ନାହିଁ। ନିଜ ଭାଷାରେ କୁହନ୍ତୁ ବା ଲେଖନ୍ତୁ!'}
              </div>
            ) : (
              <>
                {messages.map((msg) => {
                  const isMine = msg.senderHandle === identity.handle;
                  const translatedText = autoTranslateEnabled
                    ? msg.translations?.[myLang] || msg.originalText
                    : msg.originalText;
                  const isDifferentFromOriginal =
                    autoTranslateEnabled &&
                    Boolean(msg.originalText) &&
                    translatedText.trim() !== msg.originalText.trim();
                  const showOriginal = Boolean(expandedOriginalIds[msg.id]);
                  const isMediaDeferred =
                    lowBandwidthMode &&
                    Boolean(msg.mediaUrl) &&
                    msg.mediaKind !== 'audio' &&
                    !revealedMediaIds[msg.id];

                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[90%] sm:max-w-[80%] rounded-2xl px-3.5 py-2.5 shadow-xs space-y-2 ${
                          isMine
                            ? 'bg-[#D9FDD3] text-slate-950 rounded-tr-sm'
                            : 'bg-white text-slate-950 rounded-tl-sm'
                        }`}
                      >
                        {/* Sender @handle + Verified Role Badge + Source Dialect */}
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="font-mono font-extrabold text-[#075E54]">
                              {msg.senderHandle}
                            </span>
                            {msg.senderVerified && (
                              <span
                                className={`inline-flex items-center gap-0.5 font-bold ${
                                  (
                                    ROLE_BADGE_META[msg.senderRoleBadge] ||
                                    ROLE_BADGE_META.verified_citizen
                                  ).accentTextClass
                                }`}
                              >
                                <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>{getRoleBadgeLabel(msg.senderRoleBadge, uiLang)}</span>
                              </span>
                            )}
                          </div>
                          <span className="font-semibold text-slate-500">
                            {msg.isVoiceOrigin ? (isEn ? 'Voice · ' : 'ଭଏସ୍ · ') : ''}
                            {getLangDisplay(msg.sourceLang)}
                          </span>
                        </div>

                        {/* Photo / Video / Voice Attachment (with Low-Bandwidth Deferral) */}
                        {isMediaDeferred ? (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedMediaIds((prev) => ({ ...prev, [msg.id]: true }))
                            }
                            className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 px-3 py-3 text-xs font-bold text-slate-700 flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <CloudDownload className="w-4 h-4 text-[#075E54]" />
                            <span>
                              {msg.mediaKind === 'video'
                                ? isEn
                                  ? 'Tap to load Video from Cloud (Data Saver)'
                                  : 'ଭିଡିଓ ଦେଖିବା ପାଇଁ ଟ୍ୟାପ୍ କରନ୍ତୁ (ଡାଟା ସେଭର୍)'
                                : isEn
                                  ? 'Tap to load Photo from Cloud (Data Saver)'
                                  : 'ଫଟୋ ଦେଖିବା ପାଇଁ ଟ୍ୟାପ୍ କରନ୍ତୁ (ଡାଟା ସେଭର୍)'}
                            </span>
                          </button>
                        ) : (
                          <>
                            {msg.mediaUrl && msg.mediaKind === 'image' && (
                              <button
                                type="button"
                                onClick={() => setLightboxImage(msg.mediaUrl!)}
                                className="block w-full overflow-hidden rounded-xl border border-black/10 cursor-pointer"
                              >
                                <img
                                  src={msg.mediaUrl}
                                  alt={msg.mediaName || 'Shared community photo'}
                                  referrerPolicy="no-referrer"
                                  className="w-full max-h-64 object-cover"
                                />
                              </button>
                            )}

                            {msg.mediaUrl && msg.mediaKind === 'video' && (
                              <video
                                src={msg.mediaUrl}
                                controls
                                playsInline
                                preload="metadata"
                                className="w-full max-h-64 rounded-xl bg-black border border-black/10"
                              />
                            )}

                            {msg.mediaUrl && msg.mediaKind === 'audio' && (
                              <audio
                                src={msg.mediaUrl}
                                controls
                                preload="metadata"
                                className="w-full h-10"
                              />
                            )}
                          </>
                        )}

                        {/* Translated Message Text */}
                        {translatedText && (
                          <p className="text-sm sm:text-[15px] leading-relaxed whitespace-pre-wrap">
                            {translatedText}
                          </p>
                        )}

                        {/* Embedded Chat-to-Action Ecosystem Buttons */}
                        {msg.actionCards && msg.actionCards.length > 0 && onNavigateModule && (
                          <div className="pt-1 flex flex-wrap gap-1.5">
                            {msg.actionCards.map((actId) => {
                              const meta = CHAT_ACTION_CATALOG[actId];
                              if (!meta) return null;
                              const ActIcon = getActionIcon(actId);
                              return (
                                <button
                                  key={actId}
                                  type="button"
                                  onClick={() => onNavigateModule(meta.moduleId)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#075E54] hover:bg-[#054c44] text-white text-xs font-extrabold cursor-pointer min-h-[34px] shadow-xs"
                                >
                                  <ActIcon className="w-3.5 h-3.5" />
                                  <span>{getActionLabel(actId, uiLang)}</span>
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Optional Expandable Original Text */}
                        {isDifferentFromOriginal && (
                          <div className="pt-1 border-t border-black/10 space-y-1">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedOriginalIds((prev) => ({
                                  ...prev,
                                  [msg.id]: !prev[msg.id],
                                }))
                              }
                              className="text-[11px] font-bold text-[#075E54] hover:underline cursor-pointer"
                            >
                              {showOriginal
                                ? isEn
                                  ? `Hide original (${getLangDisplay(msg.sourceLang)})`
                                  : `ମୂଳ ଲେଖା ଲୁଚାନ୍ତୁ (${getLangDisplay(msg.sourceLang)})`
                                : isEn
                                  ? `Auto-translated from ${getLangDisplay(msg.sourceLang)} · View original`
                                  : `${getLangDisplay(msg.sourceLang)} ରୁ ଅନୁବାଦ · ମୂଳ ଲେଖା ଦେଖନ୍ତୁ`}
                            </button>
                            {showOriginal && (
                              <p className="text-xs text-slate-600 italic leading-relaxed">
                                {msg.originalText}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Bubble Footer: Listen, Translate, Admin Pin/Delete, Timestamp */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-slate-500">
                          <div className="flex flex-wrap items-center gap-2.5">
                            {translatedText && (
                              <button
                                type="button"
                                onClick={() =>
                                  playSpokenMessage(translatedText, myLang, msg.id)
                                }
                                className="inline-flex items-center gap-1 font-bold text-[#075E54] hover:underline cursor-pointer"
                              >
                                {speakingMessageId === msg.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Volume2 className="w-3.5 h-3.5" />
                                )}
                                <span>{isEn ? 'Listen' : 'ଶୁଣନ୍ତୁ'}</span>
                              </button>
                            )}

                            {msg.originalText && !msg.translations?.[myLang] && (
                              <button
                                type="button"
                                disabled={translatingMsgId === msg.id}
                                onClick={() => handleTranslateExistingMessage(msg)}
                                className="inline-flex items-center gap-1 font-bold text-slate-600 hover:text-slate-950 cursor-pointer"
                              >
                                {translatingMsgId === msg.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Languages className="w-3 h-3" />
                                )}
                                <span>{isEn ? 'Translate' : 'ଅନୁବାଦ'}</span>
                              </button>
                            )}

                            {isCurrentUserAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateGovernance({
                                    pinnedMessageId:
                                      activeGroup?.pinnedMessageId === msg.id ? null : msg.id,
                                  })
                                }
                                className="inline-flex items-center gap-1 font-bold text-amber-800 hover:underline cursor-pointer"
                              >
                                <Pin className="w-3 h-3" />
                                <span>
                                  {activeGroup?.pinnedMessageId === msg.id
                                    ? isEn
                                      ? 'Unpin'
                                      : 'ଅନପିନ୍'
                                    : isEn
                                      ? 'Pin'
                                      : 'ପିନ୍'}
                                </span>
                              </button>
                            )}

                            {(isCurrentUserAdmin || isMine) && sessionToken && (
                              <button
                                type="button"
                                onClick={() => handleDeleteMessage(msg.id)}
                                className="inline-flex items-center gap-1 font-bold text-rose-700 hover:underline cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>{isEn ? 'Delete' : 'ହଟାନ୍ତୁ'}</span>
                              </button>
                            )}
                          </div>

                          <span className="inline-flex items-center gap-1 font-mono-tabular">
                            {formatClock(msg.createdAt)}
                            {isMine &&
                              (msg.senderVerified ? (
                                <CheckCheck className="w-3.5 h-3.5 text-sky-600" />
                              ) : (
                                <Check className="w-3.5 h-3.5 text-slate-400" />
                              ))}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Offline Queued Pending Bubbles */}
                {activeGroupQueuedMessages.map((qMsg) => (
                  <div key={qMsg.clientTempId} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm px-3.5 py-2.5 bg-amber-100/90 border border-amber-300 text-slate-900 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-amber-950">
                        <span className="font-mono">{qMsg.senderHandle}</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {isEn ? 'Queued Offline' : 'ଅଫଲାଇନ୍ କ୍ୟୁ'}
                        </span>
                      </div>
                      <p className="text-sm whitespace-pre-wrap">{qMsg.text}</p>
                    </div>
                  </div>
                ))}
              </>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* VOICE-FIRST AUTO-TRANSLATION REVIEW PANEL */}
          {(processingVoice || voicePreview) && (
            <div className="mx-3 mb-2 rounded-2xl border border-emerald-300 bg-white p-3.5 shadow-sm space-y-2.5">
              {processingVoice ? (
                <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-[#075E54]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {isEn
                      ? 'Transcribing dialect & auto-translating into Sambalpuri, Desia, Odia, Hindi & English...'
                      : 'ଆପଣଙ୍କ ଭଏସ୍ ୫ଟି ଭାଷା ଓ ଉପଭାଷାରେ ଅନୁବାଦ ହେଉଛି...'}
                  </span>
                </div>
              ) : (
                voicePreview && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#075E54]">
                        {isEn
                          ? `Voice Ready (${getLangDisplay(voicePreview.detectedLang)} -> 5 Dialects & Languages)`
                          : `ଭଏସ୍ ପ୍ରସ୍ତୁତ (${getLangDisplay(voicePreview.detectedLang)} -> ୫ ଭାଷା)`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setVoicePreview(null)}
                        className="text-slate-400 hover:text-slate-900 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {CHAT_LANGUAGES.map((opt) => (
                        <div
                          key={opt.code}
                          className="rounded-xl bg-slate-50 border border-slate-200 px-2.5 py-2 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <span className="block text-[10px] font-extrabold text-slate-500">
                              {opt.nativeLabel}
                            </span>
                            <p className="text-slate-900 font-medium leading-snug mt-0.5">
                              {voicePreview.translations[opt.code]}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              playSpokenMessage(voicePreview.translations[opt.code], opt.code)
                            }
                            aria-label={`Play ${opt.englishLabel} translation`}
                            className="p-1.5 rounded-lg text-[#075E54] hover:bg-emerald-100 shrink-0 cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setVoicePreview(null)}
                        className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                      >
                        {isEn ? 'Discard' : 'ବାତିଲ୍'}
                      </button>
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() =>
                          handleSendMessage({
                            text: voicePreview.transcript,
                            sourceLang: voicePreview.detectedLang,
                            translations: voicePreview.translations,
                            mediaUrl: voicePreview.audioMediaUrl,
                            mediaKind: voicePreview.audioMediaUrl ? 'audio' : undefined,
                            mediaName: voicePreview.audioMediaUrl ? 'voice-note.webm' : undefined,
                            isVoiceOrigin: true,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#075E54] hover:bg-[#054c44] text-white text-xs font-extrabold cursor-pointer min-h-[38px]"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Send Translated Voice' : 'ଅନୁବାଦିତ ଭଏସ୍ ପଠାନ୍ତୁ'}</span>
                      </button>
                    </div>
                  </>
                )
              )}
            </div>
          )}

          {/* PENDING PHOTO / VIDEO PREVIEW */}
          {pendingMedia && (
            <div className="mx-3 mb-2 rounded-2xl border border-slate-300 bg-white p-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {pendingMedia.mediaKind === 'image' ? (
                  <img
                    src={pendingMedia.mediaUrl}
                    alt={pendingMedia.mediaName}
                    className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200"
                  />
                ) : (
                  <span className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <Film className="w-5 h-5" />
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 truncate">
                    {pendingMedia.mediaName}
                  </p>
                  <p className="text-[11px] text-emerald-700 font-semibold">
                    {isEn ? 'Stored in Cloud · Ready to send' : 'କ୍ଲାଉଡ୍‌ରେ ଅପଲୋଡ୍ ହେଲା'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingMedia(null)}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* FEEDBACK NOTICES / ERRORS */}
          {chatError && (
            <div className="mx-3 mb-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-800 flex items-center justify-between gap-2">
              <span>{chatError}</span>
              <button
                type="button"
                onClick={() => setChatError(null)}
                className="text-rose-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {chatNotice && (
            <div className="mx-3 mb-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-2">
              <span>{chatNotice}</span>
              <button
                type="button"
                onClick={() => setChatNotice(null)}
                className="text-emerald-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* OPTIONAL ATTACH CHAT-TO-ACTION PICKER */}
          {showActionPicker && canSendInActiveGroup && (
            <div className="mx-3 mb-2 rounded-xl border border-slate-200 bg-white p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-700">
                <span>
                  {isEn
                    ? 'Attach 1-Tap Sahayata Service Buttons to this message (max 3):'
                    : 'ଏହି ମେସେଜ୍‌ରେ 1-ଟ୍ୟାପ୍ ସେବା ବଟନ୍ ଯୋଡ଼ନ୍ତୁ (ସର୍ବାଧିକ ୩ଟି):'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowActionPicker(false)}
                  className="text-slate-400 hover:text-slate-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(CHAT_ACTION_CATALOG) as ChatActionId[]).map((actId) => {
                  const active = selectedActionCards.includes(actId);
                  return (
                    <button
                      key={actId}
                      type="button"
                      onClick={() => toggleActionCardSelection(actId)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${
                        active
                          ? 'bg-[#075E54] text-white border-[#075E54]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {getActionLabel(actId, uiLang)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* COMPOSER BAR OR RESTRICTED BROADCAST / GOVERNANCE LOCK BANNER */}
          {!canSendInActiveGroup ? (
            <div className="bg-[#F0F2F5] border-t border-slate-200 px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
              <div className="flex items-center gap-2 font-semibold">
                {activeGroup?.groupType === 'broadcast' ? (
                  <Megaphone className="w-4 h-4 text-[#8B1E24] shrink-0" />
                ) : (
                  <Lock className="w-4 h-4 text-slate-600 shrink-0" />
                )}
                <span>
                  {activeGroup?.groupType === 'broadcast'
                    ? isEn
                      ? 'Verified Broadcast Channel: Only Verified Officials can post announcements here to stop rumors.'
                      : 'ଯାଞ୍ଚିତ ସରକାରୀ ବ୍ରଡ୍‌କାଷ୍ଟ୍ ଚ୍ୟାନେଲ୍: ଗୁଜବ ରୋକିବା ପାଇଁ କେବଳ ଯାଞ୍ଚିତ ଅଧିକାରୀ ପୋଷ୍ଟ କରିପାରିବେ।'
                    : isCurrentUserMuted
                      ? isEn
                        ? 'Your @handle is muted by the group admin.'
                        : 'ଆପଣଙ୍କ @handle ଆଡମିନ୍ ଦ୍ୱାରା ମ୍ୟୁଟ୍ ଅଛି।'
                      : isEn
                        ? 'Admin-Only Announcement Mode is active in this group.'
                        : 'ଏହି ଗ୍ରୁପ୍‌ରେ କେବଳ ଆଡମିନ୍ ଘୋଷଣା ମୋଡ୍ ଚାଲୁ ଅଛି।'}
                </span>
              </div>
              {activeGroup?.groupType === 'broadcast' && !sessionToken && (
                <button
                  type="button"
                  onClick={() => setShowPrivacyModal(true)}
                  className="px-3 py-1.5 rounded-lg bg-[#8B1E24] text-white font-bold cursor-pointer"
                >
                  {isEn ? 'Verify Official Role' : 'ଅଧିକାରୀ ଯାଞ୍ଚ'}
                </button>
              )}
            </div>
          ) : (
            <div className="bg-[#F0F2F5] border-t border-slate-200 p-2.5 sm:p-3 flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  e.target.value = '';
                  handleMediaFileSelected(file);
                }}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  e.target.value = '';
                  handleMediaFileSelected(file);
                }}
              />

              {/* Photo/Video Attach */}
              <button
                type="button"
                disabled={uploadingMedia || !canShareMediaInActiveGroup}
                onClick={() => fileInputRef.current?.click()}
                title={isEn ? 'Share Photo or Video' : 'ଫଟୋ ବା ଭିଡିଓ ପଠାନ୍ତୁ'}
                className="w-10 h-10 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 inline-flex items-center justify-center text-slate-700 shrink-0 cursor-pointer disabled:opacity-40"
              >
                {uploadingMedia ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#075E54]" />
                ) : (
                  <Paperclip className="w-4 h-4" />
                )}
              </button>

              {/* Camera Button */}
              <button
                type="button"
                disabled={uploadingMedia || !canShareMediaInActiveGroup}
                onClick={() => cameraInputRef.current?.click()}
                title={isEn ? 'Take Photo' : 'କ୍ୟାମେରା ଫଟୋ'}
                className="hidden sm:inline-flex w-10 h-10 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 items-center justify-center text-slate-700 shrink-0 cursor-pointer disabled:opacity-40"
              >
                <Camera className="w-4 h-4" />
              </button>

              {/* Chat-to-Action Attach Toggle */}
              <button
                type="button"
                onClick={() => setShowActionPicker((v) => !v)}
                title={isEn ? 'Attach 1-Tap Service Action' : '1-ଟ୍ୟାପ୍ ସେବା ବଟନ୍ ଯୋଡ଼ନ୍ତୁ'}
                className={`w-10 h-10 rounded-xl border inline-flex items-center justify-center shrink-0 cursor-pointer ${
                  showActionPicker || selectedActionCards.length > 0
                    ? 'bg-emerald-100 border-emerald-400 text-[#075E54]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Zap className="w-4 h-4" />
              </button>

              {/* Text Input */}
              <input
                type="text"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder={
                  isRecording
                    ? isEn
                      ? `Recording dialect voice... ${recordingSeconds}s (tap stop)`
                      : `ଭଏସ୍ ରେକର୍ଡ୍ ହେଉଛି... ${recordingSeconds}s (ବନ୍ଦ କରିବାକୁ ଦବାନ୍ତୁ)`
                    : isSbp
                      ? `${identity.handle} ଭାବେ ${getLangDisplay(myLang)} ରେ ଲେଖୁନ୍...`
                      : isEn
                        ? `Message as ${identity.handle} in ${getLangDisplay(myLang)}...`
                        : `${identity.handle} ଭାବେ ${getLangDisplay(myLang)} ରେ ଲେଖନ୍ତୁ...`
                }
                disabled={isRecording || processingVoice}
                className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-950 min-h-[44px]"
              />

              {/* Voice-First Auto-Translate Mic Button */}
              <button
                type="button"
                disabled={processingVoice || !isOnline}
                onClick={handleToggleVoiceRecord}
                title={
                  isEn
                    ? 'Speak in your dialect for Voice-First Auto-Translation'
                    : 'ନିଜ ଉପଭାଷାରେ କୁହନ୍ତୁ — ଅଟୋ-ଟ୍ରାନ୍ସଲେଟ୍ ହେବ'
                }
                className={`h-11 px-3 rounded-xl font-extrabold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition disabled:opacity-40 ${
                  isRecording
                    ? 'bg-[#8B1E24] text-white'
                    : 'bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span className="font-mono-tabular">{recordingSeconds}s</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span className="hidden sm:inline">{isEn ? 'Voice' : 'ଭଏସ୍'}</span>
                  </>
                )}
              </button>

              {/* Send Button */}
              <button
                type="button"
                disabled={sending || (!draftText.trim() && !pendingMedia)}
                onClick={() => handleSendMessage()}
                aria-label="Send message"
                className="w-11 h-11 rounded-xl bg-[#075E54] hover:bg-[#054c44] disabled:opacity-40 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* HYBRID IDENTITY & PRIVACY SHIELD SIM/OTP MODAL */}
      <PrivacyShieldModal
        open={showPrivacyModal}
        uiLang={uiLang}
        currentIdentity={identity}
        isSessionVerified={Boolean(sessionToken)}
        onClose={() => setShowPrivacyModal(false)}
        onVerified={handleIdentityVerified}
      />

      {/* FULL-SCREEN IMAGE LIGHTBOX */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Close photo preview"
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/15 text-white inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxImage}
            alt="Full size community photo"
            className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
