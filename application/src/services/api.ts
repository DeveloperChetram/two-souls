import { getApiBaseUrl } from '../game/config';

const base = () => getApiBaseUrl();

export interface RoomInfoResponse {
  roomCode: string;
  status: 'waiting' | 'active' | 'empty';
  livePlayers: Array<{ role: 'male' | 'female'; name: string }>;
  onlineRoles: Array<'male' | 'female'>;
  config: { chatPersistence: boolean; maxPlayers: number };
}

export async function fetchHealth(): Promise<{ status: string; database: string } | null> {
  try {
    const res = await fetch(`${base()}/api/health`);
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export async function fetchRoomInfo(roomCode: string): Promise<RoomInfoResponse | null> {
  try {
    const res = await fetch(`${base()}/api/rooms/${encodeURIComponent(roomCode)}`);
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export async function createOrEnsureRoom(roomCode: string, chatPersistence = true): Promise<void> {
  try {
    await fetch(`${base()}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomCode, chatPersistence }),
    });
  } catch {
    // WebSocket JOIN_ROOM also creates the room authoritatively
  }
}

export async function updatePlayerPreferences(
  playerId: string,
  prefs: { sound?: boolean; music?: boolean },
): Promise<void> {
  if (!playerId) return;
  try {
    await fetch(`${base()}/api/players/${encodeURIComponent(playerId)}/preferences`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(prefs),
    });
  } catch {
    // ignore background preference sync error
  }
}

export async function fetchQuests(roomCode: string): Promise<{
  completedQuests: Array<{ questId: string; title: string }>;
  activeQuests: Array<{ questId: string; title: string; description: string; progress: number; target: number }>;
} | null> {
  try {
    const res = await fetch(`${base()}/api/quests/${encodeURIComponent(roomCode)}`);
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}
