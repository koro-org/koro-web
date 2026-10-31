import { getFormatter, getTranslations } from 'next-intl/server';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { DescriptionList } from '@/components/ui/description-list';
import type { EntitlementDTO } from '@/lib/api/generated/model';

/** Tek hak (`getOrgEntitlement`; WEB-013): yalnız Go'nun verdiği alanlar. */
export async function EntitlementDetail({ entitlement: e }: { entitlement: EntitlementDTO }) {
  const [t, format] = await Promise.all([getTranslations('entitlements'), getFormatter()]);
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'long', timeStyle: 'short' });
  return (
    <DescriptionList>
      <dt>{t('feature')}</dt>
      <dd>{t(`features.${e.feature}`)}</dd>
      <dt>{t('kind')}</dt>
      <dd>{t(`kinds.${e.kind}`)}</dd>
      <dt>{t('status')}</dt>
      <dd>
        <Badge variant={statusBadgeVariant(e.status)}>{t(`statuses.${e.status}`)}</Badge>
      </dd>
      {e.kind === 'quota' && e.quantity_total !== undefined ? (
        <>
          <dt>{t('quantity')}</dt>
          <dd>{t('used', { used: e.quantity_used, total: e.quantity_total })}</dd>
        </>
      ) : null}
      <dt>{t('validFrom')}</dt>
      <dd>
        <time dateTime={e.valid_from}>{when(e.valid_from)}</time>
      </dd>
      <dt>{t('validTo')}</dt>
      <dd>
        <time dateTime={e.valid_to}>{when(e.valid_to)}</time>
      </dd>
      <dt>{t('source')}</dt>
      <dd>{t(`sources.${e.source_type}`)}</dd>
    </DescriptionList>
  );
}
