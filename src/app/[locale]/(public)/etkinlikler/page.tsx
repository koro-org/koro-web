import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { LateSection } from '@/components/shell/late-section';
import { DATE_PARAM, type DatePreset, dayKey } from '@/components/koro/dates';
import {
  AGENDA_TIME_ZONE,
  agendaWindow,
  groupByDay,
  MAX_WINDOWS,
  readWindowCount,
  WINDOW_PARAM,
} from '@/features/events/agenda';
import { loadEventAgenda, requestNow } from '@/features/events/agenda-data';
import { AgendaScope } from '@/features/events/components/agenda-scope';
import { EventAgenda } from '@/features/events/components/event-agenda';
import { EventFilterForm } from '@/features/events/components/event-filter-form';
import {
  EVENT_FILTER_PARAMS,
  EVENT_LIST_PARAMS,
  type EventFilters,
  readEventListFilters,
} from '@/features/events/filters';
import { AramaKapsami } from '@/features/public/components/arama-kapsami';
import { listeBaslikSinifi } from '@/features/public/components/liste-sayfasi';
import { listFilterQuery } from '@/features/public/list-filters';
import { listPageMetadata, type ListPageProps, readListPage } from '@/features/public/list-page';
import { EVENTS_PATH } from '@/features/public/paths';
import {
  SectionError,
  SectionLoading,
  settleSection,
} from '@/features/public/components/section-states';
import { cn } from '@/lib/utils';

export const generateMetadata = (props: ListPageProps) =>
  listPageMetadata(props, EVENTS_PATH, 'events', [...EVENT_LIST_PARAMS, WINDOW_PARAM]);

/**
 * Etkinlik keşfi (koro-design S1 `etkinlikler`; WEB-098 → WEB-109): başlık, üst çubuğun altına yapışan filtre çubuğu,
 * Koro etkinlikleri ve otomatik toplanan etkinlikler aynı kartla, 14 günlük tarih penceresinde gün gün (yapışkan gün
 * yaprağı). Filtre adreste (WEB-069 parametreleri + `tarih` çipi); "Daha fazla göster" pencereyi uzatır (`pencere`),
 * sayfa numarası yok. Liste kendi `<Suspense>` deliğinde (`LateSection`): beklerken iskelet, Go hatasında bölüm hatası ("Tekrar dene").
 * Gün ve "bugün" istek anında, Türkiye saatinde.
 */
export default async function Page(props: ListPageProps) {
  const { locale, search } = await readListPage(props);
  const now = await requestNow();
  const { filters, preset } = readEventListFilters(search, now, AGENDA_TIME_ZONE);
  const count = readWindowCount(search);
  const t = await getTranslations('events');
  return (
    <main id="main">
      <h1 className={cn(listeBaslikSinifi, 'mb-4 sm:mb-4')}>{t('listTitle')}</h1>
      <AramaKapsami current="events" query={filters.q} universityId={filters.university_id} />
      <EventFilterForm filters={filters} preset={preset} locale={locale} />
      <LateSection
        order={1}
        key={JSON.stringify([filters, preset, count])}
        fallback={
          // Ajandanın uzunluğu bilinmeden altlık çizilmez (`globals.css`, WEB-211).
          <div data-uzunluk="belirsiz" data-gec-yedek="">
            <SectionLoading count={8} label={t('loading')} />
          </div>
        }
      >
        <Agenda now={now} filters={filters} preset={preset} count={count} />
      </LateSection>
    </main>
  );
}

async function Agenda({
  now,
  filters,
  preset,
  count,
}: {
  now: number;
  filters: EventFilters;
  preset?: DatePreset;
  count: number;
}) {
  const today = dayKey(now, AGENDA_TIME_ZONE);
  const window = agendaWindow({ from: filters.starts_from, to: filters.starts_to }, count, now);
  const result = await settleSection(() => loadEventAgenda(filters, window));
  if (!result.ok) return <SectionError />;
  const agenda = result.value;
  if (!agenda) notFound();
  const query = listFilterQuery(filters, EVENT_FILTER_PARAMS);
  return (
    <>
      <AgendaScope
        scope={agenda.imported}
        showImported={{ pathname: EVENTS_PATH, query: importedQuery(filters, preset) }}
      />
      <EventAgenda
        days={groupByDay(agenda.events, window.now)}
        today={today}
        filtered={Object.keys(query).length > 0 || preset !== undefined}
        more={
          agenda.hasMore && count < MAX_WINDOWS
            ? {
                pathname: EVENTS_PATH,
                query: { ...query, [WINDOW_PARAM]: String(count + 1) },
              }
            : undefined
        }
      />
    </>
  );
}

/**
 * "Otomatik toplanan duyuruları da göster" adresi (WEB-181, E5): toplanan etkinliğin desteklediği süzgeçler kalır
 * (üniversite; tarih çipi ya da elle seçilen gün aralığı), ötekiler (arama, kategori, biçim, şehir, kulüp) kalkar.
 */
function importedQuery(filters: EventFilters, preset?: DatePreset): Record<string, string> {
  const { university_id, starts_from, starts_to } = filters;
  return {
    ...listFilterQuery(
      { university_id, ...(preset ? {} : { starts_from, starts_to }) },
      EVENT_FILTER_PARAMS,
    ),
    ...(preset ? { [DATE_PARAM]: preset } : {}),
  };
}
