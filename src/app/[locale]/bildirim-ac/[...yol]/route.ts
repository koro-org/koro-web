import { hasLocale } from 'next-intl';
import { connection } from 'next/server';

import { resolveOrgLink } from '@/features/notifications/server/open';
import { routing } from '@/i18n/routing';

/**
 * Org'lu e-posta / web push bağlantısının çözücüsü (WEB-061; kural `features/notifications/server/open.ts`).
 * Giriş proxy'den: `/orgs/<org_id>/…` → `/bildirim-ac/orgs/<org_id>/…` (oturum cookie'si yoksa proxy önce girişe
 * gönderir). Yanıt her zaman 307 + **göreli** `Location` (aynı origin), önbelleğe alınmaz, gövde yok.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string; yol: string[] }> },
): Promise<Response> {
  await connection();
  const { locale, yol } = await params;
  const target = await resolveOrgLink(
    yol,
    hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
  );
  return new Response(null, {
    status: 307,
    headers: { Location: target, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
}
