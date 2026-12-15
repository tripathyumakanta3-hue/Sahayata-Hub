import type { Express } from 'express';

interface ClassroomSyncRoomState {
  liveState: unknown;
  adjustments: unknown;
  scheduledKits: unknown;
  updatedAt: number;
}

const roomStore = new Map<string, ClassroomSyncRoomState>();

function normalizeRoomId(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : 'default';
  const cleaned = s.replace(/[^a-z0-9_-]/g, '').slice(0, 48);
  return cleaned || 'default';
}

/**
 * Lightweight optional cross-device sync endpoint for Dual-Device Mode
 * (Classroom Smart Panel IFP + Teacher Smartphone Companion on separate devices).
 * Works strictly on-demand when either companion mode is open.
 */
export function registerClassroomSyncRoutes(app: Express): void {
  app.get('/api/classroom-sync', (req, res) => {
    const roomId = normalizeRoomId(req.query.room);
    const state = roomStore.get(roomId) ?? null;
    res.json({ ok: true, roomId, state });
  });

  app.post('/api/classroom-sync', (req, res) => {
    const body = req.body as {
      roomId?: string;
      liveState?: unknown;
      adjustments?: unknown;
      scheduledKits?: unknown;
    };
    const roomId = normalizeRoomId(body?.roomId);
    const existing = roomStore.get(roomId) ?? {
      liveState: null,
      adjustments: null,
      scheduledKits: null,
      updatedAt: 0,
    };

    const next: ClassroomSyncRoomState = {
      liveState: body.liveState !== undefined ? body.liveState : existing.liveState,
      adjustments: body.adjustments !== undefined ? body.adjustments : existing.adjustments,
      scheduledKits:
        body.scheduledKits !== undefined ? body.scheduledKits : existing.scheduledKits,
      updatedAt: Date.now(),
    };

    roomStore.set(roomId, next);
    // Cap in-memory rooms to avoid unbounded growth
    if (roomStore.size > 50) {
      const oldestKey = roomStore.keys().next().value;
      if (oldestKey) roomStore.delete(oldestKey);
    }

    res.json({ ok: true, roomId, updatedAt: next.updatedAt });
  });
}
