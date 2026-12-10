import { createHash, randomBytes, timingSafeEqual } from 'crypto';

export function generateReconnectToken(): string {
  return randomBytes(32).toString('hex');
}

export function hashReconnectToken(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

export function verifyReconnectToken(
  provided: unknown,
  expectedHash: Buffer | null | undefined,
): boolean {
  if (typeof provided !== 'string' || !expectedHash || expectedHash.length !== 32) {
    return false;
  }
  if (provided.length < 32 || provided.length > 128) {
    return false;
  }
  const actualHash = hashReconnectToken(provided);
  return timingSafeEqual(actualHash, expectedHash);
}

export function extractReconnectToken(
  headers: Record<string, string | string[] | undefined> | undefined,
): string {
  if (!headers) return '';
  const auth = headers.authorization;
  if (typeof auth === 'string') {
    const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (m) return m[1].trim();
  }
  const custom = headers['x-reconnect-token'];
  if (typeof custom === 'string') return custom.trim();
  return '';
}

export function generateSecureRoomCode(): string {
  const hex = randomBytes(8).toString('hex');
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
}
