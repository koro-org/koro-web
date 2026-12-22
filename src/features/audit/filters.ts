import { AUDIT_ACTION_RULE } from '@/lib/api/generated/contract-rules';
import type { QueryOrgInputBody } from '@/lib/api/generated/model';

import type { SearchParams } from '@/features/org/list';

/**
 * Org denetim kaydı süzgeci (WEB-014; WEB-011'de kulüp paneliyle ortak; `queryOrgAuditEvents`, saf, birim testli). Go zaman aralığını zorunlu ister
 * (`occurred_from`/`occurred_to`; tarih = Europe/Istanbul günü, bitiş dahil; en çok 366 gün). Süzgeç değerleri kişisel
 * veri değildir (tarih, eylem adı) ve URL'de taşınır; kişi kimliği (`actor_user_id`) URL'ye konmaz, süzgeç olarak
 * sunulmaz. Geçersiz değer yok sayılır, varsayılan son 30 gündür. Go'ya istek `POST …/audit-events/search` gövdesiyle
 * (BE-128; `orgAuditSearch`): sayfanın süzgeci adreste kalır, Go'ya giden ölçüt ve imleç istek dizgisinde değil.
 */
export const FROM_PARAM = 'baslangic';
export const TO_PARAM = 'bitis';
export const ACTION_PARAM = 'islem';

export const AUDIT_DEFAULT_DAYS = 30;
/** Go `maxListRange`: bitiş günü − başlangıç günü en çok 366 (bitiş o günün sonu, Go `+24h` payı). */
export const AUDIT_MAX_DAYS = 366;
export const AUDIT_TIME_ZONE = 'Europe/Istanbul';

/** Sözleşmenin eylem adı kuralı; üretilmiş zod dosyasından alınmaz: süzgeç panel kabuğuyla iner (WEB-218). */
const ACTION = new RegExp(AUDIT_ACTION_RULE.pattern);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

function one(search: SearchParams, name: string): string | undefined {
  const raw = search[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value?.trim() || undefined;
}

/** `YYYY-MM-DD` gerçek bir takvim günüyse gün sayısı (UTC gece yarısı), değilse `undefined`. */
export function dayNumber(value: string | undefined): number | undefined {
  if (!value || !DATE.test(value)) return undefined;
  const ms = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== value) return undefined;
  return ms / DAY_MS;
}

/** Gün sayısı → `YYYY-MM-DD` (`dayNumber`'ın tersi). */
export const dayString = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** `now` anında Istanbul'daki gün (`YYYY-MM-DD`). */
export function todayIn(now: Date, timeZone = AUDIT_TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export type AuditFilter = {
  from: string;
  to: string;
  action?: string;
  /** Kullanıcının verdiği aralık geçersizdi (biçim, ters sıra, 366 günden uzun): varsayılan kullanıldı. */
  invalid: boolean;
};

export function auditFilter(search: SearchParams, today: string): AuditFilter {
  const rawFrom = one(search, FROM_PARAM);
  const rawTo = one(search, TO_PARAM);
  const rawAction = one(search, ACTION_PARAM);
  const action =
    rawAction && rawAction.length <= AUDIT_ACTION_RULE.max && ACTION.test(rawAction)
      ? rawAction
      : undefined;
  const end = dayNumber(today)!;
  const fallback = { from: dayString(end - (AUDIT_DEFAULT_DAYS - 1)), to: today };
  if (!rawFrom && !rawTo) return { ...fallback, action, invalid: Boolean(rawAction && !action) };
  const from = dayNumber(rawFrom);
  const to = rawTo ? dayNumber(rawTo) : end;
  const ok = from !== undefined && to !== undefined && from <= to && to - from <= AUDIT_MAX_DAYS;
  if (!ok) return { ...fallback, action, invalid: true };
  return {
    from: dayString(from),
    to: dayString(to),
    action,
    invalid: Boolean(rawAction && !action),
  };
}

/** Org denetim aramasının ölçütleri (sayfa süzgecinden; sunucu ilk sayfası ve istemci devamı aynı gövdeyi kurar). */
export type AuditQuery = { from: string; to: string; action?: string };

/** `queryOrgAuditEvents` gövdesi: ölçütler + `limit` (+ devamda `cursor`). */
export function orgAuditSearch(
  query: AuditQuery,
  limit: number,
  cursor?: string,
): QueryOrgInputBody {
  return {
    occurred_from: query.from,
    occurred_to: query.to,
    ...(query.action ? { action: query.action } : {}),
    limit,
    ...(cursor ? { cursor } : {}),
  };
}
