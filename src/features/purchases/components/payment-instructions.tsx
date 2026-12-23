import { getFormatter, getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { Notice } from '@/components/ui/notice';
import { Paragraphs } from '@/features/public/components/paragraphs';
import type { PaymentInstructionsDTO } from '@/lib/api/generated/model';
import { problemCodes } from '@/lib/api/generated/problem-codes';
import { formatMoney } from '@/lib/money';

import { MOMENT_FORMAT } from '../moments';

/**
 * Havale talimatı (WEB-013): Koro'nun tahsilat hesabı, açıklamaya yazılacak referans kodu, kalan tutar ve son ödeme
 * zamanı (gün + saat, Türkiye saati; sipariş sonucuyla aynı biçim, WEB-179 E12); Model C'de satıcı başına ayrı doğrudan havale. Bütün değerler Go'nun; istemci tutar hesaplamaz. Kart ya da
 * ödeme sağlayıcısı yok. `instructions_tr` Go'nun Türkçe metnidir (düz metin, HTML yorumlanmaz).
 */
export async function PaymentInstructions({
  instructions: p,
}: {
  instructions: PaymentInstructionsDTO;
}) {
  const [t, format] = await Promise.all([getTranslations('purchases.payment'), getFormatter()]);
  return (
    <>
      <p>{t('referenceNote')}</p>
      <SectionCard aria-labelledby="payment-koro-title">
        <h2 id="payment-koro-title">{t('koroTitle')}</h2>
        <DescriptionList>
          <dt>{t('reference')}</dt>
          <dd>
            <strong>{p.reference_code}</strong>
          </dd>
          <dt>{t('amountDue')}</dt>
          <dd>{formatMoney(p.amount_due_amount, p.currency)}</dd>
          <dt>{t('iban')}</dt>
          <dd>{p.iban}</dd>
          <dt>{t('holder')}</dt>
          <dd>{p.holder_name}</dd>
          <dt>{t('bank')}</dt>
          <dd>{p.bank_name}</dd>
          <dt>{t('expiresAt')}</dt>
          <dd>
            <time dateTime={p.expires_at}>
              {t('expiresAtValue', {
                date: format.dateTime(new Date(p.expires_at), MOMENT_FORMAT),
              })}
            </time>
          </dd>
        </DescriptionList>
      </SectionCard>
      {p.direct_payments && p.direct_payments.length > 0 ? (
        <section aria-labelledby="payment-direct-title">
          <h2 id="payment-direct-title">{t('directTitle')}</h2>
          <p>{t('directIntro')}</p>
          <CardList>
            {p.direct_payments.map((d) => (
              <CardListItem key={d.payee_id}>
                <DescriptionList>
                  <dt>{t('payee')}</dt>
                  <dd>{d.title}</dd>
                  <dt>{t('amount')}</dt>
                  <dd>{formatMoney(d.direct_to_payee_amount, p.currency)}</dd>
                  <dt>{t('iban')}</dt>
                  <dd>{d.iban}</dd>
                  <dt>{t('holder')}</dt>
                  <dd>{d.holder_name}</dd>
                  <dt>{t('bank')}</dt>
                  <dd>{d.bank_name}</dd>
                </DescriptionList>
              </CardListItem>
            ))}
          </CardList>
        </section>
      ) : null}
      <SectionCard aria-labelledby="payment-notes-title">
        <h2 id="payment-notes-title">{t('notesTitle')}</h2>
        <div lang="tr">
          <Paragraphs text={p.instructions_tr} />
        </div>
      </SectionCard>
    </>
  );
}

/** Satıcının hesabı kullanılamıyor: askıda ya da kapalı (BE-323), onaylı hesabı yok. */
const SELLER_ACCOUNT_CODES: ReadonlySet<string> = new Set([
  'catalog.payee_not_active',
  'parties.no_approved_account',
]);

/**
 * Talimat verilemedi (409). Satıcının hesabı kullanılamıyorsa bu sayfaya özgü metin (sipariş ayrıntısıyla aynı, WEB-233):
 * kodların genel metni satıcıya yazılmıştır ve alıcıyı eski hesaba havale yapmaması için uyarmaz. Başka kodda Go'nun
 * kodu çeviriliyse o, değilse genel açıklama.
 */
export async function PaymentUnavailable({ code }: { code?: string }) {
  const t = await getTranslations();
  const known =
    code && problemCodes.has(code) && t.has(`errors.${code}` as never)
      ? t(`errors.${code}` as never)
      : undefined;
  return (
    <Notice role="status" variant="warning">
      {code && SELLER_ACCOUNT_CODES.has(code)
        ? t('purchases.payment.sellerAccountInvalid')
        : (known ?? t('purchases.payment.unavailable'))}
    </Notice>
  );
}
