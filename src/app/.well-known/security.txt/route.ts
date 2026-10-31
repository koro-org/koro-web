import { connection } from 'next/server';

import { serverEnv } from '@/lib/env';
import { buildSecurityTxt } from '@/lib/security-txt';

/**
 * `/.well-known/security.txt` (RFC 9116, WEB-045). Ortamdan istek anında üretilir (tek imaj, çok ortam);
 * `KORO_SECURITY_CONTACT` yoksa 404. Dil öneki ve CSP proxy'si bu yola uygulanmaz (`src/proxy.ts` matcher: noktalı yol).
 */
export async function GET(): Promise<Response> {
  await connection();
  const body = buildSecurityTxt(serverEnv(), new Date());
  if (!body) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
