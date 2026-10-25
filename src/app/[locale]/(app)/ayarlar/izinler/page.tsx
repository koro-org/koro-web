import { getTranslations } from 'next-intl/server';

import { getCurrentUser } from '@/features/auth/server/current-user';
import { fetchMine } from '@/features/me/server/fetch';
import { noticeAudience } from '@/features/consent/notices';
import { ConsentsManager } from '@/features/privacy/components/consents-manager';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import {
  getListMyConsentsUrl,
  type listMyConsentsResponse,
} from '@/lib/api/generated/endpoints/consent/consent';

export const generateMetadata = titleMetadata('settings.sections.consents.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, me, consents] = await Promise.all([
    getTranslations('privacy.consents'),
    getCurrentUser(),
    fetchMine<listMyConsentsResponse>(getListMyConsentsUrl()),
  ]);
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      <ConsentsManager consents={consents} audience={noticeAudience(me.signup_persona)} />
    </main>
  );
}
