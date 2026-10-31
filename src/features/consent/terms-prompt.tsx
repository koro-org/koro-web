'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useRef, useState } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { type RequestTermsAcceptance, TermsPromptContext } from '@/components/forms/terms-retry';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { getMe } from '@/lib/api/generated/endpoints/identity/identity';
import { okData } from '@/lib/api/http';

import { termsToAccept } from './terms';
import { TermsAcceptanceForm } from './terms-acceptance';

/** Kabul edilecek sürüm; `true` = Go artık kabul istemiyor (başka sekmede kabul edildi), `null` = kabul edilemez. */
async function pendingTerms(): Promise<string | true | null> {
  try {
    const me = okData(await getMe());
    if (!me.terms?.acceptance_required) return true;
    return termsToAccept(me.terms);
  } catch {
    return null;
  }
}

/**
 * Go 403 `consent.terms_acceptance_required` (BE-124) → kullanım koşulları kabul diyaloğu (WEB-009; `StepUpProvider`
 * deseni). Hata gövdesi sürüm taşımaz: güncel sürüm `getMe.terms`'ten okunur (ham fonksiyon, önbellek yok). Kabul
 * edilince bekleyen istek bir kez yinelenir (`useTermsGate`); vazgeçilir, `getMe` okunamaz ya da yayımlı sürüm yoksa
 * ilk hata gösterilir. Diyaloğun içindeki formlar kapıyı görmez (`null`): kabul isteği kendini yeniden tetiklemez.
 * Kök düzende (`[locale]/layout.tsx`): oturumlu alan, public sayfa eylemleri ve org panelleri aynı diyaloğu kullanır.
 */
export function TermsPromptProvider({ children }: { children: ReactNode }) {
  const [noticeVersionId, setNoticeVersionId] = useState<string | null>(null);
  const pending = useRef<((accepted: boolean) => void) | null>(null);

  const finish = useCallback((accepted: boolean) => {
    pending.current?.(accepted);
    pending.current = null;
    setNoticeVersionId(null);
  }, []);

  const show = useCallback(async (onMissing: (accepted: boolean) => void) => {
    const target = await pendingTerms();
    if (typeof target === 'string') setNoticeVersionId(target);
    else onMissing(target === true);
  }, []);

  const request = useCallback<RequestTermsAcceptance>(
    () =>
      new Promise<boolean>((resolve) => {
        pending.current?.(false);
        pending.current = resolve;
        void show((accepted) => {
          if (pending.current === resolve) finish(accepted);
        });
      }),
    [show, finish],
  );

  return (
    <TermsPromptContext.Provider value={request}>
      {noticeVersionId ? (
        <TermsPromptContext.Provider value={null}>
          <TermsPrompt
            noticeVersionId={noticeVersionId}
            onDone={finish}
            onStale={() => void show((accepted) => finish(accepted))}
          />
        </TermsPromptContext.Provider>
      ) : null}
      {children}
    </TermsPromptContext.Provider>
  );
}

function TermsPrompt({
  noticeVersionId,
  onDone,
  onStale,
}: {
  noticeVersionId: string;
  onDone: (accepted: boolean) => void;
  onStale: () => void;
}) {
  const t = useTranslations('terms.prompt');
  return (
    <SectionCard aria-labelledby="terms-prompt-title">
      <h2 id="terms-prompt-title" tabIndex={-1} ref={focusOnMount}>
        {t('title')}
      </h2>
      <p>{t('intro')}</p>
      <TermsAcceptanceForm
        id="terms-prompt"
        noticeVersionId={noticeVersionId}
        onAccepted={() => onDone(true)}
        onStale={onStale}
      />
      <button
        type="button"
        onClick={() => onDone(false)}
        className={buttonVariants({ variant: 'outline' })}
      >
        {t('cancel')}
      </button>
    </SectionCard>
  );
}
