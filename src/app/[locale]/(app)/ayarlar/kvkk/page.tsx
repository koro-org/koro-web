import { getTranslations } from 'next-intl/server';

import { getCurrentUser } from '@/features/auth/server/current-user';
import { fetchMine } from '@/features/me/server/fetch';
import { DataRequestForm, DataRequestList } from '@/features/kvkk/components/data-requests';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';
import {
  getListMyDataRequestsUrl,
  type listMyDataRequestsResponse,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';

export const generateMetadata = titleMetadata('settings.sections.kvkk.title');

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, me, requests] = await Promise.all([
    getTranslations('kvkk.requests'),
    getCurrentUser(),
    fetchMine<listMyDataRequestsResponse>(getListMyDataRequestsUrl()),
  ]);
  return (
    <main id="main">
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      <DataRequestList first={requests} />
      <DataRequestForm mfaEnabled={me.mfa_enabled} />
    </main>
  );
}
