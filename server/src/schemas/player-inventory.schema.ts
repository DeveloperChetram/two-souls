import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type PlayerInventoryDocument = HydratedDocument<PlayerInventory>;

@Schema({ collection: 'player_inventories' })
export class PlayerInventory {
  @Prop({ type: Types.ObjectId, ref: 'Player', required: true, index: true })
  playerId!: Types.ObjectId;

  @Prop({ type: String, required: true, lowercase: true, trim: true })
  roomCode!: string;

  @Prop({ type: String, required: true, enum: ['male', 'female'] })
  role!: 'male' | 'female';

  @Prop({
    type: [
      {
        itemId: { type: String, required: true },
        name: { type: String, required: true },
        category: { type: String, default: 'keepsake' },
        count: { type: Number, default: 1 },
      },
    ],
    default: [],
  })
  items!: Array<{
    itemId: string;
    name: string;
    category: string;
    count: number;
  }>;

  @Prop({ type: [String], default: [] })
  flowers!: string[];

  @Prop({
    type: Object,
    default: () => ({ given: 0, received: 0, history: [] }),
  })
  gifts!: {
    given: number;
    received: number;
    history: Array<{ kind: string; fromRole: string; at: Date }>;
  };

  @Prop({
    type: Object,
    default: () => ({ hearts: [], locations: [] }),
  })
  collectibles!: {
    hearts: number[];
    locations: string[];
  };
}

export const PlayerInventorySchema = SchemaFactory.createForClass(PlayerInventory);
PlayerInventorySchema.index({ roomCode: 1, role: 1 }, { unique: true });
