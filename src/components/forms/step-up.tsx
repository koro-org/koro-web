'use client';

import { useTranslations } from 'next-intl';
import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from 'react';
import { z } from 'zod';

import { useRouter } from '@/i18n/navigation';
import { verifyMfa } from '@/lib/api/generated/endpoints/identity/identity';
import { VerifyMfaBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { ApiError, okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

import { ApiForm } from './api-form';
import { SubmitButton, TextField } from './fields';
import { focusOnMount } from './focus';

/**
 * Go'nun cevabına göre ek doğrulama (03 §6.2; gerçek karar her istekte Go'da):
 *
 * - `authz.mfa_required` (403): MFA isteyen bir rol oturum açıldıktan sonra geldi; oturum `verifyMfa` ile
 *   doğrulanır (kurtarma kodu kabul edilmez), ardından istek **bir kez** yeniden gönderilir. Doğrulama paneli
 *   `StepUpProvider`'ın çizdiği ayrı bölümdür (form içinde form yok); vazgeçilirse ilk hata gösterilir.
 * - `identity.reauth_required` (403): istenen kanıt türü değişti (ör. başka oturumda MFA açıldı); sayfa verisi
 *   yenilenir (`router.refresh()`), form doğru kanıt alanını gösterir, hata iletisi kalır. Kanıt (parola/TOTP)
 *   formda baştan istenir: Go'nun `reauth` hız sınıfı (5 istek / 15 dk) kanıtsız deneme isteğini de sayar.
 *
 * Kullanım: formda `const guard = useStepUpGuard();` → `submit={(values) => guard(async () => …)}` (istek fonksiyonu
 * yinelenebilsin diye argümansız); formsuz eylemde (`ActionButton`, `MeActionButton`, `ToggleAction`) `useApiAction`
 * bunu kendisi yapar (`useMfaStepUp`). Sağlayıcı yoksa (testler, oturumsuz sayfalar) adım atlanır.
 */
type RequestStepUp = () => Promise<boolean>;

const StepUpContext = createContext<RequestStepUp | null>(null);

export function StepUpProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pending = useRef<((verified: boolean) => void) | null>(null);

  const request = useCallback<RequestStepUp>(
    () =>
      new Promise<boolean>((resolve) => {
        pending.current?.(false);
        pending.current = resolve;
        setOpen(true);
      }),
    [],
  );
  const finish = (verified: boolean) => {
    pending.current?.(verified);
    pending.current = null;
    setOpen(false);
  };

  return (
    <StepUpContext.Provider value={request}>
      {open ? <StepUpPanel onDone={finish} /> : null}
      {children}
    </StepUpContext.Provider>
  );
}

/**
 * Doğrulama panelini doğrudan açar (`true` = oturum doğrulandı): istek dışında MFA isteyen ekran (ör. sunucu okuması
 * `authz.mfa_required` döndü; org paneli, WEB-010) panel sonrası sayfayı yeniler. Sağlayıcı yoksa `null`.
 */
export function useRequestStepUp(): RequestStepUp | null {
  return useContext(StepUpContext);
}

/**
 * Yalnız `authz.mfa_required` adımı (yönlendirici gerekmez): formsuz eylemler (`useApiAction`) bunu kullanır.
 * Sağlayıcı yoksa çağrı olduğu gibi geçer.
 */
export function useMfaStepUp() {
  const requestStepUp = useContext(StepUpContext);
  return useCallback(
    async <R,>(run: () => Promise<R>): Promise<R> => {
      try {
        return await run();
      } catch (error) {
        const code = error instanceof ApiError ? error.code : undefined;
        if (code === 'authz.mfa_required' && requestStepUp && (await requestStepUp())) {
          return run();
        }
        throw error;
      }
    },
    [requestStepUp],
  );
}

/** Formlar için: `useMfaStepUp` + `identity.reauth_required` → sayfa verisi yenilenir. */
export function useStepUpGuard() {
  const stepUp = useMfaStepUp();
  const router = useRouter();
  return useCallback(
    async <R,>(run: () => Promise<R>): Promise<R> => {
      try {
        return await stepUp(run);
      } catch (error) {
        if (error instanceof ApiError && error.code === 'identity.reauth_required')
          router.refresh();
        throw error;
      }
    },
    [stepUp, router],
  );
}

const stepUpSchema = z.object({ code: filled(VerifyMfaBody.shape.code) });

function StepUpPanel({ onDone }: { onDone: (verified: boolean) => void }) {
  const t = useTranslations('security.stepUp');
  const form = useApiForm(stepUpSchema, { code: '' });
  return (
    <section aria-labelledby="step-up-title">
      <h2 id="step-up-title" tabIndex={-1} ref={focusOnMount}>
        {t('title')}
      </h2>
      <p>{t('intro')}</p>
      <ApiForm
        id="step-up"
        form={form}
        labels={{ code: t('code') }}
        // Ham fonksiyon (mutation önbelleği yok); kod yalnız bu isteğin gövdesinde.
        submit={async (data) => okData(await verifyMfa(data))}
        onSuccess={() => onDone(true)}
      >
        <TextField
          name="code"
          autoComplete="one-time-code"
          inputMode="numeric"
          spellCheck={false}
          autoCapitalize="off"
          required
        />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
      <button type="button" onClick={() => onDone(false)}>
        {t('cancel')}
      </button>
    </section>
  );
}
