'use client';

import { useRef, useState } from 'react';

import { useMfaStepUp } from '@/components/forms/step-up-guard';
import { useTermsGate } from '@/components/forms/terms-retry';
import { useCooldown } from '@/lib/forms/cooldown';
import { problemOutcome } from '@/lib/forms/problem-fields';
import { useReportProblem } from '@/lib/api/problem-boundary';
import { useKeyTranslator } from '@/lib/forms/key-translator';

export type ActionResult<T> = { ok: true; value: T } | { ok: false };

/**
 * Formsuz tek tık eylemi (okundu işaretle, takibi bırak, bileti yeniden gönder …): `ApiForm`'un gönderim kurallarının
 * düğme karşılığı. İstek sürerken yeni çağrı yok sayılır (çift gönderim), hata Go'nun RFC 9457 yanıtından çeviri
 * anahtarına çevrilir (`problemMessageKey`); Go metni gösterilmez. Go `authz.mfa_required` derse oturum doğrulanıp
 * eylem bir kez yinelenir (`useMfaStepUp`, `(app)` layout'undaki `StepUpProvider`; WEB-004); Go
 * `consent.terms_acceptance_required` derse koşullar kabul ettirilip eylem bir kez yinelenir (`useTermsGate`; WEB-009).
 * Go 429'a `Retry-After` yazdıysa (BE-178, WEB-067) eylem o süre çalışmaz: `wait` kalan saniye, `blocked` düğmenin
 * `aria-disabled`'ı; düğme kalan süreyi `RetryAfterNote` ile gösterir (`ApiForm` ile aynı kural, tek kaynak
 * `retryAfterSeconds`). Başlıksız 429'da bekleme yok, yalnız Go kodunun metni. Hata çevirisi formla ortak
 * (`problemOutcome`): eylemin kendi iletisi (`FormMessageError`, ör. `withRateLimitMessage`) de aynı yoldan.
 */
export function useApiAction() {
  const { has, audience } = useKeyTranslator();
  const reportProblem = useReportProblem();
  const stepUp = useMfaStepUp();
  const termsGate = useTermsGate();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [errorKey, setErrorKey] = useState<string>();
  const cooldown = useCooldown();

  async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
    if (inFlight.current || cooldown.left > 0) return { ok: false };
    inFlight.current = true;
    setPending(true);
    setErrorKey(undefined);
    try {
      return { ok: true, value: await termsGate(() => stepUp(fn)) };
    } catch (error) {
      reportProblem(error);
      const { formMessageKey, retryAfter } = problemOutcome(error, [], has, audience);
      setErrorKey(formMessageKey);
      if (retryAfter) cooldown.start(retryAfter);
      return { ok: false };
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  const wait = cooldown.left;
  return { run, pending, errorKey, wait, blocked: pending || wait > 0 };
}
