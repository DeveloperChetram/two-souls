import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { WebSocket } from 'ws';
import { RoomMemoryService } from '../../modules/rooms/room-memory.service';
import { generateReconnectToken, hashReconnectToken } from '../../utils/auth';
import { RoomAuthGuard } from './room-auth.guard';

function makeContext(req: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as unknown as ExecutionContext;
}

describe('RoomAuthGuard', () => {
  let roomMemory: RoomMemoryService;
  let guard: RoomAuthGuard;
  let token: string;

  beforeEach(() => {
    roomMemory = new RoomMemoryService();
    guard = new RoomAuthGuard(roomMemory);
    token = generateReconnectToken();

    const sock = { readyState: WebSocket.OPEN } as unknown as WebSocket;
    const client = roomMemory.createClient(sock);
    client.room = 'a3f9-2c81-7d4b-9e01';
    client.role = 'male';
    client.playerId = '65f000000000000000000001';
    roomMemory.setReconnectTokenHash(client, hashReconnectToken(token));
  });

  it('rejects requests without a token or with an invalid token', () => {
    expect(() => guard.canActivate(makeContext({ headers: {}, params: { roomCode: 'a3f9-2c81-7d4b-9e01' } }))).toThrow(
      UnauthorizedException,
    );
    expect(() =>
      guard.canActivate(
        makeContext({
          headers: { authorization: 'Bearer invalid-token-12345678901234567890' },
          params: { roomCode: 'a3f9-2c81-7d4b-9e01' },
        }),
      ),
    ).toThrow(UnauthorizedException);
  });

  it('forbids access to another room or another player ID', () => {
    expect(() =>
      guard.canActivate(
        makeContext({
          headers: { authorization: `Bearer ${token}` },
          params: { roomCode: 'bbbb-cccc-dddd-eeee' },
        }),
      ),
    ).toThrow(ForbiddenException);

    expect(() =>
      guard.canActivate(
        makeContext({
          headers: { authorization: `Bearer ${token}` },
          params: { id: '65f000000000000000000999' },
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('allows valid reconnect token for matching room and player ID', () => {
    const req: Record<string, unknown> = {
      headers: { authorization: `Bearer ${token}` },
      params: { roomCode: 'a3f9-2c81-7d4b-9e01', id: '65f000000000000000000001' },
    };
    expect(guard.canActivate(makeContext(req))).toBe(true);
    expect(req.roomAuth).toEqual({
      roomCode: 'a3f9-2c81-7d4b-9e01',
      role: 'male',
      playerId: '65f000000000000000000001',
    });
  });
});
