import { WebSocket } from 'ws';
import { WORLD_MAX_X, WORLD_MAX_Y } from '../../../../shared/constants';
import { areaOf, RoomMemoryService, zoneIdAt } from './room-memory.service';

describe('RoomMemoryService', () => {
  let service: RoomMemoryService;

  beforeEach(() => {
    service = new RoomMemoryService();
  });

  it('tracks rooms, partners, and clamps positions in memory', () => {
    const s1 = { readyState: WebSocket.OPEN } as unknown as WebSocket;
    const s2 = { readyState: WebSocket.OPEN } as unknown as WebSocket;
    const c1 = service.createClient(s1);
    const c2 = service.createClient(s2);

    const room = service.getOrCreateRoom('rose-1234');
    c1.room = 'rose-1234';
    c1.role = 'male';
    c1.name = 'Alex';
    c2.room = 'rose-1234';
    c2.role = 'female';
    c2.name = 'Mia';
    room.clients.set('male', c1);
    room.clients.set('female', c2);

    expect(service.getPartner(c1)).toBe(c2);
    expect(service.getPartner(c2)).toBe(c1);
    expect(service.getRoomOccupancy('rose-1234').players).toHaveLength(2);

    service.updatePosition(c1, -50, WORLD_MAX_Y + 500, 'right', true, false, null);
    expect(c1.x).toBe(0);
    expect(c1.y).toBe(WORLD_MAX_Y);
    expect(c1.area).toBe(0);

    const newlyVisited = service.updatePosition(c2, 640, 88, 'up', true, false, null);
    expect(newlyVisited).toBe('hill');
    expect(zoneIdAt(640, 508)).toBe('square');
    expect(areaOf(WORLD_MAX_X, 500)).toBe(-1);
  });
});
