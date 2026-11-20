import { getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { BOT_PATH } from '@/features/bot/view';
import { labelOr } from '@/features/public/labels';
import { clubPath, EVENTS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

import type { ImportedEventView } from '../view';
import { ImportedLabel, ImportedTime, SourceLink } from './imported-event-parts';
import { RemovalRequest } from './removal-request';

/**
 * Toplanan etkinliğin ayrıntısı (WEB-092): kartla aynı parçalar; Koro etkinliği olmadığı, kaydın kaynakta yapıldığı
 * açıkça yazılır. Kayıt/katıl/beğen/görsel yok.
 */
export async function ImportedEventDetails({ event }: { event: ImportedEventView }) {
  const [t, categories] = await Promise.all([
    getTranslations('importedEvents'),
    getTranslations('events.categories'),
  ]);
  return (
    <main id="main">
      <p>
        <Link href={EVENTS_PATH}>{t('backToEvents')}</Link>
      </p>
      <ImportedLabel host={event.sourceHost} />
      <h1>{event.title}</h1>
      <p className="text-muted-foreground">
        {t('notKoro', { host: event.sourceHost })} <Link href={BOT_PATH}>{t('aboutBot')}</Link>
      </p>
      <SectionCard aria-labelledby="imported-details">
        <h2 id="imported-details">{t('detailsTitle')}</h2>
        <DescriptionList>
          <div>
            <dt>{t('time')}</dt>
            <dd>
              <ImportedTime event={event} />
            </dd>
          </div>
          {event.locationText ? (
            <div>
              <dt>{t('place')}</dt>
              <dd>{event.locationText}</dd>
            </div>
          ) : null}
          <div>
            <dt>{t('category')}</dt>
            <dd>{labelOr(categories, event.category)}</dd>
          </div>
          {event.club ? (
            <div>
              <dt>{t('club')}</dt>
              <dd>
                <Link href={clubPath(event.club.slug)}>{event.club.name}</Link>
              </dd>
            </div>
          ) : null}
          <div>
            <dt>{t('sourceTerm')}</dt>
            <dd>
              <span className="break-all">{event.sourceHost}</span>
            </dd>
          </div>
        </DescriptionList>
        <p>
          <SourceLink event={event} />
        </p>
      </SectionCard>
      <RemovalRequest importedEventId={event.id} />
    </main>
  );
}
