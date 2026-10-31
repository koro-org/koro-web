import 'server-only';

import {
  getGetUnsubscribeLinkUrl,
  type getUnsubscribeLinkResponse,
} from '@/lib/api/generated/endpoints/consent/consent';
import type { UnsubscribeLinkDTOPurposeCode } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { anonymousFetch, ApiError } from '@/lib/api/server';

import { isUnsubscribeToken } from '../token';

export type UnsubscribeLinkState =
  | { state: 'ready'; purpose: UnsubscribeLinkDTOPurposeCode }
  | { state: 'invalid' }
  | { state: 'unavailable' };

/**
 * Abonelikten çıkma sayfasının verisi (`getUnsubscribeLink`; Go'da yan etkisiz, çünkü posta tarayıcıları bağlantıyı
 * GET ile açar): yalnız bağlantının amacı; alıcı ve rıza durumu sözleşmede de yok. Biçim dışı belirteç Go'ya gitmez.
 * Go'nun 4xx'i (422 `consent.invalid_unsubscribe_link`: bozuk, değiştirilmiş, süresi dolmuş, hepsi aynı) → `invalid`;
 * hız sınırı, 5xx, ağ hatası → `unavailable` (yeniden denenebilir). Hata fırlatılmaz ve loglanmaz (belirteç yolda).
 */
export async function loadUnsubscribeLink(token: string): Promise<UnsubscribeLinkState> {
  if (!isUnsubscribeToken(token)) return { state: 'invalid' };
  try {
    const response = await anonymousFetch<getUnsubscribeLinkResponse>(
      getGetUnsubscribeLinkUrl(token),
    );
    return { state: 'ready', purpose: okData(response).purpose_code };
  } catch (error) {
    const rejected = error instanceof ApiError && error.status < 500 && error.status !== 429;
    return { state: rejected ? 'invalid' : 'unavailable' };
  }
}
