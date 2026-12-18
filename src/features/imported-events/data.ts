import 'server-only';

import { cacheLife } from 'next/cache';

import { fetchPublic, LIST_MISSING } from '@/features/public/fetch';
import { serverEnv } from '@/lib/env';
import {
  getGetImportedEventUrl,
  getListImportedEventsUrl,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type {
  ImportedEventDTO,
  ImportedEventList,
  ListImportedEventsParams,
} from '@/lib/api/generated/model';

import { isImportedEventEnded } from './time';
import { type ImportedEventView, toImportedEventView, toImportedEventViews } from './view';

export type ImportedEventQuery = Pick<
  ListImportedEventsParams,
  'university_id' | 'club_id' | 'from' | 'to'
>;

/** Kart bölümlerinde gösterilen en çok kayıt (üniversite/kulüp sayfası, etkinlik keşfi). */
export const IMPORTED_SECTION_LIMIT = 6;

/**
 * Yaklaşan toplanan etkinlikler (`listImportedEvents`, anonim). Go bunlar için yayın webhook'u göndermez: kısa ömür
 * (`minutes`). Kaldırma isteği kaydı Go'da anında gizler; önbellekteki kart en geç bir sonraki yenilemede düşer
 * (isteyen tarayıcıda kart hemen "gizlendi" olur).
 */
export async function loadImportedEvents(
  query: ImportedEventQuery,
  limit = IMPORTED_SECTION_LIMIT,
): Promise<ImportedEventView[]> {
  'use cache';
  cacheLife('minutes');
  const page = await fetchPublic<ImportedEventList>(getListImportedEventsUrl({ ...query, limit }), {
    missing: LIST_MISSING,
  });
  return page ? toImportedEventViews(page.items) : [];
}

/**
 * Kart bölümü için güvenli okuma: toplanan etkinlikler sayfanın ikincil içeriğidir, Go hatası (5xx, ağ) sayfayı
 * düşürmez, bölüm görünmez.
 */
export async function loadImportedEventsSection(
  query: ImportedEventQuery,
  limit?: number,
): Promise<ImportedEventView[]> {
  try {
    return await loadImportedEvents(query, limit);
  } catch {
    return [];
  }
}

/**
 * Ayrıntı (`getImportedEvent`): gizli, kaldırılmış ya da silinmiş kayıt Go'da 404 → `null`. Go yayın etiketi göndermez:
 * kaldırılan kayıt en geç `minutes` ömrüyle 404 olur. `ended` okuma anında hesaplanır, aynı ömürle tazelenir.
 */
export async function loadImportedEvent(id: string): Promise<ImportedEventView | null> {
  'use cache';
  cacheLife('minutes');
  const dto = await fetchPublic<ImportedEventDTO>(getGetImportedEventUrl(encodeURIComponent(id)));
  const event = dto && toImportedEventView(dto, serverEnv().KORO_PUBLIC_MEDIA_ORIGIN);
  if (!event) return null;
  return isImportedEventEnded(event, Date.now()) ? { ...event, ended: true } : event;
}
