import { STATUS_PARAM } from '@/features/org/list';
import { deliveryHref } from '@/features/purchases/delivery';
import type { HomeTodoDTO, RangeDTO } from '@/lib/api/generated/model';
import type { OrgPanelPaths } from '@/lib/routes';

import { COMPANY_TODOS } from '../insights/model';

/**
 * Üst çubuktaki bekleyenler (WEB-167; koro-design v1.2 `panel-parcalar.mjs` `bekleyenMenu`, `teslim/panel/NOTLAR.md`
 * "Bekleyenler üst çubukta"). Saf: Go'nun yanıtlarından menünün hâli. Sayı hesaplanmaz.
 *
 * Satırlar: ödeme bekleyen sipariş ve onay bekleyen teslim (`HomeSummary.todos`, tüm tarihler) + teslim bekleyen kalem
 * (`CompanyStats.sponsorship.awaiting_delivery`, özetin dönemi; WEB-163'ün ana sayfa kartındaki bağlantının yeni yeri).
 *
 * Go, şirketin iki işini aynı yetkiyle (`orders.order.list`) birlikte verir ya da hiç vermez. Bu yüzden:
 * - iki iş de yoksa (yetki yok, başka türün özeti) menü çizilmez (`gizli`);
 * - bilinen her sayı 0 ise "Bekleyen işin yok." (`bos`);
 * - bir iş eksik gelirse ya da istatistik okunamadıysa okunan satırlar gösterilir ama "yok" denmez (`eksik`).
 */
export const PENDING_KEYS = [...COMPANY_TODOS, 'deliveries_pending'] as const;
export type PendingKey = (typeof PENDING_KEYS)[number];

export type PendingRow = { key: PendingKey; count: number; more: boolean };

/**
 * Teslim bekleyen kalemler: sayı (Go'nun `awaiting_delivery`'si), `hata` (istatistik okunamadı) ya da `undefined`
 * (uygulanmaz: rol/yetki yok ya da alanı vermeyen eski sunucu).
 */
export type DeliveryPending = number | 'hata' | undefined;

export type PendingView =
  | { kind: 'gizli' }
  | { kind: 'bos' }
  | { kind: 'dolu'; rows: PendingRow[]; eksik: boolean }
  | { kind: 'eksik' };

export function pendingView(
  todos: readonly HomeTodoDTO[] | undefined,
  delivery?: DeliveryPending,
): PendingView {
  const known: PendingRow[] = COMPANY_TODOS.flatMap((key) => {
    const todo = todos?.find((item) => item.key === key);
    return todo ? [{ key, count: todo.count, more: todo.more }] : [];
  });
  if (known.length === 0) return { kind: 'gizli' };
  if (typeof delivery === 'number') {
    known.push({ key: 'deliveries_pending', count: delivery, more: false });
  }
  const eksik = known.length < COMPANY_TODOS.length || delivery === 'hata';
  const rows = known.filter((row) => row.count > 0);
  if (rows.length > 0) return { kind: 'dolu', rows, eksik };
  return eksik ? { kind: 'eksik' } : { kind: 'bos' };
}

/**
 * Satırların bağlantısı (WEB-163 filtreleri korunur): ödeme bekleyenler Siparişler'in "Ödeme bekleyen" sekmesine; onay
 * bekleyen teslimler tarihsiz teslim listesine (`deliveryHref(…, 'marked')`: bütün açık kalemler, Go'nun `todos`'u da
 * tarihsiz); teslim bekleyenler sayının döneminin listesine (`deliveryHref(…, 'pending', range)`: sayı ile liste
 * eşleşir).
 */
export function pendingHrefs(paths: OrgPanelPaths, range?: RangeDTO): Record<PendingKey, string> {
  return {
    orders_awaiting_payment: `${paths.company.orders}?${STATUS_PARAM}=awaiting_payment`,
    deliveries_to_confirm: deliveryHref(paths.company.orders, 'marked'),
    deliveries_pending: deliveryHref(paths.company.orders, 'pending', range),
  };
}
