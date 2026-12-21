import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { GeriBaglanti } from '@/components/koro/geri-baglanti';
import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { inquiryAccess } from '@/features/club-inquiries/model';
import { inquiriesOpen } from '@/features/club-inquiries/server/status';
import { companyTitle } from '@/features/company/metadata';
import { ItemDetail, TIMELINE_PAGE_SIZE } from '@/features/company/pipeline/components/item-detail';
import { StageChip } from '@/features/company/pipeline/components/pipeline-forms';
import { hostLine, itemTitle } from '@/features/company/pipeline/model';
import { loadAssignees } from '@/features/company/pipeline/server/load';
import { companyAdminHint } from '@/features/company/roles';
import { fetchMine, fetchMineVersioned } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getGetPipelineItemUrl,
  getListPipelineItemTimelineUrl,
  type getPipelineItemResponse,
  type listPipelineItemTimelineResponse,
} from '@/lib/api/generated/endpoints/pipeline/pipeline';
import { isUuid } from '@/lib/ids';

export const generateMetadata = companyTitle('pipelineItem');

/**
 * Takip kartı ayrıntısı (WEB-187; tasarım §6.3, D2): `getPipelineItem` ETag'iyle (düzenleme `If-Match`), zaman
 * çizelgesinin ilk sayfası ve sorumlu seçenekleri (şirketin aktif panel üyeleri). Başka şirketin ya da olmayan kayıt
 * Go'da 404 → sayfa bulunamadı. Silme düğmesi kaydı açan kişiye ve yöneticiye görünür (ipucu; Go denetler).
 */
export default async function Page({ params }: OrgRouteParams<{ kayit: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { kayit } = await params;
  if (!isUuid(kayit)) notFound();
  return guardOrgPage(async () => {
    const [t, read, timeline, assignees, inquiries] = await Promise.all([
      getTranslations('company.pipeline'),
      fetchMineVersioned<getPipelineItemResponse>(getGetPipelineItemUrl(ctx.orgId, kayit), {
        missing: [404],
      }),
      fetchMine<listPipelineItemTimelineResponse>(
        getListPipelineItemTimelineUrl(ctx.orgId, kayit, { limit: TIMELINE_PAGE_SIZE }),
        { missing: [404] },
      ),
      loadAssignees(ctx.orgId),
      inquiriesOpen(ctx),
    ]);
    if (!read || !timeline) notFound();
    const item = read.data;
    const canDelete = companyAdminHint(ctx.role) || item.created_by?.user_id === ctx.userId;
    return (
      <main id="main">
        <PanelSayfa genis>
          <GeriBaglanti href={ctx.paths.company.pipeline}>{t('title')}</GeriBaglanti>
          <PanelBaslik sag={<StageChip stage={item.stage} />}>{itemTitle(item)}</PanelBaslik>
          <p className={ikincilClassName}>{hostLine(item)}</p>
          <ItemDetail
            orgId={ctx.orgId}
            item={item}
            {...(read.etag ? { etag: read.etag } : {})}
            timeline={timeline}
            assignees={assignees}
            canDelete={canDelete}
            {...(inquiries ? { inquiries: inquiryAccess(ctx.org.status) } : {})}
          />
        </PanelSayfa>
      </main>
    );
  });
}
