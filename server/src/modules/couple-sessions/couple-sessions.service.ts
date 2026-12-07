import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CoupleSession, CoupleSessionDocument } from '../../schemas/couple-session.schema';
import { cleanRoomCode, isValidRoomCode } from '../../utils/sanitize';
import { PlayerRole } from '../../../../shared/events';

@Injectable()
export class CoupleSessionsService {
  constructor(
    @InjectModel(CoupleSession.name)
    private readonly sessionModel: Model<CoupleSessionDocument>,
  ) {}

  async upsertMember(
    roomCodeRaw: string,
    role: PlayerRole,
    name: string,
    playerId: Types.ObjectId,
  ): Promise<CoupleSessionDocument> {
    const roomCode = cleanRoomCode(roomCodeRaw);
    const now = new Date();
    const roleField = role === 'male' ? 'maleName' : 'femaleName';
    return this.sessionModel.findOneAndUpdate(
      { roomCode },
      {
        $set: {
          [roleField]: name,
          lastTogetherAt: now,
        },
        $addToSet: { playerIds: playerId },
        $setOnInsert: {
          roomCode,
          createdAt: now,
          preferences: { chatPersistence: true, musicBoxEnabled: true },
        },
      },
      { upsert: true, new: true },
    );
  }

  async getByRoom(roomCodeRaw: string) {
    const roomCode = cleanRoomCode(roomCodeRaw);
    if (!isValidRoomCode(roomCode)) throw new BadRequestException('Invalid room code.');
    const session = await this.sessionModel.findOne({ roomCode }).lean();
    if (!session) throw new NotFoundException('Couple session not found.');
    return session;
  }

  async updatePreferences(
    roomCodeRaw: string,
    prefs: { chatPersistence?: boolean; musicBoxEnabled?: boolean },
  ) {
    const roomCode = cleanRoomCode(roomCodeRaw);
    if (!isValidRoomCode(roomCode)) throw new BadRequestException('Invalid room code.');
    const updated = await this.sessionModel.findOneAndUpdate(
      { roomCode },
      {
        $set: {
          ...(typeof prefs.chatPersistence === 'boolean'
            ? { 'preferences.chatPersistence': prefs.chatPersistence }
            : {}),
          ...(typeof prefs.musicBoxEnabled === 'boolean'
            ? { 'preferences.musicBoxEnabled': prefs.musicBoxEnabled }
            : {}),
        },
      },
      { new: true },
    );
    if (!updated) throw new NotFoundException('Couple session not found.');
    return updated;
  }

  async incrementStat(
    roomCode: string,
    stat:
      | 'heartsFound'
      | 'flowersTogether'
      | 'wishesMade'
      | 'photosTaken'
      | 'hugsCount'
      | 'kissesCount'
      | 'dancesCount',
  ): Promise<void> {
    await this.sessionModel.updateOne(
      { roomCode },
      { $inc: { [`stats.${stat}`]: 1 }, $set: { lastTogetherAt: new Date() } },
    );
  }
}
