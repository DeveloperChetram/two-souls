import { WebSocket } from 'ws';
import { MAP_BY_ID, mapIdAt, WORLD_MAX_X, WORLD_MAX_Y } from '../../../../shared/content';
import { generateReconnectToken, hashReconnectToken } from '../../utils/auth';
import { RoomMemoryService, zoneIdAt } from './room-memory.service';

describe('RoomMemoryService', () => {
  let service: RoomMemoryService;

  beforeEach(() => {
    service = new RoomMemoryService();
  });

  it('tracks rooms, partners, reconnect tokens, and clamps positions in memory', () => {
    const roomCode = 'a3f9-2c81-7d4b-9e01';
    const s1 = { readyState: WebSocket.OPEN } as unknown as WebSocket;
    const s2 = { readyState: WebSocket.OPEN } as unknown as WebSocket;
    const c1 = service.createClient(s1);
    const c2 = service.createClient(s2);

    const room = service.getOrCreateRoom(roomCode);
    c1.room = roomCode;
    c1.role = 'male';
    c1.name = 'Alex';
    c2.room = roomCode;
    c2.role = 'female';
    c2.name = 'Mia';
    room.clients.set('male', c1);
    room.clients.set('female', c2);

    const token1 = generateReconnectToken();
    service.setReconnectTokenHash(c1, hashReconnectToken(token1));
    expect(service.findClientByToken(token1)).toBe(c1);
    expect(service.findClientByToken('invalid-token-value-12345678901234567890')).toBeUndefined();

    expect(service.getPartner(c1)).toBe(c2);
    expect(service.getPartner(c2)).toBe(c1);
    expect(service.getRoomOccupancy(roomCode).players).toHaveLength(2);

    service.updatePosition(c1, -50, WORLD_MAX_Y + 500, 'right', true, false, null);
    expect(c1.x).toBe(0);
    expect(c1.y).toBe(WORLD_MAX_Y);
    // The world's outer edge belongs to no map: it counts as the default map.
    expect(c1.mapId).toBe('valley');

    // Inside the cottage: a different map, so the partner is out of reach.
    service.updatePosition(c1, 5 * 16, 70 * 16, 'up', false, false, null);
    expect(c1.mapId).toBe('cottage');
    service.updatePosition(c2, 80, 1000, 'up', false, false, null);
    expect(service.distanceBetween(c1, c2)).toBe(Infinity);

    // Either side of the Rose Garden gate (valley | Snowline Pass): one open world, in reach.
    const edge = MAP_BY_ID.valley.w * 16;
    service.updatePosition(c1, edge - 10, 30.5 * 16, 'right', false, false, null);
    service.updatePosition(c2, edge + 10, 30.5 * 16, 'left', false, false, null);
    expect(c1.mapId).toBe('valley');
    expect(c2.mapId).toBe('snowline_pass');
    expect(service.distanceBetween(c1, c2)).toBeCloseTo(20);

    // On the beach (an auto-placed map).
    const beach = MAP_BY_ID.moonshell_beach;
    service.updatePosition(c1, (beach.origin.x + 5) * 16, (beach.origin.y + 5) * 16, 'up', false, false, null);
    expect(c1.mapId).toBe('moonshell_beach');

    const newlyVisited = service.updatePosition(c2, 640, 88, 'up', true, false, null);
    expect(newlyVisited).toBe('hill');
    expect(zoneIdAt(640, 508)).toBe('square');
    expect(mapIdAt(MAP_BY_ID.valley.w * 16 - 1, 500)).toBe('valley');
    // Right of the valley, the open world goes on into Himachal.
    expect(mapIdAt(WORLD_MAX_X - 1, 500)).toBe('solang');

    service.clearReconnectToken(c1);
    expect(service.findClientByToken(token1)).toBeUndefined();
  });
});
