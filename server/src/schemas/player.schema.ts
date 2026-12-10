import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type PlayerDocument = HydratedDocument<Player>;

@Schema({ collection: 'players' })
export class Player {
  @Prop({ type: String, required: true, trim: true, maxlength: 16 })
  name!: string;

  @Prop({ type: String, required: true, enum: ['male', 'female'] })
  role!: 'male' | 'female';

  @Prop({ type: String, default: 'default' })
  avatar!: string;

  @Prop({ type: String, index: true, default: '', select: false })
  clientId!: string;

  @Prop({ type: String, index: true, default: '' })
  roomCode!: string;

  @Prop({
    type: Object,
    default: () => ({ sound: true, music: true }),
  })
  preferences!: {
    sound: boolean;
    music: boolean;
  };

  @Prop({ type: Date, default: Date.now })
  createdAt!: Date;

  @Prop({ type: Date, default: Date.now })
  lastSeen!: Date;
}

export const PlayerSchema = SchemaFactory.createForClass(Player);
PlayerSchema.index({ roomCode: 1, role: 1 }, { unique: true, sparse: true });
PlayerSchema.index({ clientId: 1, lastSeen: -1 });
