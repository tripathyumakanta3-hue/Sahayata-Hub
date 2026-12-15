import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  FlaskConical,
  Gamepad2,
  Heart,
  HelpCircle,
  Leaf,
  Lightbulb,
  Lock,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  Sigma,
  Sparkles,
  Sun,
  ThumbsUp,
  Trophy,
  Unlock,
  Users,
  XCircle,
  Zap,
} from 'lucide-react';
import type { Language } from '../../types';
import {
  ALL_CHAT_CHANNELS,
  DIGITAL_BADGES,
  QUEST_LEVELS,
  SCIENCE_EXPRESSIONS,
  type DigitalBadgeDef,
  type QuestStage,
} from '../../data/joyfulLearningData';
import {
  loadCloudJoyfulProgress,
  loadLocalJoyfulProgress,
  normalizeJoyfulProgress,
  saveCloudJoyfulProgress,
  saveLocalJoyfulProgress,
  type JoyfulStudentProgress,
} from '../../utils/joyfulProgressService';
import { useFirebaseAuth } from '../../contexts/FirebaseAuthContext';
import { ReadAloudButton } from '../ReadAloudButton';
import { JoyfulVirtualLabsAndGames } from './JoyfulVirtualLabsAndGames';

// ---------------------------------------------------------------------------
// TYPES MATCHING SERVER (/server/joyfulLearning.ts)
// ---------------------------------------------------------------------------
interface QuestRoomMember {
  playerId: string;
  playerName: string;
  teamEmblem: string;
  joinedAt: string;
  lastSeenAt: number;
  contributions: number;
}

interface QuestRoomState {
  roomCode: string;
  teamName: string;
  activeLevelNumber: number;
  activeStageIndex: number;
  unlockedLevelNumber: number;
  completedStageIds: string[];
  completedLevels: number[];
  teamXp: number;
  streak: number;
  votes: Record<string, { playerName: string; answer: string; votedAt: number }>;
  lastOutcome: {
    stageId: string;
    correct: boolean;
    submittedBy: string;
    xpEarned: number;
    unlockedNextLevel?: number;
    at: string;
  } | null;
  members: QuestRoomMember[];
  updatedAt: string;
}

interface RoomListSummary {
  roomCode: string;
  teamName: string;
  memberCount: number;
  unlockedLevelNumber: number;
  completedLevels: number[];
  teamXp: number;
  updatedAt: string;
}

type ChatMessageTag = 'doubt' | 'hint' | 'explanation' | 'general';

interface QuestChatMessage {
  id: string;
  channelId: string;
  roomCode: string;
  senderId: string;
  senderName: string;
  tag: ChatMessageTag;
  text: string;
  helpfulBy: string[];
  createdAt: string;
}

type ActiveSubTab = 'quest' | 'expressions' | 'chat' | 'rewards';

const PLAYER_ID_KEY = 'sahayata_joyful_player_id_v1';
const LAST_ROOM_KEY = 'sahayata_joyful_room_code_v1';

function getOrCreatePlayerId(): string {
  try {
    const existing = localStorage.getItem(PLAYER_ID_KEY);
    if (existing && existing.trim()) return existing.trim();
    const generated = `stu-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    localStorage.setItem(PLAYER_ID_KEY, generated);
    return generated;
  } catch {
    return `stu-${Date.now().toString(36)}`;
  }
}

function getInitialRoomCode(): string {
  try {
    const saved = localStorage.getItem(LAST_ROOM_KEY);
    if (saved && saved.trim()) return saved.trim().toUpperCase();
  } catch {
    // ignore
  }
  return 'CLASS-LAB';
}

function computeEarnedBadges(
  progress: JoyfulStudentProgress,
  completedLevelsUnion: number[]
): string[] {
  const earned = new Set<string>(progress.earnedBadgeIds);
  for (const lvl of QUEST_LEVELS) {
    if (completedLevelsUnion.includes(lvl.levelNumber)) {
      earned.add(lvl.rewardBadgeId);
    }
  }
  if (progress.solvedExpressionIds.length >= 4) {
    earned.add('badge-expressions');
  }
  if (progress.helpfulMessagesCount >= 1) {
    earned.add('badge-mentor');
  }
  return Array.from(earned);
}

function BadgeGlyph({ iconKey, className }: { iconKey: DigitalBadgeDef['iconKey']; className?: string }) {
  switch (iconKey) {
    case 'leaf':
      return <Leaf className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'flask':
      return <FlaskConical className={className} />;
    case 'sun':
      return <Sun className={className} />;
    case 'sigma':
      return <Sigma className={className} />;
    case 'heart':
      return <Heart className={className} />;
  }
}

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------------------
// MAIN COMPONENT
// ---------------------------------------------------------------------------
export function JoyfulSocialLearningHub({ lang }: { lang: Language }) {
  const isOr = lang === 'or';
  const { user, profileReady } = useFirebaseAuth();

  const [playerId] = useState<string>(() => getOrCreatePlayerId());
  const [activeTab, setActiveTab] = useState<ActiveSubTab>('quest');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Personal + cloud synced progress
  const [progress, setProgress] = useState<JoyfulStudentProgress>(() =>
    loadLocalJoyfulProgress('Student Explorer')
  );
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(() => loadLocalJoyfulProgress('Student Explorer').playerName);
  const [cloudSynced, setCloudSynced] = useState(false);
  const cloudSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudLoadedUidRef = useRef<string | null>(null);

  // Multiplayer room state
  const [roomCode, setRoomCode] = useState<string>(() => getInitialRoomCode());
  const [roomState, setRoomState] = useState<QuestRoomState | null>(null);
  const [publicRooms, setPublicRooms] = useState<RoomListSummary[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [roomActionError, setRoomActionError] = useState<string | null>(null);

  // Active stage interaction state
  const [showHint, setShowHint] = useState(false);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [sequenceOrder, setSequenceOrder] = useState<string[]>([]);
  const [submittingStage, setSubmittingStage] = useState(false);
  const [stageFeedback, setStageFeedback] = useState<{
    stageId: string;
    correct: boolean;
    xpEarned: number;
    completedLevelNumber?: number;
    unlockedNextLevel?: number;
  } | null>(null);

  // Science Expressions tab state
  const [exprFilter, setExprFilter] = useState<'All' | 'Biology' | 'Physics' | 'Chemistry'>('All');
  const [exprChoices, setExprChoices] = useState<Record<string, string>>({});
  const [exprWrong, setExprWrong] = useState<Record<string, boolean>>({});

  // Chat Room tab state
  const [activeChannelId, setActiveChannelId] = useState<string>('quest-L1-S1');
  const [channelGroupFilter, setChannelGroupFilter] = useState<'all' | 'quest' | 'expression'>('all');
  const [chatMessages, setChatMessages] = useState<QuestChatMessage[]>([]);
  const [channelCounts, setChannelCounts] = useState<Record<string, number>>({});
  const [chatInput, setChatInput] = useState('');
  const [chatTag, setChatTag] = useState<ChatMessageTag>('doubt');
  const [sendingChat, setSendingChat] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const activeChannelRef = useRef(activeChannelId);
  activeChannelRef.current = activeChannelId;

  // Exhibition demo toggle for Rewards & Virtual Labs
  const [demoUnlockedAll, setDemoUnlockedAll] = useState(false);

  // -------------------------------------------------------------------------
  // 1. PERSIST PERSONAL PROGRESS (LOCAL + DEBOUNCED FIRESTORE SYNC)
  // -------------------------------------------------------------------------
  const updateProgress = useCallback(
    (updater: (prev: JoyfulStudentProgress) => JoyfulStudentProgress) => {
      setProgress((prev) => {
        const nextRaw = updater(prev);
        const withBadges = normalizeJoyfulProgress({
          ...nextRaw,
          earnedBadgeIds: computeEarnedBadges(nextRaw, nextRaw.completedLevels),
        });
        saveLocalJoyfulProgress(withBadges);

        if (user && profileReady) {
          if (cloudSaveTimerRef.current) clearTimeout(cloudSaveTimerRef.current);
          cloudSaveTimerRef.current = setTimeout(() => {
            saveCloudJoyfulProgress(user.uid, withBadges)
              .then(() => setCloudSynced(true))
              .catch(() => setCloudSynced(false));
          }, 900);
        }
        return withBadges;
      });
    },
    [user, profileReady]
  );

  // Load cloud progress once per authenticated user and merge with local progress
  useEffect(() => {
    if (!user || !profileReady) {
      setCloudSynced(false);
      return;
    }
    if (cloudLoadedUidRef.current === user.uid) return;
    cloudLoadedUidRef.current = user.uid;

    let cancelled = false;
    loadCloudJoyfulProgress(user.uid)
      .then((cloud) => {
        if (cancelled) return;
        setCloudSynced(true);
        setProgress((local) => {
          const fallbackName =
            local.playerName !== 'Student Explorer'
              ? local.playerName
              : user.displayName?.trim() || cloud?.playerName || 'Student Explorer';
          if (!cloud) {
            const initialized = normalizeJoyfulProgress({ ...local, playerName: fallbackName });
            saveLocalJoyfulProgress(initialized);
            setNameDraft(initialized.playerName);
            return initialized;
          }
          const mergedLevels = Array.from(
            new Set([...local.completedLevels, ...cloud.completedLevels])
          ).sort((a, b) => a - b);
          const mergedStages = Array.from(
            new Set([...local.completedStageIds, ...cloud.completedStageIds])
          );
          const mergedExprs = Array.from(
            new Set([...local.solvedExpressionIds, ...cloud.solvedExpressionIds])
          );
          const merged: JoyfulStudentProgress = normalizeJoyfulProgress({
            playerName: fallbackName,
            xp: Math.max(local.xp, cloud.xp),
            completedLevels: mergedLevels,
            completedStageIds: mergedStages,
            solvedExpressionIds: mergedExprs,
            earnedBadgeIds: Array.from(
              new Set([
                ...local.earnedBadgeIds,
                ...cloud.earnedBadgeIds,
                ...computeEarnedBadges(
                  {
                    ...local,
                    completedLevels: mergedLevels,
                    solvedExpressionIds: mergedExprs,
                    helpfulMessagesCount: Math.max(
                      local.helpfulMessagesCount,
                      cloud.helpfulMessagesCount
                    ),
                  },
                  mergedLevels
                ),
              ])
            ),
            formulaSprintBest: Math.max(local.formulaSprintBest, cloud.formulaSprintBest),
            mirrorLevelsCleared: Math.max(local.mirrorLevelsCleared, cloud.mirrorLevelsCleared),
            helpfulMessagesCount: Math.max(local.helpfulMessagesCount, cloud.helpfulMessagesCount),
          });
          saveLocalJoyfulProgress(merged);
          setNameDraft(merged.playerName);
          return merged;
        });
      })
      .catch(() => {
        if (!cancelled) setCloudSynced(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, profileReady]);

  useEffect(() => {
    return () => {
      if (cloudSaveTimerRef.current) clearTimeout(cloudSaveTimerRef.current);
    };
  }, []);

  // -------------------------------------------------------------------------
  // 2. FETCH PUBLIC ROOMS + LIVE SSE MULTIPLAYER STREAM
  // -------------------------------------------------------------------------
  const refreshRoomsList = useCallback(async () => {
    try {
      const res = await fetch('/api/joyful/rooms');
      if (!res.ok) return;
      const data = (await res.json()) as { rooms?: RoomListSummary[] };
      if (Array.isArray(data.rooms)) {
        setPublicRooms(data.rooms);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    refreshRoomsList();
  }, [refreshRoomsList, roomCode]);

  useEffect(() => {
    try {
      localStorage.setItem(LAST_ROOM_KEY, roomCode);
    } catch {
      // ignore
    }

    const params = new URLSearchParams({
      roomCode,
      playerId,
      playerName: progress.playerName,
      teamEmblem: 'leaf',
    });

    const es = new EventSource(`/api/joyful/stream?${params.toString()}`);

    es.onopen = () => {
      setSseConnected(true);
    };

    es.onerror = () => {
      setSseConnected(false);
    };

    es.addEventListener('room:state', (ev) => {
      try {
        const nextRoom = JSON.parse((ev as MessageEvent).data) as QuestRoomState;
        setRoomState(nextRoom);
        setSseConnected(true);
      } catch {
        // ignore malformed frame
      }
    });

    es.addEventListener('chat:message', (ev) => {
      try {
        const msg = JSON.parse((ev as MessageEvent).data) as QuestChatMessage;
        setChannelCounts((prev) => ({
          ...prev,
          [msg.channelId]: (prev[msg.channelId] ?? 0) + 1,
        }));
        if (msg.channelId === activeChannelRef.current) {
          setChatMessages((prev) =>
            prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
          );
        }
      } catch {
        // ignore
      }
    });

    es.addEventListener('chat:helpful', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as {
          channelId: string;
          messageId: string;
          helpfulBy: string[];
        };
        if (payload.channelId === activeChannelRef.current) {
          setChatMessages((prev) =>
            prev.map((m) =>
              m.id === payload.messageId ? { ...m, helpfulBy: payload.helpfulBy } : m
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
  }, [roomCode, playerId, progress.playerName]);

  // Sync team-completed levels into personal unlocked rewards whenever team completes a level
  useEffect(() => {
    if (!roomState) return;
    const missingLevels = roomState.completedLevels.filter(
      (lvl) => !progress.completedLevels.includes(lvl)
    );
    const missingStages = roomState.completedStageIds.filter(
      (st) => !progress.completedStageIds.includes(st)
    );
    if (missingLevels.length > 0 || missingStages.length > 0) {
      updateProgress((prev) => ({
        ...prev,
        completedLevels: Array.from(
          new Set([...prev.completedLevels, ...roomState.completedLevels])
        ).sort((a, b) => a - b),
        completedStageIds: Array.from(
          new Set([...prev.completedStageIds, ...roomState.completedStageIds])
        ),
      }));
    }
  }, [roomState, progress.completedLevels, progress.completedStageIds, updateProgress]);

  // -------------------------------------------------------------------------
  // 3. LOAD MESSAGES FOR SELECTED CHAT CHANNEL
  // -------------------------------------------------------------------------
  const loadChannelMessages = useCallback(async (targetChannelId: string, targetRoomCode: string) => {
    try {
      const res = await fetch(
        `/api/joyful/chat/${encodeURIComponent(targetChannelId)}?roomCode=${encodeURIComponent(targetRoomCode)}`
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        messages?: QuestChatMessage[];
        counts?: Record<string, number>;
      };
      if (Array.isArray(data.messages)) setChatMessages(data.messages);
      if (data.counts && typeof data.counts === 'object') setChannelCounts(data.counts);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadChannelMessages(activeChannelId, roomCode);
  }, [activeChannelId, roomCode, loadChannelMessages]);

  useEffect(() => {
    if (activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [chatMessages.length, activeTab]);

  // -------------------------------------------------------------------------
  // 4. DERIVED QUEST LEVEL & STAGE DATA
  // -------------------------------------------------------------------------
  const activeLevelNumber = roomState?.activeLevelNumber ?? 1;
  const activeStageIndex = roomState?.activeStageIndex ?? 0;
  const unlockedLevelNumber = Math.max(
    roomState?.unlockedLevelNumber ?? 1,
    progress.completedLevels.length > 0
      ? Math.min(QUEST_LEVELS.length, Math.max(...progress.completedLevels) + 1)
      : 1
  );

  const activeLevel =
    QUEST_LEVELS.find((l) => l.levelNumber === activeLevelNumber) ?? QUEST_LEVELS[0];
  const activeStage: QuestStage =
    activeLevel.stages[activeStageIndex] ?? activeLevel.stages[0];

  // Reset local selection when active stage changes
  useEffect(() => {
    setSelectedOption(null);
    setSequenceOrder([]);
    setShowHint(false);
  }, [activeStage.id]);

  const completedLevelsUnion = useMemo(
    () =>
      Array.from(
        new Set([...progress.completedLevels, ...(roomState?.completedLevels ?? [])])
      ).sort((a, b) => a - b),
    [progress.completedLevels, roomState?.completedLevels]
  );

  const earnedBadgesSet = useMemo(
    () => new Set(computeEarnedBadges(progress, completedLevelsUnion)),
    [progress, completedLevelsUnion]
  );

  const totalDisplayXp = Math.max(progress.xp, roomState?.teamXp ?? 0);

  // Vote tallies for MCQ stages
  const voteTallies = useMemo(() => {
    const map: Record<string, string[]> = {};
    if (!roomState?.votes) return map;
    for (const v of Object.values(roomState.votes)) {
      if (!map[v.answer]) map[v.answer] = [];
      map[v.answer].push(v.playerName);
    }
    return map;
  }, [roomState?.votes]);

  // -------------------------------------------------------------------------
  // 5. ACTION HANDLERS (ROOMS, VOTES, SUBMIT, EXPRESSIONS, CHAT)
  // -------------------------------------------------------------------------
  const handleSaveName = () => {
    const cleaned = nameDraft.trim().slice(0, 48);
    if (!cleaned) return;
    updateProgress((prev) => ({ ...prev, playerName: cleaned }));
    setEditingName(false);
  };

  const handleCopyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleCreateTeamRoom = async () => {
    setRoomActionError(null);
    try {
      const res = await fetch('/api/joyful/rooms/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamName: newTeamName.trim() || undefined,
          playerId,
          playerName: progress.playerName,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; room?: QuestRoomState; error?: string };
      if (!res.ok || !data.room) {
        setRoomActionError(data.error || 'Could not create team room.');
        return;
      }
      setRoomCode(data.room.roomCode);
      setRoomState(data.room);
      setNewTeamName('');
      setShowCreateRoom(false);
      setStageFeedback(null);
      refreshRoomsList();
    } catch {
      setRoomActionError(isOr ? 'ରୁମ୍ ତିଆରି କରିବାରେ ତ୍ରୁଟି ହେଲା।' : 'Could not reach server to create room.');
    }
  };

  const handleJoinRoom = async (targetCodeRaw: string) => {
    const cleaned = targetCodeRaw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (!cleaned) return;
    setRoomActionError(null);
    try {
      const res = await fetch('/api/joyful/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomCode: cleaned,
          playerId,
          playerName: progress.playerName,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; room?: QuestRoomState; error?: string };
      if (!res.ok || !data.room) {
        setRoomActionError(data.error || 'Could not join room.');
        return;
      }
      setRoomCode(data.room.roomCode);
      setRoomState(data.room);
      setJoinCodeInput('');
      setStageFeedback(null);
      refreshRoomsList();
    } catch {
      setRoomActionError(isOr ? 'ରୁମ୍‌ରେ ଯୋଗ ଦେବାରେ ତ୍ରୁଟି ହେଲା।' : 'Could not join team room right now.');
    }
  };

  const handleSelectStage = async (lvlNum: number, stIdx: number) => {
    setStageFeedback(null);
    try {
      const res = await fetch(`/api/joyful/rooms/${encodeURIComponent(roomCode)}/select-stage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ levelNumber: lvlNum, stageIndex: stIdx }),
      });
      const data = (await res.json()) as { ok?: boolean; room?: QuestRoomState };
      if (res.ok && data.room) {
        setRoomState(data.room);
      }
    } catch {
      // ignore
    }
  };

  const handleVoteAnswer = async (answerValue: string) => {
    setSelectedOption(answerValue);
    try {
      await fetch(`/api/joyful/rooms/${encodeURIComponent(roomCode)}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId,
          playerName: progress.playerName,
          answer: answerValue,
        }),
      });
    } catch {
      // ignore
    }
  };

  const handleToggleSequenceToken = (tokenId: string) => {
    setSequenceOrder((prev) => {
      const exists = prev.includes(tokenId);
      const next = exists ? prev.filter((id) => id !== tokenId) : [...prev, tokenId];
      if (activeStage.sequenceTokens && next.length === activeStage.sequenceTokens.length) {
        handleVoteAnswer(next.join(','));
      }
      return next;
    });
  };

  const handleSubmitTeamAnswer = async () => {
    const answerPayload =
      activeStage.kind === 'sequence' ? sequenceOrder.join(',') : selectedOption ?? '';
    if (!answerPayload) return;

    setSubmittingStage(true);
    try {
      const res = await fetch(`/api/joyful/rooms/${encodeURIComponent(roomCode)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId,
          playerName: progress.playerName,
          levelNumber: activeLevel.levelNumber,
          stageIndex: activeStage.stageIndex,
          answer: answerPayload,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        correct?: boolean;
        xpEarned?: number;
        unlockedNextLevel?: number;
        completedLevelNumber?: number;
        room?: QuestRoomState;
      };
      if (res.ok && data.room) {
        setRoomState(data.room);
        setStageFeedback({
          stageId: activeStage.id,
          correct: Boolean(data.correct),
          xpEarned: data.xpEarned ?? 0,
          completedLevelNumber: data.completedLevelNumber,
          unlockedNextLevel: data.unlockedNextLevel,
        });
        if (data.correct) {
          updateProgress((prev) => ({
            ...prev,
            xp: prev.xp + (data.xpEarned && data.xpEarned > 0 ? data.xpEarned : 10),
            completedStageIds: Array.from(
              new Set([...prev.completedStageIds, activeStage.id])
            ),
            completedLevels: data.completedLevelNumber
              ? Array.from(new Set([...prev.completedLevels, data.completedLevelNumber])).sort(
                  (a, b) => a - b
                )
              : prev.completedLevels,
          }));
        }
      }
    } catch {
      // ignore
    } finally {
      setSubmittingStage(false);
    }
  };

  const handleSolveExpressionQuest = (exprId: string, optionId: string) => {
    const expr = SCIENCE_EXPRESSIONS.find((e) => e.id === exprId);
    if (!expr) return;
    setExprChoices((prev) => ({ ...prev, [exprId]: optionId }));

    if (optionId === expr.correctOptionId) {
      setExprWrong((prev) => ({ ...prev, [exprId]: false }));
      const alreadySolved = progress.solvedExpressionIds.includes(exprId);
      if (!alreadySolved) {
        updateProgress((prev) => ({
          ...prev,
          xp: prev.xp + expr.xpReward,
          solvedExpressionIds: Array.from(new Set([...prev.solvedExpressionIds, exprId])),
        }));
      }
    } else {
      setExprWrong((prev) => ({ ...prev, [exprId]: true }));
    }
  };

  const handleOpenLinkedChat = (channelId: string) => {
    setActiveChannelId(channelId);
    setActiveTab('chat');
  };

  const handleSendChatMessage = async () => {
    const text = chatInput.trim();
    if (!text || sendingChat) return;
    setSendingChat(true);
    try {
      const res = await fetch(
        `/api/joyful/chat/${encodeURIComponent(activeChannelId)}/messages`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomCode,
            senderId: playerId,
            senderName: progress.playerName,
            tag: chatTag,
            text,
          }),
        }
      );
      const data = (await res.json()) as { ok?: boolean; message?: QuestChatMessage };
      if (res.ok && data.message) {
        setChatInput('');
        setChatMessages((prev) =>
          prev.some((m) => m.id === data.message!.id) ? prev : [...prev, data.message!]
        );
        if (chatTag === 'explanation' || chatTag === 'hint') {
          updateProgress((prev) => ({
            ...prev,
            xp: prev.xp + 10,
            helpfulMessagesCount: prev.helpfulMessagesCount + 1,
          }));
        }
      }
    } catch {
      // ignore
    } finally {
      setSendingChat(false);
    }
  };

  const handleMarkHelpful = async (messageId: string) => {
    try {
      const res = await fetch(
        `/api/joyful/chat/${encodeURIComponent(activeChannelId)}/messages/${encodeURIComponent(messageId)}/helpful`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomCode, playerId }),
        }
      );
      const data = (await res.json()) as { ok?: boolean; message?: QuestChatMessage };
      if (res.ok && data.message) {
        setChatMessages((prev) =>
          prev.map((m) => (m.id === messageId ? data.message! : m))
        );
      }
    } catch {
      // ignore
    }
  };

  const filteredExpressions = useMemo(() => {
    if (exprFilter === 'All') return SCIENCE_EXPRESSIONS;
    return SCIENCE_EXPRESSIONS.filter((e) => e.category === exprFilter);
  }, [exprFilter]);

  const filteredChannels = useMemo(() => {
    if (channelGroupFilter === 'all') return ALL_CHAT_CHANNELS;
    return ALL_CHAT_CHANNELS.filter((c) => c.group === channelGroupFilter);
  }, [channelGroupFilter]);

  const activeChannelMeta =
    ALL_CHAT_CHANNELS.find((c) => c.id === activeChannelId) ?? ALL_CHAT_CHANNELS[0];

  const feedbackStageObj = stageFeedback
    ? QUEST_LEVELS.flatMap((l) => l.stages).find((s) => s.id === stageFeedback.stageId) ?? null
    : null;

  // -------------------------------------------------------------------------
  // RENDER
  // -------------------------------------------------------------------------
  return (
    <div className="space-y-6">
      {/* HERO BANNER WITH ARTWORK + PROFILE + UNBOXED KPI STRIP */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
        <div className="relative h-48 sm:h-56 w-full bg-gradient-to-br from-emerald-950 via-teal-900 to-slate-900 overflow-hidden">
          {!heroImgFailed && (
            <img
              src="/src/assets/images/joyful_science_quest_hero_1797254238966.jpg"
              alt={
                isOr
                  ? 'ବିଜ୍ଞାନ ଅଭିଯାନ ଏବଂ ସହଯୋଗୀ ଶିକ୍ଷା ଦୃଶ୍ୟ'
                  : 'Students exploring optics prisms, plants, and electric circuits at a science bench'
              }
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover object-center opacity-75"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/20" />

          <div className="absolute inset-0 p-5 sm:p-6 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-emerald-100">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>
                  {isOr
                    ? 'ଆନନ୍ଦଦାୟକ ଓ ସାମାଜିକ ବିଜ୍ଞାନ ଶିକ୍ଷା କେନ୍ଦ୍ର'
                    : 'Joyful & Social Science Learning Studio'}
                </span>
              </span>

              <div className="flex items-center gap-3 text-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-emerald-300" />
                  <span className="font-mono-tabular">
                    {roomCode}
                    {sseConnected ? '' : isOr ? ' (ଅଫଲାଇନ୍)' : ' (Reconnecting)'}
                  </span>
                </span>
                {cloudSynced && (
                  <span className="inline-flex items-center gap-1 text-emerald-200">
                    <Cloud className="w-3.5 h-3.5" />
                    <span>{isOr ? 'କ୍ଲାଉଡ୍ ସିଙ୍କ୍' : 'Cloud Synced'}</span>
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                  {isOr ? 'ଆନନ୍ଦଦାୟକ ଓ ସାମାଜିକ ଶିକ୍ଷା' : 'Joyful & Social Learning'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-200 mt-1 max-w-2xl">
                  {isOr
                    ? 'ଦଳଗତ ବିଜ୍ଞାନ ଅଭିଯାନ, ବିଜ୍ଞାନ ସୂତ୍ର ପ୍ରହେଳିକା, ପ୍ରଶ୍ନ-ସଂଯୁକ୍ତ ସହଯୋଗୀ ଚାଟ୍ ରୁମ୍ ଏବଂ ଭର୍ଚୁଆଲ୍ ବିଜ୍ଞାନ ଲ୍ୟାବ୍ ପୁରସ୍କାର।'
                    : 'Team Science Quests, interactive Science Expressions, question-linked peer Chat Rooms, and unlockable Virtual Science Labs & Mini-Games.'}
                </p>
              </div>

              {/* Inline Player Name Editor */}
              <div className="shrink-0">
                {editingName ? (
                  <div className="flex items-center gap-1.5 bg-slate-950/85 border border-white/20 rounded-xl p-1.5">
                    <input
                      type="text"
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveName();
                      }}
                      maxLength={40}
                      aria-label={isOr ? 'ଛାତ୍ରଙ୍କ ନାମ' : 'Student Display Name'}
                      className="w-36 bg-white text-slate-900 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                    />
                    <button
                      type="button"
                      onClick={handleSaveName}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-500 cursor-pointer"
                    >
                      {isOr ? 'ସେଭ୍' : 'Save'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(progress.playerName);
                      setEditingName(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-sm border border-white/20 px-3 py-2 text-xs font-semibold text-white transition cursor-pointer"
                  >
                    <span className="text-emerald-200">{isOr ? 'ଖେଳାଳି:' : 'Explorer:'}</span>
                    <span className="font-bold">{progress.playerName}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Unboxed KPI Strip (clean dividers, tabular numerals) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50/70">
          <div className="px-5 py-3.5">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              {isOr ? 'ମୋଟ XP ପଏଣ୍ଟ' : 'Total XP'}
            </p>
            <p className="text-xl sm:text-2xl font-extrabold text-slate-950 font-mono-tabular mt-0.5">
              {totalDisplayXp.toLocaleString()}
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              {isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ ସ୍ତର' : 'Levels Unlocked'}
            </p>
            <p className="text-xl sm:text-2xl font-extrabold text-emerald-800 font-mono-tabular mt-0.5">
              {completedLevelsUnion.length} / {QUEST_LEVELS.length}
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              {isOr ? 'ବିଜ୍ଞାନ ସୂତ୍ର' : 'Expressions Mastered'}
            </p>
            <p className="text-xl sm:text-2xl font-extrabold text-indigo-800 font-mono-tabular mt-0.5">
              {progress.solvedExpressionIds.length} / {SCIENCE_EXPRESSIONS.length}
            </p>
          </div>
          <div className="px-5 py-3.5">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              {isOr ? 'ଡିଜିଟାଲ୍ ବ୍ୟାଜ୍' : 'Digital Badges'}
            </p>
            <p className="text-xl sm:text-2xl font-extrabold text-amber-700 font-mono-tabular mt-0.5">
              {earnedBadgesSet.size} / {DIGITAL_BADGES.length}
            </p>
          </div>
        </div>
      </section>

      {/* 4-PILLAR SEGMENTED NAVIGATION */}
      <nav
        aria-label={isOr ? 'ଆନନ୍ଦଦାୟକ ଶିକ୍ଷା ବିଭାଗ' : 'Joyful Learning Sections'}
        className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
      >
        {(
          [
            {
              id: 'quest',
              icon: Gamepad2,
              label: isOr ? '୧. ବିଜ୍ଞାନ ଅଭିଯାନ (ଦଳଗତ)' : '1. Science Quest (Team)',
              sub: isOr ? 'ମଲ୍ଟିପ୍ଲେୟାର୍ ପ୍ରଶ୍ନ ଓ ପ୍ରହେଳିକା' : 'Multiplayer puzzles & levels',
            },
            {
              id: 'expressions',
              icon: Sigma,
              label: isOr ? '୨. ବିଜ୍ଞାନ ସୂତ୍ର ଓ ଧାରଣା' : '2. Science Expressions',
              sub: isOr ? 'ସୂତ୍ର କୁଏଷ୍ଟ୍ ଓ XP ପୁରସ୍କାର' : 'Core laws, quests & mastery',
            },
            {
              id: 'chat',
              icon: MessageSquare,
              label: isOr ? '୩. ସହଯୋଗୀ ଚାଟ୍ ରୁମ୍' : '3. Quest Chat Room',
              sub: isOr ? 'ପ୍ରଶ୍ନ-ସଂଯୁକ୍ତ ସନ୍ଦେହ ଆଲୋଚନା' : 'Question-linked peer discussion',
            },
            {
              id: 'rewards',
              icon: Trophy,
              label: isOr ? '୪. ପୁରସ୍କାର ଓ ଭର୍ଚୁଆଲ୍ ଲ୍ୟାବ୍' : '4. Rewards & Virtual Labs',
              sub: isOr ? 'ବ୍ୟାଜ୍, ପରୀକ୍ଷଣ ଓ ମିନି-ଗେମ୍' : 'Badges, experiments & games',
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`text-left rounded-2xl border p-3.5 sm:p-4 transition cursor-pointer flex items-start gap-3 min-h-[68px] ${
                isActive
                  ? 'bg-slate-950 text-white border-slate-950 shadow-sm'
                  : 'bg-white text-slate-800 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-50 text-emerald-800'
                }`}
              >
                <Icon className="w-5 h-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold leading-snug">{tab.label}</span>
                <span
                  className={`block text-xs mt-0.5 ${
                    isActive ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {tab.sub}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* ===================================================================== */}
      {/* TAB 1: SCIENCE QUEST (MULTIPLAYER / TEAM GROUP GAME)                  */}
      {/* ===================================================================== */}
      {activeTab === 'quest' && (
        <div className="space-y-5">
          {/* Team Room Coordination Bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
                    {roomState?.teamName || 'Class Science Squad'}
                  </h3>
                  <span className="text-xs font-mono-tabular font-bold text-emerald-800">
                    {isOr ? 'ରୁମ୍ କୋଡ୍:' : 'Room Code:'} {roomCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyRoomCode}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-950 cursor-pointer"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span className="text-emerald-700">{isOr ? 'କପି ହେଲା' : 'Copied'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{isOr ? 'କପି କରନ୍ତୁ' : 'Copy'}</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-xs text-slate-600">
                  {isOr
                    ? 'ସହପାଠୀମାନଙ୍କୁ ଏହି କୋଡ୍ ଦିଅନ୍ତୁ — ସମସ୍ତେ ମିଶି ଉତ୍ତର ଭୋଟ୍ ଦେଇ ପରବର୍ତ୍ତୀ ସ୍ତର ଅନଲକ୍ କରିପାରିବେ।'
                    : 'Share this Room Code with classmates on other devices to vote on answers and unlock levels together in real time.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder={isOr ? 'କୋଡ୍ (SCI-101)' : 'Join code (e.g. SCI-204)'}
                    maxLength={16}
                    className="w-36 sm:w-40 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-mono-tabular text-slate-900 min-h-[40px]"
                  />
                  <button
                    type="button"
                    onClick={() => handleJoinRoom(joinCodeInput)}
                    disabled={!joinCodeInput.trim()}
                    className="px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs sm:text-sm font-bold text-slate-800 disabled:opacity-50 cursor-pointer min-h-[40px]"
                  >
                    {isOr ? 'ଯୋଗ ଦିଅନ୍ତୁ' : 'Join'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowCreateRoom((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs sm:text-sm font-bold cursor-pointer min-h-[40px]"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isOr ? 'ନୂଆ ଦଳ ତିଆରି' : 'New Team Room'}</span>
                </button>
              </div>
            </div>

            {showCreateRoom && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <input
                  type="text"
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  placeholder={
                    isOr
                      ? 'ଦଳର ନାମ (ଯଥା: ଦଶମ ଶ୍ରେଣୀ ବିଜ୍ଞାନ ଦଳ)'
                      : 'Team Name (e.g. Class 9 Science Tigers)'
                  }
                  maxLength={50}
                  className="flex-1 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-sm text-slate-900 min-h-[42px]"
                />
                <button
                  type="button"
                  onClick={handleCreateTeamRoom}
                  className="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold cursor-pointer min-h-[42px]"
                >
                  {isOr ? 'ରୁମ୍ ଖୋଲନ୍ତୁ' : 'Create & Enter Room'}
                </button>
              </div>
            )}

            {roomActionError && (
              <p className="text-xs font-semibold text-red-700">{roomActionError}</p>
            )}

            {/* Squad Roster & Quick Room Switcher */}
            <div className="pt-3 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-slate-700">
                <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-emerald-700" />
                  <span>
                    {isOr
                      ? `ସକ୍ରିୟ ଦଳ ସଦସ୍ୟ (${roomState?.members.length ?? 1}):`
                      : `Active Squad (${roomState?.members.length ?? 1}):`}
                  </span>
                </span>
                {(roomState?.members ?? []).map((m) => (
                  <span key={m.playerId} className="inline-flex items-center gap-1 text-slate-700">
                    <span className="font-semibold text-slate-900">
                      {m.playerName}
                      {m.playerId === playerId ? (isOr ? ' (ଆପଣ)' : ' (You)') : ''}
                    </span>
                    {m.contributions > 0 && (
                      <span className="text-emerald-700 font-mono-tabular">
                        · {m.contributions}✓
                      </span>
                    )}
                  </span>
                ))}
              </div>

              {publicRooms.length > 1 && (
                <div className="flex items-center gap-2 shrink-0">
                  <label htmlFor="joyful-room-switch" className="text-slate-500 font-semibold">
                    {isOr ? 'ସକ୍ରିୟ ରୁମ୍:' : 'Switch Room:'}
                  </label>
                  <select
                    id="joyful-room-switch"
                    value={roomCode}
                    onChange={(e) => handleJoinRoom(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                  >
                    {publicRooms.map((r) => (
                      <option key={r.roomCode} value={r.roomCode}>
                        {r.teamName} ({r.roomCode}) · {r.memberCount}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Progressive Level Selector Strip (Levels 1-4) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {QUEST_LEVELS.map((lvl) => {
              const isUnlocked = lvl.levelNumber <= unlockedLevelNumber;
              const isCompleted = completedLevelsUnion.includes(lvl.levelNumber);
              const isActive = lvl.levelNumber === activeLevel.levelNumber;
              const solvedCount = lvl.stages.filter((s) =>
                (roomState?.completedStageIds ?? []).includes(s.id) ||
                progress.completedStageIds.includes(s.id)
              ).length;

              return (
                <button
                  key={lvl.id}
                  type="button"
                  disabled={!isUnlocked}
                  onClick={() => handleSelectStage(lvl.levelNumber, 0)}
                  className={`text-left rounded-2xl border p-4 transition flex flex-col justify-between gap-2.5 ${
                    isActive
                      ? 'bg-emerald-950 text-white border-emerald-950 shadow-sm cursor-pointer'
                      : isUnlocked
                        ? 'bg-white text-slate-900 border-slate-200 hover:border-emerald-400 cursor-pointer'
                        : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className={isActive ? 'text-emerald-300' : 'text-emerald-800'}>
                      {lvl.subjectTag}
                    </span>
                    <span className="font-mono-tabular inline-flex items-center gap-1">
                      {isCompleted ? (
                        <CheckCircle2
                          className={`w-4 h-4 ${isActive ? 'text-emerald-300' : 'text-emerald-600'}`}
                        />
                      ) : !isUnlocked ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : null}
                      <span>
                        {solvedCount}/{lvl.stages.length}
                      </span>
                    </span>
                  </div>

                  <div>
                    <p className="text-sm font-extrabold leading-snug">
                      {isOr ? lvl.titleOr : lvl.titleEn}
                    </p>
                    <p
                      className={`text-xs mt-1 leading-relaxed ${
                        isActive ? 'text-emerald-100/90' : 'text-slate-500'
                      }`}
                    >
                      {isOr ? lvl.rewardSummaryOr : lvl.rewardSummaryEn}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Stage Challenge Workbench */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            {/* Stage Header & Stage Progress Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-emerald-800">
                  <span>
                    {isOr
                      ? `ସ୍ତର ${activeLevel.levelNumber} · ପ୍ରଶ୍ନ ${activeStage.stageIndex + 1} / ${activeLevel.stages.length}`
                      : `Level ${activeLevel.levelNumber} · Challenge ${activeStage.stageIndex + 1} of ${activeLevel.stages.length}`}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-600">
                    {isOr ? activeStage.topicOr : activeStage.topicEn}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono-tabular text-amber-700">+{activeStage.xpReward} XP</span>
                </div>
                <h3 className="text-lg sm:text-xl font-extrabold text-slate-950 leading-snug">
                  {isOr ? activeStage.promptOr : activeStage.promptEn}
                </h3>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <ReadAloudButton
                  text={isOr ? activeStage.promptOr : activeStage.promptEn}
                  lang={lang}
                />
                <button
                  type="button"
                  onClick={() => handleOpenLinkedChat(activeStage.chatChannelId)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-3 py-2 text-xs font-bold text-indigo-900 cursor-pointer min-h-[40px]"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>{isOr ? 'ପ୍ରଶ୍ନ ଚାଟ୍ ଖୋଲନ୍ତୁ' : 'Discuss in Chat'}</span>
                </button>
              </div>
            </div>

            {/* Stage Selector Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {activeLevel.stages.map((st, idx) => {
                  const solved =
                    (roomState?.completedStageIds ?? []).includes(st.id) ||
                    progress.completedStageIds.includes(st.id);
                  const current = idx === activeStage.stageIndex;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleSelectStage(activeLevel.levelNumber, idx)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        current
                          ? 'bg-slate-950 text-white border-slate-950'
                          : solved
                            ? 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {solved && <CheckCircle2 className="w-3.5 h-3.5" />}
                      <span>
                        {st.kind === 'sequence'
                          ? isOr
                            ? `ପ୍ରହେଳିକା ${idx + 1}`
                            : `Puzzle ${idx + 1}`
                          : isOr
                            ? `ପ୍ରଶ୍ନ ${idx + 1}`
                            : `Quest ${idx + 1}`}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 hover:text-amber-950 cursor-pointer"
              >
                <Lightbulb className="w-4 h-4" />
                <span>
                  {showHint
                    ? isOr
                      ? 'ସଙ୍କେତ ଲୁଚାନ୍ତୁ'
                      : 'Hide Hint'
                    : isOr
                      ? 'ଦଳ ସଙ୍କେତ ଦେଖନ୍ତୁ'
                      : 'Show Team Hint'}
                </span>
              </button>
            </div>

            {showHint && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs sm:text-sm text-amber-950 flex items-start gap-2.5">
                <Lightbulb className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <p>{isOr ? activeStage.hintOr : activeStage.hintEn}</p>
              </div>
            )}

            {/* INTERACTIVE INPUT: SEQUENCE PUZZLE OR MCQ */}
            {activeStage.kind === 'sequence' && activeStage.sequenceTokens ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700">
                    <span>
                      {isOr
                        ? 'ସଠିକ୍ କ୍ରମରେ ଟାଇଲ୍‌ଗୁଡ଼ିକୁ କ୍ଲିକ୍ କରି ସଜାନ୍ତୁ:'
                        : 'Tap tiles below in the exact scientific order:'}
                    </span>
                    {sequenceOrder.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSequenceOrder([])}
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-950 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{isOr ? 'ପୁନଃସଜାନ୍ତୁ' : 'Reset Order'}</span>
                      </button>
                    )}
                  </div>

                  {sequenceOrder.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">
                      {isOr
                        ? 'ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଟାଇଲ୍ ବଛାଯାଇନାହିଁ...'
                        : 'Your ordered sequence will appear here...'}
                    </p>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      {sequenceOrder.map((tokId, index) => {
                        const tok = activeStage.sequenceTokens?.find((t) => t.id === tokId);
                        if (!tok) return null;
                        return (
                          <button
                            key={tok.id}
                            type="button"
                            onClick={() => handleToggleSequenceToken(tok.id)}
                            className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 text-white px-3.5 py-2 text-xs sm:text-sm font-bold cursor-pointer hover:bg-emerald-900"
                          >
                            <span className="font-mono-tabular text-emerald-200">{index + 1}.</span>
                            <span>{tok.label}</span>
                            {isOr && tok.subOr && (
                              <span className="text-emerald-200 text-xs">({tok.subOr})</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {activeStage.sequenceTokens.map((tok) => {
                    const placedIdx = sequenceOrder.indexOf(tok.id);
                    const isPlaced = placedIdx >= 0;
                    return (
                      <button
                        key={tok.id}
                        type="button"
                        onClick={() => handleToggleSequenceToken(tok.id)}
                        className={`text-left rounded-xl border px-4 py-3.5 transition flex items-center justify-between gap-2 cursor-pointer min-h-[54px] ${
                          isPlaced
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-bold'
                            : 'bg-white border-slate-300 text-slate-900 hover:bg-slate-50 font-semibold'
                        }`}
                      >
                        <span>
                          <span className="block text-sm">{tok.label}</span>
                          {tok.subOr && (
                            <span className="block text-xs text-slate-500 mt-0.5">{tok.subOr}</span>
                          )}
                        </span>
                        {isPlaced && (
                          <span className="font-mono-tabular text-xs font-extrabold text-emerald-800">
                            #{placedIdx + 1}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(activeStage.options ?? []).map((opt, idx) => {
                  const voters = voteTallies[opt.id] ?? [];
                  const isSelected =
                    selectedOption === opt.id ||
                    roomState?.votes?.[playerId]?.answer === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleVoteAnswer(opt.id)}
                      className={`text-left rounded-xl border p-4 transition flex flex-col justify-between gap-2 cursor-pointer min-h-[68px] ${
                        isSelected
                          ? 'border-emerald-700 bg-emerald-50/90 text-slate-950 ring-1 ring-emerald-700'
                          : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="font-mono-tabular text-sm font-extrabold text-emerald-800 shrink-0">
                          {String.fromCharCode(65 + idx)}.
                        </span>
                        <span className="text-sm sm:text-base font-semibold leading-snug">
                          {isOr ? opt.or : opt.en}
                        </span>
                      </div>
                      {voters.length > 0 && (
                        <p className="text-xs font-semibold text-emerald-800 pl-6">
                          {isOr ? 'ଦଳ ଭୋଟ୍:' : 'Team votes:'} {voters.join(', ')}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Submit Team Answer Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <p className="text-xs text-slate-500">
                {activeStage.kind === 'sequence'
                  ? isOr
                    ? `ସଜାଯାଇଛି: ${sequenceOrder.length} / ${activeStage.sequenceTokens?.length ?? 0}`
                    : `Tiles placed: ${sequenceOrder.length} / ${activeStage.sequenceTokens?.length ?? 0}`
                  : isOr
                    ? `ସକ୍ରିୟ ଭୋଟ୍: ${Object.keys(roomState?.votes ?? {}).length}`
                    : `Live team votes cast: ${Object.keys(roomState?.votes ?? {}).length}`}
              </p>

              <button
                type="button"
                disabled={
                  submittingStage ||
                  (activeStage.kind === 'sequence'
                    ? sequenceOrder.length !== (activeStage.sequenceTokens?.length ?? 0)
                    : !selectedOption && !roomState?.votes?.[playerId]?.answer)
                }
                onClick={handleSubmitTeamAnswer}
                className="px-5 py-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-45 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer min-h-[46px]"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {submittingStage
                    ? isOr
                      ? 'ଯାଞ୍ଚ ହେଉଛି...'
                      : 'Checking...'
                    : activeStage.kind === 'sequence'
                      ? isOr
                        ? 'ଦଳ କ୍ରମ ଲକ୍ କରନ୍ତୁ'
                        : 'Lock Team Sequence'
                      : isOr
                        ? 'ଦଳ ଉତ୍ତର ଲକ୍ କରନ୍ତୁ'
                        : 'Lock Team Answer'}
                </span>
              </button>
            </div>

            {/* Instant Server Verdict + Level Reward Unlock Callout */}
            {stageFeedback && feedbackStageObj && (
              <div
                className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
                  stageFeedback.correct
                    ? 'border-emerald-300 bg-emerald-50/90 text-emerald-950'
                    : 'border-rose-300 bg-rose-50/90 text-rose-950'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-extrabold text-sm sm:text-base">
                    {stageFeedback.correct ? (
                      <>
                        <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                        <span>
                          {isOr
                            ? `ବଢ଼ିଆ ଦଳଗତ କାର୍ଯ୍ୟ! +${stageFeedback.xpEarned} XP`
                            : `Excellent Teamwork! +${stageFeedback.xpEarned} XP Earned`}
                        </span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-5 h-5 text-rose-700" />
                        <span>
                          {isOr
                            ? 'ଏହା ସଠିକ୍ ନୁହେଁ — ସଙ୍କେତ ଦେଖି କିମ୍ବା ଚାଟ୍‌ରେ ଆଲୋଚନା କରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ!'
                            : 'Not quite right — check the Hint or discuss in Quest Chat and try again!'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {stageFeedback.correct && (
                  <p className="text-xs sm:text-sm leading-relaxed">
                    {isOr ? feedbackStageObj.explanationOr : feedbackStageObj.explanationEn}
                  </p>
                )}

                {stageFeedback.completedLevelNumber && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <Trophy className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-extrabold text-amber-950">
                          {isOr
                            ? `ସ୍ତର ${stageFeedback.completedLevelNumber} ସମ୍ପୂର୍ଣ୍ଣ! ପୁରସ୍କାର ଅନଲକ୍ ହୋଇଛି!`
                            : `Level ${stageFeedback.completedLevelNumber} Complete! Reward Unlocked!`}
                        </p>
                        <p className="text-xs text-amber-900 mt-0.5">
                          {isOr
                            ? QUEST_LEVELS.find(
                                (l) => l.levelNumber === stageFeedback.completedLevelNumber
                              )?.rewardSummaryOr
                            : QUEST_LEVELS.find(
                                (l) => l.levelNumber === stageFeedback.completedLevelNumber
                              )?.rewardSummaryEn}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('rewards')}
                      className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold shrink-0 cursor-pointer"
                    >
                      {isOr ? 'ଭର୍ଚୁଆଲ୍ ଲ୍ୟାବ୍ ଖୋଲନ୍ତୁ →' : 'Open Unlocked Reward →'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: SCIENCE EXPRESSIONS (CONCEPTS + QUESTS + XP MASTERY)           */}
      {/* ===================================================================== */}
      {activeTab === 'expressions' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold text-slate-950">
                {isOr ? 'ବିଜ୍ଞାନ ସୂତ୍ର ଓ ଧାରଣା କୁଏଷ୍ଟ୍' : 'Science Expressions & Concept Quests'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                {isOr
                  ? 'ପ୍ରତ୍ୟେକ ବିଜ୍ଞାନ ସୂତ୍ର ବୁଝନ୍ତୁ, କୁଏଷ୍ଟ୍ ସମାଧାନ କରି +25 XP ପାଆନ୍ତୁ — ୪ଟି ସମାଧାନ କଲେ "ବିଜ୍ଞାନ ସୂତ୍ର ବିଶାରଦ" ବ୍ୟାଜ୍ ଅନଲକ୍ ହେବ।'
                  : 'Explore key laws and formulas, solve each mini-quest for +25 XP, and master 4+ expressions to unlock the Expression Architect badge.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', 'Biology', 'Physics', 'Chemistry'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setExprFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                    exprFilter === cat
                      ? 'bg-slate-950 text-white border-slate-950'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredExpressions.map((expr) => {
              const isSolved = progress.solvedExpressionIds.includes(expr.id);
              const picked = exprChoices[expr.id];
              const isWrong = exprWrong[expr.id];

              return (
                <article
                  key={expr.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-indigo-800">
                          {expr.category} · +{expr.xpReward} XP
                        </p>
                        <h4 className="text-base sm:text-lg font-extrabold text-slate-950 mt-0.5">
                          {isOr ? expr.nameOr : expr.nameEn}
                        </h4>
                      </div>
                      {isSolved && (
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700 shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{isOr ? 'ସମ୍ପୂର୍ଣ୍ଣ' : 'Mastered'}</span>
                        </span>
                      )}
                    </div>

                    {/* Crisp Equation Display */}
                    <div className="rounded-xl bg-slate-950 text-emerald-300 px-4 py-3 font-mono-tabular text-sm sm:text-base font-bold tracking-wide overflow-x-auto">
                      {expr.formula}
                    </div>

                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      {isOr ? expr.conceptOr : expr.conceptEn}
                    </p>
                    <p className="text-xs text-slate-500">
                      <span className="font-bold text-slate-700">
                        {isOr ? 'ଉପାଦାନ:' : 'Terms:'}{' '}
                      </span>
                      {isOr ? expr.variablesOr : expr.variablesEn}
                    </p>
                    <p className="text-xs text-slate-600 bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                      <span className="font-bold text-slate-800">
                        {isOr ? 'ଦୈନନ୍ଦିନ ଉଦାହରଣ:' : 'Everyday Example:'}{' '}
                      </span>
                      {isOr ? expr.realLifeOr : expr.realLifeEn}
                    </p>
                  </div>

                  {/* Embedded Concept Quest */}
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <p className="text-xs sm:text-sm font-bold text-slate-900">
                      <BookOpen className="w-3.5 h-3.5 inline mr-1.5 text-emerald-700" />
                      {isOr ? expr.questPromptOr : expr.questPromptEn}
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      {expr.questOptions.map((opt) => {
                        const isCorrectOpt = isSolved && opt.id === expr.correctOptionId;
                        const isWrongPick = !isSolved && isWrong && picked === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSolveExpressionQuest(expr.id, opt.id)}
                            className={`text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition cursor-pointer ${
                              isCorrectOpt
                                ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold'
                                : isWrongPick
                                  ? 'bg-rose-50 border-rose-400 text-rose-900'
                                  : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                            }`}
                          >
                            {isOr ? opt.or : opt.en}
                          </button>
                        );
                      })}
                    </div>

                    {isSolved && (
                      <p className="text-xs text-emerald-800 font-medium bg-emerald-50 rounded-lg p-2.5">
                        {isOr ? expr.questExplanationOr : expr.questExplanationEn}
                      </p>
                    )}

                    {!isSolved && isWrong && (
                      <p className="text-xs text-rose-700 font-semibold">
                        {isOr
                          ? 'ପୁଣିଥରେ ସୂତ୍ରଟି ଦେଖି ଚେଷ୍ଟା କରନ୍ତୁ!'
                          : 'Check the formula above and try another option!'}
                      </p>
                    )}

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenLinkedChat(expr.chatChannelId)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-800 hover:text-indigo-950 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>
                          {isOr ? 'ଏହି ସୂତ୍ର ବିଷୟରେ ଚାଟ୍ କରନ୍ତୁ →' : 'Open Expression Chat →'}
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: QUESTION & QUEST LINKED COLLABORATIVE CHAT ROOM                */}
      {/* ===================================================================== */}
      {activeTab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Sidebar: Linked Quest & Expression Channels */}
          <aside className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="p-4 border-b border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-950">
                  {isOr ? 'ପ୍ରଶ୍ନ-ସଂଯୁକ୍ତ ଚାଟ୍ ଚ୍ୟାନେଲ୍' : 'Quest & Concept Channels'}
                </h3>
                <span className="text-xs font-mono-tabular font-semibold text-slate-500">
                  {roomCode}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: isOr ? 'ସବୁ' : 'All' },
                    { id: 'quest', label: isOr ? 'କୁଏଷ୍ଟ୍' : 'Quests' },
                    { id: 'expression', label: isOr ? 'ସୂତ୍ର' : 'Expressions' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setChannelGroupFilter(f.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      channelGroupFilter === f.id
                        ? 'bg-slate-950 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100">
              {filteredChannels.map((ch) => {
                const isSelected = ch.id === activeChannelId;
                const count = channelCounts[ch.id] ?? 0;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setActiveChannelId(ch.id)}
                    className={`w-full text-left px-4 py-3 transition flex items-start justify-between gap-2 cursor-pointer ${
                      isSelected ? 'bg-emerald-50/90' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-emerald-800">{ch.badgeLabel}</p>
                      <p
                        className={`text-xs sm:text-sm truncate mt-0.5 ${
                          isSelected ? 'font-extrabold text-slate-950' : 'font-semibold text-slate-800'
                        }`}
                      >
                        {isOr ? ch.titleOr : ch.titleEn}
                      </p>
                    </div>
                    {count > 0 && (
                      <span className="font-mono-tabular text-xs font-bold text-slate-600 shrink-0">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Main Pane: Linked Question Context + Live Discussion */}
          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white flex flex-col min-h-[520px]">
            {/* Pinned Linked Question / Expression Context */}
            <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/80 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-emerald-800">
                  {activeChannelMeta.badgeLabel} ·{' '}
                  {isOr ? activeChannelMeta.titleOr : activeChannelMeta.titleEn}
                </span>
                <span className="text-xs text-slate-500">
                  {isOr ? 'ସନ୍ଦେହ ପଚାରନ୍ତୁ ବା ସଙ୍କେତ ଦିଅନ୍ତୁ' : 'Ask doubts or explain concepts'}
                </span>
              </div>
              {activeChannelMeta.formula && (
                <p className="font-mono-tabular text-xs sm:text-sm font-bold text-indigo-900">
                  {activeChannelMeta.formula}
                </p>
              )}
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {isOr ? activeChannelMeta.contextOr : activeChannelMeta.contextEn}
              </p>
            </div>

            {/* Live Message Thread */}
            <div className="flex-1 p-4 sm:p-5 space-y-3 max-h-[360px] overflow-y-auto">
              {chatMessages.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">
                    {isOr
                      ? 'ଏହି ପ୍ରଶ୍ନ ପାଇଁ ଏପର୍ଯ୍ୟନ୍ତ କୌଣସି ଆଲୋଚନା ନାହିଁ'
                      : 'Start the discussion for this question'}
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    {isOr
                      ? 'ଆପଣଙ୍କ ସନ୍ଦେହ ପଚାରନ୍ତୁ କିମ୍ବା ଏକ ସଙ୍କେତ/ବ୍ୟାଖ୍ୟା ଲେଖି "ସହଯୋଗୀ ବନ୍ଧୁ" ବ୍ୟାଜ୍ ଅର୍ଜନ କରନ୍ତୁ।'
                      : 'Ask a doubt, share a step-by-step hint, or post an explanation to help your team and earn the Collaborative Mentor badge.'}
                  </p>
                </div>
              ) : (
                chatMessages.map((msg) => {
                  const isMine = msg.senderId === playerId;
                  const alreadyHelped = msg.helpfulBy.includes(playerId);
                  const tagLabel =
                    msg.tag === 'doubt'
                      ? isOr
                        ? 'ସନ୍ଦେହ'
                        : 'Doubt'
                      : msg.tag === 'hint'
                        ? isOr
                          ? 'ସଙ୍କେତ'
                          : 'Hint'
                        : msg.tag === 'explanation'
                          ? isOr
                            ? 'ବ୍ୟାଖ୍ୟା'
                            : 'Explanation'
                          : isOr
                            ? 'ଆଲୋଚନା'
                            : 'Note';

                  return (
                    <div
                      key={msg.id}
                      className={`rounded-xl border p-3.5 space-y-2 ${
                        isMine
                          ? 'bg-emerald-50/70 border-emerald-200 ml-4 sm:ml-10'
                          : 'bg-white border-slate-200 mr-4 sm:mr-10'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-slate-900">{msg.senderName}</span>
                          <span className="font-bold text-indigo-700">{tagLabel}</span>
                        </div>
                        <span className="font-mono-tabular text-slate-400">
                          {formatShortTime(msg.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                        {msg.text}
                      </p>
                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => handleMarkHelpful(msg.id)}
                          disabled={alreadyHelped}
                          className={`inline-flex items-center gap-1 text-xs font-bold cursor-pointer disabled:cursor-default ${
                            alreadyHelped
                              ? 'text-emerald-700'
                              : 'text-slate-500 hover:text-emerald-800'
                          }`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                          <span>
                            {isOr ? 'ଉପଯୋଗୀ' : 'Helpful'}
                            {msg.helpfulBy.length > 0 ? ` (${msg.helpfulBy.length})` : ''}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Message Composer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50/60 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-600">{isOr ? 'ପ୍ରକାର:' : 'Tag:'}</span>
                {(
                  [
                    { id: 'doubt', icon: HelpCircle, label: isOr ? 'ସନ୍ଦେହ' : 'Doubt' },
                    { id: 'hint', icon: Lightbulb, label: isOr ? 'ସଙ୍କେତ (+10 XP)' : 'Hint (+10 XP)' },
                    {
                      id: 'explanation',
                      icon: BookOpen,
                      label: isOr ? 'ବ୍ୟାଖ୍ୟା (+10 XP)' : 'Explanation (+10 XP)',
                    },
                    { id: 'general', icon: MessageSquare, label: isOr ? 'ସାଧାରଣ' : 'General' },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setChatTag(t.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                        chatTag === t.id
                          ? 'bg-slate-950 text-white border-slate-950'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendChatMessage();
                    }
                  }}
                  maxLength={400}
                  placeholder={
                    isOr
                      ? 'ଆପଣଙ୍କ ପ୍ରଶ୍ନ, ସଙ୍କେତ କିମ୍ବା ବ୍ୟାଖ୍ୟା ଲେଖନ୍ତୁ...'
                      : 'Write a doubt, hint, or explanation for your squad...'
                  }
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 min-h-[44px]"
                />
                <button
                  type="button"
                  disabled={!chatInput.trim() || sendingChat}
                  onClick={handleSendChatMessage}
                  className="px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-45 text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer min-h-[44px]"
                >
                  <Send className="w-4 h-4" />
                  <span>{isOr ? 'ପଠାନ୍ତୁ' : 'Send'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: LEVEL COMPLETION REWARDS (BADGES, VIRTUAL LABS & MINI-GAMES)   */}
      {/* ===================================================================== */}
      {activeTab === 'rewards' && (
        <div className="space-y-6">
          {/* Digital Badges Vault */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-950 flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-600" />
                  <span>{isOr ? 'ଡିଜିଟାଲ୍ ବିଜ୍ଞାନ ବ୍ୟାଜ୍ ସଂଗ୍ରହ' : 'Digital Science Badges'}</span>
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {isOr
                    ? 'ସ୍ତର ସମ୍ପୂର୍ଣ୍ଣ କରି, ସୂତ୍ର ଶିଖି ଏବଂ ସହପାଠୀଙ୍କୁ ସାହାଯ୍ୟ କରି ସ୍ୱତନ୍ତ୍ର ବ୍ୟାଜ୍ ଅର୍ଜନ କରନ୍ତୁ।'
                    : 'Earn special badges by completing Science Quest levels, mastering expressions, and helping teammates.'}
                </p>
              </div>
              <span className="font-mono-tabular text-sm font-extrabold text-emerald-800">
                {earnedBadgesSet.size} / {DIGITAL_BADGES.length} {isOr ? 'ଅର୍ଜିତ' : 'Earned'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {DIGITAL_BADGES.map((badge) => {
                const earned = earnedBadgesSet.has(badge.id);
                return (
                  <div
                    key={badge.id}
                    className={`rounded-xl border p-4 flex items-center gap-3.5 transition ${
                      earned
                        ? 'bg-white border-emerald-300'
                        : 'bg-slate-50 border-slate-200 opacity-75'
                    }`}
                  >
                    <div
                      className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${
                        earned ? badge.ringBg : 'bg-slate-100 border-slate-200 text-slate-400'
                      }`}
                    >
                      <BadgeGlyph
                        iconKey={badge.iconKey}
                        className={`w-6 h-6 ${earned ? badge.accentColor : 'text-slate-400'}`}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-slate-950 truncate">
                        {isOr ? badge.titleOr : badge.titleEn}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {isOr ? badge.criteriaOr : badge.criteriaEn}
                      </p>
                      <p
                        className={`text-[11px] font-bold mt-1 ${
                          earned ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {earned
                          ? isOr
                            ? 'ଅନଲକ୍ ହୋଇଛି ✓'
                            : 'Unlocked ✓'
                          : isOr
                            ? 'ଲକ୍ ଅଛି'
                            : 'Locked'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Interactive Virtual Labs & Bonus Mini-Games */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-950 flex items-center gap-2">
                  <FlaskConical className="w-5 h-5 text-emerald-700" />
                  <span>
                    {isOr
                      ? 'ଭର୍ଚୁଆଲ୍ ବିଜ୍ଞାନ ପରୀକ୍ଷଣ ଓ ବୋନସ୍ ମିନି-ଗେମ୍'
                      : 'Virtual Science Experiments & Bonus Mini-Games'}
                  </span>
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {isOr
                    ? 'ସ୍ତର ୧–୪ ସମ୍ପୂର୍ଣ୍ଣ କରି ପ୍ରତ୍ୟେକ ଇଣ୍ଟରାକ୍ଟିଭ୍ ଲ୍ୟାବ୍ ଓ ମିନି-ଗେମ୍ ଅନଲକ୍ କରନ୍ତୁ।'
                    : 'Complete Science Quest Levels 1–4 to unlock interactive virtual lab benches and physics/formula mini-games.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setDemoUnlockedAll((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer shrink-0 ${
                  demoUnlockedAll
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {demoUnlockedAll ? (
                  <>
                    <Unlock className="w-3.5 h-3.5 text-amber-700" />
                    <span>
                      {isOr ? 'ଡେମୋ ପ୍ରିଭ୍ୟୁ ସକ୍ରିୟ (ସବୁ ଖୋଲା)' : 'Demo Preview: All Unlocked'}
                    </span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>{isOr ? 'ଡେମୋ ପାଇଁ ସବୁ ଲ୍ୟାବ୍ ଖୋଲନ୍ତୁ' : 'Preview All Labs (Demo)'}</span>
                  </>
                )}
              </button>
            </div>

            <JoyfulVirtualLabsAndGames
              lang={lang}
              completedLevels={completedLevelsUnion}
              demoUnlockedAll={demoUnlockedAll}
              formulaSprintBest={progress.formulaSprintBest}
              mirrorLevelsCleared={progress.mirrorLevelsCleared}
              onFormulaBestScore={(score) =>
                updateProgress((prev) => ({
                  ...prev,
                  formulaSprintBest: Math.max(prev.formulaSprintBest, score),
                  xp: prev.xp + (score > prev.formulaSprintBest ? 20 : 0),
                }))
              }
              onMirrorLevelCleared={(clearedCount) =>
                updateProgress((prev) => ({
                  ...prev,
                  mirrorLevelsCleared: Math.max(prev.mirrorLevelsCleared, clearedCount),
                  xp: prev.xp + (clearedCount > prev.mirrorLevelsCleared ? 25 : 0),
                }))
              }
            />
          </section>
        </div>
      )}
    </div>
  );
}
