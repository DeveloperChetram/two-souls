import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Player, PlayerDocument } from '../../schemas/player.schema';
import { cleanClientId, cleanName, cleanRoomCode, isValidRole, isValidRoomCode } from '../../utils/sanitize';
import { PlayerRole } from '../../../../shared/events';

@Injectable()
export class PlayersService {
  constructor(
    @InjectModel(Player.name) private readonly playerModel: Model<PlayerDocument>,
  ) {}

  async upsertPlayer(input: {
    name: string;
    role: PlayerRole;
    roomCode: string;
    clientId?: string;
    avatar?: string;
  }): Promise<PlayerDocument> {
    const name = cleanName(input.name);
    const roomCode = cleanRoomCode(input.roomCode);
    const clientId = cleanClientId(input.clientId);

    if (!name) throw new BadRequestException('Player name is required.');
    if (!isValidRole(input.role)) throw new BadRequestException('Invalid player role.');
    if (!isValidRoomCode(roomCode)) throw new BadRequestException('Invalid room code.');

    const now = new Date();
    return this.playerModel.findOneAndUpdate(
      { roomCode, role: input.role },
      {
        $set: {
          name,
          role: input.role,
          roomCode,
          clientId,
          avatar: input.avatar || (input.role === 'male' ? 'him-default' : 'her-default'),
          lastSeen: now,
        },
        $setOnInsert: {
          createdAt: now,
          preferences: { sound: true, music: true },
        },
      },
      { upsert: true, new: true },
    );
  }

  async findByRoom(roomCodeRaw: string): Promise<PlayerDocument[]> {
    const roomCode = cleanRoomCode(roomCodeRaw);
    if (!isValidRoomCode(roomCode)) throw new BadRequestException('Invalid room code.');
    return this.playerModel.find({ roomCode }).lean();
  }

  async updatePreferences(
    id: string,
    prefs: { sound?: boolean; music?: boolean },
  ): Promise<PlayerDocument> {
    const updated = await this.playerModel.findByIdAndUpdate(
      id,
      {
        $set: {
          ...(typeof prefs.sound === 'boolean' ? { 'preferences.sound': prefs.sound } : {}),
          ...(typeof prefs.music === 'boolean' ? { 'preferences.music': prefs.music } : {}),
          lastSeen: new Date(),
        },
      },
      { new: true },
    );
    if (!updated) throw new NotFoundException('Player not found.');
    return updated;
  }

  async touchLastSeen(roomCode: string, role: PlayerRole): Promise<void> {
    await this.playerModel.updateOne(
      { roomCode, role },
      { $set: { lastSeen: new Date() } },
    );
  }
}
