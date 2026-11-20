import {
  AdminListImportedEventsStatus,
  AdminListIngestSourcesEnabled,
  AdminListIngestSourcesKind,
} from '@/lib/api/generated/model';

/**
 * Otomatik toplama yönetiminin süzgeçleri (WEB-092; saf). Değerler Go'nun enum'ları, parametreler Türkçe
 * (`features/admin/list.ts` kalıbı); kişisel veri yok.
 */
export const SOURCE_KINDS = Object.values(AdminListIngestSourcesKind);
export const SOURCE_ENABLED = Object.values(AdminListIngestSourcesEnabled);
export const IMPORTED_STATUSES = Object.values(AdminListImportedEventsStatus);

/** Kaynak açık mı (`enabled=true|false`). */
export const ENABLED_PARAM = 'acik';
/** Kategori incelemesi bekleyen kulüpler (değer `1` → `needs_review=true`; `flagParam`). */
export const REVIEW_PARAM = 'inceleme';
/** Toplanan etkinliklerin kaynak süzgeci (`source_id`, UUID; kaynak ayrıntısından gelir). */
export const SOURCE_PARAM = 'kaynak';

/**
 * Kaynağın durum rozetleri (BE-210 Web notu): kapalıysa neden (`paused_reason`: admin, failures, claimed, robots),
 * art arda hata (`fail_count`), getirisiz başarılı koşu (`zero_yield_runs`), son hata. Sıra sabit; yalnız sıfır
 * olmayanlar.
 */
export type SourceBadge =
  | { key: 'enabled' | 'disabled' }
  | { key: 'paused'; reason: string }
  | { key: 'failures'; count: number }
  | { key: 'zeroYield'; count: number }
  | { key: 'lastError'; code: string };

export function sourceBadges(source: {
  enabled: boolean;
  paused_reason?: string;
  fail_count: number;
  zero_yield_runs: number;
  last_error?: string;
}): SourceBadge[] {
  const out: SourceBadge[] = [{ key: source.enabled ? 'enabled' : 'disabled' }];
  if (source.paused_reason) out.push({ key: 'paused', reason: source.paused_reason });
  if (source.fail_count > 0) out.push({ key: 'failures', count: source.fail_count });
  if (source.zero_yield_runs > 0) out.push({ key: 'zeroYield', count: source.zero_yield_runs });
  if (source.last_error) out.push({ key: 'lastError', code: source.last_error });
  return out;
}
