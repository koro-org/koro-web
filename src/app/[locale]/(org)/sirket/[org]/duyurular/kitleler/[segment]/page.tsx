import { orgTitle } from '@/features/org/metadata';
import { openOrgPage } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { EditCompanySegmentForm } from '@/features/segments/components/company-segment-forms';
import { loadChosenItems, renderSegment } from '@/features/segments/server/pages';

export const generateMetadata = orgTitle('segment');

type Props = { params: Promise<{ locale: string; org: string; segment: string }> };

/**
 * Şirketin segmenti (`getSegment` + ETag; WEB-046): özet, ad ve tanım düzenleme (`updateSegment`, `If-Match`; tanım
 * değişince kitle yeniden sayılır), arşivleme. Tanımdaki üniversite, kulüp ve etkinlikler adlandırılır (WEB-052); artık
 * hedeflenemeyen işaretlenir.
 */
export default async function Page({ params }: Props) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const { segment: id } = await params;
    return renderSegment(ctx, id, {
      title: 'editTitle',
      render: async (s, etag) => (
        <EditCompanySegmentForm
          orgId={ctx.orgId}
          segment={{ segment_id: s.segment_id, name: s.name, definition: s.definition }}
          etag={etag}
          chosen={await loadChosenItems(s.definition)}
        />
      ),
    });
  });
}
