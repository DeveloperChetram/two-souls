import { getApiBaseUrl } from '../game/config';

const base = () => getApiBaseUrl();

export interface RoomInfoResponse {
  roomCode: string;
  status: 'waiting' | 'active' | 'empty';
  livePlayers: Array<{ role: 'male' | 'female'; name: string }>;
  onlineRoles: Array<'male' | 'female'>;
  config: { chatPersistence: boolean; maxPlayers: number };
}

function authHeaders(reconnectToken?: string): Record<string, string> {
  return reconnectToken ? { Authorization: `Bearer ${reconnectToken}` } : {};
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

export async function fetchRoomInfo(
  roomCode: string,
  reconnectToken: string,
): Promise<RoomInfoResponse | null> {
  if (!reconnectToken) return null;
  try {
    const res = await fetch(`${base()}/api/rooms/${encodeURIComponent(roomCode)}`, {
      headers: authHeaders(reconnectToken),
    });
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
  reconnectToken: string,
): Promise<void> {
  if (!playerId || !reconnectToken) return;
  try {
    await fetch(`${base()}/api/players/${encodeURIComponent(playerId)}/preferences`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(reconnectToken),
      },
      body: JSON.stringify(prefs),
    });
  } catch {
    // ignore background preference sync error
  }
}

export async function fetchQuests(
  roomCode: string,
  reconnectToken: string,
): Promise<{
  completedQuests: Array<{ questId: string; title: string }>;
  activeQuests: Array<{ questId: string; title: string; description: string; progress: number; target: number }>;
} | null> {
  if (!reconnectToken) return null;
  try {
    const res = await fetch(`${base()}/api/quests/${encodeURIComponent(roomCode)}`, {
      headers: authHeaders(reconnectToken),
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}
