import { getTranslations } from 'next-intl/server';

import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { ORG_PAGE_SIZE, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { clubMembersDefinition } from '@/features/outreach/estimate';
import { Pager } from '@/features/public/components/pager';
import { CURSOR_PARAM, readCursor } from '@/features/public/paths';
import { CreateSegmentForm } from '@/features/segments/components/segment-forms';
import { SegmentSummary } from '@/features/segments/components/segment-summary';
import { SEGMENT_STATES, segmentState } from '@/features/segments/list';
import { Link } from '@/i18n/navigation';
import {
  getListSegmentsUrl,
  type listSegmentsResponse,
} from '@/lib/api/generated/endpoints/outreach/outreach';

export const generateMetadata = orgTitle('segments');

/**
 * Kulübün segmentleri (`listSegments`; WEB-011) + yeni segment. Segment toplu tanımdır (kişisel veri yok): imleç URL'de.
 * Kulüp yalnız kendi üyelerini hedefler (03 k16); segment hedefli gönderide kitle olarak seçilir.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const search = await searchParams;
    const state = segmentState(search);
    const cursor = readCursor(search[CURSOR_PARAM]);
    const [t, page] = await Promise.all([
      getTranslations('segments'),
      fetchMine<listSegmentsResponse>(
        getListSegmentsUrl(ctx.orgId, {
          limit: ORG_PAGE_SIZE,
          cursor,
          ...(state === 'archived' ? { archived: true } : {}),
        }),
      ),
    ]);
    const query: Record<string, string> = state === 'archived' ? { [STATUS_PARAM]: state } : {};
    return (
      <main id="main">
        <h1>{t('list.title')}</h1>
        <p>{t('list.intro')}</p>
        {state === 'active' ? (
          <CreateSegmentForm
            orgId={ctx.orgId}
            kind="club"
            definition={clubMembersDefinition(ctx.orgId)}
          />
        ) : null}
        <FilterNav
          label={t('list.stateFilter')}
          path={ctx.paths.segments}
          name={STATUS_PARAM}
          current={state === 'archived' ? state : undefined}
          options={SEGMENT_STATES.map((value) => ({
            value: value === 'active' ? undefined : value,
            label: t(`list.states.${value}`),
          }))}
        />
        {page.items.length === 0 ? <EmptyState title={t('list.empty')} /> : null}
        <CardList>
          {page.items.map((segment) => (
            <CardListItem key={segment.segment_id}>
              <h2>
                <Link href={ctx.paths.segment(segment.segment_id)}>{segment.name}</Link>
              </h2>
              <SegmentSummary orgId={ctx.orgId} segment={segment} />
            </CardListItem>
          ))}
        </CardList>
        <Pager path={ctx.paths.segments} nextCursor={page.next_cursor} query={query} />
      </main>
    );
  });
}
