import { getTranslations } from 'next-intl/server';

import { DescriptionList } from '@/components/ui/description-list';
import { EventTime } from '@/features/events/components/event-time';
import { EstimateText } from '@/features/outreach/components/estimate-text';
import { audienceEstimate, isClubMembers } from '@/features/outreach/estimate';
import type { SegmentDTO } from '@/lib/api/generated/model';

/**
 * Segmentin özeti (WEB-011): tanım (kulübün kendi üyeleri ya da boyut sayıları, etkinlik boyutu ve "yalnız katılanlar" WEB-046; kimlik listesi gösterilmez), saklanan
 * tahmin (günde bir yenilenir; okumak sayım harcamaz), son sayım ve arşiv zamanı.
 */
export async function SegmentSummary({ orgId, segment }: { orgId: string; segment: SegmentDTO }) {
  const t = await getTranslations('segments');
  const d = segment.definition;
  return (
    <DescriptionList>
      <dt>{t('summary.definition')}</dt>
      <dd>
        {isClubMembers(d, orgId)
          ? t('summary.clubMembers')
          : t('summary.dimensions', {
              uni: d.uni?.length ?? 0,
              dept: d.dept?.length ?? 0,
              year: d.year?.length ?? 0,
              club: d.club?.length ?? 0,
              event: d.event?.length ?? 0,
            })}
        {d.event?.length && d.event_attended ? (
          <>
            <br />
            {t('summary.attendedOnly')}
          </>
        ) : null}
      </dd>
      <dt>{t('summary.estimate')}</dt>
      <dd>
        <EstimateText estimate={audienceEstimate(segment.count)} />
      </dd>
      {segment.last_counted_at ? (
        <>
          <dt>{t('summary.lastCounted')}</dt>
          <dd>
            <EventTime value={segment.last_counted_at} />
          </dd>
        </>
      ) : null}
      {segment.archived_at ? (
        <>
          <dt>{t('summary.archived')}</dt>
          <dd>
            <EventTime value={segment.archived_at} />
          </dd>
        </>
      ) : null}
    </DescriptionList>
  );
}
