import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { PAYEE_PARAM } from '@/features/admin/finance/model';
import { PayeeAdminActions } from '@/features/admin/finance/payees/components/payee-admin';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { BankAccountForm } from '@/features/payees/components/bank-account-form';
import { BankAccountList } from '@/features/payees/components/bank-accounts';
import { PayeeSummary } from '@/features/payees/components/payee-summary';
import { loadPayee } from '@/features/payees/server/payees';
import { hasPendingAccount } from '@/features/payees/view';
import { Link } from '@/i18n/navigation';
import { isUuid } from '@/lib/ids';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('financePayee');

const F = ADMIN_PATHS.finance;

/**
 * Alacaklı (WEB-017): WEB-012'nin okuyucusu (`loadPayee`: alacaklı + ETag, Go'nun bakiyesi, banka hesapları; finans
 * yöneticisine Go'nun döndürdüğü tam IBAN `toBankAccountRow`'da düşer) ve özet/hesap listesi bileşenleri; yönetim
 * eylemleri (etkinleştir, güncelle, askıya al, kapat) ve yönetici IBAN başvurusu (başvuran 1. göz; onay başka
 * yöneticide, banka hesabı kuyruğunda).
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
    const canManage = canHint(ctx.roles, 'payeeManage');
    return (
      <main id="main">
        <p>
          <Link href={F.org(kurulus)}>{t('back')}</Link>
        </p>
        <h1>{t('pageTitle', { title: data.payee.title })}</h1>
        <PayeeSummary payee={data.payee} balance={data.balance} />
        <ul>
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
        </ul>
        {canManage ? (
          <PayeeAdminActions payee={data.payee} protocolRef={data.protocolRef} etag={data.etag} />
        ) : null}
        <section aria-labelledby="payee-accounts-title">
          <h2 id="payee-accounts-title">{t('accountsTitle')}</h2>
          <BankAccountList accounts={data.accounts} />
        </section>
        {canManage && data.payee.status !== 'closed' ? (
          <BankAccountForm
            orgId={kurulus}
            payeeId={data.payee.payee_id}
            reauth={ctx.reauth}
            pending={hasPendingAccount(data.accounts)}
            surface="admin"
          />
        ) : null}
      </main>
    );
  });
}
