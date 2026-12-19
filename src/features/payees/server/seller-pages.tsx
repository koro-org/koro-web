import 'server-only';

import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Ikincil, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkRow } from '@/components/ui/link-row';
import type { OrgContext } from '@/features/org/server/context';
import { reauthKind } from '@/features/security/reauth-kind';
import { Link } from '@/i18n/navigation';

import { BankAccountForm } from '../components/bank-account-form';
import { BankAccountList } from '../components/bank-accounts';
import { PayeeSummary } from '../components/payee-summary';
import { hasPendingAccount } from '../view';
import { loadPayee, loadPayees } from './payees';

/**
 * Satıcı org'un ödeme sayfaları (WEB-012; kulüp ve üniversite panelleri ortak, WEB-031). Bileşen değil işlevdir:
 * okumalar sayfanın `guardOrgPage`'i içinde beklenir. Alacaklı, bakiye ve banka hesabı satıcı kulübün yöneticisine ve
 * üniversite temsilcisine açıktır (03 §5.13/5.17 S; kariyer merkezine Go 403 döner, gezinmede yok). Tam IBAN yalnız
 * başvuru formunun girdisinde; gösterim maskeli.
 */

/**
 * Ödemeler: org adına ödeme alan alacaklılar (hukuki taraf, onaylı hesabın maskeli IBAN'ı) ve hakediş bakiyeleri
 * (`listOrgPayees` + `getPayeeBalance`), hakediş ödemelerine bağlantı. Alacaklıyı finans ekibi tanımlar.
 */
export async function renderSellerPayees(ctx: OrgContext): Promise<ReactNode> {
  const [t, payees] = await Promise.all([getTranslations('payees'), loadPayees(ctx.orgId)]);
  return (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik
          sag={
            <Link className={buttonVariants({ variant: 'outline' })} href={ctx.paths.payouts}>
              {t('payoutsLink')}
            </Link>
          }
        >
          {t('title')}
        </PanelBaslik>
        <Ikincil>{t('intro')}</Ikincil>
        {payees.length === 0 ? <EmptyState title={t('empty')} /> : null}
        <CardList>
          {payees.map(({ payee, balance }) => (
            <CardListItem key={payee.payee_id}>
              <PayeeSummary
                payee={payee}
                balance={balance}
                href={ctx.paths.payee(payee.payee_id)}
                headingLevel={2}
              />
            </CardListItem>
          ))}
        </CardList>
      </PanelSayfa>
    </main>
  );
}

/**
 * Alacaklı ayrıntısı: bakiye, banka hesapları (maskeli) ve yeni hesap başvurusu (yeniden doğrulama + dört göz Go'da).
 * Hukuki tarafın belgeleri "Yasal bilgiler" sayfasında.
 */
export async function renderSellerPayee(ctx: OrgContext, payeeId: string): Promise<ReactNode> {
  const [t, data] = await Promise.all([getTranslations('payees'), loadPayee(ctx.orgId, payeeId)]);
  return (
    <main id="main">
      <PanelSayfa>
        <PanelBaslik>{t('detailTitle')}</PanelBaslik>
        <PayeeSummary payee={data.payee} balance={data.balance} headingLevel={2} />
        <LinkRow>
          <Link href={ctx.paths.legalParty(data.payee.partyId)}>{t('legalPartyLink')}</Link>
        </LinkRow>
        <SectionCard aria-labelledby="payee-accounts-title">
          <h2 id="payee-accounts-title">{t('accounts.title')}</h2>
          <BankAccountList
            accounts={data.accounts}
            replace={{
              orgId: ctx.orgId,
              payeeId: data.payee.payee_id,
              reauth: reauthKind(ctx.mfaEnabled),
            }}
          />
        </SectionCard>
        <BankAccountForm
          orgId={ctx.orgId}
          payeeId={data.payee.payee_id}
          reauth={reauthKind(ctx.mfaEnabled)}
          pending={hasPendingAccount(data.accounts)}
        />
      </PanelSayfa>
    </main>
  );
}
