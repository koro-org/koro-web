'use client';

import { useTranslations } from 'next-intl';

import { BosDurum } from '@/components/koro/bos-durum';
import { DurumCipi, type DurumTonu } from '@/components/koro/panel/panel-p2';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { Link } from '@/i18n/navigation';
import { orgPanelPaths } from '@/lib/routes';

import type { PartyRow } from '../company-party-row';

const TONE: Partial<Record<string, DurumTonu>> = {
  verified: 'basari',
  pending_verification: 'uyari',
  rejected: 'hata',
};

const col = createDataTableColumnHelper<PartyRow>();

/**
 * Şirketin fatura bilgileri (alıcı yasal tarafları; WEB-013 → WEB-114 koro-design `finans.html` "Fatura bilgileri"):
 * Unvan · Tür · Vergi kimliği ve dairesi · Adres · Durum. VKN Go'nun maskeli hâliyle; satır ayrıntı sayfasına gider
 * (düzenleme ve belgeler orada). Boşsa "Henüz fatura bilgin yok." (sepetteki "Fatura bilgisi ekle"nin hedefi).
 */
export function CompanyPartyTable({ orgId, rows }: { orgId: string; rows: readonly PartyRow[] }) {
  const t = useTranslations('company.finance.parties');
  const tType = useTranslations('legalParties.legalTypes');
  const tStatus = useTranslations('legalParties.statuses');
  const paths = orgPanelPaths('company', orgId);
  const typeLabel = (type: string) =>
    t.has(`types.${type}` as never) ? t(`types.${type}` as never) : tType(type as never);
  const statusLabel = (status: string) =>
    t.has(`statuses.${status}` as never)
      ? t(`statuses.${status}` as never)
      : tStatus.has(status as never)
        ? tStatus(status as never)
        : status;
  const columns = [
    col.accessor('title', {
      header: t('columns.title'),
      meta: { rowHeader: true },
      cell: (c) => (
        <Link href={paths.legalParty(c.row.original.party_id)} className="font-semibold">
          {c.getValue()}
        </Link>
      ),
    }),
    col.accessor('legal_type', {
      header: t('columns.type'),
      enableSorting: false,
      cell: (c) => typeLabel(c.getValue()),
    }),
    col.accessor('tax_no', {
      header: t('columns.tax'),
      enableSorting: false,
      cell: (c) => (
        <span className="flex flex-col">
          <span className="tabular-nums">{c.getValue() ?? '—'}</span>
          {c.row.original.tax_office ? (
            <span className="panel-govde-kucuk text-muted-foreground">
              {c.row.original.tax_office}
            </span>
          ) : null}
        </span>
      ),
    }),
    col.accessor('city', {
      header: t('columns.address'),
      enableSorting: false,
      cell: (c) => [c.row.original.city, c.row.original.district].filter(Boolean).join(', ') || '—',
    }),
    col.accessor('status', {
      header: t('columns.status'),
      cell: (c) => (
        <DurumCipi ton={TONE[c.getValue()] ?? 'notr'}>{statusLabel(c.getValue())}</DurumCipi>
      ),
    }),
  ];
  if (rows.length === 0) {
    return <BosDurum kind="start" title={t('empty')} description={t('emptyBody')} />;
  }
  return (
    <DataTable
      caption={t('caption')}
      captionHidden
      columns={columns}
      data={[...rows]}
      getRowId={(p) => p.party_id}
      rowLabel={(p) => p.title}
      columnToggle={false}
    />
  );
}
