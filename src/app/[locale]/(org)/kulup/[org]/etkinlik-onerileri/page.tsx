import { getTranslations } from 'next-intl/server';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { ClubSuggestions } from '@/features/imported-events/components/club-suggestions';
import { InstagramConnection } from '@/features/instagram/components/instagram-connection';
import { fetchMine } from '@/features/me/server/fetch';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getGetClubInstagramConnectionUrl,
  type getClubInstagramConnectionResponse,
  getListClubImportedEventsUrl,
  type listClubImportedEventsResponse,
} from '@/lib/api/generated/endpoints/ingest/ingest';

export const generateMetadata = orgTitle('importedEvents');

/**
 * Etkinlik önerileri (WEB-092; `listClubImportedEvents`): kulübün resmî sayfalarından toplanan etkinlikler. Kulüp
 * sahiplenilince Go uygulama içi bildirim gönderir (`ingest.suggestions_ready`) ve bağlantı buraya gelir. Menüde
 * Etkinlikler öğesinin "Öneriler" sekmesi (07 §3.3, WEB-096; `orgNav`); başlığın altında paragraf yok (07 ilke 2),
 * toplamanın anlatımı `/kaynaklar`'da. Üstte Instagram bölümü (WEB-152, BE-226): okunamazsa (yetki yok, uç ya da
 * ortam kapalı) yalnız o düşer.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const [t, first, instagram] = await Promise.all([
      getTranslations('importedEvents.suggestions'),
      fetchMine<listClubImportedEventsResponse>(
        getListClubImportedEventsUrl(ctx.orgId, { limit: ORG_PAGE_SIZE }),
      ),
      fetchMine<getClubInstagramConnectionResponse>(getGetClubInstagramConnectionUrl(ctx.orgId), {
        missing: [403, 404, 503],
      }),
    ]);
    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik>{t('title')}</PanelBaslik>
          {instagram ? <InstagramConnection orgId={ctx.orgId} connection={instagram} /> : null}
          <ClubSuggestions orgId={ctx.orgId} first={first} />
        </PanelSayfa>
      </main>
    );
  });
}
