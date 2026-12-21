'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { RetryAfterNote } from '@/components/forms/retry-after-note';
import { buttonVariants } from '@/components/ui/button';
import { HesapDurumu } from '@/features/auth/components/hesap';
import { Link } from '@/i18n/navigation';
import { useApiAction } from '@/lib/actions/use-api-action';
import { confirmUnsubscribe } from '@/lib/api/generated/endpoints/consent/consent';
import type { UnsubscribeLinkDTOPurposeCode } from '@/lib/api/generated/model';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

/**
 * Abonelikten çıkma onayı (WEB-037; koro-design B32, WEB-110): amaç + tek düğme. Düğme tarayıcıdan aynı origin Go'ya
 * `confirmUnsubscribe` (ham fonksiyon; hook önbelleği yok) gönderir: aynı sayfa oturumlu da açılsa Go bu uçta
 * cookie'yi yok sayar, kimlik belirteçtir; koşul kapısı public uçlarda yoktur. 204 → "Listeden çıktın." (abonelik vardı
 * ya da yoktu, metin aynı); hata → "Seni listeden çıkaramadık." + Go kodunun genel iletisi (422 →
 * `errors.consent.invalid_unsubscribe_link`) + "Tekrar dene"; 429 `Retry-After` beklemesi `useApiAction`'dan.
 */
export function UnsubscribeConfirm({
  token,
  purpose,
}: {
  token: string;
  purpose: UnsubscribeLinkDTOPurposeCode;
}) {
  const t = useTranslations('unsubscribe');
  const { tk } = useKeyTranslator();
  const action = useApiAction();
  const [view, setView] = useState<'ready' | 'done' | 'failed'>('ready');
  const button = buttonVariants({ className: 'w-full' });
  const home = (
    <Link href="/" className={buttonVariants({ variant: 'secondary', className: 'w-full' })}>
      {t('homeLink')}
    </Link>
  );
  const submit = async () => {
    const result = await action.run(() => confirmUnsubscribe(token));
    setView(result.ok ? 'done' : 'failed');
  };

  if (view === 'done') {
    return (
      <HesapDurumu
        icon="onay"
        title={t('doneTitle')}
        headingRef={focusOnMount}
        role="status"
        action={home}
      >
        {t('doneBody')}
      </HesapDurumu>
    );
  }
  if (view === 'failed') {
    return (
      <HesapDurumu
        icon="hata"
        tone="hata"
        title={t('failedTitle')}
        headingRef={focusOnMount}
        action={
          <>
            <button
              type="button"
              className={button}
              aria-disabled={action.blocked || undefined}
              aria-describedby={action.wait > 0 ? 'unsubscribe-wait' : undefined}
              onClick={() => {
                if (!action.blocked) setView('ready');
              }}
            >
              {t('retry')}
            </button>
            <RetryAfterNote id="unsubscribe-wait" left={action.wait} />
          </>
        }
      >
        {action.errorKey ? tk(action.errorKey) : t('failedBody')}
      </HesapDurumu>
    );
  }
  return (
    <HesapDurumu
      icon="eposta"
      title={t('title')}
      action={
        <button
          type="button"
          className={button}
          aria-disabled={action.blocked || undefined}
          onClick={() => {
            if (!action.blocked) void submit();
          }}
        >
          {action.pending ? t('submitting') : t('submit')}
        </button>
      }
    >
      {t('intro', { purpose: t(`purposes.${purpose}`) })}
    </HesapDurumu>
  );
}
