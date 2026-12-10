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

    const doc = (await this.questModel
      .findOneAndUpdate(
        { roomCode },
        { $setOnInsert: insertData },
        { upsert: true, returnDocument: 'after' },
      )
      .exec()) as QuestProgressDocument;
    return (await this.syncNewQuests(doc)) ?? doc;
  }

  /**
   * Adds quests that were added to shared content after this room was created, and
   * updates targets that changed (only for quests still in progress).
   * Each push is atomic and conditional, so concurrent joins never duplicate a quest.
   * Returns the refreshed document, or null when nothing was missing.
   */
  private async syncNewQuests(doc: QuestProgressDocument): Promise<QuestProgressDocument | null> {
    const known = new Set([
      ...(doc.activeQuests ?? []).map((q) => q.questId),
      ...(doc.completedQuests ?? []).map((q) => q.questId),
    ]);
    const current = createInitialActiveQuests();
    const missing = current.filter((q) => !known.has(q.questId));
    // Targets can grow with content (e.g. a new map adds a place to explore).
    const retarget = current.filter((q) =>
      (doc.activeQuests ?? []).some((a) => a.questId === q.questId && a.target !== q.target),
    );
    if (!missing.length && !retarget.length) return null;
    for (const quest of retarget) {
      await this.questModel.updateOne(
        { roomCode: doc.roomCode, activeQuests: { $elemMatch: { questId: quest.questId, target: { $ne: quest.target } } } },
        { $set: { 'activeQuests.$.target': quest.target, 'activeQuests.$.description': quest.description } },
      );
    }
    for (const quest of missing) {
      await this.questModel.updateOne(
        {
          roomCode: doc.roomCode,
          'activeQuests.questId': { $ne: quest.questId },
          'completedQuests.questId': { $ne: quest.questId },
        },
        { $push: { activeQuests: quest } },
      );
    }
    return (await this.questModel.findOne({ roomCode: doc.roomCode }).exec()) as QuestProgressDocument;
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
