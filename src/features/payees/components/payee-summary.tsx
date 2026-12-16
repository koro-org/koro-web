import { useFormatter, useTranslations } from 'next-intl';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { cardSubheadingClassName } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { Link } from '@/i18n/navigation';
import { formatMoney } from '@/lib/money';

import type { BalanceView, PayeeView } from '../view';

/**
 * Alacaklı (payee) özeti ve hakediş bakiyesi (WEB-012; 03 §5.13 `parties.payee.read`, §5.17 `ledger.balance.read`).
 * Alacaklı, satıcı org (kulüp/üniversite) adına ödeme alan hukuki taraftır (ör. üniversite vakfı; 03 k21). Bakiye
 * Go'nun defterinden: şu an ödenecek, onay/transfer bekleyen hakediş, ödenmiş ve Koro'ya borç; istemci
 * toplamaz/çıkarmaz.
 */
export function PayeeSummary({
  payee,
  balance,
  href,
  headingLevel = 2,
}: {
  payee: PayeeView;
  balance: BalanceView;
  /** Ayrıntı sayfasının bağlantısı (listede); ayrıntıda yok. */
  href?: string;
  headingLevel?: 2 | 3;
}) {
  const t = useTranslations('payees');
  const format = useFormatter();
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const titleId = `payee-${payee.payee_id}`;
  const money = (amount: number) => formatMoney(amount, balance.currency);
  return (
    <article aria-labelledby={titleId}>
      <Heading id={titleId}>{href ? <Link href={href}>{payee.title}</Link> : payee.title}</Heading>
      <DescriptionList>
        <dt>{t('fields.status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(payee.status)}>{t(`statuses.${payee.status}`)}</Badge>
        </dd>
        {payee.is_default ? (
          <>
            <dt>{t('fields.default')}</dt>
            <dd>{t('fields.defaultYes')}</dd>
          </>
        ) : null}
        <dt>{t('fields.payoutMethod')}</dt>
        <dd>{t(`payoutMethods.${payee.payout_method}`)}</dd>
        <dt>{t('fields.invoicing')}</dt>
        <dd>{t(`invoicing.${payee.invoicing_capability}`)}</dd>
        <dt>{t('fields.approvedAccount')}</dt>
        <dd>
          {payee.account
            ? payee.account.bank_name
              ? t('fields.accountWithBank', {
                  iban: payee.account.iban_masked,
                  bank: payee.account.bank_name,
                })
              : payee.account.iban_masked
            : t('fields.noApprovedAccount')}
        </dd>
        {payee.valid_to ? (
          <>
            <dt>{t('fields.validTo')}</dt>
            <dd>
              <time dateTime={payee.valid_to}>
                {format.dateTime(new Date(payee.valid_to), { dateStyle: 'medium' })}
              </time>
            </dd>
          </>
        ) : null}
      </DescriptionList>
      {/* "Bakiye <alacaklı>": listede her kartın bölümü ayrı adlı landmark (WEB-059, axe `landmark-unique`). */}
      <SectionCard aria-labelledby={`${titleId}-balance ${titleId}`}>
        <h3 id={`${titleId}-balance`} className={cardSubheadingClassName}>
          {t('balance.title')}
        </h3>
        <DescriptionList>
          <dt>{t('balance.payable')}</dt>
          <dd>{money(balance.payable_amount)}</dd>
          <dt>{t('balance.pendingPayout')}</dt>
          <dd>{money(balance.pending_payout_amount)}</dd>
          <dt>{t('balance.paidOut')}</dt>
          <dd>{money(balance.paid_out_amount)}</dd>
          {balance.receivable_amount !== 0 ? (
            <>
              <dt>{t('balance.receivable')}</dt>
              <dd>{money(balance.receivable_amount)}</dd>
            </>
          ) : null}
        </DescriptionList>
        <p>{t('balance.explain')}</p>
      </SectionCard>
    </article>
  );
}
