'use client';

import { useTranslations } from 'next-intl';

import type { EstimateText as Estimate } from '../estimate';

/**
 * Kitle tahmininin metni ("10'dan az öğrenci" / "yaklaşık N öğrenci"; dağıtımda "en az N öğrenci"); sayıyı Go verir
 * (`audienceEstimate`, `dispatchCount`).
 */
export function EstimateText({ estimate }: { estimate: Estimate }) {
  const t = useTranslations('outreach.estimate');
  if (estimate.key === 'approx' || estimate.key === 'atLeast')
    return <>{t(estimate.key, { count: estimate.count })}</>;
  return <>{t(estimate.key)}</>;
}
