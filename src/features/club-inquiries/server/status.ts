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

/** `mfaRequired`: özellik açık, ama okurun rolü iki adımlı doğrulama istiyor ve bu oturumda yok (BE-304). */
type InquiryStatus = { open: boolean; mfaRequired: boolean };

const CLOSED: InquiryStatus = { open: false, mfaRequired: false };

/**
 * Kurumlar arası yazışma açık mı (WEB-189; BE-289 `getClubInquiryStatus`). Kapalıysa ya da okunamıyorsa `CLOSED`: hiçbir
 * giriş noktası çizilmez, sayfalar bulunamadı verir. İstek başına kurum için bir kez (React `cache`; kabuk ve sayfa
 * paylaşır); oturum düşmesi yine girişe yönlenir.
 */
const readStatus = cache(async (orgId: string): Promise<InquiryStatus> => {
  try {
    const status = await fetchMine<getClubInquiryStatusResponse>(getGetClubInquiryStatusUrl(orgId));
    return { open: status.enabled, mfaRequired: status.enabled && status.mfa_required === true };
  } catch (error) {
    unstable_rethrow(error);
    return CLOSED;
  }
});

/** Kurumun yazışması açık mı (bildirim bağlantısı; doğrulama eksikse uyarıyı açılan sayfa gösterir). */
export const readInquiriesOpen = async (orgId: string): Promise<boolean> =>
  (await readStatus(orgId)).open;

type Reader = Pick<OrgContext, 'orgId' | 'management'>;

/** Yönetim menüsü görünmeyen üyede (kulübün düz üyesi) sorulmaz: Go zaten 403 verir. */
const statusFor = async (ctx: Reader): Promise<InquiryStatus> =>
  ctx.management ? readStatus(ctx.orgId) : CLOSED;

export async function inquiriesOpen(ctx: Reader): Promise<boolean> {
  return (await statusFor(ctx)).open;
}

/**
 * Menünün yazışma bilgisi (WEB-203): açık mı ve kurumun yapacak işi olan talep sayısı (`attention_count`: şirkette
 * okunmamış, kulüpte okunmamış ya da yanıt bekleyen). Kapalıyken ve doğrulama eksikken (Go 403 verir; WEB-210) sayı sorulmaz; okunamayan sayı rozeti düşürür,
 * menüyü bozmaz.
 */
export async function inquiryMenu(ctx: Reader): Promise<{ open: boolean; attention: number }> {
  const { open, mfaRequired } = await statusFor(ctx);
  if (!open || mfaRequired) return { open, attention: 0 };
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

/**
 * Yazışma sayfalarının kapısı: kapalıyken adres yokmuş gibi davranır. `mfaRequired` dönerse sayfa hiçbir talep
 * okumadan doğrulama uyarısını çizer (WEB-210).
 */
export async function requireInquiries(ctx: Reader): Promise<{ mfaRequired: boolean }> {
  const { open, mfaRequired } = await statusFor(ctx);
  if (!open) notFound();
  return { mfaRequired };
}
