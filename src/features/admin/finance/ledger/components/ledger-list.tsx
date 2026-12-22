'use client';

import { useTranslations } from 'next-intl';
import { Fragment } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Link, useRouter } from '@/i18n/navigation';
import { adminListLedgerTransactions } from '@/lib/api/generated/endpoints/ledger/ledger';
import type {
  AdminListLedgerTransactionsParams,
  LedgerTransactionDTO,
} from '@/lib/api/generated/model';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../../components/date-time';
import { useEnumLabel } from '../../../components/use-enum-label';
import { ADMIN_PAGE_SIZE } from '../../../list';
import { FROM_PARAM, RECORD_PARAM, TO_PARAM } from '../../model';

/**
 * Çift taraflı defter (`adminListLedgerTransactions`, en yeni önce; 03 §5.17 `ledger.journal.list` pad + fin; WEB-017).
 * Tutarlar Go'nun kuruşudur: borç pozitif, alacak negatif; bir işlemin girişlerinin toplamı sıfırdır (Go garanti eder,
 * istemci toplamaz). İşlem kaydı ilgili yönetim sayfasına bağlanır (ödeme, sipariş, hakediş; iade ve elle düzeltme
 * kimlikle süzülür).
 */
const F = ADMIN_PATHS.finance;

/** Kayıt kimliği (UUID): satıra sığmazsa tire yerinden geçer, sütun en uzun parçasından geniş olmak zorunda kalmaz. */
function Kimlik({ id }: { id: string }) {
  return (
    <code>
      {id.split('-').map((parca, i) => (
        <Fragment key={i}>
          {i > 0 ? (
            <>
              -<wbr />
            </>
          ) : null}
          {parca}
        </Fragment>
      ))}
    </code>
  );
}

function refHref(t: LedgerTransactionDTO) {
  switch (t.ref_type) {
    case 'payment':
      return F.payment(t.ref_id);
    case 'order':
      return F.order(t.ref_id);
    case 'payout':
      return F.payout(t.ref_id);
    default:
      return { pathname: F.ledger, query: { [RECORD_PARAM]: t.ref_id } };
  }
}

export function LedgerListView({
  params,
  first,
}: {
  params: AdminListLedgerTransactionsParams;
  first: CursorPage<LedgerTransactionDTO>;
}) {
  const t = useTranslations('admin.finance.ledger');
  const label = useEnumLabel();
  const pages = useCursorPages<LedgerTransactionDTO>(first, (cursor) =>
    adminListLedgerTransactions({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((tx) => (
          <CardListItem key={tx.transaction_id}>
            <article aria-labelledby={`ledger-${tx.transaction_id}`}>
              <h2 id={`ledger-${tx.transaction_id}`}>
                {label('admin.finance.ledger.kinds', tx.kind)} · <DateTime iso={tx.occurred_at} />
              </h2>
              <p className="text-sm">
                <Link href={refHref(tx)}>
                  {t('ref', { type: label('admin.finance.ledger.refTypes', tx.ref_type) })}
                </Link>
                {tx.memo ? ` · ${tx.memo}` : null}
              </p>
              <Table className="mb-0">
                <TableCaption>{t('entries')}</TableCaption>
                <TableHead>
                  <tr>
                    <TableHeader>{t('account')}</TableHeader>
                    <TableHeader>{t('side')}</TableHeader>
                    <TableHeader className="md:text-end">{t('amount')}</TableHeader>
                    <TableHeader>{t('payee')}</TableHeader>
                  </tr>
                </TableHead>
                <TableBody>
                  {tx.entries.map((e) => (
                    <TableRow key={e.entry_id} className="bg-muted md:bg-transparent">
                      <TableCell label={t('account')}>
                        <code>{e.account_code}</code>
                      </TableCell>
                      <TableCell label={t('side')}>
                        {e.amount < 0 ? t('credit') : t('debit')}
                      </TableCell>
                      <TableCell
                        label={t('amount')}
                        className="tabular-nums md:text-end md:whitespace-nowrap"
                      >
                        {formatMoney(e.amount, e.currency)}
                      </TableCell>
                      <TableCell label={t('payee')}>
                        {e.payee_id ? <Kimlik id={e.payee_id} /> : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </article>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

const DAY = z.iso.date();

const filterSchema = z.object({
  from: blankAsUndefined(DAY.optional()),
  to: blankAsUndefined(DAY.optional()),
  record: blankAsUndefined(z.uuid().optional()),
});

/** Tarih aralığı ve kayıt kimliği süzgeci (kişisel veri değil: adrese yazılır, sunucu okur). */
export function LedgerFilterForm({
  query,
}: {
  query: { from?: string; to?: string; record?: string; enums: Record<string, string | undefined> };
}) {
  const t = useTranslations('admin.finance.ledger.filter');
  const router = useRouter();
  const form = useApiForm(filterSchema, {
    from: query.from ?? '',
    to: query.to ?? '',
    record: query.record ?? '',
  });
  return (
    <ApiForm
      id="ledger-filter"
      form={form}
      labels={{ from: t('from'), to: t('to'), record: t('record') }}
      submit={async (values) => values}
      onSuccess={(values) => {
        const next = {
          ...query.enums,
          [FROM_PARAM]: values.from,
          [TO_PARAM]: values.to,
          [RECORD_PARAM]: values.record,
        };
        router.push({
          pathname: F.ledger,
          query: Object.fromEntries(
            Object.entries(next).filter((e): e is [string, string] => Boolean(e[1])),
          ),
        });
      }}
    >
      <TextField name="from" type="date" />
      <TextField name="to" type="date" />
      <TextField name="record" autoComplete="off" spellCheck={false} hint={t('recordHint')} />
      <SubmitButton>{t('submit')}</SubmitButton>
    </ApiForm>
  );
}
