import { getFormatter, getTranslations } from 'next-intl/server';

import { Paragraphs } from '@/features/public/components/paragraphs';
import type { PaymentInstructionsDTO } from '@/lib/api/generated/model';
import { problemCodes } from '@/lib/api/generated/problem-codes';
import { formatMoney } from '@/lib/money';

/**
 * Havale talimatı (WEB-013): Koro'nun tahsilat hesabı, açıklamaya yazılacak referans kodu, kalan tutar ve son ödeme
 * zamanı; Model C'de satıcı başına ayrı doğrudan havale. Bütün değerler Go'nun; istemci tutar hesaplamaz. Kart ya da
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
      <section aria-labelledby="payment-koro-title">
        <h2 id="payment-koro-title">{t('koroTitle')}</h2>
        <dl>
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
              {format.dateTime(new Date(p.expires_at), { dateStyle: 'long', timeStyle: 'short' })}
            </time>
          </dd>
        </dl>
      </section>
      {p.direct_payments && p.direct_payments.length > 0 ? (
        <section aria-labelledby="payment-direct-title">
          <h2 id="payment-direct-title">{t('directTitle')}</h2>
          <p>{t('directIntro')}</p>
          <ul>
            {p.direct_payments.map((d) => (
              <li key={d.payee_id}>
                <dl>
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
                </dl>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section aria-labelledby="payment-notes-title">
        <h2 id="payment-notes-title">{t('notesTitle')}</h2>
        <div lang="tr">
          <Paragraphs text={p.instructions_tr} />
        </div>
      </section>
    </>
  );
}

/** Talimat verilemedi (409): Go'nun kodu çeviriliyse o, değilse genel açıklama. */
export async function PaymentUnavailable({ code }: { code?: string }) {
  const t = await getTranslations();
  const known =
    code && problemCodes.has(code) && t.has(`errors.${code}` as never)
      ? t(`errors.${code}` as never)
      : undefined;
  return <p role="status">{known ?? t('purchases.payment.unavailable')}</p>;
}
