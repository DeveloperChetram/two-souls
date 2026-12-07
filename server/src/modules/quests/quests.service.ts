import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { QuestProgress, QuestProgressDocument } from '../../schemas/quest-progress.schema';
import { cleanRoomCode, isValidRoomCode } from '../../utils/sanitize';
import { createInitialActiveQuests } from '../../utils/world-data';

@Injectable()
export class QuestsService {
  private readonly roomLocks = new Map<string, Promise<unknown>>();

  constructor(
    @InjectModel(QuestProgress.name)
    private readonly questModel: Model<QuestProgressDocument>,
  ) {}

  private withRoomLock<T>(roomCode: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.roomLocks.get(roomCode) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    const cleanup = next.finally(() => {
      if (this.roomLocks.get(roomCode) === cleanup) {
        this.roomLocks.delete(roomCode);
      }
    });
    this.roomLocks.set(roomCode, cleanup);
    return next;
  }

  async ensureRoomQuests(roomCode: string, playerId?: Types.ObjectId): Promise<QuestProgressDocument> {
    const insertData: Record<string, unknown> = {
      roomCode,
      completedQuests: [],
      activeQuests: createInitialActiveQuests(),
    };
    if (playerId) insertData.playerId = playerId;

    const doc = await this.questModel
      .findOneAndUpdate(
        { roomCode },
        { $setOnInsert: insertData },
        { upsert: true, new: true },
      )
      .exec();
    return doc as QuestProgressDocument;
  }

  async getByRoom(roomCodeRaw: string) {
    const roomCode = cleanRoomCode(roomCodeRaw);
    if (!isValidRoomCode(roomCode)) throw new BadRequestException('Invalid room code.');
    return (
      (await this.questModel.findOne({ roomCode }).lean()) || {
        roomCode,
        completedQuests: [],
        activeQuests: createInitialActiveQuests(),
      }
    );
  }

  async updateQuestProgress(
    roomCode: string,
    questId: string,
    progressValue: number,
  ): Promise<QuestProgressDocument | null> {
    return this.withRoomLock(roomCode, async () => {
      const doc = await this.ensureRoomQuests(roomCode);
      const activeIdx = doc.activeQuests.findIndex((q) => q.questId === questId);
      if (activeIdx === -1) return doc;

      const q = doc.activeQuests[activeIdx];
      const nextProgress = Math.min(q.target, Math.max(q.progress, progressValue));
      q.progress = nextProgress;

      if (nextProgress >= q.target) {
        const alreadyDone = doc.completedQuests.some((c) => c.questId === questId);
        if (!alreadyDone) {
          doc.completedQuests.push({
            questId: q.questId,
            title: q.title,
            completedAt: new Date(),
          });
        }
        doc.activeQuests.splice(activeIdx, 1);
      }

      doc.markModified('activeQuests');
      doc.markModified('completedQuests');
      await doc.save();
      return doc;
    });
  }
}
