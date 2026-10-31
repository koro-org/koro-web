import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { SectionCard } from '@/components/ui/card';
import { fetchMineVersioned } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { ArchiveSegment, RenameSegmentForm } from '@/features/segments/components/segment-forms';
import { SegmentSummary } from '@/features/segments/components/segment-summary';
import { Link } from '@/i18n/navigation';
import {
  getGetSegmentUrl,
  type getSegmentResponse,
} from '@/lib/api/generated/endpoints/outreach/outreach';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('segment');

type Props = { params: Promise<{ locale: string; org: string; segment: string }> };

/**
 * Segment (`getSegment` + ETag; WEB-011): özet, ad değişikliği (`updateSegment`, `If-Match`), arşivleme. Arşivlenmiş
 * segment değişmez (Go 409 `outreach.invalid_state`) ve hedefli gönderide seçilemez.
 */
export default async function Page({ params }: Props) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const { segment: id } = await params;
    if (!isUuid(id)) notFound();
    const [t, segment] = await Promise.all([
      getTranslations('segments'),
      fetchMineVersioned<getSegmentResponse>(getGetSegmentUrl(ctx.orgId, id)),
    ]);
    const s = segment.data;
    return (
      <main id="main">
        <h1>{s.name}</h1>
        <p>
          <Link href={ctx.paths.segments}>{t('backToList')}</Link>
        </p>
        <SegmentSummary orgId={ctx.orgId} segment={s} />
        {s.archived_at ? (
          <p>{t('archivedNote')}</p>
        ) : (
          <>
            <SectionCard aria-labelledby="segment-rename-title">
              <h2 id="segment-rename-title">{t('form.renameTitle')}</h2>
              <RenameSegmentForm
                orgId={ctx.orgId}
                segment={{ segment_id: s.segment_id, name: s.name }}
                etag={segment.etag}
              />
            </SectionCard>
            <SectionCard aria-labelledby="segment-archive-title">
              <h2 id="segment-archive-title">{t('form.archiveTitle')}</h2>
              <p>{t('form.archiveIntro')}</p>
              <ArchiveSegment
                orgId={ctx.orgId}
                segment={{ segment_id: s.segment_id, name: s.name }}
              />
            </SectionCard>
          </>
        )}
      </main>
    );
  });
}
