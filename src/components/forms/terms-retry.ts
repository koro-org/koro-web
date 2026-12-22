'use client';

import { createContext, useCallback, useContext } from 'react';

import { ApiError } from '@/lib/api/http';

import { focusedElement } from './return-focus';

/**
 * Kullanım koşulları kapısı (BE-124, WEB-009): güncel koşulları kabul etmemiş kullanıcının korumalı yazma isteği
 * (`x-koro-terms-gate: enforced`) 403 `consent.terms_acceptance_required` alır (Go gövdeyi okumadan reddeder). Ortak
 * hata katmanı (`ApiForm` gönderimi, formsuz `useApiAction`) kabul diyaloğunu açar; kabul edilirse istek **bir kez**
 * yinelenir (aynı fonksiyon: `Idempotency-Key` gövdeye bağlı olduğu için aynı kalır), vazgeçilirse ya da yineleme de
 * aynı hatayı alırsa hata gösterilir (döngü yok). Kural Go'da; burada yalnız Go'nun cevabı okunur.
 *
 * Diyaloğu `TermsPromptProvider` (`features/consent/terms-prompt.tsx`, kök düzende) sağlar; sağlayıcı yoksa (testler)
 * ya da diyaloğun kendi içindeyken (`null`) adım atlanır ve hata olduğu gibi geçer.
 */
export const TERMS_ACCEPTANCE_REQUIRED = 'consent.terms_acceptance_required';

/**
 * Kabul diyaloğunu açar; `true` = koşullar kabul edildi (istek yinelenebilir). `opener`: kapanınca odağın döneceği öğe.
 */
export type RequestTermsAcceptance = (opener: HTMLElement | null) => Promise<boolean>;

export const TermsPromptContext = createContext<RequestTermsAcceptance | null>(null);

export function isTermsAcceptanceRequired(error: unknown): boolean {
  return error instanceof ApiError && error.code === TERMS_ACCEPTANCE_REQUIRED;
}

export function useTermsGate() {
  const requestAcceptance = useContext(TermsPromptContext);
  return useCallback(
    async <R>(run: () => Promise<R>): Promise<R> => {
      const opener = focusedElement();
      try {
        return await run();
      } catch (error) {
        if (
          isTermsAcceptanceRequired(error) &&
          requestAcceptance &&
          (await requestAcceptance(opener))
        ) {
          return run();
        }
        throw error;
      }
    },
    [requestAcceptance],
  );
}
