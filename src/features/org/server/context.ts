import 'server-only';

import { getLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { cache } from 'react';

import { getCurrentUser } from '@/features/auth/server/current-user';
import { fetchMineVersioned } from '@/features/me/server/fetch';
import { redirect } from '@/i18n/navigation';
import { initLocale } from '@/i18n/server';
import { type getOrgResponse, getGetOrgUrl } from '@/lib/api/generated/endpoints/orgs/orgs';
import type { OrgPublicDTO } from '@/lib/api/generated/model';
import { isUuid } from '@/lib/ids';
import { isPanelKind, orgPanelPaths, type OrgPanelPaths, type PanelKind } from '@/lib/routes';

import { roleHint, showsManagement } from '../roles';

/**
 * Org paneli bağlamı (WEB-010; kulüp, şirket, üniversite panelleri ortak): yoldaki org kimliği → org (Go `getOrg`,
 * oturumla; askıdaki/incelemedeki/kapalı org yalnız üyelerine görünür, diğerleri 404) + oturumdaki kullanıcının o
 * org'daki rolü (`getMe.memberships`, menü ipucu). İstek başına bir kez (React `cache`; layout ve sayfa paylaşır,
 * "use cache" değil). Erişim kararı vermez: üye olmayan da paneli açar, her sayfanın okuması Go'da 403/404 alır.
 *
 * - Biçim dışı kimlik → 404 (API'ye gidilmez).
 * - Org başka türdeyse (şirketin kimliği `/kulup/…` altında) kendi paneline yönlendirilir; paneli olmayan tür 404.
 * - `etag`: `getOrg`'un ETag'i = `updateOrg`'un `If-Match`'i (profil formu).
 */
export type OrgContext = {
  orgId: string;
  kind: PanelKind;
  org: OrgPublicDTO;
  etag?: string;
  /** Oturumdaki kullanıcı (`getMe.user_id`; şirket sepetinin sahibi, WEB-030). */
  userId: string;
  /** Oturumdaki kullanıcının rolü (ipucu); üye değilse yok. */
  role?: string;
  /** Yönetim menüsü gösterilsin mi (ipucu; `showsManagement`). */
  management: boolean;
  /** MFA'lı hesap mı (yeniden doğrulama kanıtı türü; `reauthKind`). */
  mfaEnabled: boolean;
  /** Oturumdaki kullanıcı platform yöneticisi mi (ipucu: kulüp kapatma yalnız onda; 03 §5.2). */
  platformAdmin: boolean;
  paths: OrgPanelPaths;
};

export const loadOrgContext = cache(async (orgId: string, kind: PanelKind): Promise<OrgContext> => {
  if (!isUuid(orgId)) notFound();
  const [found, me] = await Promise.all([
    fetchMineVersioned<getOrgResponse>(getGetOrgUrl(orgId), { missing: [404] }),
    getCurrentUser(),
  ]);
  if (!found) notFound();
  const actual = found.data.kind;
  if (actual !== kind) {
    if (isPanelKind(actual)) {
      redirect({ href: orgPanelPaths(actual, orgId).home, locale: await getLocale() });
    }
    notFound();
  }
  const role = roleHint(me.memberships, orgId);
  return {
    orgId,
    kind,
    org: found.data,
    etag: found.etag,
    userId: me.user_id,
    role,
    management: showsManagement(kind, role),
    mfaEnabled: me.mfa_enabled,
    platformAdmin: me.platform_roles.includes('platform_admin'),
    paths: orgPanelPaths(kind, orgId),
  };
});

/** Org panel rotalarının parametreleri (`[locale]/(org)/<panel>/[org]/…`). */
export type OrgRouteParams<Extra extends Record<string, string> = Record<never, string>> = {
  params: Promise<{ locale: string; org: string } & Extra>;
};

/** Org paneli sayfa/layout başı: dil + bağlam (`loadOrgContext`). */
export async function openOrgPage(
  params: OrgRouteParams['params'],
  kind: PanelKind,
): Promise<OrgContext> {
  await initLocale(params);
  const { org } = await params;
  return loadOrgContext(org, kind);
}
