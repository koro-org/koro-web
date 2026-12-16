'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { BosDurum } from '@/components/koro/bos-durum';
import { DurumCipi, type DurumTonu } from '@/components/koro/panel/panel-p2';
import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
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

/** Hak durumunun çipi: renk + simge + yazı (koro-design `haklar.html`; renk tek başına anlam taşımaz). */
const STATUS: Record<
  EntitlementDTO['status'],
  { ton: DurumTonu; simge: 'saat' | 'bilgi' | 'onay' | 'eksi' | 'hata' }
> = {
  active: { ton: 'basari', simge: 'onay' },
  exhausted: { ton: 'notr', simge: 'eksi' },
  expired: { ton: 'notr', simge: 'saat' },
  pending: { ton: 'uyari', simge: 'saat' },
  revoked: { ton: 'hata', simge: 'hata' },
};

const entitlementCol = createDataTableColumnHelper<EntitlementDTO>();
const usageCol = createDataTableColumnHelper<UsageDTO>();

/**
 * Şirketin hakları ve kullanım kaydı (WEB-013 `listOrgEntitlements`, `listOrgEntitlementUsages` → WEB-114 koro-design
 * `haklar.html` tabloları). İlk sayfa sunucuda, devamı istemcide ham istekle (`useCursorPages`; imleç URL'ye girmez).
 * Sayılar Go'nun alanlarıdır (toplam / kullanılan); kalan hesaplanmaz (ölçerler `getCompanyStats.package`'tan).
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
  const paths = orgPanelPaths('company', orgId);
  if (pages.items.length === 0) {
    return (
      <BosDurum
        kind="start"
        title={t('empty')}
        description={t('emptyBody')}
        action={
          <Link
            href={paths.offerings}
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            {t('buyLink')}
          </Link>
        }
      />
    );
  }
  const columns = [
    entitlementCol.accessor('feature', {
      header: t('feature'),
      meta: { rowHeader: true },
      cell: (c) => (
        <Link
          href={paths.company.entitlement(c.row.original.entitlement_id)}
          className="font-semibold"
        >
          {t(`features.${c.getValue()}`)}
        </Link>
      ),
    }),
    entitlementCol.accessor('kind', {
      header: t('kind'),
      cell: (c) => t(`kinds.${c.getValue()}`),
    }),
    entitlementCol.accessor('quantity_total', {
      header: t('total'),
      meta: { align: 'end' },
      cell: (c) => {
        const v = c.getValue();
        return v === undefined || v === null ? '—' : format.number(v);
      },
    }),
    entitlementCol.accessor('quantity_used', {
      header: t('usedColumn'),
      meta: { align: 'end' },
      cell: (c) => {
        const v = c.getValue();
        return v === undefined || v === null ? '—' : format.number(v);
      },
    }),
    entitlementCol.accessor('status', {
      header: t('status'),
      cell: (c) => {
        const s = STATUS[c.getValue()];
        return (
          <DurumCipi ton={s?.ton ?? 'notr'} {...(s ? { simge: s.simge } : {})}>
            {t(`statuses.${c.getValue()}`)}
          </DurumCipi>
        );
      },
    }),
    entitlementCol.accessor('valid_to', {
      header: t('validity'),
      cell: (c) => (
        <time dateTime={c.getValue()} className="whitespace-nowrap">
          {format.dateTime(new Date(c.getValue()), { dateStyle: 'long' })}
        </time>
      ),
    }),
    entitlementCol.accessor('source_type', {
      header: t('source'),
      cell: (c) => t(`sources.${c.getValue()}`),
    }),
  ];
  return (
    <>
      <DataTable
        caption={t('title')}
        captionHidden
        columns={columns}
        data={pages.items}
        getRowId={(e) => e.entitlement_id}
        rowLabel={(e) => t(`features.${e.feature}`)}
        columnToggle={false}
      />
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
  const paths = orgPanelPaths('company', orgId);
  if (pages.items.length === 0) {
    return <BosDurum kind="start" title={t('usage.empty')} />;
  }
  const refHref = (u: UsageDTO) =>
    u.ref_type === 'contact_request'
      ? paths.company.contactRequest(u.ref_id)
      : u.ref_type === 'post'
        ? paths.post(u.ref_id)
        : u.ref_type === 'dispatch'
          ? paths.dispatch(u.ref_id)
          : undefined;
  const columns = [
    usageCol.accessor('created_at', {
      header: t('usage.time'),
      meta: { rowHeader: true },
      cell: (c) => (
        <time dateTime={c.getValue()} className="whitespace-nowrap">
          {format.dateTime(new Date(c.getValue()), { day: 'numeric', month: 'short' })}
        </time>
      ),
    }),
    usageCol.accessor('feature', {
      header: t('feature'),
      cell: (c) => t(`features.${c.getValue()}`),
    }),
    usageCol.accessor('quantity', {
      header: t('usage.quantity'),
      meta: { align: 'end' },
      cell: (c) => (
        <span className="font-bold tabular-nums">
          {c.getValue() < 0
            ? t('usage.released', { count: -c.getValue() })
            : t('usage.consumed', { count: c.getValue() })}
        </span>
      ),
    }),
    usageCol.accessor('ref_type', {
      header: t('usage.ref'),
      enableSorting: false,
      cell: (c) => {
        const href = refHref(c.row.original);
        const label = t(`usage.refs.${c.getValue()}`);
        return href ? (
          <Link href={href}>{label}</Link>
        ) : (
          <span className={ikincilClassName}>{label}</span>
        );
      },
    }),
  ];
  return (
    <>
      <DataTable
        caption={t('usage.title')}
        captionHidden
        columns={columns}
        data={pages.items}
        getRowId={(u) => u.usage_id}
        rowLabel={(u) => t(`features.${u.feature}`)}
        columnToggle={false}
      />
      <LoadMore pages={pages} />
    </>
  );
}
