import { getTranslations } from 'next-intl/server';

import { BOT_PATH } from '@/features/bot/view';
import { ClubSuggestions } from '@/features/imported-events/components/club-suggestions';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import {
  getListClubImportedEventsUrl,
  type listClubImportedEventsResponse,
} from '@/lib/api/generated/endpoints/ingest/ingest';

export const generateMetadata = orgTitle('importedEvents');

/**
 * Etkinlik önerileri (WEB-092; `listClubImportedEvents`): kulübün resmî sayfalarından toplanan etkinlikler. Kulüp
 * sahiplenilince Go uygulama içi bildirim gönderir (`ingest.suggestions_ready`) ve bağlantı buraya gelir.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const [t, first] = await Promise.all([
      getTranslations('importedEvents.suggestions'),
      fetchMine<listClubImportedEventsResponse>(
        getListClubImportedEventsUrl(ctx.orgId, { limit: ORG_PAGE_SIZE }),
      ),
    ]);
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <p>
          {t('intro')} <Link href={BOT_PATH}>{t('aboutBot')}</Link>
        </p>
        <ClubSuggestions orgId={ctx.orgId} first={first} />
      </main>
    );
  });
}
