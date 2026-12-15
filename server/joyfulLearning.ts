import type { Express, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { QUEST_LEVELS } from '../src/data/joyfulLearningData.ts';

export interface QuestRoomMember {
  playerId: string;
  playerName: string;
  teamEmblem: string;
  joinedAt: string;
  lastSeenAt: number;
  contributions: number;
}

export interface QuestRoomState {
  roomCode: string;
  teamName: string;
  activeLevelNumber: number;
  activeStageIndex: number;
  unlockedLevelNumber: number;
  completedStageIds: string[];
  completedLevels: number[];
  teamXp: number;
  streak: number;
  /** Map of playerId -> chosen optionId OR comma-joined sequence IDs */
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

export type ChatMessageTag = 'doubt' | 'hint' | 'explanation' | 'general';

export interface QuestChatMessage {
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

interface PersistedJoyfulStore {
  rooms: Record<string, QuestRoomState>;
  chats: Record<string, QuestChatMessage[]>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'joyful-learning-store.json');

const rooms = new Map<string, QuestRoomState>();
const chats = new Map<string, QuestChatMessage[]>();

interface SseClient {
  res: Response;
  roomCode: string;
  playerId: string;
  playerName: string;
}

const sseClients = new Set<SseClient>();

function normalizeRoomCode(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim().toUpperCase() : 'CLASS-LAB';
  const cleaned = s.replace(/[^A-Z0-9-]/g, '').slice(0, 16);
  return cleaned || 'CLASS-LAB';
}

function normalizeId(raw: unknown, fallback = 'anon'): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  const cleaned = s.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return cleaned || fallback;
}

function normalizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function createDefaultRoom(roomCode: string, teamName?: string): QuestRoomState {
  return {
    roomCode,
    teamName: teamName?.trim().slice(0, 60) || (roomCode === 'CLASS-LAB' ? 'Class Science Squad' : `Team ${roomCode}`),
    activeLevelNumber: 1,
    activeStageIndex: 0,
    unlockedLevelNumber: 1,
    completedStageIds: [],
    completedLevels: [],
    teamXp: 0,
    streak: 0,
    votes: {},
    lastOutcome: null,
    members: [],
    updatedAt: new Date().toISOString(),
  };
}

function loadStoreFromDisk(): void {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      rooms.set('CLASS-LAB', createDefaultRoom('CLASS-LAB', 'Class Science Squad'));
      return;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedJoyfulStore>;
    if (parsed.rooms && typeof parsed.rooms === 'object') {
      for (const [code, state] of Object.entries(parsed.rooms)) {
        rooms.set(normalizeRoomCode(code), state);
      }
    }
    if (parsed.chats && typeof parsed.chats === 'object') {
      for (const [key, list] of Object.entries(parsed.chats)) {
        if (Array.isArray(list)) {
          chats.set(key, list.slice(-80));
        }
      }
    }
    if (!rooms.has('CLASS-LAB')) {
      rooms.set('CLASS-LAB', createDefaultRoom('CLASS-LAB', 'Class Science Squad'));
    }
  } catch {
    rooms.set('CLASS-LAB', createDefaultRoom('CLASS-LAB', 'Class Science Squad'));
  }
}

let flushTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleFlushStore(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const payload: PersistedJoyfulStore = {
        rooms: Object.fromEntries(Array.from(rooms.entries()).slice(-40)),
        chats: Object.fromEntries(
          Array.from(chats.entries())
            .slice(-80)
            .map(([k, v]) => [k, v.slice(-60)])
        ),
      };
      fs.writeFileSync(STORE_PATH, JSON.stringify(payload, null, 2), 'utf8');
    } catch {
      // Ignore transient disk persistence errors
    }
  }, 500);
}

function getOrCreateRoom(roomCode: string, teamName?: string): QuestRoomState {
  const code = normalizeRoomCode(roomCode);
  let room = rooms.get(code);
  if (!room) {
    room = createDefaultRoom(code, teamName);
    rooms.set(code, room);
    if (rooms.size > 40) {
      const oldestKey = rooms.keys().next().value;
      if (oldestKey && oldestKey !== 'CLASS-LAB') {
        rooms.delete(oldestKey);
      }
    }
    scheduleFlushStore();
  }
  return room;
}

function broadcastToRoom(roomCode: string, eventName: string, data: unknown): void {
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    if (client.roomCode === roomCode) {
      try {
        client.res.write(payload);
      } catch {
        sseClients.delete(client);
      }
    }
  }
}

function chatStorageKey(roomCode: string, channelId: string): string {
  return `${normalizeRoomCode(roomCode)}::${normalizeId(channelId, 'general')}`;
}

function upsertRoomMember(
  room: QuestRoomState,
  playerId: string,
  playerName: string,
  teamEmblem: string
): void {
  const now = Date.now();
  const idx = room.members.findIndex((m) => m.playerId === playerId);
  if (idx >= 0) {
    room.members[idx] = {
      ...room.members[idx],
      playerName: playerName || room.members[idx].playerName,
      teamEmblem: teamEmblem || room.members[idx].teamEmblem,
      lastSeenAt: now,
    };
  } else {
    room.members.push({
      playerId,
      playerName: playerName || 'Student Explorer',
      teamEmblem: teamEmblem || 'leaf',
      joinedAt: new Date().toISOString(),
      lastSeenAt: now,
      contributions: 0,
    });
    if (room.members.length > 24) {
      room.members = room.members.slice(-24);
    }
  }
  room.updatedAt = new Date().toISOString();
}

export function registerJoyfulLearningRoutes(app: Express): void {
  loadStoreFromDisk();

  // 1. List active team rooms
  app.get('/api/joyful/rooms', (_req, res) => {
    const list = Array.from(rooms.values())
      .map((r) => ({
        roomCode: r.roomCode,
        teamName: r.teamName,
        memberCount: r.members.length,
        unlockedLevelNumber: r.unlockedLevelNumber,
        completedLevels: r.completedLevels,
        teamXp: r.teamXp,
        updatedAt: r.updatedAt,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 15);
    res.json({ ok: true, rooms: list });
  });

  // 2. Create a new multiplayer room
  app.post('/api/joyful/rooms/create', (req, res) => {
    const body = req.body as {
      teamName?: string;
      playerId?: string;
      playerName?: string;
      teamEmblem?: string;
    };
    const randomNum = Math.floor(100 + Math.random() * 900);
    const code = normalizeRoomCode(`SCI-${randomNum}`);
    const teamName = normalizeText(body?.teamName, 60) || `Science Squad ${randomNum}`;
    const playerId = normalizeId(body?.playerId, `p-${Date.now()}`);
    const playerName = normalizeText(body?.playerName, 48) || 'Student Explorer';
    const teamEmblem = normalizeId(body?.teamEmblem, 'leaf');

    const room = createDefaultRoom(code, teamName);
    upsertRoomMember(room, playerId, playerName, teamEmblem);
    rooms.set(code, room);
    scheduleFlushStore();

    res.json({ ok: true, room });
  });

  // 3. Join an existing room (or auto-provision code)
  app.post('/api/joyful/rooms/join', (req, res) => {
    const body = req.body as {
      roomCode?: string;
      teamName?: string;
      playerId?: string;
      playerName?: string;
      teamEmblem?: string;
    };
    const roomCode = normalizeRoomCode(body?.roomCode);
    const playerId = normalizeId(body?.playerId, `p-${Date.now()}`);
    const playerName = normalizeText(body?.playerName, 48) || 'Student Explorer';
    const teamEmblem = normalizeId(body?.teamEmblem, 'leaf');

    const room = getOrCreateRoom(roomCode, body?.teamName);
    upsertRoomMember(room, playerId, playerName, teamEmblem);
    scheduleFlushStore();
    broadcastToRoom(roomCode, 'room:state', room);

    res.json({ ok: true, room });
  });

  // 4. Live Server-Sent Events (SSE) stream for room state + quest-linked chat updates
  app.get('/api/joyful/stream', (req, res) => {
    const roomCode = normalizeRoomCode(req.query.roomCode);
    const playerId = normalizeId(req.query.playerId, `p-${Date.now()}`);
    const playerName = normalizeText(req.query.playerName, 48) || 'Student Explorer';
    const teamEmblem = normalizeId(req.query.teamEmblem, 'leaf');

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const room = getOrCreateRoom(roomCode);
    upsertRoomMember(room, playerId, playerName, teamEmblem);

    const client: SseClient = { res, roomCode, playerId, playerName };
    sseClients.add(client);

    // Send initial authoritative room snapshot immediately
    res.write(`event: room:state\ndata: ${JSON.stringify(room)}\n\n`);
    broadcastToRoom(roomCode, 'room:state', room);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(client);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(client);
    });
  });

  // 5. Cast or update a teammate vote on the active Science Quest stage
  app.post('/api/joyful/rooms/:roomCode/vote', (req, res) => {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    const body = req.body as {
      playerId?: string;
      playerName?: string;
      answer?: string;
    };
    const playerId = normalizeId(body?.playerId, 'anon');
    const playerName = normalizeText(body?.playerName, 48) || 'Student Explorer';
    const answer = normalizeText(body?.answer, 120);
    if (!answer) {
      return res.status(400).json({ error: 'Answer choice is required.' });
    }

    const room = getOrCreateRoom(roomCode);
    upsertRoomMember(room, playerId, playerName, 'leaf');
    room.votes[playerId] = {
      playerName,
      answer,
      votedAt: Date.now(),
    };
    room.updatedAt = new Date().toISOString();
    scheduleFlushStore();
    broadcastToRoom(roomCode, 'room:state', room);

    res.json({ ok: true, room });
  });

  // 6. Authoritatively evaluate & lock the team's answer on the server
  app.post('/api/joyful/rooms/:roomCode/submit', (req, res) => {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    const body = req.body as {
      playerId?: string;
      playerName?: string;
      levelNumber?: number;
      stageIndex?: number;
      answer?: string;
    };

    const room = getOrCreateRoom(roomCode);
    const levelNumber = Number(body?.levelNumber ?? room.activeLevelNumber);
    const stageIndex = Number(body?.stageIndex ?? room.activeStageIndex);
    const level = QUEST_LEVELS.find((l) => l.levelNumber === levelNumber);
    const stage = level?.stages[stageIndex];

    if (!level || !stage) {
      return res.status(400).json({ error: 'Invalid quest level or stage.' });
    }
    if (level.levelNumber > room.unlockedLevelNumber) {
      return res.status(403).json({ error: 'Complete the previous level first to unlock this level.' });
    }

    const submittedAnswer = normalizeText(body?.answer, 200);
    const playerId = normalizeId(body?.playerId, 'anon');
    const playerName = normalizeText(body?.playerName, 48) || 'Team Captain';

    let isCorrect = false;
    if (stage.kind === 'sequence' && Array.isArray(stage.correctSequence)) {
      const normalizedExpected = stage.correctSequence.join(',');
      isCorrect = submittedAnswer === normalizedExpected;
    } else if (stage.correctOptionId) {
      isCorrect = submittedAnswer === stage.correctOptionId;
    }

    const alreadySolved = room.completedStageIds.includes(stage.id);
    let xpEarned = 0;
    let unlockedNextLevel: number | undefined;

    if (isCorrect) {
      room.streak += 1;
      if (!alreadySolved) {
        room.completedStageIds.push(stage.id);
        xpEarned = stage.xpReward + (room.members.length >= 2 ? 15 : 0);
        room.teamXp += xpEarned;
      }

      // Credit teammate contribution
      const member = room.members.find((m) => m.playerId === playerId);
      if (member) member.contributions += 1;

      // Check if all stages of this level are now solved
      const allLevelStagesDone = level.stages.every((s) =>
        room.completedStageIds.includes(s.id)
      );
      if (allLevelStagesDone) {
        if (!room.completedLevels.includes(level.levelNumber)) {
          room.completedLevels.push(level.levelNumber);
        }
        const nextLevelNum = level.levelNumber + 1;
        if (
          nextLevelNum <= QUEST_LEVELS.length &&
          room.unlockedLevelNumber < nextLevelNum
        ) {
          room.unlockedLevelNumber = nextLevelNum;
          unlockedNextLevel = nextLevelNum;
        }
      }

      // Advance stage pointer cleanly within level if another stage remains
      if (stageIndex + 1 < level.stages.length) {
        room.activeStageIndex = stageIndex + 1;
      }
      room.votes = {};
    } else {
      room.streak = 0;
    }

    room.lastOutcome = {
      stageId: stage.id,
      correct: isCorrect,
      submittedBy: playerName,
      xpEarned,
      unlockedNextLevel,
      at: new Date().toISOString(),
    };
    room.updatedAt = new Date().toISOString();

    scheduleFlushStore();
    broadcastToRoom(roomCode, 'room:state', room);

    res.json({
      ok: true,
      correct: isCorrect,
      xpEarned,
      unlockedNextLevel,
      completedLevelNumber:
        isCorrect && room.completedLevels.includes(level.levelNumber)
          ? level.levelNumber
          : undefined,
      room,
    });
  });

  // 7. Switch active unlocked level/stage in room
  app.post('/api/joyful/rooms/:roomCode/select-stage', (req, res) => {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    const body = req.body as { levelNumber?: number; stageIndex?: number };
    const room = getOrCreateRoom(roomCode);
    const lvlNum = Number(body?.levelNumber);
    const stIdx = Number(body?.stageIndex ?? 0);
    const level = QUEST_LEVELS.find((l) => l.levelNumber === lvlNum);
    if (!level || lvlNum > room.unlockedLevelNumber) {
      return res.status(400).json({ error: 'Level is locked or invalid.' });
    }
    room.activeLevelNumber = lvlNum;
    room.activeStageIndex = Math.max(0, Math.min(level.stages.length - 1, stIdx));
    room.votes = {};
    room.updatedAt = new Date().toISOString();
    scheduleFlushStore();
    broadcastToRoom(roomCode, 'room:state', room);
    res.json({ ok: true, room });
  });

  // 8. Quest & Expression Linked Chat Room: Get messages + channel message counts
  app.get('/api/joyful/chat/:channelId', (req, res) => {
    const roomCode = normalizeRoomCode(req.query.roomCode);
    const channelId = normalizeId(req.params.channelId, 'quest-L1-S1');
    const key = chatStorageKey(roomCode, channelId);
    const messages = chats.get(key) ?? [];

    // Also compute counts for all channels in this room
    const counts: Record<string, number> = {};
    const prefix = `${roomCode}::`;
    for (const [k, list] of chats.entries()) {
      if (k.startsWith(prefix)) {
        counts[k.slice(prefix.length)] = list.length;
      }
    }

    res.json({ ok: true, roomCode, channelId, messages, counts });
  });

  // 9. Post a collaborative message in a Quest/Expression Chat Room
  app.post('/api/joyful/chat/:channelId/messages', (req, res) => {
    const body = req.body as {
      roomCode?: string;
      senderId?: string;
      senderName?: string;
      tag?: ChatMessageTag;
      text?: string;
    };
    const roomCode = normalizeRoomCode(body?.roomCode);
    const channelId = normalizeId(req.params.channelId, 'quest-L1-S1');
    const senderId = normalizeId(body?.senderId, 'anon');
    const senderName = normalizeText(body?.senderName, 48) || 'Student Explorer';
    const text = normalizeText(body?.text, 480);
    if (!text) {
      return res.status(400).json({ error: 'Please write a message before sending.' });
    }

    const allowedTags: ChatMessageTag[] = ['doubt', 'hint', 'explanation', 'general'];
    const tag: ChatMessageTag = allowedTags.includes(body?.tag as ChatMessageTag)
      ? (body.tag as ChatMessageTag)
      : 'general';

    const msg: QuestChatMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      channelId,
      roomCode,
      senderId,
      senderName,
      tag,
      text,
      helpfulBy: [],
      createdAt: new Date().toISOString(),
    };

    const key = chatStorageKey(roomCode, channelId);
    const list = chats.get(key) ?? [];
    list.push(msg);
    chats.set(key, list.slice(-60));
    scheduleFlushStore();

    broadcastToRoom(roomCode, 'chat:message', msg);
    res.json({ ok: true, message: msg });
  });

  // 10. Mark a peer chat message as Helpful (idempotent per player)
  app.post('/api/joyful/chat/:channelId/messages/:messageId/helpful', (req, res) => {
    const body = req.body as { roomCode?: string; playerId?: string };
    const roomCode = normalizeRoomCode(body?.roomCode);
    const channelId = normalizeId(req.params.channelId, 'quest-L1-S1');
    const messageId = normalizeId(req.params.messageId, '');
    const playerId = normalizeId(body?.playerId, 'anon');

    const key = chatStorageKey(roomCode, channelId);
    const list = chats.get(key) ?? [];
    const target = list.find((m) => m.id === messageId);
    if (!target) {
      return res.status(404).json({ error: 'Message not found.' });
    }
    if (!target.helpfulBy.includes(playerId)) {
      target.helpfulBy.push(playerId);
      scheduleFlushStore();
      broadcastToRoom(roomCode, 'chat:helpful', {
        channelId,
        messageId,
        helpfulBy: target.helpfulBy,
      });
    }
    res.json({ ok: true, message: target });
  });
}
