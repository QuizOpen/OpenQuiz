import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** Zufälliges, URL-sicheres Token (256 Bit). */
export const newToken = (): string => randomBytes(32).toString('base64url');

export const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

/** 6-stelliger Code, führende Nullen bleiben erhalten. */
export const newCode = (): string => String(randomInt(0, 1_000_000)).padStart(6, '0');

/**
 * Hash des Codes. Ein reiner Hash von sechs Ziffern wäre bei einem Datenbank-Leak
 * sofort umkehrbar, deshalb mit Geheimnis und Token-ID als Salz.
 */
export const hashCode = (secret: string, tokenId: string, code: string): string =>
  createHmac('sha256', secret).update(`${tokenId}:${code}`).digest('hex');

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
