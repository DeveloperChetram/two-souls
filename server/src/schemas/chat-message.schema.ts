import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ChatMessageDocument = HydratedDocument<ChatMessage>;

@Schema({ collection: 'chat_messages' })
export class ChatMessage {
  @Prop({ type: String, required: true, lowercase: true, trim: true })
  roomCode!: string;

  @Prop({ type: Types.ObjectId, ref: 'Player', required: false })
  senderId?: Types.ObjectId;

  @Prop({ type: String, required: true, enum: ['male', 'female'] })
  senderRole!: 'male' | 'female';

  @Prop({ type: String, required: true, maxlength: 16 })
  senderName!: string;

  @Prop({ type: String, required: true, maxlength: 240 })
  message!: string;

  @Prop({ type: Date, default: Date.now })
  timestamp!: Date;
}

export const ChatMessageSchema = SchemaFactory.createForClass(ChatMessage);
ChatMessageSchema.index({ roomCode: 1, timestamp: -1 });
