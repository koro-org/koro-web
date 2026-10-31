import { getTranslations } from 'next-intl/server';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { DescriptionList } from '@/components/ui/description-list';
import { EventTime } from '@/features/events/components/event-time';
import { Link } from '@/i18n/navigation';
import type { DispatchDTO } from '@/lib/api/generated/model';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

import { dispatchCount } from '../estimate';
import { EstimateText } from './estimate-text';
import { FailureReason } from './failure-reason';

/**
 * Dağıtımın özeti (liste satırı ve ayrıntı ortak; WEB-011). Sayılar yalnız yayımlanmış tahmindir (kesin teslim sayısı
 * hiç gösterilmez); ticari dağıtım yalnız ticari ileti izni olanlara gider.
 */
export async function DispatchSummary({
  orgId,
  kind,
  dispatch,
  detailLink = false,
}: {
  orgId: string;
  kind: PanelKind;
  dispatch: DispatchDTO;
  detailLink?: boolean;
}) {
  const t = await getTranslations('outreach');
  const paths = orgPanelPaths(kind, orgId);
  return (
    <DescriptionList>
      <dt>{t('dispatch.status')}</dt>
      <dd>
        <Badge variant={statusBadgeVariant(dispatch.status)}>
          {t(`statuses.${dispatch.status}`)}
        </Badge>
      </dd>
      <dt>{t('dispatch.kind')}</dt>
      <dd>{dispatch.commercial ? t('dispatch.commercial') : t('dispatch.informational')}</dd>
      <dt>{t('dispatch.channels')}</dt>
      <dd>
        {dispatch.channels
          .map((c) => (t.has(`channels.${c}` as never) ? t(`channels.${c}` as never) : c))
          .join(', ')}
      </dd>
      <dt>{t('dispatch.created')}</dt>
      <dd>
        <EventTime value={dispatch.created_at} />
      </dd>
      {dispatch.started_at ? (
        <>
          <dt>{t('dispatch.started')}</dt>
          <dd>
            <EventTime value={dispatch.started_at} />
          </dd>
        </>
      ) : null}
      {dispatch.completed_at ? (
        <>
          <dt>{t('dispatch.completed')}</dt>
          <dd>
            <EventTime value={dispatch.completed_at} />
          </dd>
        </>
      ) : null}
      <dt>{t('dispatch.eligible')}</dt>
      <dd>
        <EstimateText estimate={dispatchCount(dispatch.eligible_count)} />
      </dd>
      <dt>{dispatch.commercial ? t('dispatch.consented') : t('dispatch.reachable')}</dt>
      <dd>
        <EstimateText estimate={dispatchCount(dispatch.consented_count)} />
      </dd>
      <dt>{t('dispatch.sent')}</dt>
      <dd>
        <EstimateText estimate={dispatchCount(dispatch.sent_count)} />
      </dd>
      {dispatch.failure_reason ? (
        <>
          <dt>{t('dispatch.failure')}</dt>
          <dd>
            <FailureReason code={dispatch.failure_reason} />
          </dd>
        </>
      ) : null}
      <dt>{t('dispatch.post')}</dt>
      <dd>
        <Link href={paths.post(dispatch.post_id)}>{t('dispatch.openPost')}</Link>
        {dispatch.segment_id ? (
          <>
            {' · '}
            <Link href={paths.segment(dispatch.segment_id)}>{t('dispatch.openSegment')}</Link>
          </>
        ) : null}
        {detailLink ? (
          <>
            {' · '}
            <Link href={paths.dispatch(dispatch.dispatch_id)}>{t('dispatch.open')}</Link>
          </>
        ) : null}
      </dd>
    </DescriptionList>
  );
}
