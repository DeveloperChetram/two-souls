import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PlayerInventory, PlayerInventoryDocument } from '../../schemas/player-inventory.schema';
import { cleanRoomCode, isValidRole, isValidRoomCode } from '../../utils/sanitize';
import { PlayerRole } from '../../../../shared/events';

@Injectable()
export class InventoryService {
  constructor(
    @InjectModel(PlayerInventory.name)
    private readonly inventoryModel: Model<PlayerInventoryDocument>,
  ) {}

  async ensureInventory(
    roomCode: string,
    role: PlayerRole,
    playerId: Types.ObjectId,
  ): Promise<PlayerInventoryDocument> {
    return this.inventoryModel.findOneAndUpdate(
      { roomCode, role },
      {
        $set: { playerId },
        $setOnInsert: {
          roomCode,
          role,
          items: [],
          flowers: [],
          gifts: { given: 0, received: 0, history: [] },
          collectibles: { hearts: [], locations: ['meadow'] },
        },
      },
      { upsert: true, returnDocument: 'after' },
    );
  }

  async getInventory(roomCodeRaw: string, role: string) {
    const roomCode = cleanRoomCode(roomCodeRaw);
    if (!isValidRoomCode(roomCode)) throw new BadRequestException('Invalid room code.');
    if (!isValidRole(role)) throw new BadRequestException('Invalid role.');
    return (
      (await this.inventoryModel.findOne({ roomCode, role }).lean()) || {
        roomCode,
        role,
        items: [],
        flowers: [],
        gifts: { given: 0, received: 0, history: [] },
        collectibles: { hearts: [], locations: ['meadow'] },
      }
    );
  }

  async addFlower(roomCode: string, role: PlayerRole, kind: string): Promise<void> {
    await this.inventoryModel.updateOne(
      { roomCode, role },
      { $push: { flowers: kind } },
    );
  }

  async consumeAndGiftFlower(
    roomCode: string,
    fromRole: PlayerRole,
    toRole: PlayerRole,
  ): Promise<string> {
    const senderInv = await this.inventoryModel.findOne({ roomCode, role: fromRole });
    let kind = 'rose';
    if (senderInv && senderInv.flowers.length > 0) {
      kind = senderInv.flowers.pop() || 'rose';
      senderInv.gifts.given = (senderInv.gifts?.given || 0) + 1;
      senderInv.markModified('gifts');
      await senderInv.save();
    } else {
      await this.inventoryModel.updateOne(
        { roomCode, role: fromRole },
        { $inc: { 'gifts.given': 1 } },
      );
    }

    await this.inventoryModel.updateOne(
      { roomCode, role: toRole },
      {
        $inc: { 'gifts.received': 1 },
        $push: {
          'gifts.history': {
            $each: [{ kind, fromRole, at: new Date() }],
            $slice: -50,
          },
        },
      },
    );

    return kind;
  }

  async addHeartCollectible(roomCode: string, role: PlayerRole, heartId: number): Promise<void> {
    await this.inventoryModel.updateOne(
      { roomCode, role },
      { $addToSet: { 'collectibles.hearts': heartId } },
    );
  }

  async addLocationCollectible(roomCode: string, role: PlayerRole, zoneId: string): Promise<void> {
    await this.inventoryModel.updateOne(
      { roomCode, role },
      { $addToSet: { 'collectibles.locations': zoneId } },
    );
  }
}
