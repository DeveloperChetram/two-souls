import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Player, PlayerDocument } from '../../schemas/player.schema';
import { cleanName, cleanRoomCode, isValidRole, isValidRoomCode } from '../../utils/sanitize';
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
    avatar?: string;
  }): Promise<PlayerDocument> {
    const name = cleanName(input.name);
    const roomCode = cleanRoomCode(input.roomCode);

    if (!name) throw new BadRequestException('Player name is required.');
    if (!isValidRole(input.role)) throw new BadRequestException('Invalid player role.');
    if (!isValidRoomCode(roomCode)) throw new BadRequestException('Invalid room code.');

    const now = new Date();
    return this.playerModel
      .findOneAndUpdate(
        { roomCode, role: input.role },
        {
          $set: {
            name,
            role: input.role,
            roomCode,
            avatar: input.avatar || (input.role === 'male' ? 'him-default' : 'her-default'),
            lastSeen: now,
          },
          $setOnInsert: {
            createdAt: now,
            preferences: { sound: true, music: true },
          },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .select('-clientId');
  }

  async findByRoom(roomCodeRaw: string) {
    const roomCode = cleanRoomCode(roomCodeRaw);
    if (!isValidRoomCode(roomCode)) throw new BadRequestException('Invalid room code.');
    const rows = await this.playerModel.find({ roomCode }).select('-clientId').lean();
    return rows.map((row) => {
      const { clientId: _omitted, ...safe } = row as typeof row & { clientId?: string };
      return safe;
    });
  }

  async updatePreferences(
    id: string,
    prefs: { sound?: boolean; music?: boolean },
  ): Promise<{ preferences: { sound: boolean; music: boolean } }> {
    const updated = await this.playerModel
      .findByIdAndUpdate(
        id,
        {
          $set: {
            ...(typeof prefs.sound === 'boolean' ? { 'preferences.sound': prefs.sound } : {}),
            ...(typeof prefs.music === 'boolean' ? { 'preferences.music': prefs.music } : {}),
            lastSeen: new Date(),
          },
        },
        { returnDocument: 'after' },
      )
      .select('preferences');
    if (!updated) throw new NotFoundException('Player not found.');
    return { preferences: updated.preferences };
  }

  async touchLastSeen(roomCode: string, role: PlayerRole): Promise<void> {
    await this.playerModel.updateOne(
      { roomCode, role },
      { $set: { lastSeen: new Date() } },
    );
  }
}
