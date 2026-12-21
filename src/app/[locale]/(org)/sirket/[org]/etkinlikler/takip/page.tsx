import { getNow, getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import { dayKey } from '@/components/koro/dates';
import { PanelBant, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { FiltreBos } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { LinkTabs } from '@/components/ui/link-tabs';
import { companyTitle } from '@/features/company/metadata';
import { PipelineBoard } from '@/features/company/pipeline/components/pipeline-board';
import { PipelineExport } from '@/features/company/pipeline/components/pipeline-export';
import { PipelineFilter } from '@/features/company/pipeline/components/pipeline-filter';
import {
  PIPELINE_PAGE_SIZE,
  PipelineList,
} from '@/features/company/pipeline/components/pipeline-list';
import {
  hasPipelineFilters,
  PIPELINE_TIME_ZONE,
  PIPELINE_VIEWS,
  pipelineListParams,
  pipelineQuery,
  readPipelineParams,
} from '@/features/company/pipeline/model';
import { loadBoard } from '@/features/company/pipeline/server/load';
import { fetchMine } from '@/features/me/server/fetch';
import type { SearchParams } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import {
  getListPipelineItemsUrl,
  type listPipelineItemsResponse,
} from '@/lib/api/generated/endpoints/pipeline/pipeline';

export const generateMetadata = companyTitle('pipeline');

const withQuery = (path: string, query: Record<string, string>) => {
  const search = new URLSearchParams(query).toString();
  return search ? `${path}?${search}` : path;
};

/**
 * Şirket paneli › Etkinlikler › İzlenenler (WEB-187; tasarım `sirket-takvim-takip-2026-12-21.md` §6.3): izleme kayıtları
 * Pano (beş aşama sütunu, klavyeyle "Aşamayı değiştir") ya da Liste (`?gorunum=liste`, `DataTable`) görünümünde;
 * süzgeçler Sorumlu, Sonraki adım ve listede Aşama, Sıralama. İşe alım rolü de görür (K1). Kayıt varken başlıkta
 * "Excel'e aktar (CSV)" (WEB-188, BE-287 `exportPipelineItems`; aynı süzgeçlerle). Boş: "Henüz izlediğin etkinlik yok" +
 * Takvime git; süzgeç sonucu boş: `FiltreBos`.
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const [search, now, t] = await Promise.all([
      searchParams,
      getNow(),
      getTranslations('company.pipeline'),
    ]);
    const today = dayKey(now, PIPELINE_TIME_ZONE);
    const { view, filters } = readPipelineParams(search);
    const pathname = ctx.paths.company.pipeline;
    const keep = pipelineQuery({ view, filters: {} });
    const clearHref = { pathname, query: keep };
    const filtered = hasPipelineFilters(filters);

    const empty = (
      <BosDurum
        kind="start"
        title={t('empty')}
        description={t('emptyBody')}
        action={
          <Link href={ctx.paths.company.calendar} className={buttonVariants({ size: 'sm' })}>
            {t('toCalendar')}
          </Link>
        }
      />
    );

    let content;
    let any = false;
    if (view === 'pano') {
      const board = await loadBoard(ctx.orgId, filters);
      any = board.items.length > 0;
      content =
        board.items.length === 0 ? (
          filtered ? (
            <FiltreBos title={t('noResults')} clearHref={clearHref} />
          ) : (
            empty
          )
        ) : (
          <>
            {board.truncated ? (
              <PanelBant ton="uyari">
                {t.rich('board.truncated', {
                  link: (chunks) => (
                    <Link
                      href={withQuery(pathname, pipelineQuery({ view: 'liste', filters }))}
                      className="font-semibold underline"
                    >
                      {chunks}
                    </Link>
                  ),
                })}
              </PanelBant>
            ) : null}
            <PipelineBoard
              orgId={ctx.orgId}
              items={board.items}
              {...(board.counts ? { counts: board.counts } : {})}
              today={today}
            />
          </>
        );
    } else {
      const listParams = pipelineListParams(filters);
      const first = await fetchMine<listPipelineItemsResponse>(
        getListPipelineItemsUrl(ctx.orgId, { ...listParams, limit: PIPELINE_PAGE_SIZE }),
      );
      any = first.items.length > 0;
      content =
        first.items.length === 0 ? (
          filtered ? (
            <FiltreBos title={t('noResults')} clearHref={clearHref} />
          ) : (
            empty
          )
        ) : (
          <PipelineList orgId={ctx.orgId} params={listParams} first={first} />
        );
    }

    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik
            sag={
              any ? (
                <PipelineExport orgId={ctx.orgId} params={pipelineListParams(filters)} />
              ) : undefined
            }
          >
            {t('title')}
          </PanelBaslik>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <PipelineFilter view={view} filters={filters} keep={keep} clearHref={clearHref} />
            <LinkTabs
              label={t('viewLabel')}
              value={view}
              className="mb-0"
              items={PIPELINE_VIEWS.map((value) => ({
                value,
                label: t(`views.${value}`),
                href: withQuery(
                  pathname,
                  pipelineQuery({
                    view: value,
                    filters:
                      value === 'pano' ? { assignee: filters.assignee, due: filters.due } : filters,
                  }),
                ),
              }))}
            />
          </div>
          {content}
        </PanelSayfa>
      </main>
    );
  });
}
