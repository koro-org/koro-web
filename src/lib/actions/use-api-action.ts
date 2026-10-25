'use client';

import { useRef, useState } from 'react';

import { useMfaStepUp } from '@/components/forms/step-up';
import { problemMessageKey } from '@/lib/api/problems';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

export type ActionResult<T> = { ok: true; value: T } | { ok: false };

/**
 * Formsuz tek tık eylemi (okundu işaretle, takibi bırak, bileti yeniden gönder …): `ApiForm`'un gönderim kurallarının
 * düğme karşılığı. İstek sürerken yeni çağrı yok sayılır (çift gönderim), hata Go'nun RFC 9457 yanıtından çeviri
 * anahtarına çevrilir (`problemMessageKey`); Go metni gösterilmez. Go `authz.mfa_required` derse oturum doğrulanıp
 * eylem bir kez yinelenir (`useMfaStepUp`, `(app)` layout'undaki `StepUpProvider`; WEB-004).
 */
export function useApiAction() {
  const { has } = useKeyTranslator();
  const stepUp = useMfaStepUp();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [errorKey, setErrorKey] = useState<string>();

  async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
    if (inFlight.current) return { ok: false };
    inFlight.current = true;
    setPending(true);
    setErrorKey(undefined);
    try {
      return { ok: true, value: await stepUp(fn) };
    } catch (error) {
      setErrorKey(problemMessageKey(error, has));
      return { ok: false };
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return { run, pending, errorKey };
}
