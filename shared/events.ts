export const WS_EVENTS = {
  JOIN_ROOM: 'JOIN_ROOM',
  ROOM_JOINED: 'ROOM_JOINED',
  PLAYER_JOINED: 'PLAYER_JOINED',
  PLAYER_LEFT: 'PLAYER_LEFT',
  PLAYER_DISCONNECTED: 'PLAYER_DISCONNECTED',
  PLAYER_MOVE: 'PLAYER_MOVE',
  PLAYER_EMOTE: 'PLAYER_EMOTE',
  PLAYER_ACTION: 'PLAYER_ACTION',
  /** Client -> server: ask the partner for a couple action. Server -> partner: the request. */
  COUPLE_REQUEST: 'COUPLE_REQUEST',
  /** Client -> server: accept / decline a pending request. */
  COUPLE_RESPONSE: 'COUPLE_RESPONSE',
  /** Server -> requester: the partner declined, or the request expired / was withdrawn. */
  COUPLE_DECLINED: 'COUPLE_DECLINED',
  /** Server -> both: the couple action starts, with the anchor computed by the server. */
  COUPLE_START: 'COUPLE_START',
  /** Client -> server: stop the running action or withdraw a request. */
  COUPLE_CANCEL: 'COUPLE_CANCEL',
  /** Server -> both: the running couple action ended. */
  COUPLE_END: 'COUPLE_END',
  /**
   * Insisting on a pending request. Client -> server: { id, push: 1 } from the one who
   * asked (another tap), { id, push: -1 } from the partner (pushing back).
   * Server -> both: { id, effort } (0..1); at 1 the action starts.
   */
  COUPLE_EFFORT: 'COUPLE_EFFORT',
  /** Client -> server: { insistIntimate }: may the partner insist on intimate actions. */
  COUPLE_PREFS: 'COUPLE_PREFS',
  /** Server -> client: the world events running now ({ active: ActiveWorldEvent[], started }). */
  WORLD_EVENT_STATE: 'WORLD_EVENT_STATE',
  /** Server -> both: the room's day/night clock moved ({ offsetMs, reason }). */
  WORLD_CLOCK: 'WORLD_CLOCK',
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
export type { Direction, Pose } from './content/poses';

export interface WsEnvelope<T = Record<string, unknown>> {
  type: WsEventType | string;
  room?: string;
  from?: PlayerRole;
  data?: T;
}
