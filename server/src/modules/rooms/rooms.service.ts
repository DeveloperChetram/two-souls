import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Room, RoomDocument } from '../../schemas/room.schema';
import { cleanName, cleanRoomCode, isValidRoomCode } from '../../utils/sanitize';
import { PlayerRole } from '../../../../shared/events';
import { RoomMemoryService } from './room-memory.service';

const WORDS = ['rose', 'moon', 'star', 'petal', 'honey', 'sugar', 'cloud', 'lily', 'berry', 'peach', 'dream', 'sunny'];

@Injectable()
export class RoomsService {
  private readonly defaultChatPersistence: boolean;

  constructor(
    @InjectModel(Room.name) private readonly roomModel: Model<RoomDocument>,
    private readonly roomMemory: RoomMemoryService,
    private readonly configService: ConfigService,
  ) {
    this.defaultChatPersistence =
      this.configService.get<boolean>('app.chatPersistenceDefault') ?? true;
  }

  generateRoomCode(): string {
    const word = WORDS[Math.floor(Math.random() * WORDS.length)];
    const num = 1000 + Math.floor(Math.random() * 9000);
    return `${word}-${num}`;
  }

  async createOrGetRoom(input?: {
    roomCode?: string;
    chatPersistence?: boolean;
  }): Promise<RoomDocument> {
    const code = input?.roomCode ? cleanRoomCode(input.roomCode) : this.generateRoomCode();
    if (!isValidRoomCode(code)) {
      throw new BadRequestException('Invalid room code. Use 3-32 lowercase letters, numbers, or hyphens.');
    }

    const now = new Date();
    const chatPersistence =
      typeof input?.chatPersistence === 'boolean'
        ? input.chatPersistence
        : this.defaultChatPersistence;

    return this.roomModel.findOneAndUpdate(
      { roomCode: code },
      {
        $set: { lastActivity: now },
        $setOnInsert: {
          roomCode: code,
          players: [],
          status: 'waiting',
          config: { chatPersistence, maxPlayers: 2 },
          worldState: {
            carved: null,
            foundHearts: [],
            visitedPlaces: ['meadow'],
            stats: { picked: 0, together: 0, wishes: 0, hearts: 0 },
          },
          createdAt: now,
        },
      },
      { upsert: true, new: true },
    );
  }

  async getRoomInfo(roomCodeRaw: string) {
    const roomCode = cleanRoomCode(roomCodeRaw);
    if (!isValidRoomCode(roomCode)) {
      throw new BadRequestException('Invalid room code.');
    }
    const doc = await this.roomModel.findOne({ roomCode }).lean();
    const live = this.roomMemory.getRoomOccupancy(roomCode);
    if (!doc && live.players.length === 0) {
      throw new NotFoundException('Room not found.');
    }
    return {
      roomCode,
      status: live.players.length >= 2 ? 'active' : live.players.length === 1 ? 'waiting' : doc?.status || 'empty',
      livePlayers: live.players,
      onlineRoles: live.onlineRoles,
      config: doc?.config ?? { chatPersistence: this.defaultChatPersistence, maxPlayers: 2 },
      worldState: doc?.worldState ?? null,
      createdAt: doc?.createdAt ?? null,
      lastActivity: doc?.lastActivity ?? null,
    };
  }

  async updateRoomConfig(roomCodeRaw: string, chatPersistence: boolean) {
    const roomCode = cleanRoomCode(roomCodeRaw);
    if (!isValidRoomCode(roomCode)) {
      throw new BadRequestException('Invalid room code.');
    }
    const doc = await this.roomModel.findOneAndUpdate(
      { roomCode },
      { $set: { 'config.chatPersistence': chatPersistence, lastActivity: new Date() } },
      { new: true },
    );
    if (!doc) throw new NotFoundException('Room not found.');
    const active = this.roomMemory.getRoom(roomCode);
    if (active) active.chatPersistence = chatPersistence;
    return doc;
  }

  async recordPlayerJoin(
    roomCode: string,
    role: PlayerRole,
    name: string,
    clientId: string,
    onlineCount: number,
  ): Promise<RoomDocument> {
    await this.createOrGetRoom({ roomCode });
    const sanitizedName = cleanName(name) || 'Soul';
    const now = new Date();
    const status = onlineCount >= 2 ? 'active' : 'waiting';
    const meta = {
      role,
      name: sanitizedName,
      clientId,
      online: true,
      lastSeen: now,
    };

    const existing = await this.roomModel.findOneAndUpdate(
      { roomCode, 'players.role': role },
      {
        $set: {
          'players.$': meta,
          status,
          lastActivity: now,
        },
      },
      { new: true },
    );
    if (existing) return existing;

    const pushed = await this.roomModel.findOneAndUpdate(
      { roomCode },
      {
        $push: { players: meta },
        $set: { status, lastActivity: now },
      },
      { new: true },
    );
    return pushed!;
  }

  async recordPlayerLeave(roomCode: string, role: PlayerRole, onlineCount: number): Promise<void> {
    const now = new Date();
    const status = onlineCount >= 2 ? 'active' : onlineCount === 1 ? 'waiting' : 'empty';
    await this.roomModel.updateOne(
      { roomCode, 'players.role': role },
      {
        $set: {
          'players.$.online': false,
          'players.$.lastSeen': now,
          status,
          lastActivity: now,
        },
      },
    );
  }

  async recordHeartFound(roomCode: string, heartId: number): Promise<void> {
    await this.roomModel.updateOne(
      { roomCode },
      {
        $addToSet: { 'worldState.foundHearts': heartId },
        $set: { lastActivity: new Date() },
      },
    );
  }

  async syncHeartCount(roomCode: string, count: number): Promise<void> {
    await this.roomModel.updateOne(
      { roomCode },
      {
        $set: { 'worldState.stats.hearts': count, lastActivity: new Date() },
      },
    );
  }

  async recordFlowerPicked(roomCode: string): Promise<void> {
    await this.roomModel.updateOne(
      { roomCode },
      {
        $inc: {
          'worldState.stats.picked': 1,
          'worldState.stats.together': 1,
        },
        $set: { lastActivity: new Date() },
      },
    );
  }

  async recordWish(roomCode: string): Promise<void> {
    await this.roomModel.updateOne(
      { roomCode },
      {
        $inc: { 'worldState.stats.wishes': 1 },
        $set: { lastActivity: new Date() },
      },
    );
  }

  async recordCarved(roomCode: string, carved: { a: string; b: string }): Promise<void> {
    await this.roomModel.updateOne(
      { roomCode },
      {
        $set: {
          'worldState.carved': carved,
          lastActivity: new Date(),
        },
      },
    );
  }

  async recordVisitedPlace(roomCode: string, placeId: string): Promise<void> {
    await this.roomModel.updateOne(
      { roomCode },
      {
        $addToSet: { 'worldState.visitedPlaces': placeId },
        $set: { lastActivity: new Date() },
      },
    );
  }
}
