'use client';

import { useKeyTranslator } from '@/lib/forms/use-api-form';

import { failureReasonKey } from '../estimate';

/** Dağıtımın gönderilmeme nedeni (Go'nun sorun kodu → çeviri; `failureReasonKey`). */
export function FailureReason({ code }: { code: string }) {
  const { tk, has } = useKeyTranslator();
  const key = failureReasonKey(code, has);
  return key ? <>{tk(key)}</> : null;
}
