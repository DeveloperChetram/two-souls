import { ROOM_REGEX, VALID_ROLES } from '../../../shared/constants';
import { PlayerRole } from '../../../shared/events';

export function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function cleanName(value: unknown): string {
  return cleanText(value, 16);
}

export function cleanRoomCode(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase();
}

export function isValidRoomCode(roomCode: string): boolean {
  return ROOM_REGEX.test(roomCode);
}

export function isValidRole(role: unknown): role is PlayerRole {
  return typeof role === 'string' && VALID_ROLES.has(role);
}

export function cleanClientId(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
