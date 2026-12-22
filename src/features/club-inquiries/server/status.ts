import 'server-only';

import { notFound, unstable_rethrow } from 'next/navigation';
import { cache } from 'react';

import { fetchMine } from '@/features/me/server/fetch';
import type { OrgContext } from '@/features/org/server/context';
import {
  getGetClubInquiryCountsUrl,
  type getClubInquiryCountsResponse,
  getGetClubInquiryStatusUrl,
  type getClubInquiryStatusResponse,
} from '@/lib/api/generated/endpoints/messaging/messaging';

/**
 * Kurumlar arası yazışma açık mı (WEB-189; BE-289 `getClubInquiryStatus`). Kapalıysa ya da okunamıyorsa `false`: hiçbir
 * giriş noktası çizilmez, sayfalar bulunamadı verir. İstek başına kurum için bir kez (React `cache`; kabuk ve sayfa
 * paylaşır); oturum düşmesi yine girişe yönlenir.
 */
export const readInquiriesOpen = cache(async (orgId: string): Promise<boolean> => {
  try {
    const status = await fetchMine<getClubInquiryStatusResponse>(getGetClubInquiryStatusUrl(orgId));
    return status.enabled;
  } catch (error) {
    unstable_rethrow(error);
    return false;
  }
});

/** Yönetim menüsü görünmeyen üyede (kulübün düz üyesi) sorulmaz: Go zaten 403 verir. */
export async function inquiriesOpen(
  ctx: Pick<OrgContext, 'orgId' | 'management'>,
): Promise<boolean> {
  return ctx.management && (await readInquiriesOpen(ctx.orgId));
}

/**
 * Menünün yazışma bilgisi (WEB-203): açık mı ve kurumun yapacak işi olan talep sayısı (`attention_count`: şirkette
 * okunmamış, kulüpte okunmamış ya da yanıt bekleyen). Kapalıyken sayı sorulmaz; okunamayan sayı rozeti düşürür,
 * menüyü bozmaz.
 */
export async function inquiryMenu(
  ctx: Pick<OrgContext, 'orgId' | 'management'>,
): Promise<{ open: boolean; attention: number }> {
  if (!(await inquiriesOpen(ctx))) return { open: false, attention: 0 };
  try {
    const counts = await fetchMine<getClubInquiryCountsResponse>(
      getGetClubInquiryCountsUrl(ctx.orgId),
    );
    return { open: true, attention: counts.attention_count };
  } catch (error) {
    unstable_rethrow(error);
    return { open: true, attention: 0 };
  }
}

/** Yazışma sayfalarının kapısı: kapalıyken adres yokmuş gibi davranır. */
export async function requireInquiries(ctx: Pick<OrgContext, 'orgId' | 'management'>) {
  if (!(await inquiriesOpen(ctx))) notFound();
}
