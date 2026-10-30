import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

/**
 * Go → Next yayın webhook'u sözleşmesi (POST /api/revalidate; yalnız iç ağdan: Traefik `/api/*`'ı Go'ya
 * yönlendirdiği için bu yol dışarıdan erişilemez, imza yine de zorunlu — derinlemesine savunma).
 *
 *   X-Koro-Timestamp: <unix saniye>
 *   X-Koro-Signature: sha256=<hex(HMAC-SHA256(KORO_REVALIDATE_SECRET, "<timestamp>.<ham gövde>"))>
 *   Gövde: {"tags": ["club:<slug>", "company:<slug>", "event:<slug>", "post:<post_id>", "sitemap"]}
 *
 * Etiket adları `src/lib/cache-tags.ts`'te (Go göndericisi: koro-backend `internal/platform/webcache`, BE-106;
 * yalnız `koro worker` gönderir, sır `KORO_REVALIDATE_SECRET[_FILE]` iki tarafta aynı).
 * Zaman toleransı ±5 dk (yeniden oynatma penceresi). İmza sabit zamanlı karşılaştırılır.
 */
export const SIGNATURE_HEADER = 'x-koro-signature';
export const TIMESTAMP_HEADER = 'x-koro-timestamp';
export const TOLERANCE_SECONDS = 300;
export const MAX_BODY_BYTES = 16 * 1024;

export const revalidateBody = z.strictObject({
  tags: z
    .array(z.string().regex(/^[a-z0-9][a-z0-9:_./-]{0,127}$/))
    .min(1)
    .max(64),
});

export function sign(secret: string, timestamp: string, rawBody: string): string {
  return `sha256=${createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')}`;
}

export type VerifyResult = { ok: true } | { ok: false; reason: 'missing' | 'stale' | 'mismatch' };

export function verifySignature(
  secret: string,
  {
    timestamp,
    signature,
    rawBody,
  }: { timestamp: string | null; signature: string | null; rawBody: string },
  nowSeconds = Math.floor(Date.now() / 1000),
): VerifyResult {
  if (!timestamp || !signature || !/^\d{1,12}$/.test(timestamp))
    return { ok: false, reason: 'missing' };
  if (Math.abs(nowSeconds - Number(timestamp)) > TOLERANCE_SECONDS)
    return { ok: false, reason: 'stale' };
  const expected = Buffer.from(sign(secret, timestamp, rawBody));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return { ok: false, reason: 'mismatch' };
  }
  return { ok: true };
}
