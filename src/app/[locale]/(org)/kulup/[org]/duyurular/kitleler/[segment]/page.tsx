import { orgTitle } from '@/features/org/metadata';
import { openOrgPage } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { RenameSegmentForm } from '@/features/segments/components/segment-forms';
import { renderSegment } from '@/features/segments/server/pages';

export const generateMetadata = orgTitle('segment');

type Props = { params: Promise<{ locale: string; org: string; segment: string }> };

/**
 * Kulübün segmenti (`getSegment` + ETag; WEB-011): özet, ad değişikliği (`updateSegment`, `If-Match`), arşivleme.
 * Tanım sabittir (kulübün üyeleri). Ayrıntı iskeleti şirketle ortak (`renderSegment`).
 */
export default async function Page({ params }: Props) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const { segment: id } = await params;
    return renderSegment(ctx, id, {
      title: 'renameTitle',
      render: async (s, etag) => (
        <RenameSegmentForm
          orgId={ctx.orgId}
          segment={{ segment_id: s.segment_id, name: s.name }}
          etag={etag}
        />
      ),
    });
  });
}
