'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { ResultPanel } from '@/components/forms/result-panel';
import { Link } from '@/i18n/navigation';
import { confirmUnsubscribe } from '@/lib/api/generated/endpoints/consent/consent';
import type { UnsubscribeLinkDTOPurposeCode } from '@/lib/api/generated/model';
import { CONSENTS_PATH } from '@/lib/routes';

/**
 * Abonelikten çıkma onayı (WEB-037): amaç + tek düğme. Düğme tarayıcıdan aynı origin Go'ya `confirmUnsubscribe` (ham
 * fonksiyon; hook önbelleği yok) gönderir: aynı sayfa oturumlu da açılsa Go bu uçta cookie'yi yok sayar, kimlik
 * belirteçtir; koşul kapısı public uçlarda yoktur. 204 → "çıkışın alındı" (abonelik vardı ya da yoktu, metin aynı);
 * hata `ActionButton`'ın genel iletisi (422 → `errors.consent.invalid_unsubscribe_link`).
 */
export function UnsubscribeConfirm({
  token,
  purpose,
}: {
  token: string;
  purpose: UnsubscribeLinkDTOPurposeCode;
}) {
  const t = useTranslations('unsubscribe');
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <ResultPanel title={t('doneTitle')}>
        <p>{t('doneBody')}</p>
        <p>
          <Link href={CONSENTS_PATH}>{t('consentsLink')}</Link>
        </p>
      </ResultPanel>
    );
  }
  return (
    <>
      <p>{t('intro')}</p>
      <p>
        <strong>{t(`purposes.${purpose}`)}</strong>
      </p>
      <p>{t('keeps')}</p>
      <ActionButton run={() => confirmUnsubscribe(token)} onDone={() => setDone(true)}>
        {t('submit')}
      </ActionButton>
    </>
  );
}
