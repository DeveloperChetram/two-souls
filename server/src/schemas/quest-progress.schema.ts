import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type QuestProgressDocument = HydratedDocument<QuestProgress>;

export interface CompletedQuestItem {
  questId: string;
  title: string;
  completedAt: Date;
}

export interface ActiveQuestItem {
  questId: string;
  title: string;
  description: string;
  progress: number;
  target: number;
}

@Schema({ collection: 'quest_progress' })
export class QuestProgress {
  @Prop({ type: Types.ObjectId, ref: 'Player', required: false, index: true })
  playerId?: Types.ObjectId;

  @Prop({ type: String, required: true, unique: true, lowercase: true, trim: true })
  roomCode!: string;

  @Prop({
    type: [
      {
        questId: { type: String, required: true },
        title: { type: String, required: true },
        completedAt: { type: Date, default: Date.now },
      },
    ],
    default: [],
  })
  completedQuests!: CompletedQuestItem[];

  @Prop({
    type: [
      {
        questId: { type: String, required: true },
        title: { type: String, required: true },
        description: { type: String, required: true },
        progress: { type: Number, default: 0 },
        target: { type: Number, default: 1 },
      },
    ],
    default: [],
  })
  activeQuests!: ActiveQuestItem[];
}

export const QuestProgressSchema = SchemaFactory.createForClass(QuestProgress);
