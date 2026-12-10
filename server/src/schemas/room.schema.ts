import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type RoomDocument = HydratedDocument<Room>;

export interface RoomPlayerMeta {
  role: 'male' | 'female';
  name: string;
  clientId: string;
  online: boolean;
  lastSeen: Date;
}

export interface RoomWorldState {
  carved: { a: string; b: string } | null;
  foundHearts: number[];
  visitedPlaces: string[];
  stats: {
    picked: number;
    together: number;
    wishes: number;
    hearts: number;
  };
}

@Schema({ collection: 'rooms' })
export class Room {
  @Prop({ type: String, required: true, unique: true, lowercase: true, trim: true })
  roomCode!: string;

  @Prop({
    type: [
      {
        role: { type: String, enum: ['male', 'female'], required: true },
        name: { type: String, required: true },
        clientId: { type: String, default: '', select: false },
        online: { type: Boolean, default: false },
        lastSeen: { type: Date, default: Date.now },
      },
    ],
    default: [],
  })
  players!: RoomPlayerMeta[];

  @Prop({ type: String, enum: ['waiting', 'active', 'empty'], default: 'waiting' })
  status!: 'waiting' | 'active' | 'empty';

  @Prop({
    type: Object,
    default: () => ({ chatPersistence: true, maxPlayers: 2 }),
  })
  config!: {
    chatPersistence: boolean;
    maxPlayers: number;
  };

  @Prop({
    type: Object,
    default: () => ({
      carved: null,
      foundHearts: [],
      visitedPlaces: [],
      stats: { picked: 0, together: 0, wishes: 0, hearts: 0 },
    }),
  })
  worldState!: RoomWorldState;

  @Prop({ type: Date, default: Date.now })
  createdAt!: Date;

  @Prop({ type: Date, default: Date.now, index: true })
  lastActivity!: Date;
}

export const RoomSchema = SchemaFactory.createForClass(Room);
