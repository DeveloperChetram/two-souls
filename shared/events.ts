export const WS_EVENTS = {
  JOIN_ROOM: 'JOIN_ROOM',
  ROOM_JOINED: 'ROOM_JOINED',
  PLAYER_JOINED: 'PLAYER_JOINED',
  PLAYER_LEFT: 'PLAYER_LEFT',
  PLAYER_DISCONNECTED: 'PLAYER_DISCONNECTED',
  PLAYER_MOVE: 'PLAYER_MOVE',
  PLAYER_EMOTE: 'PLAYER_EMOTE',
  PLAYER_ACTION: 'PLAYER_ACTION',
  CHAT_MESSAGE: 'CHAT_MESSAGE',
  TYPING_STATUS: 'TYPING_STATUS',
  GAME_STATE: 'GAME_STATE',
  ROOM_FULL: 'ROOM_FULL',
  ROLE_TAKEN: 'ROLE_TAKEN',
  ERROR: 'ERROR',
  PING: 'PING',
  PONG: 'PONG',
} as const;

export type WsEventType = (typeof WS_EVENTS)[keyof typeof WS_EVENTS];

export const RELAY_EVENTS = new Set<string>([
  WS_EVENTS.PLAYER_MOVE,
  WS_EVENTS.PLAYER_EMOTE,
  WS_EVENTS.PLAYER_ACTION,
  WS_EVENTS.CHAT_MESSAGE,
  WS_EVENTS.TYPING_STATUS,
  WS_EVENTS.GAME_STATE,
]);

export type PlayerRole = 'male' | 'female';
export type Direction = 'up' | 'down' | 'left' | 'right';
export type Pose = 'sit' | 'dance' | 'wave' | 'cry' | 'laugh' | 'hug' | 'kiss';

export interface WsEnvelope<T = Record<string, unknown>> {
  type: WsEventType | string;
  room?: string;
  from?: PlayerRole;
  data?: T;
}
