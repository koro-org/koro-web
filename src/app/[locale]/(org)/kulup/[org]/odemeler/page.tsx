import { getTranslations } from 'next-intl/server';

import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { PayeeSummary } from '@/features/payees/components/payee-summary';
import { loadPayees } from '@/features/payees/server/payees';
import { Link } from '@/i18n/navigation';

export const generateMetadata = orgTitle('payments');

/**
 * Ödemeler (WEB-012): kulüp adına ödeme alan alacaklılar (hukuki taraf, onaylı hesabın maskeli IBAN'ı) ve hakediş
 * bakiyeleri (`listOrgPayees` + `getPayeeBalance`), hakediş ödemelerine bağlantı. Alacaklıyı finans ekibi tanımlar.
 */
export default async function Page({ params }: OrgRouteParams) {
  const ctx = await openOrgPage(params, 'club');
  return guardOrgPage(async () => {
    const [t, payees] = await Promise.all([getTranslations('payees'), loadPayees(ctx.orgId)]);
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <p>{t('intro')}</p>
        <p>
          <Link href={ctx.paths.payouts}>{t('payoutsLink')}</Link>
        </p>
        {payees.length === 0 ? <p>{t('empty')}</p> : null}
        <ul>
          {payees.map(({ payee, balance }) => (
            <li key={payee.payee_id}>
              <PayeeSummary
                payee={payee}
                balance={balance}
                href={ctx.paths.payee(payee.payee_id)}
                headingLevel={2}
              />
            </li>
          ))}
        </ul>
      </main>
    );
  });
}
