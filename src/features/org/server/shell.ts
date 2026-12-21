import 'server-only';

import { unstable_rethrow } from 'next/navigation';
import { cache } from 'react';

import { fetchMine } from '@/features/me/server/fetch';
import {
  getListOrgOfferingsUrl,
  type listOrgOfferingsResponse,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import {
  getListMyMembershipsUrl,
  type listMyMembershipsResponse,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import {
  getListOrgPayeesUrl,
  type listOrgPayeesResponse,
} from '@/lib/api/generated/endpoints/parties/parties';
import { listMyMembershipsQueryLimitMax } from '@/lib/api/generated/zod/orgs/orgs.zod';
import type { MyMembershipDTO } from '@/lib/api/generated/model';

import { commerceOpen } from '../nav';
import type { OrgContext } from './context';

/**
 * Kurum kabuğunun ikincil okumaları (WEB-096). Kabuk bunlar yüzünden düşmez: okunamayan veri yalnız o parçayı
 * eksiltir (oturum düşmesi → giriş yönlendirmesi yine fırlar). Kişisel veri önbelleğe girmez (`fetchMine`, no-store).
 */
async function quietly<T>(read: () => Promise<T>): Promise<T | undefined> {
  try {
    return await read();
  } catch (error) {
    unstable_rethrow(error);
    return undefined;
  }
}

/**
 * Kurum seçicinin listesi: oturumdaki kullanıcının etkin üyelikleri (ilk sayfa; seçici sayfasıyla aynı okuma).
 * `failed`: liste okunamadı; seçici bunu "hiç kurum yok"tan ayırır ve yeniden denemeyi sunar (WEB-178, K12).
 */
export async function loadSwitcherMemberships(): Promise<{
  items: readonly MyMembershipDTO[];
  more: boolean;
  failed: boolean;
}> {
  const page = await quietly(() =>
    fetchMine<listMyMembershipsResponse>(
      getListMyMembershipsUrl({ status: 'active', limit: listMyMembershipsQueryLimitMax }),
    ),
  );
  return { items: page?.items ?? [], more: Boolean(page?.next_cursor), failed: !page };
}

/**
 * Satıcının ticareti açık mı (Q-91 ipucu, `commerceOpen`): paket (taslak dahil) ya da alacaklı var mı. Yalnız satıcı
 * panelinde (kulüp, üniversite) ve yönetim menüsü görünürken okunur; okunamayan liste ticareti kapatmaz. Kabuk ve kulüp
 * ana sayfası aynı istekte bir kez okur (`cache`; `loadOrgContext` aynı nesneyi döndürür).
 */
export const loadCommerceOpen = cache(async (ctx: OrgContext): Promise<boolean> => {
  if (ctx.kind === 'company' || !ctx.management) return true;
  const [offerings, payees] = await Promise.all([
    quietly(() =>
      fetchMine<listOrgOfferingsResponse>(getListOrgOfferingsUrl(ctx.orgId, { limit: 1 })),
    ),
    quietly(() => fetchMine<listOrgPayeesResponse>(getListOrgPayeesUrl(ctx.orgId))),
  ]);
  return commerceOpen(offerings?.items, payees?.items);
});
