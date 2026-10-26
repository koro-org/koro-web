import { getTranslations } from 'next-intl/server';

import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { BankAccountForm } from '@/features/payees/components/bank-account-form';
import { BankAccountList } from '@/features/payees/components/bank-accounts';
import { PayeeSummary } from '@/features/payees/components/payee-summary';
import { loadPayee } from '@/features/payees/server/payees';
import { hasPendingAccount } from '@/features/payees/view';
import { reauthKind } from '@/features/security/reauth';
import { Link } from '@/i18n/navigation';

export const generateMetadata = orgTitle('payee');

/**
 * Alacaklı ayrıntısı (WEB-012): bakiye, banka hesapları (maskeli) ve yeni hesap başvurusu (yeniden doğrulama + dört
 * göz Go'da). Hukuki tarafın belgeleri "Yasal bilgiler" sayfasında.
 */
export default async function Page({ params }: OrgRouteParams<{ alacakli: string }>) {
  const ctx = await openOrgPage(params, 'club');
  const { alacakli } = await params;
  return guardOrgPage(async () => {
    const [t, data] = await Promise.all([
      getTranslations('payees'),
      loadPayee(ctx.orgId, alacakli),
    ]);
    return (
      <main id="main">
        <h1>{t('detailTitle')}</h1>
        <PayeeSummary payee={data.payee} balance={data.balance} headingLevel={2} />
        <p>
          <Link href={ctx.paths.legalParty(data.payee.partyId)}>{t('legalPartyLink')}</Link>
        </p>
        <section aria-labelledby="payee-accounts-title">
          <h2 id="payee-accounts-title">{t('accounts.title')}</h2>
          <BankAccountList accounts={data.accounts} />
        </section>
        <BankAccountForm
          orgId={ctx.orgId}
          payeeId={data.payee.payee_id}
          reauth={reauthKind(ctx.mfaEnabled)}
          pending={hasPendingAccount(data.accounts)}
        />
      </main>
    );
  });
}
