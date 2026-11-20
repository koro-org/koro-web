import { getTranslations } from 'next-intl/server';

import { CardList, CardListItem } from '@/components/ui/card-list';
import { BOT_PATH } from '@/features/bot/view';
import { labelOr } from '@/features/public/labels';
import { clubPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

import { importedEventPath, type ImportedEventView } from '../view';
import { ImportedLabel, ImportedTime, SourceLink } from './imported-event-parts';
import { RemovalRequest } from './removal-request';

/**
 * Otomatik toplanan etkinlik kartları (WEB-092): Koro etkinlik kartından (`EventCardList`) **ayrı** bileşen. Üstte
 * "Otomatik toplandı · {kaynak}", kayıt/katıl/beğen düğmesi ve görsel yok; "Kaynağa git" ve her kartta kaldırma isteği.
 * Kulübü katalogda varsa kulüp sayfasına bağlantı.
 */
export async function ImportedEventList({
  events,
  headingLevel = 3,
}: {
  events: readonly ImportedEventView[];
  headingLevel?: 2 | 3 | 4;
}) {
  const categories = await getTranslations('events.categories');
  const H = (['h2', 'h3', 'h4'] as const)[headingLevel - 2]!;
  return (
    <CardList columns={2}>
      {events.map((e) => (
        <CardListItem key={e.id}>
          <article className="flex min-w-0 flex-col gap-1" aria-labelledby={`imported-${e.id}`}>
            <ImportedLabel host={e.sourceHost} />
            <H id={`imported-${e.id}`} className="my-0 text-lg">
              <Link href={importedEventPath(e.id)}>{e.title}</Link>
            </H>
            <p className="m-0 text-sm font-medium">
              <ImportedTime event={e} />
            </p>
            <p className="m-0 text-sm text-muted-foreground">
              {e.locationText ? `${e.locationText} · ` : null}
              {labelOr(categories, e.category)}
            </p>
            {e.club ? (
              <p className="m-0 text-sm">
                <Link href={clubPath(e.club.slug)}>{e.club.name}</Link>
              </p>
            ) : null}
            <p className="m-0 text-sm">
              <SourceLink event={e} />
            </p>
            <RemovalRequest importedEventId={e.id} />
          </article>
        </CardListItem>
      ))}
    </CardList>
  );
}

/**
 * Sayfa bölümü: başlık, Koro etkinliği olmadığını söyleyen açıklama ve bot sayfasına bağlantı; kayıt yoksa bölüm yok.
 */
export async function ImportedEventsSection({
  events,
  id = 'imported-events',
  headingLevel = 2,
}: {
  events: readonly ImportedEventView[];
  id?: string;
  headingLevel?: 2 | 3;
}) {
  if (events.length === 0) return null;
  const t = await getTranslations('importedEvents');
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <section aria-labelledby={id} className="mb-6">
      <H id={id}>{t('sectionTitle')}</H>
      <p className="text-sm text-muted-foreground">
        {t('sectionIntro')} <Link href={BOT_PATH}>{t('aboutBot')}</Link>
      </p>
      <ImportedEventList events={events} headingLevel={headingLevel === 2 ? 3 : 4} />
    </section>
  );
}
