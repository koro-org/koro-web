import { hasLocale } from 'next-intl';
import { connection } from 'next/server';

import { resolveSessionCheck } from '@/features/auth/server/session-check';
import { routing } from '@/i18n/routing';

const HEADERS = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };

/**
 * Oturum denetimi (WEB-208; kural `features/auth/server/session-check.ts`). Yanıt 307 + **göreli** `Location` (aynı
 * origin), önbelleğe alınmaz. Next istemcisinin isteğinde sayfaya dönülecekse düz metin gider: istemci sayfa verisi
 * olmayan yanıtın adresini tam sayfa açar, yönlendirme orada yapılır.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ locale: string }> },
): Promise<Response> {
  await connection();
  const { locale } = await params;
  const target = await resolveSessionCheck(
    request,
    hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
  );
  return target === null
    ? new Response('reload', { headers: { ...HEADERS, 'Content-Type': 'text/plain' } })
    : new Response(null, { status: 307, headers: { ...HEADERS, Location: target } });
}
