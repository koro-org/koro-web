import { getTranslations } from 'next-intl/server';

import { serverEnv } from '@/lib/env';

/**
 * Ortam şeridi (07 §2.4 `EnvBanner`; WEB-095): üretim dışında panelin en üstünde turuncu şerit, üretimde hiçbir şey.
 * Ortam adı dağıtımın verdiği `KORO_SENTRY_ENVIRONMENT`'tan (`staging`, `prod`; boşsa üretim derlemesinde
 * `production`). Renk temadan bağımsız (mandalina + üstü), metin rengiyle birlikte de ortamı söyler.
 */
const PRODUCTION = new Set(['production', 'prod']);

export function envBannerKind(environment: string): 'staging' | 'other' | null {
  if (PRODUCTION.has(environment)) return null;
  return environment === 'staging' ? 'staging' : 'other';
}

export async function EnvBanner() {
  const kind = envBannerKind(serverEnv().KORO_SENTRY_ENVIRONMENT);
  if (!kind) return null;
  const t = await getTranslations('panel.env');
  return (
    <div
      role="region"
      aria-label={t('label')}
      className="bg-koro-mandalina px-4 py-1 text-center text-xs leading-5 font-semibold text-koro-mandalina-ustu"
    >
      {t(kind)}
    </div>
  );
}
