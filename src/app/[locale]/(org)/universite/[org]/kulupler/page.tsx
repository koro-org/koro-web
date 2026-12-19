import { getTranslations } from 'next-intl/server';

import { Ikincil, PanelBaslik, YalinKart } from '@/components/koro/panel/panel-p2';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { KurumListeSayfasi } from '@/features/org/components/kurum-listesi';
import { enumParam, ORG_PAGE_SIZE, type SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { UniversityClubList } from '@/features/university/components/university-clubs';
import { CLAIMED_PARAM } from '@/features/university/list';
import { loadUniversityRecord } from '@/features/university/server/university';
import { serverEnv } from '@/lib/env';
import { universityPanelPaths } from '@/lib/routes';
import {
  getListClubsUrl,
  type listClubsResponse,
} from '@/lib/api/generated/endpoints/directory/directory';
import { ListClubsClaimed } from '@/lib/api/generated/model';

export const generateMetadata = orgTitle('clubs');

const CLAIMED = Object.values(ListClubsClaimed);

/** Üniversitenin kulüpleri (WEB-014; public katalog, sahiplik süzgeçli). Katalog kaydı bulunmazsa liste yok. */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'university');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const claimed = enumParam(search, CLAIMED_PARAM, CLAIMED);
    const [t, record] = await Promise.all([
      getTranslations('university.clubs'),
      loadUniversityRecord(ctx.orgId),
    ]);
    const first = record
      ? await fetchMine<listClubsResponse>(
          getListClubsUrl({
            university_id: record.university_id,
            ...(claimed ? { claimed } : {}),
            sort: 'name',
            limit: ORG_PAGE_SIZE,
          }),
        )
      : null;
    return (
      <KurumListeSayfasi>
        <PanelBaslik>{t('title')}</PanelBaslik>
        <Ikincil>{t('intro')}</Ikincil>
        {record && first ? (
          <>
            <FilterNav
              label={t('claimFilter')}
              path={universityPanelPaths(ctx.paths.home).clubs}
              name={CLAIMED_PARAM}
              current={claimed}
              options={[
                { label: t('allClubs') },
                ...CLAIMED.map((value) => ({ value, label: t(`claimedFilter.${value}`) })),
              ]}
            />
            <UniversityClubList
              universityId={record.university_id}
              claimed={claimed}
              first={first}
              mediaOrigin={serverEnv().KORO_PUBLIC_MEDIA_ORIGIN}
            />
          </>
        ) : (
          <YalinKart>
            <Ikincil>{t('noRecord')}</Ikincil>
          </YalinKart>
        )}
      </KurumListeSayfasi>
    );
  });
}
