'use client';

import { useTranslations } from 'next-intl';

import type { EstimateText as Estimate } from '../estimate';

/** Kitle tahmininin metni ("10'dan az öğrenci" / "en az N öğrenci"); sayıyı Go verir (`audienceEstimate`). */
export function EstimateText({ estimate }: { estimate: Estimate }) {
  const t = useTranslations('outreach.estimate');
  if (estimate.key === 'atLeast') return <>{t('atLeast', { count: estimate.count })}</>;
  return <>{t(estimate.key)}</>;
}
