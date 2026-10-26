'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { LoadMore } from '@/components/load-more';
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
  if (pages.items.length === 0) return <p>{t('empty')}</p>;
  return (
    <>
      <ul>
        {pages.items.map((tx) => (
          <li key={tx.transaction_id}>
            <article aria-labelledby={`ledger-${tx.transaction_id}`}>
              <h2 id={`ledger-${tx.transaction_id}`}>
                {label('admin.finance.ledger.kinds', tx.kind)} · <DateTime iso={tx.occurred_at} />
              </h2>
              <p>
                <Link href={refHref(tx)}>
                  {t('ref', { type: label('admin.finance.ledger.refTypes', tx.ref_type) })}
                </Link>
                {tx.memo ? ` · ${tx.memo}` : null}
              </p>
              <table>
                <caption>{t('entries')}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t('account')}</th>
                    <th scope="col">{t('side')}</th>
                    <th scope="col">{t('amount')}</th>
                    <th scope="col">{t('payee')}</th>
                  </tr>
                </thead>
                <tbody>
                  {tx.entries.map((e) => (
                    <tr key={e.entry_id}>
                      <td>
                        <code>{e.account_code}</code>
                      </td>
                      <td>{e.amount < 0 ? t('credit') : t('debit')}</td>
                      <td>{formatMoney(e.amount, e.currency)}</td>
                      <td>{e.payee_id ? <code>{e.payee_id}</code> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </article>
          </li>
        ))}
      </ul>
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
