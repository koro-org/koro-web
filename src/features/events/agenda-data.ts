import 'server-only';

import { cacheLife } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { connection } from 'next/server';

import type { EtkinlikKartiVerisi } from '@/components/koro/etkinlik-karti';
import { addDays } from '@/components/koro/dates';
import { loadClubOrgIds } from '@/features/clubs/data';
import type { ImportedEventQuery } from '@/features/imported-events/data';
import { importedQueryOf } from '@/features/imported-events/filters';
import { toImportedEventViews } from '@/features/imported-events/view';
import { importedEventKart, koroEventKart, sortEventCards } from '@/features/public/event-cards';
import { fetchPublic, LIST_MISSING } from '@/features/public/fetch';
import { getListImportedEventsUrl } from '@/lib/api/generated/endpoints/ingest/ingest';
import type { ImportedEventList } from '@/lib/api/generated/model';

import type { AgendaWindow } from './agenda';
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
    items: toImportedEventViews(page.items).map((event) => importedEventKart(event)),
    nextCursor: page.next_cursor || undefined,
  };
}

/** Kaynağın penceredeki bütün sayfaları (en çok `MAX_PAGES`); ilk sayfa okunamazsa `null`. */
async function collect<T>(load: (cursor?: string) => Promise<Page<T> | null>): Promise<T[] | null> {
  const items: T[] = [];
  let cursor: string | undefined;
  for (let n = 0; n < MAX_PAGES; n++) {
    const page = await load(cursor);
    if (!page) return n === 0 ? null : items;
    items.push(...page.items);
    if (!page.nextCursor || page.nextCursor === cursor) break;
    cursor = page.nextCursor;
  }
  return items;
}

/**
 * Toplanan etkinlikler keşfin ikincil kaynağıdır: Go hatası (5xx, ağ, 4xx) listeyi düşürmez, yalnız o kaynak boş kalır.
 * Next'in iç sinyalleri yeniden fırlar.
 */
async function optional<T>(load: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await load();
  } catch (err) {
    unstable_rethrow(err);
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

export type EventAgenda = { events: EtkinlikKartiVerisi[]; hasMore: boolean };

/**
 * Keşif listesinin penceresi (WEB-098): Koro etkinlikleri (`listEvents`, `starts_from`/`starts_to` gün olarak) ve
 * toplanan etkinlikler (`listImportedEvents`, `from`/`to` an olarak; yalnız üniversite ve tarih filtresiyle,
 * `importedQueryOf`) aynı gün aralığında okunur, kartlara eşlenir ve birleşir. Tarih sınırı Go'da uygulanır; web
 * süzmez. `hasMore`: pencerenin ardında (kullanıcının bitişine kadar) iki kaynaktan birinde etkinlik var mı (tek
 * kayıtlık yoklama). Koro listesi okunamazsa (4xx) `null`: sayfa 404 olur (eski liste davranışı).
 *
 * Kulüp filtresi adı `listClubs` ile org kimliğine çevrilir; eşleşen kulüp yoksa Koro tarafı boş.
 */
export async function loadEventAgenda(
  filters: EventFilters,
  window: AgendaWindow,
  { probe = true }: { probe?: boolean } = {},
): Promise<EventAgenda | null> {
  const orgIds = filters.club ? await loadClubOrgIds(filters.club) : undefined;
  const ranged = withRange(filters, window.from, window.to);
  const koro = koroQueryOf(ranged, orgIds);
  const imported = importedQueryOf(ranged);
  const skipKoro = orgIds?.length === 0;

  const [koroCards, importedCards] = await Promise.all([
    skipKoro
      ? []
      : collect(async (cursor) => {
          const page = await loadEventList(cursor, PAGE_LIMIT, koro);
          return (
            page && {
              items: page.items.map((event) => koroEventKart(event)),
              nextCursor: page.nextCursor,
            }
          );
        }),
    imported
      ? optional(() => collect((cursor) => loadImportedPage(imported, cursor, PAGE_LIMIT)), [])
      : [],
  ]);
  if (!koroCards) return null;
  const events = sortEventCards([...koroCards, ...(importedCards ?? [])]);
  if (!probe || window.bounded) return { events, hasMore: false };
  return { events, hasMore: await hasMoreAfter(filters, window, orgIds, skipKoro) };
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
