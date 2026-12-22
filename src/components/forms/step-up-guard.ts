'use client';

import { createContext, useCallback, useContext } from 'react';

import { useRouter } from '@/i18n/navigation';
import { ApiError } from '@/lib/api/http';

import { focusedElement } from './return-focus';

/**
 * Go'nun cevabına göre ek doğrulama (03 §6.2; gerçek karar her istekte Go'da):
 *
 * - `authz.mfa_required` (403): MFA isteyen bir rol oturum açıldıktan sonra geldi; oturum `verifyMfa` ile
 *   doğrulanır (kurtarma kodu kabul edilmez), ardından istek **bir kez** yeniden gönderilir. Doğrulama
 *   `StepUpProvider`'ın açtığı penceredir (form içinde form yok, sayfa yerinden oynamaz; WEB-193); vazgeçilirse ilk
 *   hata gösterilir. Hesapta doğrulama uygulaması kurulu değilse (`mfaEnabled`) kod istenmez, kuruluma bağlantı verilir.
 * - `identity.reauth_required` (403): istenen kanıt türü değişti (ör. başka oturumda MFA açıldı); sayfa verisi
 *   yenilenir (`router.refresh()`), form doğru kanıt alanını gösterir, hata iletisi kalır. Kanıt (parola/TOTP)
 *   formda baştan istenir: Go'nun `reauth` hız sınıfı (5 istek / 15 dk) kanıtsız deneme isteğini de sayar.
 *
 * Kullanım: formda `const guard = useStepUpGuard();` → `submit={(values) => guard(async () => …)}` (istek fonksiyonu
 * yinelenebilsin diye argümansız); formsuz eylemde (`ActionButton`, `MeActionButton`, `ToggleAction`) `useApiAction`
 * bunu kendisi yapar (`useMfaStepUp`). Sağlayıcı yoksa (testler, oturumsuz sayfalar) adım atlanır.
 *
 * Kancalar pencereden ayrı modülde (WEB-213): takip düğmesi gibi formsuz eylemler doğrulama formunu (zod,
 * react-hook-form) genel sayfaya getirmesin.
 */
export type RequestStepUp = (opener?: HTMLElement | null) => Promise<boolean>;

/** `StepUpProvider` (`step-up.tsx`) doldurur. */
export const StepUpContext = createContext<RequestStepUp | null>(null);
/**
 * Doğrulama penceresini doğrudan açar (`true` = oturum doğrulandı): istek dışında MFA isteyen ekran (ör. sunucu okuması
 * `authz.mfa_required` döndü; org paneli, WEB-010) sonrasında sayfayı yeniler. Sağlayıcı yoksa `null`. `opener`:
 * pencere kapanınca odağın döneceği öğe; verilmezse çağrı anında odakta olan (WEB-217).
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
    async <R>(run: () => Promise<R>): Promise<R> => {
      // Yanıt gelene dek düğme odağı kaybedebilir (ör. `disabled` olur); açan öğe istekten önce alınır.
      const opener = focusedElement();
      try {
        return await run();
      } catch (error) {
        const code = error instanceof ApiError ? error.code : undefined;
        if (code === 'authz.mfa_required' && requestStepUp && (await requestStepUp(opener))) {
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
    async <R>(run: () => Promise<R>): Promise<R> => {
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
