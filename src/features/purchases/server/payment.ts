import 'server-only';

import { fetchMine } from '@/features/me/server/fetch';
import {
  type getOrderPaymentInstructionsResponse,
  getGetOrderPaymentInstructionsUrl,
} from '@/lib/api/generated/endpoints/orders/orders';
import type { PaymentInstructionsDTO } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/server';

/**
 * Siparişin havale talimatı (`getOrderPaymentInstructions`; WEB-013), oturumla ve önbelleksiz (banka hesabı erişimi
 * Go'da denetlenir; Model C'de satıcı hesapları yalnız MFA'lı alıcı yöneticisine). Talimat verilemiyorsa (sipariş
 * ödeme beklemiyor, satıcının onaylı hesabı yok, Koro tahsilat hesabı yok: 409) neden kodu döner ve sayfa bunu
 * anlatır; 403/404 ve diğerleri sayfa kapısına (`guardOrgPage`) düşer.
 */
export type PaymentInstructionsRead =
  { ok: true; instructions: PaymentInstructionsDTO } | { ok: false; code?: string };

export async function readPaymentInstructions(orderId: string): Promise<PaymentInstructionsRead> {
  try {
    const instructions = await fetchMine<getOrderPaymentInstructionsResponse>(
      getGetOrderPaymentInstructionsUrl(orderId),
    );
    return { ok: true, instructions };
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) return { ok: false, code: error.code };
    throw error;
  }
}
