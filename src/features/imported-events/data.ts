import 'server-only';

import { cacheLife } from 'next/cache';
import { cache } from 'react';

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
import { ApiError } from '@/lib/api/server';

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
  return page ? toImportedEventViews(page.items, serverEnv().KORO_PUBLIC_MEDIA_ORIGIN) : [];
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
 * Go ayrıntı için yayın etiketi göndermez. İptalden sonra eski afiş ve kayıt bağlantısı, saklama süresi
 * dolunca da iptal bilgisi kalmasın diye yalnız aynı isteğin metadata ve sayfa okumasını paylaşırız.
 * İptali yalnız Go'nun özel 404'ü bildirir (BE-279). Diğer 404'ler hiçbir bilgi vermez.
 */
export const loadImportedEvent = cache(
  async (id: string): Promise<ImportedEventView | 'cancelled' | null> => {
    const path = getGetImportedEventUrl(encodeURIComponent(id));
    try {
      const dto = await fetchPublic<ImportedEventDTO>(path, { missing: [] });
      return dto && toImportedEventView(dto, serverEnv().KORO_PUBLIC_MEDIA_ORIGIN);
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 404) throw err;
      return err.code === 'ingest.source_cancelled' ? 'cancelled' : null;
    }
  },
);
