'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { focusOnMount } from '@/components/forms/focus';
import { type FocusPlace, focusPlace, returnFocus } from '@/components/forms/return-focus';
import { type RequestTermsAcceptance, TermsPromptContext } from '@/components/forms/terms-retry';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { getMe } from '@/lib/api/generated/endpoints/identity/identity';
import { okData } from '@/lib/api/http';

import type { TermsAcceptanceForm } from './terms-acceptance';
import { termsToAccept } from './terms-status';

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

type Prompt = { noticeVersionId: string; Form: typeof TermsAcceptanceForm };

const loadForm = () =>
  import('./terms-acceptance').then(
    (module) => module.TermsAcceptanceForm,
    () => null,
  );

/**
 * Go 403 `consent.terms_acceptance_required` (BE-124) → kullanım koşulları kabul diyaloğu (WEB-009; `StepUpProvider`
 * deseni). Hata gövdesi sürüm taşımaz: güncel sürüm `getMe.terms`'ten okunur (ham fonksiyon, önbellek yok). Kabul
 * edilince bekleyen istek bir kez yinelenir (`useTermsGate`); vazgeçilir, `getMe` okunamaz ya da yayımlı sürüm yoksa
 * ilk hata gösterilir. Diyaloğun içindeki formlar kapıyı görmez (`null`): kabul isteği kendini yeniden tetiklemez.
 * Kök düzende (`[locale]/layout.tsx`): oturumlu alan, public sayfa eylemleri ve org panelleri aynı diyaloğu kullanır.
 * Form (Markdown işleyicisi, zod, react-hook-form) yalnız gerekince iner (WEB-211): her sayfa taşımasın. İndirilemezse
 * kabul alınamamış sayılır, ilk hata gösterilir.
 * Kart kapanınca odak isteği gönderen düğmeye döner (WEB-219), ardından istek sonuçlanır: yinelenen istek ek doğrulama
 * isterse o pencere de aynı düğmeye döner.
 */
export function TermsPromptProvider({ children }: { children: ReactNode }) {
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const pending = useRef<((accepted: boolean) => void) | null>(null);

  const place = useRef<FocusPlace | null>(null);

  const finish = useCallback((accepted: boolean) => {
    // Kart hemen kalkar; odak kalkan düğmesindeyken geri verilemez.
    flushSync(() => setPrompt(null));
    if (place.current) returnFocus(place.current);
    place.current = null;
    pending.current?.(accepted);
    pending.current = null;
  }, []);

  const show = useCallback(async (onMissing: (accepted: boolean) => void) => {
    const target = await pendingTerms();
    const Form = typeof target === 'string' ? await loadForm() : null;
    if (typeof target === 'string' && Form) setPrompt({ noticeVersionId: target, Form });
    else onMissing(target === true);
  }, []);

  const request = useCallback<RequestTermsAcceptance>(
    (opener) =>
      new Promise<boolean>((resolve) => {
        if (!pending.current) place.current = focusPlace(opener);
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
      {prompt ? (
        <TermsPromptContext.Provider value={null}>
          <TermsPrompt
            {...prompt}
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
  Form,
  onDone,
  onStale,
}: Prompt & {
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
      <Form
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
