import { Model } from 'mongoose';
import { COUPLE_QUESTS } from '../../../../shared/content';
import { QuestProgressDocument } from '../../schemas/quest-progress.schema';
import { QuestsService } from './quests.service';

describe('QuestsService', () => {
  it('adds quests that were added to content after the room was created', async () => {
    const [first, ...rest] = COUPLE_QUESTS;
    const oldDoc = {
      roomCode: 'room-0000-0000',
      activeQuests: [{ questId: first.id, target: first.target }],
      completedQuests: [],
    };
    const refreshed = { ...oldDoc, activeQuests: COUPLE_QUESTS.map((q) => ({ questId: q.id })) };
    const exec = (v: unknown) => ({ exec: jest.fn(async () => v) });
    const model = {
      findOneAndUpdate: jest.fn(() => exec(oldDoc)),
      updateOne: jest.fn(async () => ({ modifiedCount: 1 })),
      findOne: jest.fn(() => exec(refreshed)),
    };
    const service = new QuestsService(model as unknown as Model<QuestProgressDocument>);

    const doc = await service.ensureRoomQuests('room-0000-0000');

    expect(model.updateOne).toHaveBeenCalledTimes(rest.length);
    expect(model.updateOne).toHaveBeenCalledWith(
      expect.objectContaining({ 'activeQuests.questId': { $ne: rest[0].id } }),
      { $push: { activeQuests: expect.objectContaining({ questId: rest[0].id, progress: 0 }) } },
    );
    expect(doc).toBe(refreshed);
  });

  it('does not touch rooms that already have every quest', async () => {
    const doc = {
      roomCode: 'room-0000-0001',
      activeQuests: COUPLE_QUESTS.slice(1).map((q) => ({ questId: q.id, target: q.target })),
      completedQuests: [{ questId: COUPLE_QUESTS[0].id }],
    };
    const model = {
      findOneAndUpdate: jest.fn(() => ({ exec: jest.fn(async () => doc) })),
      updateOne: jest.fn(),
      findOne: jest.fn(),
    };
    const service = new QuestsService(model as unknown as Model<QuestProgressDocument>);
    expect(await service.ensureRoomQuests('room-0000-0001')).toBe(doc);
    expect(model.updateOne).not.toHaveBeenCalled();
  });

  it('updates the target of a quest in progress when content changes it', async () => {
    const explore = COUPLE_QUESTS.find((q) => q.id === 'explore_world')!;
    const doc = {
      roomCode: 'room-0000-0002',
      activeQuests: COUPLE_QUESTS.map((q) => ({ questId: q.id, target: q.id === explore.id ? q.target - 1 : q.target })),
      completedQuests: [],
    };
    const exec = (v: unknown) => ({ exec: jest.fn(async () => v) });
    const model = {
      findOneAndUpdate: jest.fn(() => exec(doc)),
      updateOne: jest.fn(async () => ({ modifiedCount: 1 })),
      findOne: jest.fn(() => exec(doc)),
    };
    const service = new QuestsService(model as unknown as Model<QuestProgressDocument>);
    await service.ensureRoomQuests('room-0000-0002');
    expect(model.updateOne).toHaveBeenCalledTimes(1);
    expect(model.updateOne).toHaveBeenCalledWith(
      { roomCode: 'room-0000-0002', activeQuests: { $elemMatch: { questId: explore.id, target: { $ne: explore.target } } } },
      { $set: { 'activeQuests.$.target': explore.target, 'activeQuests.$.description': explore.description } },
    );
  });
});
