import { revalidateTag } from 'next/cache';

import { serverEnv } from '@/lib/env';
import {
  MAX_BODY_BYTES,
  revalidateBody,
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  verifySignature,
} from '@/lib/revalidate';

/**
 * Go'dan gelen yayın webhook'u: public içerik (kulüp, etkinlik, şirket) değişince ilgili cache tag'lerini
 * geçersiz kılar. Sözleşme ve imza: `src/lib/revalidate.ts`. Sır yalnız env'de (`KORO_REVALIDATE_SECRET`).
 * Yanıtlar RFC 9457 problem+json; sır, imza ya da gövde ayrıntısı yanıta/loga yazılmaz.
 */
function problem(status: number, code: string, title: string) {
  return Response.json(
    { type: `urn:koro:problem:${code}`, title, status, code },
    { status, headers: { 'Content-Type': 'application/problem+json', 'Cache-Control': 'no-store' } },
  );
}

export async function POST(request: Request): Promise<Response> {
  const secret = serverEnv().KORO_REVALIDATE_SECRET;
  if (!secret) return problem(503, 'unavailable', 'Revalidation is not configured');

  const length = Number(request.headers.get('content-length') ?? '0');
  if (length > MAX_BODY_BYTES) return problem(413, 'payload_too_large', 'Payload too large');
  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody) > MAX_BODY_BYTES) {
    return problem(413, 'payload_too_large', 'Payload too large');
  }

  const verdict = verifySignature(secret, {
    timestamp: request.headers.get(TIMESTAMP_HEADER),
    signature: request.headers.get(SIGNATURE_HEADER),
    rawBody,
  });
  if (!verdict.ok) return problem(401, 'unauthenticated', 'Invalid signature');

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return problem(400, 'bad_request', 'Body is not JSON');
  }
  const parsed = revalidateBody.safeParse(json);
  if (!parsed.success) return problem(422, 'validation_failed', 'Invalid tags');

  const tags = [...new Set(parsed.data.tags)];
  for (const tag of tags) revalidateTag(tag, 'max');
  return Response.json({ revalidated: tags.length }, { headers: { 'Cache-Control': 'no-store' } });
}
