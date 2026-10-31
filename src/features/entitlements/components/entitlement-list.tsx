'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import {
  listOrgEntitlementUsages,
  listOrgEntitlements,
} from '@/lib/api/generated/endpoints/entitlements/entitlements';
import type {
  EntitlementDTO,
  ListOrgEntitlementsParams,
  ListOrgEntitlementUsagesParams,
  UsageDTO,
} from '@/lib/api/generated/model';
import { useCursorPages, type CursorPage } from '@/lib/api/cursor-pages';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Şirketin hakları ve kullanım geçmişi (WEB-013; `listOrgEntitlements`, `listOrgEntitlementUsages`). İlk sayfa
 * sunucuda, devamı istemcide ham istekle (`useCursorPages`; imleç URL'ye girmez, sorgu önbelleği yok). Sayılar Go'nun
 * alanlarıdır (kullanılan / alınan); kalan hesaplanmaz, özet `EntitlementAvailability`'dedir.
 */
export function EntitlementListView({
  orgId,
  filter,
  first,
}: {
  orgId: string;
  filter: Pick<ListOrgEntitlementsParams, 'feature' | 'status'>;
  first: CursorPage<EntitlementDTO>;
}) {
  const t = useTranslations('entitlements');
  const format = useFormatter();
  const pages = useCursorPages(first, (cursor) =>
    listOrgEntitlements(orgId, { ...filter, limit: ORG_PAGE_SIZE, cursor }),
  );
  const paths = orgPanelPaths('company', orgId).company;
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((e) => (
          <CardListItem key={e.entitlement_id}>
            <p>
              <Link href={paths.entitlement(e.entitlement_id)}>{t(`features.${e.feature}`)}</Link> ·{' '}
              {t(`statuses.${e.status}`)}
            </p>
            <p>
              {e.kind === 'quota' && e.quantity_total !== undefined
                ? t('used', { used: e.quantity_used, total: e.quantity_total })
                : t('access')}{' '}
              · {t('validRange', { from: day(e.valid_from), to: day(e.valid_to) })}
            </p>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

export function UsageListView({
  orgId,
  filter,
  first,
}: {
  orgId: string;
  filter: Pick<ListOrgEntitlementUsagesParams, 'feature'>;
  first: CursorPage<UsageDTO>;
}) {
  const t = useTranslations('entitlements');
  const format = useFormatter();
  const pages = useCursorPages(first, (cursor) =>
    listOrgEntitlementUsages(orgId, { ...filter, limit: ORG_PAGE_SIZE, cursor }),
  );
  const paths = orgPanelPaths('company', orgId).company;
  if (pages.items.length === 0) return <EmptyState title={t('usage.empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((u) => (
          <CardListItem key={u.usage_id}>
            <p>
              <time dateTime={u.created_at}>
                {format.dateTime(new Date(u.created_at), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>{' '}
              · {t(`features.${u.feature}`)} ·{' '}
              {u.quantity < 0
                ? t('usage.released', { count: -u.quantity })
                : t('usage.consumed', { count: u.quantity })}
            </p>
            <p>
              {u.ref_type === 'contact_request' ? (
                <Link href={paths.contactRequest(u.ref_id)}>{t('usage.refs.contact_request')}</Link>
              ) : (
                t(`usage.refs.${u.ref_type}`)
              )}
            </p>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
