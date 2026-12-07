import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ChatMessage, ChatMessageDocument } from '../../schemas/chat-message.schema';
import { cleanRoomCode, cleanText, isValidRoomCode } from '../../utils/sanitize';
import { PlayerRole } from '../../../../shared/events';

@Injectable()
export class ChatService {
  constructor(
    @InjectModel(ChatMessage.name)
    private readonly chatModel: Model<ChatMessageDocument>,
  ) {}

  async saveMessage(input: {
    roomCode: string;
    senderId?: Types.ObjectId;
    senderRole: PlayerRole;
    senderName: string;
    message: string;
    timestamp: Date;
  }): Promise<ChatMessageDocument> {
    const clean = cleanText(input.message, 240);
    return this.chatModel.create({
      roomCode: cleanRoomCode(input.roomCode),
      ...(input.senderId ? { senderId: input.senderId } : {}),
      senderRole: input.senderRole,
      senderName: cleanText(input.senderName, 16) || 'Soul',
      message: clean,
      timestamp: input.timestamp,
    });
  }

  async getHistory(roomCodeRaw: string, limit = 100) {
    const roomCode = cleanRoomCode(roomCodeRaw);
    if (!isValidRoomCode(roomCode)) throw new BadRequestException('Invalid room code.');
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 100));
    const rows = await this.chatModel
      .find({ roomCode })
      .sort({ timestamp: -1 })
      .limit(safeLimit)
      .lean();
    return rows.reverse();
  }
}
