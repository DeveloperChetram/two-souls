import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type CoupleSessionDocument = HydratedDocument<CoupleSession>;

@Schema({ collection: 'couple_sessions' })
export class CoupleSession {
  @Prop({ type: String, required: true, unique: true, lowercase: true, trim: true })
  roomCode!: string;

  @Prop({ type: [{ type: Types.ObjectId, ref: 'Player' }], default: [] })
  playerIds!: Types.ObjectId[];

  @Prop({ type: String, default: '' })
  maleName!: string;

  @Prop({ type: String, default: '' })
  femaleName!: string;

  @Prop({
    type: Object,
    default: () => ({ chatPersistence: true, musicBoxEnabled: true }),
  })
  preferences!: {
    chatPersistence: boolean;
    musicBoxEnabled: boolean;
  };

  @Prop({
    type: Object,
    default: () => ({
      heartsFound: 0,
      flowersTogether: 0,
      wishesMade: 0,
      photosTaken: 0,
      hugsCount: 0,
      kissesCount: 0,
      dancesCount: 0,
    }),
  })
  /** Known stats plus any stat declared in shared content (`stat` on actions). */
  stats!: Record<string, number> & {
    heartsFound: number;
    flowersTogether: number;
    wishesMade: number;
    photosTaken: number;
    hugsCount: number;
    kissesCount: number;
    dancesCount: number;
  };

  @Prop({ type: Date, default: Date.now })
  createdAt!: Date;

  @Prop({ type: Date, default: Date.now })
  lastTogetherAt!: Date;
}

export const CoupleSessionSchema = SchemaFactory.createForClass(CoupleSession);
