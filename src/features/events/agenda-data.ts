import 'server-only';

import { cacheLife } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { connection } from 'next/server';

import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { addDays, dayKey } from '@/components/koro/dates';
import { loadClubOrgIds } from '@/features/clubs/data';
import type { ImportedEventQuery } from '@/features/imported-events/data';
import { importedQueryOf } from '@/features/imported-events/filters';
import { toImportedEventViews } from '@/features/imported-events/view';
import { importedEventKart, koroEventKart, sortEventCards } from '@/features/public/event-cards';
import { fetchPublic, LIST_MISSING } from '@/features/public/fetch';
import { getListImportedEventsUrl } from '@/lib/api/generated/endpoints/ingest/ingest';
import type { ImportedEventList } from '@/lib/api/generated/model';
import { serverEnv } from '@/lib/env';

import { AGENDA_TIME_ZONE, type AgendaWindow, isUpcoming } from './agenda';
import { type EventListQuery, loadEventList } from './data';
import type { EventFilters } from './filters';

/**
 * İstek anı: keşif listesinin "bugün"ü ve pencere başlangıcı. Önce `connection()` (prerender'da saat okunmaz, sayfa
 * istek anında çizilir).
 */
export async function requestNow(): Promise<number> {
  await connection();
  return Date.now();
}

/** Uç başına sayfa boyu (sözleşmenin üst sınırı) ve pencere başına en çok sayfa (500 etkinlik/kaynak). */
const PAGE_LIMIT = 100;
const MAX_PAGES = 5;

type Page<T> = { items: T[]; nextCursor?: string };

/** Toplanan etkinliklerin bir sayfası (`listImportedEvents`, anonim; Go yayın etiketi göndermez → kısa ömür). */
async function loadImportedPage(
  query: ImportedEventQuery,
  cursor: string | undefined,
  limit: number,
): Promise<Page<EtkinlikKartiVerisi> | null> {
  'use cache';
  cacheLife('minutes');
  const page = await fetchPublic<ImportedEventList>(
    getListImportedEventsUrl({ ...query, limit, cursor }),
    { missing: LIST_MISSING },
  );
  if (!page) return null;
  return {
    items: toImportedEventViews(page.items, serverEnv().KORO_PUBLIC_MEDIA_ORIGIN)
      .filter((event) => !event.ended)
      .map((event) => importedEventKart(event)),
    nextCursor: page.next_cursor || undefined,
  };
}

/** İki uç da başlangıca göre sıralı. İlk sınır aşımında ya da vitrin dolunca okumayı durdur. */
async function collect(
  window: AgendaWindow,
  limit: number | undefined,
  load: (cursor?: string) => Promise<Page<EtkinlikKartiVerisi> | null>,
): Promise<EtkinlikKartiVerisi[] | null> {
  const items: EtkinlikKartiVerisi[] = [];
  let cursor: string | undefined;
  for (let n = 0; n < MAX_PAGES; n++) {
    const page = await load(cursor);
    if (!page) return n === 0 ? null : items;
    for (const event of page.items) {
      const start = dayKey(event.startsAt, AGENDA_TIME_ZONE);
      if (start > window.to) return items;
      if (window.from && start < window.from) continue;
      if (window.now !== undefined && !isUpcoming(event, window.now)) continue;
      items.push(event);
      if (items.length === limit) return items;
    }
    if (!page.nextCursor || page.nextCursor === cursor) break;
    cursor = page.nextCursor;
  }
  return items;
}

/**
 * Toplanan etkinlikler keşfin ikincil kaynağıdır: Go hatası (5xx, ağ, 4xx) listeyi düşürmez, yalnız o kaynak boş kalır
 * (`onError` bunu bildirir). Next'in iç sinyalleri yeniden fırlar.
 */
async function optional<T>(load: () => Promise<T>, fallback: T, onError?: () => void): Promise<T> {
  try {
    return await load();
  } catch (err) {
    unstable_rethrow(err);
    onError?.();
    return fallback;
  }
}

/** Filtrenin tarih aralığını verilen günlerle değiştirir (alan yoksa sınır yok). */
function withRange(filters: EventFilters, from?: string, to?: string): EventFilters {
  const { starts_from: _from, starts_to: _to, ...rest } = filters;
  return { ...rest, ...(from ? { starts_from: from } : {}), ...(to ? { starts_to: to } : {}) };
}

const koroQueryOf = (
  { club: _club, university_id, ...query }: EventFilters,
  orgIds: string[] | undefined,
): EventListQuery => ({
  ...query,
  ...(university_id ? { university_id: [university_id] } : {}),
  ...(orgIds ? { org_id: orgIds } : {}),
});

/**
 * Toplanan etkinliklerin bu listedeki durumu (WEB-181, R-008 E5): `included` okundu (boş olabilir); `excluded` süzgeç
 * toplanan etkinliğin bilmediği bir ölçüt taşıyor (arama, kategori, biçim, şehir, kulüp), kaynak sorulmadı;
 * `failed` kaynak okunamadı (5xx, ağ), liste yalnız Koro etkinlikleriyle açıldı.
 */
export type ImportedScope = 'included' | 'excluded' | 'failed';

export type EventAgenda = {
  events: EtkinlikKartiVerisi[];
  hasMore: boolean;
  imported: ImportedScope;
};

/**
 * Keşif listesinin penceresi (WEB-098): Koro etkinlikleri (`listEvents`, `starts_from`/`starts_to` gün olarak) ve
 * toplanan etkinlikler (`listImportedEvents`, `from`/`to` an olarak; yalnız üniversite ve tarih filtresiyle,
 * `importedQueryOf`) aynı gün aralığında okunur, kartlara eşlenir ve birleşir. Go `listEvents` bitenleri yalnız
 * iki tarih de yoksa eler. Bugünden başlayan pencerede bu varsayılan kullanılır, üst sınır sıralı okumada uygulanır.
 * `hasMore`: pencerenin ardında (kullanıcının bitişine kadar) iki kaynaktan birinde etkinlik var mı (tek
 * kayıtlık yoklama). `imported`: toplanan etkinliklerin bu okumaya girip girmediği (`ImportedScope`). Koro listesi okunamazsa (4xx) `null`: sayfa 404 olur (eski liste davranışı).
 *
 * Kulüp filtresi adı `listClubs` ile org kimliğine çevrilir; eşleşen kulüp yoksa Koro tarafı boş.
 */
export async function loadEventAgenda(
  filters: EventFilters,
  window: AgendaWindow,
  { probe = true, limit }: { probe?: boolean; limit?: number } = {},
): Promise<EventAgenda | null> {
  const orgIds = filters.club ? await loadClubOrgIds(filters.club) : undefined;
  const ranged = withRange(filters, window.from, window.to);
  const upcoming = window.now !== undefined && !window.from;
  const koro = koroQueryOf(upcoming ? withRange(filters) : ranged, orgIds);
  const imported = importedQueryOf(ranged);
  const skipKoro = orgIds?.length === 0;
  const pageSize = Math.min(limit ?? PAGE_LIMIT, PAGE_LIMIT);

  const importedState = { failed: false };
  const [koroCards, importedCards] = await Promise.all([
    skipKoro
      ? []
      : collect(window, limit, async (cursor) => {
          const page = await loadEventList(cursor, pageSize, koro);
          return (
            page && {
              items: page.items.map((event) => koroEventKart(event)),
              nextCursor: page.nextCursor,
            }
          );
        }),
    imported
      ? optional(
          () => collect(window, limit, (cursor) => loadImportedPage(imported, cursor, pageSize)),
          [],
          () => {
            importedState.failed = true;
          },
        )
      : [],
  ]);
  if (!koroCards) return null;
  const events = sortEventCards([...koroCards, ...(importedCards ?? [])]).slice(0, limit);
  const scope: ImportedScope = !imported
    ? 'excluded'
    : importedState.failed
      ? 'failed'
      : 'included';
  if (!probe || window.bounded) return { events, hasMore: false, imported: scope };
  return {
    events,
    hasMore: await hasMoreAfter(filters, window, orgIds, skipKoro),
    imported: scope,
  };
}

/** Pencerenin ertesi gününden (kullanıcının bitişine kadar) tek kayıtlık yoklama; hata "yok" sayılır. */
async function hasMoreAfter(
  filters: EventFilters,
  window: AgendaWindow,
  orgIds: string[] | undefined,
  skipKoro: boolean,
): Promise<boolean> {
  const next = withRange(filters, addDays(window.to, 1), window.limit);
  const imported = importedQueryOf(next);
  const [koro, other] = await Promise.all([
    skipKoro
      ? false
      : optional(
          async () =>
            ((await loadEventList(undefined, 1, koroQueryOf(next, orgIds)))?.items.length ?? 0) > 0,
          false,
        ),
    imported
      ? optional(
          async () => ((await loadImportedPage(imported, undefined, 1))?.items.length ?? 0) > 0,
          false,
        )
      : false,
  ]);
  return koro || other;
}
