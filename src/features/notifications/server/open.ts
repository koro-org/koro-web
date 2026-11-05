import 'server-only';

import { localePrefix } from '@/i18n/routing';
import { needsOrgKind, matchAppLink, webRouteOf } from '@/lib/app-links';
import { getGetMeUrl, type getMeResponse } from '@/lib/api/generated/endpoints/identity/identity';
import { okData } from '@/lib/api/http';
import { ApiError, serverFetch } from '@/lib/api/server';
import { LOGIN_PATH, NOTIFICATIONS_PATH, notificationOpenPath, safeNextPath } from '@/lib/routes';

import { orgKindLookup } from '../link';

/**
 * Org'lu uygulama yolunun oturumlu çözücüsü (WEB-061). Go'nun e-posta ve web push bağlantıları
 * (`/orgs/{org_id}[/…]`, BE-127/BE-144) yolda org türü taşımaz; proxy onları buraya gönderir
 * (`appLinkRedirect` → `/bildirim-ac/<yol>`). Çözüm bildirim listesiyle aynı tablodan (`webRouteOf` + `orgKindLookup`):
 *
 * - Yalnız katalogdaki org biçimleri (`needsOrgKind`; kimlikler UUID). Başka her şey → `/bildirimler`.
 * - Okurun o org'da üyeliği yoksa ya da türünün panelinde karşılığı yoksa → `/bildirimler`. Org'un var olup olmadığı
 *   hiç sorulmaz: üyelik dışı, var olmayan ve bilinmeyen yol aynı yanıtı alır (bilgi sızmaz).
 * - Oturum yok/geçersiz (Go 401) → giriş, dönüşte aynı çözücü (`?next=`, girişin `safeNextPath` kuralıyla).
 * - Go'ya başka bir hata → `/bildirimler` (o sayfa hatayı kendi gösterir).
 *
 * Hedef her zaman bu tablodan üretilmiş göreli yoldur (yine `safeNextPath`'ten geçer): yönlendirme aynı origin'de
 * kalır. Sorgu dizgesi kullanılmaz; yetki her panel okumasında Go'da.
 */
export async function resolveOrgLink(segments: readonly string[], locale: string): Promise<string> {
  const prefix = localePrefix(locale);
  const fallback = `${prefix}${NOTIFICATIONS_PATH}`;
  const path = `/${segments.join('/')}`;
  const match = matchAppLink(path);
  if (!match || !needsOrgKind(match)) return fallback;

  let me;
  try {
    me = okData(await serverFetch<getMeResponse>(getGetMeUrl()));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      const query = new URLSearchParams({ next: notificationOpenPath(path) });
      return `${prefix}${LOGIN_PATH}?${query}`;
    }
    return fallback;
  }

  const href = webRouteOf(match, {
    orgKind: orgKindLookup(me.memberships),
    platformRoles: me.platform_roles,
  });
  return href ? `${prefix}${safeNextPath(href, NOTIFICATIONS_PATH)}` : fallback;
}
