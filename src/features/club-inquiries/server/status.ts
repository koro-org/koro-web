import 'server-only';

import { notFound, unstable_rethrow } from 'next/navigation';
import { cache } from 'react';

import { fetchMine } from '@/features/me/server/fetch';
import type { OrgContext } from '@/features/org/server/context';
import {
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

/** Yazışma sayfalarının kapısı: kapalıyken adres yokmuş gibi davranır. */
export async function requireInquiries(ctx: Pick<OrgContext, 'orgId' | 'management'>) {
  if (!(await inquiriesOpen(ctx))) notFound();
}
