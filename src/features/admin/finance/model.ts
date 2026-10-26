import type { SearchParams } from '@/features/org/list';
import { isUuid } from '@/lib/ids';

/**
 * Finans yönetimi saf kuralları (WEB-017; birim testli). Tutar hesabı yok: bütün tutarlar Go'nun kuruş alanlarıdır,
 * gösterim `lib/money.ts`. Süzgeç parametreleri Türkçe; değerleri yalnız Go enum'u, kimlik (UUID) ya da `YYYY-MM-DD`
 * tarih (kişisel veri değil). Havale açıklaması, gönderici adı, unvan ve sipariş referansı aramaları adrese girmez:
 * bileşen belleğinde yapılır.
 */
export const ORDER_PARAM = 'siparis';
export const PAYMENT_PARAM = 'odeme';
export const PAYEE_PARAM = 'alacakli';
export const PAYOUT_PARAM = 'hakedis';
export const ORG_PARAM = 'kurulus';
export const RECORD_PARAM = 'kayit';
export const REF_TYPE_PARAM = 'kayit-turu';
export const FROM_PARAM = 'baslangic';
export const TO_PARAM = 'bitis';
export const FEATURE_PARAM = 'ozellik';

/** Tek değerli kimlik süzgeci: biçim dışıysa yok sayılır (API'ye gitmez). */
export function idParam(search: SearchParams, name: string): string | undefined {
  const raw = search[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && isUuid(value) ? value : undefined;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** `YYYY-MM-DD` tarih süzgeci (Go gün sınırını İstanbul saatiyle uygular); biçim dışıysa yok sayılır. */
export function dayParam(search: SearchParams, name: string): string | undefined {
  const raw = search[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && DAY.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined;
}

/**
 * Eşleştirme önerisinin uyumu (`match_confidence`, BE-081): Go'nun sözleşmedeki dört değeri (1 tam, 0,7 eksik,
 * 0,5 fazla ödeme → iade açılır, 0 sipariş ödeme beklemiyor). **Yalnız gösterimdir:** öneri seçilmez, sıralanmaz,
 * eşleştirme kendiliğinden yapılmaz; finans yöneticisi siparişin referans kodunu kendisi yazar. Bilinmeyen değer
 * `unknown` (ham sayı gösterilir).
 */
export type ConfidenceKey = 'exact' | 'partial' | 'overpayment' | 'notDue' | 'unknown';

export function confidenceKey(value: number): ConfidenceKey {
  if (value === 1) return 'exact';
  if (value === 0.7) return 'partial';
  if (value === 0.5) return 'overpayment';
  if (value === 0) return 'notDue';
  return 'unknown';
}

/**
 * Erken EFT (BE-092, T-298): hakediş ödemesinin bankadan çıkış zamanı (`paid_at`) ikinci onaydan (`approved_at`)
 * önceyse dört göz tamamlanmadan para gönderilmiştir. Go kaydı kabul eder (defter bankayı izler) ama denetim kaydına
 * işaretler ve işaretleyen dışındaki bütün finans + platform yöneticilerine kapatılamaz güvenlik bildirimi gönderir.
 * Form bunu gönderimden önce uyarır; aynı yüklem (`paid_at < approved_at`).
 */
export function paidBeforeApproval(paidAt: string | undefined, approvedAt: string | undefined) {
  if (!paidAt || !approvedAt) return false;
  const paid = Date.parse(paidAt);
  const approved = Date.parse(approvedAt);
  return !Number.isNaN(paid) && !Number.isNaN(approved) && paid < approved;
}

/** Defter kaydının hangi sayfaya bağlandığı (`ref_type` → yönetim sayfası; elle düzeltmenin sayfası yok). */
export type LedgerRefKind = 'payment' | 'order' | 'payout' | 'refund' | 'manual';
