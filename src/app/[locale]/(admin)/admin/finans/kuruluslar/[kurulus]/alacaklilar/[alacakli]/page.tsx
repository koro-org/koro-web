import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { LinkList } from '@/components/ui/link-row';
import { AdminPage } from '@/features/admin/components/admin-page';
import { PAYEE_PARAM } from '@/features/admin/finance/model';
import { PayeeAdminActions } from '@/features/admin/finance/payees/components/payee-admin';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { BankAccountForm } from '@/features/payees/components/bank-account-form';
import { BankAccountList } from '@/features/payees/components/bank-accounts';
import { PayeeSummary } from '@/features/payees/components/payee-summary';
import { fetchMine } from '@/features/me/server/fetch';
import { loadPayee } from '@/features/payees/server/payees';
import { hasPendingAccount } from '@/features/payees/view';
import { Link } from '@/i18n/navigation';
import {
  type adminListPayeeReceivablesResponse,
  getAdminListPayeeReceivablesUrl,
} from '@/lib/api/generated/endpoints/ledger/ledger';
import { isUuid } from '@/lib/ids';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('financePayee');

const F = ADMIN_PATHS.finance;

/**
 * Alacaklı (WEB-017): WEB-012'nin okuyucusu (`loadPayee`: alacaklı + ETag, Go'nun bakiyesi, banka hesapları; IBAN
 * herkese maskeli, BE-129) ve özet/hesap listesi bileşenleri; yönetim
 * eylemleri (etkinleştir, güncelle, askıya al, kapat) ve yönetici IBAN başvurusu (başvuran 1. göz; onay başka
 * yöneticide, banka hesabı kuyruğunda). Açık alacak kalemleri (`adminListPayeeReceivables`, BE-129): ödenmiş
 * hakedişin sonradan iade edilen kalemleri ve kalan alacak, toplam Go'nun bakiyesindeki alacakla aynı (kuruş, Go'nun).
 */
export default async function Page({
  params,
}: AdminRouteParams<{ kurulus: string; alacakli: string }>) {
  const ctx = await openAdminPage(params);
  const { kurulus, alacakli } = await params;
  if (!isUuid(kurulus)) notFound();
  return guardAdminPage(async () => {
    const [t, data] = await Promise.all([
      getTranslations('admin.finance.payee'),
      loadPayee(kurulus, alacakli),
    ]);
    const receivables = await fetchMine<adminListPayeeReceivablesResponse>(
      getAdminListPayeeReceivablesUrl(data.payee.payee_id),
    );
    const canManage = canHint(ctx.roles, 'payeeManage');
    return (
      <AdminPage
        title={t('pageTitle', { title: data.payee.title })}
        back={{ href: F.org(kurulus), label: t('back') }}
      >
        <PayeeSummary payee={data.payee} balance={data.balance} />
        <LinkList>
          <li>
            <Link href={F.legalParty(data.payee.partyId)}>{t('partyLink')}</Link>
          </li>
          {canHint(ctx.roles, 'payoutManage') ? (
            <li>
              <Link href={{ pathname: F.payables, query: { [PAYEE_PARAM]: data.payee.payee_id } }}>
                {t('payablesLink')}
              </Link>
            </li>
          ) : null}
          <li>
            <Link href={{ pathname: F.receivables, query: { [PAYEE_PARAM]: data.payee.payee_id } }}>
              {t('receivablesLink')}
            </Link>
          </li>
          <li>
            <Link href={F.bankAccounts}>{t('bankAccountsLink')}</Link>
          </li>
        </LinkList>
        {canManage ? (
          <PayeeAdminActions payee={data.payee} protocolRef={data.protocolRef} etag={data.etag} />
        ) : null}
        <section aria-labelledby="payee-receivables-title">
          <h2 id="payee-receivables-title">{t('openReceivablesTitle')}</h2>
          <p>
            {t('openReceivablesTotal', {
              amount: formatMoney(receivables.total_amount, receivables.currency),
            })}
          </p>
          {receivables.items.length === 0 ? <p>{t('noOpenReceivables')}</p> : null}
          <CardList>
            {receivables.items.map((line) => (
              <CardListItem key={line.line_id}>
                <p>
                  {formatMoney(line.amount, line.currency)} ·{' '}
                  <Link href={F.order(line.order_id)}>
                    {t('receivableOrder', { orderNo: line.order_no })}
                  </Link>{' '}
                  · <Link href={F.payout(line.payout_id)}>{t('receivablePayout')}</Link>
                </p>
              </CardListItem>
            ))}
          </CardList>
        </section>
        <SectionCard aria-labelledby="payee-accounts-title">
          <h2 id="payee-accounts-title">{t('accountsTitle')}</h2>
          <BankAccountList
            accounts={data.accounts}
            replace={
              canManage
                ? { orgId: kurulus, payeeId: data.payee.payee_id, reauth: ctx.reauth }
                : undefined
            }
          />
        </SectionCard>
        {canManage && data.payee.status !== 'closed' ? (
          <BankAccountForm
            orgId={kurulus}
            payeeId={data.payee.payee_id}
            reauth={ctx.reauth}
            pending={hasPendingAccount(data.accounts)}
            surface="admin"
          />
        ) : null}
      </AdminPage>
    );
  });
}
