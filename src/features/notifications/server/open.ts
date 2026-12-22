import 'server-only';

import { loginOrSessionCheck } from '@/features/auth/server/session-check';
import { localePrefix } from '@/i18n/routing';
import {
  adminOrgRouteOf,
  type AppLinkMatch,
  matchAppLink,
  needsOrgKind,
  readsOrgAsAdmin,
  webRouteOf,
} from '@/lib/app-links';
import { getGetMeUrl, type getMeResponse } from '@/lib/api/generated/endpoints/identity/identity';
import { getGetOrgUrl, type getOrgResponse } from '@/lib/api/generated/endpoints/orgs/orgs';
import type { MeDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { ApiError, serverFetch } from '@/lib/api/server';
import { NOTIFICATIONS_PATH, notificationOpenPath, safeNextPath } from '@/lib/routes';

import { orgKindLookup } from '../link';

/**
 * Org'lu uygulama yolunun oturumlu çözücüsü (WEB-061). Go'nun e-posta ve web push bağlantıları
 * (`/orgs/{org_id}[/…]`, BE-127/BE-144) yolda org türü taşımaz; proxy onları buraya gönderir
 * (`appLinkRedirect` → `/bildirim-ac/<yol>`). Çözüm bildirim listesiyle aynı tablodan (`webRouteOf` + `orgKindLookup`):
 *
 * - Yalnız katalogdaki org biçimleri (`needsOrgKind`; kimlikler UUID). Başka her şey → `/bildirimler`.
 * - Okurun o org'da üyeliği yoksa ya da türünün panelinde karşılığı yoksa → `/bildirimler`. Org'un var olup olmadığı
 *   hiç sorulmaz: üyelik dışı, var olmayan ve bilinmeyen yol aynı yanıtı alır (bilgi sızmaz).
 * - Oturum yok/geçersiz (Go 401) → önce oturum denetimi (`loginOrSessionCheck`, WEB-215): çerez o sırada yenilendiyse
 *   aynı çözücüye dönülür. Oturum kapalıysa giriş, dönüşte aynı çözücü (`?next=`, girişin `safeNextPath` kuralıyla).
 * - Go'ya başka bir hata → `/bildirimler` (o sayfa hatayı kendi gösterir).
 * - Platform ekibi (WEB-065; `getMe.platform_roles`, yönetimin kuruluş ekranı ipucu `orgList`) üye olmadığı org'un
 *   bağlantısında yönetim karşılığına gider (`adminOrgRouteOf`): tür, yönetimin kuruluş sayfasının okuduğu uçtan
 *   (`getOrg`; platform ekibi inceleme bekleyen/kapalı org'u da görür). Bu okuma **yalnız** platform ekibinde yapılır:
 *   rolsüz okurun yolu ve var/yok gizliliği değişmez. Go'nun o okumaya hatası (404 dahil; 401 yukarıdaki gibi) →
 *   `/bildirimler`.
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

  try {
    const me = okData(await serverFetch<getMeResponse>(getGetMeUrl()));
    const href =
      webRouteOf(match, {
        orgKind: orgKindLookup(me.memberships),
        platformRoles: me.platform_roles,
      }) ?? (await adminTarget(match, me));
    return href ? `${prefix}${safeNextPath(href, NOTIFICATIONS_PATH)}` : fallback;
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) return fallback;
    return `${prefix}${await loginOrSessionCheck(notificationOpenPath(path))}`;
  }
}

/** Üye olunmayan org'un yönetim karşılığı (yalnız platform ekibi; tür yönetimin okuduğu `getOrg`'dan). */
async function adminTarget(match: AppLinkMatch, me: MeDTO): Promise<string | undefined> {
  const orgId = match.params.org_id;
  if (!orgId || me.memberships.some((m) => m.org_id === orgId)) return undefined;
  if (!readsOrgAsAdmin(me.platform_roles)) return undefined;
  const org = okData(await serverFetch<getOrgResponse>(getGetOrgUrl(orgId)));
  return adminOrgRouteOf(match, org.kind, me.platform_roles);
}
